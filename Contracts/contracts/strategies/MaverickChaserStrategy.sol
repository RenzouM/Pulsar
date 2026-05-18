// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces
/**
 * @title MaverickChaserStrategy
 * @notice Strategy 5 — "Maverick Chaser" / "Momentum Switch"
 *         Type: DYNAMIC (requires AI agent)
 *
 *         Logic:
 *         The AI agent detects that the current collateral is falling but another
 *         blue-chip asset is rising (positive momentum). Instead of retreating to stables,
 *         it swaps to the rising asset to "ride the wave".
 *
 *         Atomic transaction:
 *         1. Flashloan to unlock the collateral (temporarily repay debt).
 *         2. Withdraw the falling collateral (Asset A).
 *         3. Swap: Asset A → Asset B (the asset with momentum).
 *         4. Deposit Asset B as new collateral.
 *         5. Restore debt and repay flashloan.
 *
 *         Result: HF recovers not only from debt reduction but also from
 *                 the appreciation of the new collateral.
 *
 *         ⚠️ RISK: If Asset B reverses, liquidation is accelerated.
 *         ⚠️ REQUIRES: Explicit user opt-in.
 *
 * @dev    Params (abi.encode):
 *         - address debtAsset:         Debt token (for the flashloan).
 *         - address failingAsset:      Falling collateral (Asset A).
 *         - address momentumAsset:     Asset with positive momentum (Asset B).
 *         - uint256 flashloanAmount:   Amount to borrow via flashloan.
 *         - uint256 collateralToSwap:  Amount of Asset A to withdraw and swap.
 *         - uint256 minMomentumOut:    Slippage protection for swap A → B.
 *         - uint256 interestRateMode:  1 = stable, 2 = variable.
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

        // Flashloan the debt asset to unlock the collateral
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
     * @notice Flashloan callback.
     * @dev    Executes the "momentum switch" atomically.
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

        // 1. Repay user debt with the flashloan (unlock collateral)
        IERC20(data.debtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.debtAsset, amount, data.interestRateMode, data.user);

        // 2. Withdraw the falling collateral (Asset A) using the aToken pattern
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

        // 4. Calculate totalOwed BEFORE depositing collateral
        uint256 totalOwed = amount + premium;

        // If momentum asset is the same as debt asset (e.g., USDC→USDC),
        // separate the amount needed to repay flashloan before depositing.
        uint256 toDeposit;
        if (data.momentumAsset == data.debtAsset) {
            // Case: using the same token (e.g., USDC) as "momentum" (flight to stables)
            // Need to retain totalOwed for the flashloan
            require(momentumReceived > totalOwed, "Insufficient swap for flashloan");
            toDeposit = momentumReceived - totalOwed;
        } else {
            // Normal case: Asset B is different (e.g., BTC), no conflict with FL
            toDeposit = momentumReceived;
        }

        // 5. Deposit Asset B as new collateral (on behalf of the user)
        if (toDeposit > 0) {
            IERC20(data.momentumAsset).approve(address(aavePool), toDeposit);
            aavePool.supply(data.momentumAsset, toDeposit, data.user, 0);
        }

        // 6. Repay flashloan + premium
        IERC20(asset).approve(address(aavePool), totalOwed);

        return true;
    }

    /// @dev Returns the aToken address for a given asset on Avalanche C-Chain.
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
