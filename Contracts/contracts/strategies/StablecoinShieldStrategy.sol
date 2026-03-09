// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Interfaces mínimas de Aave V3
interface IPool {
    function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external;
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

/**
 * @title StablecoinShieldStrategy
 * @notice Strategy 3 — "Stablecoin Shield" / "Panic Button"
 *         Tipo: ESTÁTICA
 *
 *         Lógica (transacción atómica):
 *         1. Flashloan para cubrir la operación.
 *         2. Retira colateral volátil del usuario (ej: WBTC, ETH).
 *         3. Swapea: Activo volátil → Stablecoin (WBTC → USDC).
 *         4. Deposita la stablecoin como nuevo colateral.
 *         5. Repaga el flashloan con los fondos sobrantes.
 *
 *         Resultado: HF se vuelve muy seguro porque el colateral ahora es estable.
 *                    El valor del portfolio se "congela" (stop-loss efectivo).
 *
 * @dev    Params (abi.encode):
 *         - address volatileAsset:   Token volátil a retirar (WETH, WAVAX, WBTC).
 *         - address stablecoin:      Token estable destino (USDC, USDT).
 *         - uint256 volatileAmount:  Cantidad de colateral volátil a convertir.
 *         - uint256 flashLoanAmount: Cantidad de stablecoin a pedir en flashloan para mantener el HF.
 *         - uint256 minStableOut:    Slippage protection para el swap.
 */
contract StablecoinShieldStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    struct ShieldData {
        address user;
        address volatileAsset;
        address stablecoin;
        uint256 volatileAmount;
        uint256 minStableOut;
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
            address volatileAsset,
            address stablecoin,
            uint256 volatileAmount,
            uint256 flashLoanAmount,
            uint256 minStableOut
        ) = abi.decode(params, (address, address, uint256, uint256, uint256));

        bytes memory flashParams = abi.encode(
            ShieldData({
                user: user,
                volatileAsset: volatileAsset,
                stablecoin: stablecoin,
                volatileAmount: volatileAmount,
                minStableOut: minStableOut
            })
        );

        // Pedimos flashloan en la stablecoin
        flashLoanPool.flashLoanSimple(
            address(this),
            stablecoin,
            flashLoanAmount,
            flashParams,
            0
        );

        return flashLoanAmount;
    }

    /**
     * @notice Callback del flashloan.
     * @dev    Ejecuta la lógica de shield de forma atómica.
     */
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        if (msg.sender != address(aavePool)) revert OnlyAavePool();
        if (initiator != address(this)) revert FlashLoanFailed();

        ShieldData memory data = abi.decode(params, (ShieldData));

        // 1. Suministrar el flashloan como colateral para poder retirar el activo volátil 
        //    (si el HF es muy bajo, no podríamos retirar sin depositar antes)
        IERC20(data.stablecoin).approve(address(aavePool), amount);
        aavePool.supply(data.stablecoin, amount, data.user, 0);

        // 2. Retirar colateral volátil del usuario
        //    NOTA: El usuario debe haber dado credit delegation a este contrato 
        //    y aprobado el retiro, aunque en Aave V3 los retiros a favor de terceros
        //    ahora requieren aprobación por parte del aToken o similar 
        //    (En Aave V3, si uno llama withdraw en vez del user, necesita que user haya dado `approve` en el aToken hacia este contrato).
        
        // Asumiendo que tenemos aprobación para gastar aToken:
        // Hacemos que el usuario nos mande el aToken o retiramos en su nombre si podemos:
        address aTokenVolatile = _getAToken(data.volatileAsset);
        IERC20(aTokenVolatile).transferFrom(data.user, address(this), data.volatileAmount);
        
        // Ahora el contrato quema su propio aToken para retirar el token subyacente
        uint256 withdrawn = aavePool.withdraw(
            data.volatileAsset,
            data.volatileAmount,
            address(this)
        );

        // 3. Swap: Volátil → Stablecoin (ej: WAVAX → USDC)
        address[] memory path = new address[](2);
        path[0] = data.volatileAsset;
        path[1] = data.stablecoin;

        IERC20(data.volatileAsset).approve(address(swapRouter), withdrawn);

        uint256[] memory amounts = swapRouter.swapExactTokensForTokens(
            withdrawn,
            data.minStableOut,
            path,
            address(this),
            block.timestamp + 300
        );
        uint256 stableReceived = amounts[amounts.length - 1];

        // 4. Calcular el deficit para repagar el flashloan
        uint256 totalOwed = amount + premium;
        
        // Como pedimos un flashloan grande (ej 600 USDC) pero el swap quizas devolvio 350 USDC
        // Necesitamos retirar la diferencia del colateral del usuario (ya que le adelantamos 600 USDC en el paso 1)
        if (totalOwed > stableReceived) {
            uint256 shortfall = totalOwed - stableReceived;
            // Necesitamos la aprobacion del usuario (en aToken de la stablecoin) para retirar esta diferencia
            address aTokenStable = _getAToken(data.stablecoin);
            IERC20(aTokenStable).transferFrom(data.user, address(this), shortfall);
            
            aavePool.withdraw(data.stablecoin, shortfall, address(this));
        } else if (stableReceived > totalOwed) {
            // Si por alguna razon sacamos mas de lo prestado, se lo devolvemos al usuario depositandolo
            uint256 remainder = stableReceived - totalOwed;
            IERC20(data.stablecoin).approve(address(aavePool), remainder);
            aavePool.supply(data.stablecoin, remainder, data.user, 0);
        }
        
        // 5. Aprobar repago de flashloan
        IERC20(asset).approve(address(aavePool), totalOwed);

        // El Guardian cobrara su fee desde la wallet del usuario porque se retorna `data.volatileAmount`
        return true;
    }

    // Helper generico para encontrar el aToken
    function _getAToken(address asset) internal view returns (address) {
        if (asset == 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7) {
            return 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97; // aWAVAX
        } else if (asset == 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E) {
            return 0x625E7708f30cA75bfd92586e17077590C60eb4cD; // aUSDC
        }
        return address(0);
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Stablecoin Shield";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 3;
    }
}
