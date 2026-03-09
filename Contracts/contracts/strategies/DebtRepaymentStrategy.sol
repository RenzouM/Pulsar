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
 * @title DebtRepaymentStrategy
 * @notice Strategy 4 — "Debt Repayment" / "Profit Taker"
 *         Tipo: DINÁMICA (requiere agente AI)
 *
 *         Lógica:
 *         El agente AI detecta que un colateral secundario subió significativamente.
 *         En vez de esperar una crisis, toma ganancias proactivamente y las usa para
 *         reducir la deuda, mejorando el HF de forma preventiva.
 *
 *         Ejecución:
 *         1. Retira el colateral que se apreció (o una porción).
 *         2. Swap: Colateral apreciado → Activo de deuda (ej: token → USDC).
 *         3. Repaga parte de la deuda con los fondos del swap.
 *
 *         Resultado:
 *         - Realiza ganancias y reduce riesgo global.
 *         - HF mejora (menos deuda).
 *         - No requiere flashloan ni capital externo.
 *
 * @dev    Params (abi.encode):
 *         - address profitAsset:     Colateral que se apreció (token a retirar).
 *         - address debtAsset:       Token de deuda (USDC, USDT).
 *         - uint256 amountToTake:    Cantidad de colateral a retirar (profit-taking).
 *         - uint256 minDebtReceived: Slippage protection para el swap.
 *         - uint256 interestRateMode: 1 = stable, 2 = variable.
 */
contract DebtRepaymentStrategy is IPulsarStrategy {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    /// @dev Struct para evitar "stack too deep".
    struct RepaymentParams {
        address profitAsset;
        address debtAsset;
        uint256 amountToTake;
        uint256 minDebtReceived;
        uint256 interestRateMode;
    }

    error OnlyGuardian();

    modifier onlyGuardian() {
        if (msg.sender != guardian) revert OnlyGuardian();
        _;
    }

    constructor(address _aavePool, address _swapRouter, address _guardian) {
        aavePool = IPool(_aavePool);
        swapRouter = ISwapRouter(_swapRouter);
        guardian = _guardian;
    }

    /// @inheritdoc IPulsarStrategy
    function execute(
        address user,
        bytes calldata params
    ) external onlyGuardian returns (uint256 amountProcessed) {
        RepaymentParams memory p = abi.decode(params, (RepaymentParams));

        // 1. Retirar el colateral que se apreció
        //    NOTA: El usuario debe haber dado credit delegation a este contrato
        //    para que pueda retirar de su posición en Aave.
        uint256 withdrawn = aavePool.withdraw(p.profitAsset, p.amountToTake, address(this));

        // 2. Swap: Profit Asset → Debt Asset (ej: token apreciado → USDC)
        address[] memory path = new address[](2);
        path[0] = p.profitAsset;
        path[1] = p.debtAsset;

        IERC20(p.profitAsset).approve(address(swapRouter), withdrawn);

        uint256[] memory amounts = swapRouter.swapExactTokensForTokens(
            withdrawn,
            p.minDebtReceived,
            path,
            address(this),
            block.timestamp + 300
        );

        uint256 debtTokenReceived = amounts[amounts.length - 1];

        // 3. Repagar parte de la deuda del usuario
        IERC20(p.debtAsset).approve(address(aavePool), debtTokenReceived);
        aavePool.repay(p.debtAsset, debtTokenReceived, p.interestRateMode, user);

        // 4. Aprobar fee para que el Guardian pueda cobrarlo
        IERC20(p.debtAsset).approve(guardian, debtTokenReceived);

        return debtTokenReceived;
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Debt Repayment";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 4;
    }
}
