// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces
/**
 * @title DeltaNeutralizerStrategy
 * @notice Strategy 6 — "Delta Neutralizer" / "The Flip"
 *         Type: DYNAMIC (requires AI agent)
 *
 *         Concept:
 *         Covers price risk by matching debt and collateral denomination
 *         to achieve delta neutrality.
 *
 *         Scenario:
 *         User is Long ETH (collateral) and Short USDC (debt). ETH crashes.
 *         Instead of closing or going to stables, the agent restructures the debt
 *         denomination to match the collateral.
 *
 *         Execution (atomic transaction):
 *         1. Flashloan current debt asset (e.g., USDC) to repay all debt.
 *         2. Borrow the collateral asset (e.g., ETH against ETH as collateral).
 *         3. Sell borrowed ETH for USDC to repay the flashloan.
 *
 *         Result:
 *         - Position: Long ETH / Short ETH = Delta Neutral.
 *         - HF: Locked — immune to price movements of the underlying asset.
 *         - Tradeoff: If ETH recovers, the user does not benefit.
 *
 * @dev    Params (abi.encode):
 *         - address currentDebtAsset:    Current debt (e.g., USDC).
 *         - address collateralAsset:      Collateral (e.g., WETH) — will be used as new debt.
 *         - uint256 debtAmount:           Total debt amount to repay.
 *         - uint256 borrowAmount:         Amount of collateral asset to borrow.
 *         - uint256 minSwapOut:           Slippage protection for the swap.
 *         - uint256 currentRateMode:      Rate mode of current debt (1=stable, 2=variable).
 *         - uint256 newRateMode:          Rate mode for new debt (1=stable, 2=variable).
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

        // Flashloan current debt asset to repay all debt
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
     * @notice Flashloan callback.
     * @dev    Executes the debt denomination "flip" atomically.
     *
     *         Before: Long ETH (collateral) / Short USDC (debt)
     *         After: Long ETH (collateral) / Short ETH (debt) = Delta Neutral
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

        // 1. Repay ALL current debt (e.g., USDC)
        IERC20(data.currentDebtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.currentDebtAsset, amount, data.currentRateMode, data.user);

        // 2. Borrow the collateral asset (e.g., borrow ETH against ETH as collateral)
        //    This creates new debt denominated in the same asset as the collateral.
        //    NOTE: User must have granted credit delegation for this type of borrow.
        aavePool.borrow(
            data.collateralAsset,
            data.borrowAmount,
            data.newRateMode,
            0,
            data.user
        );

        // 3. Swap: Borrowed Collateral Asset → Original Debt Asset (ETH → USDC)
        //    To be able to repay the flashloan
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

        // 4. Repay flashloan + premium
        uint256 totalOwed = amount + premium;
        IERC20(asset).approve(address(aavePool), totalOwed);

        // 5. Approve fee for the Guardian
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
