// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Interfaces mínimas de Aave V3
interface IPool {
    function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) external returns (uint256);
    function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf) external;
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
 * @title DeltaNeutralizerStrategy
 * @notice Strategy 6 — "Delta Neutralizer" / "The Flip"
 *         Tipo: DINÁMICA (requiere agente AI)
 *
 *         Concepto:
 *         Cubre el riesgo de precio igualando la denominación de deuda y colateral
 *         para lograr delta neutralidad.
 *
 *         Escenario:
 *         El usuario está Long ETH (colateral) y Short USDC (deuda). ETH se desploma.
 *         En vez de cerrar o ir a stables, el agente reestructura la denominación de
 *         la deuda para que coincida con el colateral.
 *
 *         Ejecución (transacción atómica):
 *         1. Flashloan del activo de deuda actual (ej: USDC) para repagar toda la deuda.
 *         2. Pedir prestado el activo de colateral (ej: ETH contra ETH como colateral).
 *         3. Vender el ETH prestado por USDC para repagar el flashloan.
 *
 *         Resultado:
 *         - Posición: Long ETH / Short ETH = Delta Neutral.
 *         - HF: Bloqueado — inmune a movimientos de precio del activo subyacente.
 *         - Tradeoff: Si ETH se recupera, el usuario no se beneficia.
 *
 * @dev    Params (abi.encode):
 *         - address currentDebtAsset:   Deuda actual (ej: USDC).
 *         - address collateralAsset:    Colateral (ej: WETH) — se usará como nueva deuda.
 *         - uint256 debtAmount:         Monto total de deuda a repagar.
 *         - uint256 borrowAmount:       Cantidad del colateral asset a pedir prestado.
 *         - uint256 minSwapOut:         Slippage protection para el swap.
 *         - uint256 currentRateMode:    Rate mode de la deuda actual (1=stable, 2=variable).
 *         - uint256 newRateMode:        Rate mode para la nueva deuda (1=stable, 2=variable).
 */
contract DeltaNeutralizerStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    struct NeutralizerData {
        address user;
        address currentDebtAsset;
        address collateralAsset;
        uint256 borrowAmount;
        uint256 minSwapOut;
        uint256 currentRateMode;
        uint256 newRateMode;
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
            address currentDebtAsset,
            address collateralAsset,
            uint256 debtAmount,
            uint256 borrowAmount,
            uint256 minSwapOut,
            uint256 currentRateMode,
            uint256 newRateMode
        ) = abi.decode(params, (address, address, uint256, uint256, uint256, uint256, uint256));

        bytes memory flashParams = abi.encode(
            NeutralizerData({
                user: user,
                currentDebtAsset: currentDebtAsset,
                collateralAsset: collateralAsset,
                borrowAmount: borrowAmount,
                minSwapOut: minSwapOut,
                currentRateMode: currentRateMode,
                newRateMode: newRateMode
            })
        );

        // Flashloan del activo de deuda actual para repagar toda la deuda
        flashLoanPool.flashLoanSimple(
            address(this),
            currentDebtAsset,
            debtAmount,
            flashParams,
            0
        );

        return debtAmount;
    }

    /**
     * @notice Callback del flashloan.
     * @dev    Ejecuta el "flip" de denominación de deuda de forma atómica.
     *
     *         Antes: Long ETH (colateral) / Short USDC (deuda)
     *         Después: Long ETH (colateral) / Short ETH (deuda) = Delta Neutral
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

        NeutralizerData memory data = abi.decode(params, (NeutralizerData));

        // 1. Repagar TODA la deuda actual (ej: USDC)
        IERC20(data.currentDebtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.currentDebtAsset, amount, data.currentRateMode, data.user);

        // 2. Pedir prestado el activo de colateral (ej: pedir ETH prestado contra ETH como colateral)
        //    Esto crea la nueva deuda denominada en el mismo activo que el colateral.
        //    NOTA: El usuario debe haber dado credit delegation para este tipo de borrow.
        aavePool.borrow(
            data.collateralAsset,
            data.borrowAmount,
            data.newRateMode,
            0,
            data.user
        );

        // 3. Swap: Collateral Asset prestado → Debt Asset original (ETH → USDC)
        //    Para poder repagar el flashloan
        address[] memory path = new address[](2);
        path[0] = data.collateralAsset;
        path[1] = data.currentDebtAsset;

        IERC20(data.collateralAsset).approve(address(swapRouter), data.borrowAmount);

        swapRouter.swapExactTokensForTokens(
            data.borrowAmount,
            data.minSwapOut,
            path,
            address(this),
            block.timestamp + 300
        );

        // 4. Repagar flashloan + premium
        uint256 totalOwed = amount + premium;
        IERC20(asset).approve(address(aavePool), totalOwed);

        // 5. Aprobar fee para el Guardian
        IERC20(data.currentDebtAsset).approve(guardian, amount);

        return true;
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Delta Neutralizer";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 6;
    }
}
