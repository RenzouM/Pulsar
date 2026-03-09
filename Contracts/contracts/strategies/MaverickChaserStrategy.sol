// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Interfaces mínimas de Aave V3
interface IPool {
    function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) external returns (uint256);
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

interface IERC20Minimal {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title MaverickChaserStrategy
 * @notice Strategy 5 — "Maverick Chaser" / "Momentum Switch"
 *         Tipo: DINÁMICA (requiere agente AI)
 *
 *         Lógica:
 *         El agente AI detecta que el colateral actual está cayendo pero otro activo
 *         blue-chip está subiendo (momentum positivo). En vez de retirarse a stables,
 *         se swapea a ese activo en ascenso para "surfear la ola".
 *
 *         Transacción atómica:
 *         1. Flashloan para desbloquear el colateral (repagar deuda temporalmente).
 *         2. Retirar el colateral que está cayendo (Asset A).
 *         3. Swap: Asset A → Asset B (el activo con momentum).
 *         4. Depositar Asset B como nuevo colateral.
 *         5. Restaurar la deuda y repagar flashloan.
 *
 *         Resultado: HF se recupera no solo por reducción de deuda sino por la
 *                    apreciación del nuevo colateral.
 *
 *         ⚠️ RIESGO: Si Asset B revierte, la liquidación se acelera.
 *         ⚠️ REQUIERE: Opt-in explícito del usuario.
 *
 * @dev    Params (abi.encode):
 *         - address debtAsset:       Token de deuda (para el flashloan).
 *         - address failingAsset:    Colateral que está cayendo (Asset A).
 *         - address momentumAsset:   Activo con momentum positivo (Asset B).
 *         - uint256 flashloanAmount: Cantidad a pedir en flashloan.
 *         - uint256 collateralToSwap: Cantidad de Asset A a retirar y swapear.
 *         - uint256 minMomentumOut:  Slippage protection para el swap A → B.
 *         - uint256 interestRateMode: 1 = stable, 2 = variable.
 */
contract MaverickChaserStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    struct MaverickData {
        address user;
        address debtAsset;
        address failingAsset;
        address momentumAsset;
        uint256 collateralToSwap;
        uint256 minMomentumOut;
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
            address failingAsset,
            address momentumAsset,
            uint256 flashloanAmount,
            uint256 collateralToSwap,
            uint256 minMomentumOut,
            uint256 interestRateMode
        ) = abi.decode(params, (address, address, address, uint256, uint256, uint256, uint256));

        bytes memory flashParams = abi.encode(
            MaverickData({
                user: user,
                debtAsset: debtAsset,
                failingAsset: failingAsset,
                momentumAsset: momentumAsset,
                collateralToSwap: collateralToSwap,
                minMomentumOut: minMomentumOut,
                interestRateMode: interestRateMode
            })
        );

        // Flashloan del activo de deuda para desbloquear el colateral
        flashLoanPool.flashLoanSimple(
            address(this),
            debtAsset,
            flashloanAmount,
            flashParams,
            0
        );

        return flashloanAmount;
    }

    /**
     * @notice Callback del flashloan.
     * @dev    Ejecuta el "momentum switch" de forma atómica.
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

        MaverickData memory data = abi.decode(params, (MaverickData));

        // 1. Repagar la deuda del usuario con el flashloan (desbloquear colateral)
        IERC20(data.debtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.debtAsset, amount, data.interestRateMode, data.user);

        // 2. Retirar el colateral que está cayendo (Asset A) usando el patrón aToken
        address aTokenFailing = _getAToken(data.failingAsset);
        IERC20Minimal(aTokenFailing).transferFrom(
            data.user,
            address(this),
            data.collateralToSwap
        );
        uint256 withdrawn = aavePool.withdraw(
            data.failingAsset,
            data.collateralToSwap,
            address(this)
        );

        // 3. Swap: Asset A (failing) → Asset B (momentum)
        address[] memory path = new address[](2);
        path[0] = data.failingAsset;
        path[1] = data.momentumAsset;

        IERC20(data.failingAsset).approve(address(swapRouter), withdrawn);

        uint256[] memory amounts = swapRouter.swapExactTokensForTokens(
            withdrawn,
            data.minMomentumOut,
            path,
            address(this),
            block.timestamp + 300
        );

        uint256 momentumReceived = amounts[amounts.length - 1];

        // 4. Calcular flashloan totalOwed ANTES de depositar colateral
        uint256 totalOwed = amount + premium;

        // Si el momentum asset es el mismo que el debt asset (ej: USDC→USDC),
        // separar la cantidad necesaria para repagar el flashloan antes de depositar.
        uint256 toDeposit;
        if (data.momentumAsset == data.debtAsset) {
            // Caso: usamos el mismo token (ej: USDC) como "momentum" (huida a stables)
            // Necesitamos retener totalOwed para el flashloan
            require(momentumReceived > totalOwed, "Insufficient swap for flashloan");
            toDeposit = momentumReceived - totalOwed;
        } else {
            // Caso normal: Asset B es diferente (ej: BTC), no hay conflicto con el FL
            toDeposit = momentumReceived;
        }

        // 5. Depositar Asset B como nuevo colateral (en nombre del usuario)
        if (toDeposit > 0) {
            IERC20(data.momentumAsset).approve(address(aavePool), toDeposit);
            aavePool.supply(data.momentumAsset, toDeposit, data.user, 0);
        }

        // 6. Repagar flashloan + premium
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
        return "Maverick Chaser";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 5;
    }
}
