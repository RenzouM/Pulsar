// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/CollateralBoostStrategy.sol";
import "../contracts/mocks/MockSwapRouter.sol";
import "../contracts/mocks/MockChainlinkAggregator.sol";

// ─── Minimal interfaces ─────────────────────────────────────────────────
interface IWAVAX {
    function deposit() external payable;
    function approve(address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

interface IAavePool {
    function getUserAccountData(address user)
        external view
        returns (
            uint256 totalCollateralBase,
            uint256 totalDebtBase,
            uint256 availableBorrowsBase,
            uint256 currentLiquidationThreshold,
            uint256 ltv,
            uint256 healthFactor
        );
    function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external;
    function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf) external;
}

interface IAaveOracle {
    function getSourceOfAsset(address asset) external view returns (address);
}

interface IChainlinkAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

// ─── Test Contract ───────────────────────────────────────────────────────

/**
 * @title CollateralBoostTest
 * @notice Integration test for Strategy 1 — Collateral Boost (Mean Reversion).
 *
 *         This is the simplest defensive strategy and at the same time the most
 *         "democratic": works with user's OWN capital (no flashloan needed).
 *
 *         Test flow (fork of Avalanche mainnet):
 *           1. Create leveraged position: supply WAVAX, borrow USDC at 90%
 *           2. Simulate price drop: AVAX -20% (HF drops to dangerous zone)
 *           3. User already has extra USDC in their wallet (their "emergency reserve")
 *           4. Execute Collateral Boost via PulsarGuardian (AUTO mode)
 *           5. Verify that HF improves significantly
 *
 *         The strategy (no flashloan):
 *           - Takes USDC from user's wallet (own capital)
 *           - Swaps USDC → WAVAX at market price (via MockRouter)
 *           - Deposits bought WAVAX as additional collateral in Aave
 *           - HF rises because there is more collateral backing the same debt
 *
 *         Advantage vs flashloan strategies:
 *           - Simpler: doesn't generate temporary debt or flashloan fee (~0.05%)
 *           - Clear semantics: "buy the dip"
 *           - Useful when user believes the asset will recover
 *
 * @dev Requires: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract CollateralBoostTest -vvv
 */
contract CollateralBoostTest is Test {

    PulsarGuardian       guardian;
    CollateralBoostStrategy boostStrategy;
    MockSwapRouter       mockRouter;

    IAavePool  constant POOL   = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    address constant WAVAX = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC  = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;

    address user;
    address agent;
    address treasury;

    // ─── Setup ────────────────────────────────────────────────────────────

    function setUp() public {
        user     = makeAddr("user");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // MockRouter: USDC(6) → WAVAX(18), inverse rate to Shield
        // 1 USDC → 0.1 WAVAX (if AVAX ≈ $10), rate = 1000 / 10000 = 0.1
        // amountOut = amountIn * rate / 10000, with decimal adjustment:
        //   inputDecimals=6, outputDecimals=18 → router adjusts automatically
        // rate = 1000 → for each 1 USDC (1e6) → 0.1 WAVAX (1e17)
        mockRouter = new MockSwapRouter(1000, 6, 18);
        // Fund router with WAVAX so it can deliver collateral
        deal(WAVAX, address(mockRouter), 10_000 ether);

        // Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // Deploy Strategy 1
        boostStrategy = new CollateralBoostStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian), address(0)
        );

        // Permissions
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(boostStrategy), true);
        guardian.setAgentAuthorization(agent, true);
        
        // User activates guardian in AUTO mode
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    /// @dev Creates leveraged position: 100 WAVAX collateral, USDC at 90%.
    function _createLeveragedPosition() internal {
        vm.startPrank(user);

        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        uint256 borrowAmount = (availableBorrows * 90) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        vm.stopPrank();
    }

    /// @dev Drops AVAX price -20% by manipulating the Chainlink oracle.
    function _dropPrice20pct() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 dec = agg.decimals();

        int256 crashedPrice = (currentAnswer * 80) / 100;
        MockChainlinkAggregator mock = new MockChainlinkAggregator(crashedPrice, dec);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    // ─── Tests ────────────────────────────────────────────────────────────

    /**
     * @notice Main test: the Collateral Boost improves the HF by injecting its own USDC.
     *
     *         Before: HF ~1.08 after 20% drop
     *         After: HF > 1.15 with extra collateral
     *
     *         User has 500 USDC in their wallet.
     *         Injects 400 USDC → buys WAVAX → deposits in Aave.
     *         The 0.5% of 400 USDC = 2 USDC stays in treasury as Guardian fee.
     */
    function test_CollateralBoostAuto() public {
        _createLeveragedPosition();
        _dropPrice20pct();

        (, , , , , uint256 hfBefore) = POOL.getUserAccountData(user);
        assertLt(hfBefore, 1.15e18, "HF should be low after the drop");

        // User has "reserve" USDC in their wallet (besides what they borrowed)
        uint256 boostAmount = 400e6; // 400 USDC to inject as extra collateral
        deal(USDC, user, boostAmount + 10e6); // +10 USDC buffer for Guardian fee

        bytes memory params = abi.encode(
            USDC,       // stablecoin
            WAVAX,      // collateralAsset (what we buy with the stable)
            boostAmount,
            1e14        // minAmountOut: minimum WAVAX expected (with slippage)
        );

        // User approves:
        //   a) that strategy takes their USDC for the swap
        //   b) that guardian deducts the fee from their wallet
        vm.startPrank(user);
        IERC20Min(USDC).approve(address(boostStrategy), boostAmount);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        vm.stopPrank();

        // Agent triggers the strategy
        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(boostStrategy),
            user,
            USDC,
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, hfBefore, "HF must improve after the Collateral Boost");
        assertGt(hfAfter, 1e18,     "HF must be over 1.0 (live position)");
    }

    /**
     * @notice The Guardian fee is correctly collected from the user wallet.
     *         fee = 0.5% of boostAmount = 0.5% of 400 USDC = 2 USDC
     */
    function test_GuardianFeeCollected() public {
        _createLeveragedPosition();
        _dropPrice20pct();

        uint256 boostAmount = 400e6;
        deal(USDC, user, boostAmount + 10e6);

        bytes memory params = abi.encode(USDC, WAVAX, boostAmount, uint256(1e14));

        vm.startPrank(user);
        IERC20Min(USDC).approve(address(boostStrategy), boostAmount);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        vm.stopPrank();

        uint256 treasuryBefore = IERC20Min(USDC).balanceOf(treasury);

        vm.prank(agent);
        guardian.executeStrategyAuto(address(boostStrategy), user, USDC, params);

        uint256 treasuryAfter = IERC20Min(USDC).balanceOf(treasury);
        uint256 expectedFee = (boostAmount * 50) / 10_000; // 0.5%

        assertEq(treasuryAfter - treasuryBefore, expectedFee, "Incorrect treasury fee");
    }

    /**
     * @notice The contract does not retain assets after execution.
     *         All bought WAVAX goes to Aave as user's collateral.
     *         Strategy contract must end with 0 balance.
     */
    function test_StrategyLeavesNoResidue() public {
        _createLeveragedPosition();
        _dropPrice20pct();

        uint256 boostAmount = 400e6;
        deal(USDC, user, boostAmount + 10e6);

        bytes memory params = abi.encode(USDC, WAVAX, boostAmount, uint256(1e14));

        vm.startPrank(user);
        IERC20Min(USDC).approve(address(boostStrategy), boostAmount);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        vm.stopPrank();

        vm.prank(agent);
        guardian.executeStrategyAuto(address(boostStrategy), user, USDC, params);

        // Strategy contract should be clean (no funds trapped)
        assertEq(IERC20Min(USDC).balanceOf(address(boostStrategy)),  0, "USDC remained in the contract");
        assertEq(IERC20Min(WAVAX).balanceOf(address(boostStrategy)), 0, "WAVAX remained in the contract");
    }

    /**
     * @notice Metadata test: correct name and strategyId.
     */
    function test_StrategyMetadata() public view {
        assertEq(boostStrategy.strategyId(), 1);
        assertEq(
            keccak256(bytes(boostStrategy.name())),
            keccak256(bytes("Collateral Boost"))
        );
    }

    /**
     * @notice Security test: only the Guardian can call execute().
     */
    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(USDC, WAVAX, uint256(100e6), uint256(1e14));
        vm.prank(user);
        vm.expectRevert(CollateralBoostStrategy.OnlyGuardian.selector);
        boostStrategy.execute(user, params);
    }

    /**
     * @notice Security test: non-whitelisted strategy is rejected by the Guardian.
     */
    function test_RevertIfStrategyNotWhitelisted() public {
        vm.prank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);

        CollateralBoostStrategy unlisted = new CollateralBoostStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian), address(0)
        );

        bytes memory params = abi.encode(USDC, WAVAX, uint256(100e6), uint256(1e14));
        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.StrategyNotWhitelisted.selector);
        guardian.executeStrategyAuto(address(unlisted), user, USDC, params);
    }

    /**
     * @notice Security test: a non-agent cannot execute in auto mode.
     */
    function test_RevertIfNotAgent() public {
        _createLeveragedPosition();
        deal(USDC, user, 500e6);

        bytes memory params = abi.encode(USDC, WAVAX, uint256(400e6), uint256(1e14));
        vm.prank(user); // user, not agent
        vm.expectRevert(PulsarGuardian.NotAuthorizedAgent.selector);
        guardian.executeStrategyAuto(address(boostStrategy), user, USDC, params);
    }

    /**
     * @notice Security test: reverts if the user is already in isolation mode and
     *         the strategy tries to add more collateral that Aave would block.
     */
    function test_RevertWhenUserInIsolationMode() public {
        _createLeveragedPosition();
        deal(USDC, user, 500e6);
        
        // MockDataProvider
        address mockDP = makeAddr("dataProvider");
        vm.mockCall(
            mockDP,
            abi.encodeWithSignature("getDebtCeiling(address)", WAVAX),
            abi.encode(uint256(1000 * 1e2)) // >0 (is asset in isolation mode)
        );
        vm.mockCall(
            mockDP,
            abi.encodeWithSignature("getUserReserveData(address,address)", WAVAX, user),
            abi.encode(100 ether, 0, 0, 0, 0, 0, 0, 0, true) // balance >0 and used as collateral
        );

        CollateralBoostStrategy isolatedStrategy = new CollateralBoostStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian),
            mockDP
        );

        guardian.setStrategyWhitelist(address(isolatedStrategy), true);

        bytes memory params = abi.encode(USDC, WAVAX, uint256(400e6), uint256(1e14));
        
        vm.startPrank(user);
        IERC20Min(USDC).approve(address(isolatedStrategy), 400e6);
        vm.stopPrank();

        vm.prank(agent);
        vm.expectRevert(CollateralBoostStrategy.UserInIsolationMode.selector);
        guardian.executeStrategyAuto(address(isolatedStrategy), user, USDC, params);
    }
}
