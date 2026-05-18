// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces required for this strategy.
/**
 * @dev Minimal AaveProtocolDataProvider interface for Isolation Mode checking.
 *      getDebtCeiling returns 0 if the asset is NOT an isolation mode asset.
 *      If > 0, the asset is under isolation rules and users with it as
 *      collateral cannot add other collaterals (exactly what S1 tries to do).
 */
/**
 * @title CollateralBoostStrategy
 * @notice Strategy 1 — "Mean Reversion" / "Collateral Boost"
 *         Type: STATIC
 *
 *         Logic:
 *         1. Takes stablecoins from the user's wallet.
 *         2. Swaps them to the most-declined collateral asset (e.g., USDC → ETH).
 *         3. Deposits the bought asset as collateral in Aave.
 *
 *         Result: HF rises significantly because there is more collateral.
 *
 * @dev    Params (abi.encode):
 *         - address stablecoin:       Stable token to use (USDC, USDT).
 *         - address collateralAsset:  Collateral asset to buy (WETH, WAVAX).
 *         - uint256 amount:            Amount of stablecoins to use.
 *         - uint256 minAmountOut:      Slippage protection — minimum acceptable for swap.
 */
contract CollateralBoostStrategy is IPulsarStrategy {
    using SafeERC20 for IERC20;

    /// @notice Aave Pool Address.
    IPool public immutable aavePool;

    /// @notice Swap router address (DEX).
    ISwapRouter public immutable swapRouter;

    /// @notice PulsarGuardian address (only one authorized to call execute).
    address public immutable guardian;

    /// @notice Aave PoolDataProvider for Isolation Mode check.
    ///         If it is address(0), validation is skipped (useful in forkless tests).
    address public immutable dataProvider;

    error OnlyGuardian();
    error InsufficientBalance();
    /// @notice Reverts when the user is in Isolation Mode and the strategy
    ///         would attempt to add non-isolated collateral (operation blocked by Aave).
    error UserInIsolationMode();

    modifier onlyGuardian() {
        if (msg.sender != guardian) revert OnlyGuardian();
        _;
    }

    constructor(address _aavePool, address _swapRouter, address _guardian, address _dataProvider) {
        aavePool = IPool(_aavePool);
        swapRouter = ISwapRouter(_swapRouter);
        guardian = _guardian;
        dataProvider = _dataProvider;
    }

    /**
     * @dev Checks if the user is in Isolation Mode for the given collateralAsset.
     *      An Isolation Mode asset has debtCeiling > 0.
     *      If the user already has that asset enabled as collateral, they are in IM.
     *      In that state, Aave V3 blocks adding other collateral → this strategy would fail.
     *      By validating here, the revert is clean with a descriptive message and without spending gas on supply.
     */
    function _checkNotInIsolationMode(address collateralAsset, address user) private view {
        if (dataProvider == address(0)) return; // validation disabled

        // If the asset debtCeiling is 0, it is not an isolation mode asset → OK
        uint256 debtCeiling = IPoolDataProvider(dataProvider).getDebtCeiling(collateralAsset);
        if (debtCeiling == 0) return;

        // The asset is in isolation mode. Verify if the user has it as active collateral.
        (uint256 currentATokenBalance, , , , , , , , bool usageAsCollateralEnabled) =
            IPoolDataProvider(dataProvider).getUserReserveData(collateralAsset, user);

        // If the user has aTokens of this asset and uses them as collateral → is in IM
        if (currentATokenBalance > 0 && usageAsCollateralEnabled) {
            revert UserInIsolationMode();
        }
    }

    /// @inheritdoc IPulsarStrategy
    function execute(
        address user,
        bytes calldata params
    ) external onlyGuardian returns (uint256 amountProcessed) {
        // Decode parameters
        (
            address stablecoin,
            address collateralAsset,
            uint256 amount,
            uint256 minAmountOut
        ) = abi.decode(params, (address, address, uint256, uint256));

        // PRE-FLIGHT: Verify that the user is NOT in Isolation Mode.
        // In IM, Aave blocks adding additional collateral → the supply would fail anyway.
        // This check gives a descriptive error and avoids spending gas on earlier steps.
        _checkNotInIsolationMode(collateralAsset, user);

        // 1. Transfer stablecoins from user to this contract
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
            block.timestamp + 300 // 5 minute deadline
        );

        uint256 collateralReceived = amounts[amounts.length - 1];

        // 3. Deposit bought collateral in Aave (on behalf of the user)
        IERC20(collateralAsset).approve(address(aavePool), collateralReceived);
        aavePool.supply(collateralAsset, collateralReceived, user, 0);

        // 4. Approve fee so Guardian can charge it
        // Fee is calculated on the amount of stablecoins processed
        IERC20(stablecoin).approve(guardian, amount);

        return amount; // amountProcessed = stablecoins used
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
