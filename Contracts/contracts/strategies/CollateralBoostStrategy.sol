// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Interfaces mínimas de Aave V3 necesarias para esta estrategia.
interface IPool {
    function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external;
}

interface ISwapRouter {
    // Interfaz simplificada — se reemplazará con el router real (TraderJoe, Pangolin, etc.)
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}

/**
 * @title CollateralBoostStrategy
 * @notice Strategy 1 — "Mean Reversion" / "Collateral Boost"
 *         Tipo: ESTÁTICA
 *
 *         Lógica:
 *         1. Toma stablecoins del wallet del usuario.
 *         2. Las swapea al activo colateral que más bajó (ej: USDC → ETH).
 *         3. Deposita el activo comprado como colateral en Aave.
 *
 *         Resultado: El HF sube significativamente porque hay más colateral.
 *
 * @dev    Params (abi.encode):
 *         - address stablecoin:     Token estable a usar (USDC, USDT).
 *         - address collateralAsset: Activo colateral a comprar (WETH, WAVAX).
 *         - uint256 amount:          Cantidad de stablecoins a usar.
 *         - uint256 minAmountOut:    Slippage protection — mínimo aceptable del swap.
 */
contract CollateralBoostStrategy is IPulsarStrategy {
    using SafeERC20 for IERC20;

    /// @notice Dirección del Aave Pool.
    IPool public immutable aavePool;

    /// @notice Dirección del swap router (DEX).
    ISwapRouter public immutable swapRouter;

    /// @notice Dirección del PulsarGuardian (único autorizado a llamar execute).
    address public immutable guardian;

    error OnlyGuardian();
    error InsufficientBalance();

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
        // Decodificar parámetros
        (
            address stablecoin,
            address collateralAsset,
            uint256 amount,
            uint256 minAmountOut
        ) = abi.decode(params, (address, address, uint256, uint256));

        // 1. Transferir stablecoins del usuario a este contrato
        IERC20(stablecoin).safeTransferFrom(user, address(this), amount);

        // 2. Swap: Stablecoin → Collateral Asset
        address[] memory path = new address[](2);
        path[0] = stablecoin;
        path[1] = collateralAsset;

        IERC20(stablecoin).approve(address(swapRouter), amount);

        uint256[] memory amounts = swapRouter.swapExactTokensForTokens(
            amount,
            minAmountOut,
            path,
            address(this),
            block.timestamp + 300 // 5 minutos de deadline
        );

        uint256 collateralReceived = amounts[amounts.length - 1];

        // 3. Depositar el colateral comprado en Aave (en nombre del usuario)
        IERC20(collateralAsset).approve(address(aavePool), collateralReceived);
        aavePool.supply(collateralAsset, collateralReceived, user, 0);

        // 4. Aprobar el fee para que el Guardian pueda cobrarlo
        // El fee se calcula sobre el amount de stablecoins procesado
        IERC20(stablecoin).approve(guardian, amount);

        return amount; // amountProcessed = stablecoins utilizadas
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Collateral Boost";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 1;
    }
}
