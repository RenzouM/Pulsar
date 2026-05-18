// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces
/**
 * @title DebtRepaymentStrategy
 * @notice Strategy 4: Debt Repayment (Profit Taker)
 *
 *         Executed when an asset acting as collateral appreciates significantly.
 *         Instead of waiting for other assets to drop, the Guardian takes
 *         profits from the appreciated collateral to repay the user's debt.
 *         This proactively improves the Health Factor without deploying fresh capital.
 *
 *         Flow:
 *         1. Pulls appreciated aTokens from the user's wallet (requires prior approval).
 *         2. Withdraws the underlying asset from Aave on behalf of the user.
 *         3. Swaps the appreciated asset for the debt asset via DEX (Mock Router).
 *         4. Repays the user's debt on Aave.
 *
 *         Result:
 *         - Realizes profits and reduces overall risk.
 *         - Improves Health Factor (less debt).
 *         - Does not require flashloan or external capital.
 *
 * @dev    Params (abi.encode):
 *         - address profitAsset:     Collateral that appreciated (token to withdraw).
 *         - address debtAsset:       Debt token (e.g., USDC, USDT).
 *         - uint256 amountToTake:    Amount of collateral to withdraw (profit-taking).
 *         - uint256 minDebtReceived: Slippage protection for the swap.
 *         - uint256 interestRateMode: 1 = stable, 2 = variable.
 */
contract DebtRepaymentStrategy is IPulsarStrategy {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    /// @dev Struct to avoid "stack too deep" errors.
    struct RepaymentParams {
        address profitAsset;       // Asset to withdraw
        address profitAToken;      // Corresponding aToken
        address debtAsset;         // Asset to repay
        uint256 amountToTake;      // Amount of collateral to liquidate
        uint256 minDebtReceived;   // Slippage protection for swap
        uint256 interestRateMode;  // 1 = Stable, 2 = Variable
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
        // PRE-FLIGHT (No validation needed here since we are withdrawing collateral, not supplying)
        RepaymentParams memory p = abi.decode(params, (RepaymentParams));

        // 1. Withdraw the appreciated collateral
        //    The user must have approved the transfer of their aTokens (profitAToken)
        //    so that the contract can withdraw them.
        //    If an asset is in isolation mode, withdrawing doesn't revert.
        IERC20(p.profitAToken).safeTransferFrom(user, address(this), p.amountToTake);
        uint256 withdrawn = aavePool.withdraw(p.profitAsset, p.amountToTake, address(this));

        // 2. Swap: Profit Asset → Debt Asset (e.g., appreciated token → USDC)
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

        // 3. Repay part of the user's debt
        IERC20(p.debtAsset).approve(address(aavePool), debtTokenReceived);
        aavePool.repay(p.debtAsset, debtTokenReceived, p.interestRateMode, user);

        // 4. Approve fee so the Guardian can charge it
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
