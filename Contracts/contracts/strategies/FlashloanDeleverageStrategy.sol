// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Interfaces mínimas de Aave V3
interface IPool {
    function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) external returns (uint256);
    function withdraw(address asset, uint256 amount, address to) external returns (uint256);
}

interface IFlashLoanSimpleReceiver {
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool);
}

interface IPoolFlashLoan {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;
}

interface ISwapRouter {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}

interface IERC20Minimal {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title FlashloanDeleverageStrategy
 * @notice Strategy 2 — "Flashloan Deleverage" / "Autosave"
 *         Tipo: ESTÁTICA
 *
 *         Lógica (transacción atómica):
 *         1. Toma un Flashloan del activo de deuda (ej: 1,000 USDC).
 *         2. Repaga parte de la deuda del usuario → la deuda baja.
 *         3. El protocolo libera capacidad de retiro.
 *         4. Retira una porción de colateral (ej: ETH equivalente a ~1,005 USDC).
 *         5. Swapea el colateral retirado → activo de deuda (ETH → USDC).
 *         6. Repaga el Flashloan + fee.
 *
 *         Resultado: HF sube. La posición se achica pero sobrevive.
 *         Costo: Solo gas + fee del flashloan (~0.05%). Sin capital externo.
 *
 * @dev    Params (abi.encode):
 *         - address debtAsset:        Token de deuda (USDC).
 *         - address collateralAsset:  Token de colateral (WETH, WAVAX).
 *         - uint256 flashloanAmount:  Cantidad a pedir en flashloan.
 *         - uint256 collateralToWithdraw: Cantidad de colateral a retirar.
 *         - uint256 minAmountOut:     Slippage protection para el swap.
 *         - uint256 interestRateMode: 1 = stable, 2 = variable.
 */
contract FlashloanDeleverageStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    /// @dev Datos temporales durante la ejecución del flashloan.
    struct FlashLoanData {
        address user;
        address debtAsset;
        address collateralAsset;
        uint256 collateralToWithdraw;
        uint256 minAmountOut;
        uint256 interestRateMode;
    }

    error OnlyGuardian();
    error OnlyAavePool();
    error FlashLoanFailed();

    modifier onlyGuardian() {
        if (msg.sender != guardian) revert OnlyGuardian();
        _;
    }

    constructor(
        address _aavePool,
        address _swapRouter,
        address _guardian
    ) {
        aavePool = IPool(_aavePool);
        flashLoanPool = IPoolFlashLoan(_aavePool);
        swapRouter = ISwapRouter(_swapRouter);
        guardian = _guardian;
    }

    /// @inheritdoc IPulsarStrategy
    function execute(
        address user,
        bytes calldata params
    ) external onlyGuardian returns (uint256 amountProcessed) {
        (
            address debtAsset,
            address collateralAsset,
            uint256 flashloanAmount,
            uint256 collateralToWithdraw,
            uint256 minAmountOut,
            uint256 interestRateMode
        ) = abi.decode(params, (address, address, uint256, uint256, uint256, uint256));

        // Codificar datos para el callback del flashloan
        bytes memory flashParams = abi.encode(
            FlashLoanData({
                user: user,
                debtAsset: debtAsset,
                collateralAsset: collateralAsset,
                collateralToWithdraw: collateralToWithdraw,
                minAmountOut: minAmountOut,
                interestRateMode: interestRateMode
            })
        );

        // Iniciar el flashloan — el callback executeOperation se ejecuta atómicamente
        flashLoanPool.flashLoanSimple(
            address(this),   // receiver
            debtAsset,        // asset
            flashloanAmount,  // amount
            flashParams,      // params
            0                 // referralCode
        );

        return flashloanAmount;
    }

    /**
     * @notice Callback de Aave que se ejecuta durante el flashloan.
     * @dev    Esta función es llamada por el Aave Pool después de recibir los fondos.
     *         TODA LA LÓGICA se ejecuta dentro de esta función de forma atómica.
     */
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        // Seguridad: solo el Aave Pool puede llamar este callback
        if (msg.sender != address(aavePool)) revert OnlyAavePool();
        if (initiator != address(this)) revert FlashLoanFailed();

        FlashLoanData memory data = abi.decode(params, (FlashLoanData));

        // 1. Repagar parte de la deuda del usuario con los fondos del flashloan
        //    Esto libera capacidad de retiro (LTV mejora)
        IERC20(data.debtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.debtAsset, amount, data.interestRateMode, data.user);

        // 2. Retirar colateral usando el patrón aToken
        //    El usuario transfiere sus aTokens a este contrato, que luego los quema
        //    para obtener el token subyacente (requiere approve previo del usuario)
        address aTokenCollateral = _getAToken(data.collateralAsset);
        IERC20Minimal(aTokenCollateral).transferFrom(
            data.user,
            address(this),
            data.collateralToWithdraw
        );
        uint256 withdrawn = aavePool.withdraw(
            data.collateralAsset,
            data.collateralToWithdraw,
            address(this)
        );

        // 3. Swap: Colateral → Activo de deuda (ej: ETH → USDC)
        address[] memory path = new address[](2);
        path[0] = data.collateralAsset;
        path[1] = data.debtAsset;

        IERC20(data.collateralAsset).approve(address(swapRouter), withdrawn);

        swapRouter.swapExactTokensForTokens(
            withdrawn,
            data.minAmountOut,
            path,
            address(this),
            block.timestamp + 300
        );

        // 4. Repagar flashloan + premium
        uint256 totalOwed = amount + premium;
        IERC20(asset).approve(address(aavePool), totalOwed);

        return true;
    }

    /// @dev Retorna la dirección del aToken correspondiente a un asset en Avalanche C-Chain.
    function _getAToken(address asset) internal pure returns (address) {
        if (asset == 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7) {
            return 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97; // aWAVAX
        } else if (asset == 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E) {
            return 0x625E7708f30cA75bfd92586e17077590C60eb4cD; // aUSDC
        } else if (asset == 0x50b7545627a5162F82A992c33b87aDc75187B218) {
            return 0x078f358208685046a11C85e8ad32895DED33A249; // aWBTC
        } else if (asset == 0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB) {
            return 0xe50fA9b3c56FfB159cB0FCA61F5c9D750e8128c8; // aWETH
        }
        return address(0);
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Flashloan Deleverage";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 2;
    }
}
