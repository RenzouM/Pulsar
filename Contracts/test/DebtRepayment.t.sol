// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/DebtRepaymentStrategy.sol";
import "../contracts/mocks/MockSwapRouter.sol";
import "../contracts/mocks/MockChainlinkAggregator.sol";

// ─── Minimal interfaces ──────────────────────────────────────────────────────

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

// ─── Test Contract ───────────────────────────────────────────────────────────

/**
 * @title DebtRepaymentTest
 * @notice Integration test for Strategy 4 — Debt Repayment (Profit Taker).
 *
 *         This is the "proactive" strategy: instead of waiting for HF to drop,
 *         the AI detects that a secondary collateral went up in price and takes
 *         profits to reduce debt. Improves HF before it becomes urgent.
 *
 *         Test flow (fork of Avalanche mainnet):
 *           1. Create leveraged position: supply WAVAX, borrow USDC at 80%.
 *           2. Simulate price rise: WAVAX +50%.
 *           3. The AI detects the opportunity: "withdraw WAVAX, swap to USDC, repay".
 *           4. Verify that HF improves (less debt, same residual collateral).
 *
 *         The strategy (no flashloan, uses own capital):
 *           - Withdraws a portion of appreciated WAVAX collateral.
 *           - Swaps it to USDC (the debt asset).
 *           - Repays part of the user's debt.
 *           - HF rises because debt decreases without touching remaining collateral.
 *
 * @dev Requires: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract DebtRepaymentTest -vvv
 */
contract DebtRepaymentTest is Test {

    PulsarGuardian       guardian;
    DebtRepaymentStrategy repayStrategy;
    MockSwapRouter       mockRouter;

    IAavePool  constant POOL   = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    address constant WAVAX  = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC   = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    address constant AWAVAX = 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97; // aToken WAVAX

    address user;
    address agent;
    address treasury;

    // ─── Setup ────────────────────────────────────────────────────────────

    function setUp() public {
        user     = makeAddr("user");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // MockRouter: WAVAX(18) → USDC(6)
        // AVAX price after rise: ~$15 → rate = 150000 (15 USDC per 1 WAVAX)
        // amountOut = amountIn * rate / 10000 * 10^(6-18) → adjusts decimals automatically
        mockRouter = new MockSwapRouter(150000, 18, 6);
        deal(USDC, address(mockRouter), 100_000e6); // fund router with USDC

        // Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // Deploy Strategy 4: Debt Repayment
        repayStrategy = new DebtRepaymentStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        // Guardian permissions
        guardian.setAcceptedFeeToken(USDC, true);
        guardian.setStrategyWhitelist(address(repayStrategy), true);
        guardian.setAgentAuthorization(agent, true);

        // User activates guardian in AUTO mode
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        // Pre-approves the Guardian to collect the fee in USDC
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        // Fund user with USDC to pay the fee
        deal(USDC, user, 50e6);
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    /**
     * @dev Creates leveraged position: supply 100 WAVAX, borrow USDC at 80% capacity.
     *      At 80% the initial HF is ~1.37 (target: "safe but not loose").
     */
    function _createLeveragedPosition() internal {
        vm.startPrank(user);

        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        // availableBorrows in 8 decimals (USD). USDC has 6 decimals → /100
        uint256 borrowAmount = (availableBorrows * 80) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        // Approves the strategy to withdraw WAVAX aTokens (profit taking)
        IERC20Min(AWAVAX).approve(address(repayStrategy), type(uint256).max);

        vm.stopPrank();
    }

    /**
     * @dev Simulates AVAX appreciation +50% by manipulating the Chainlink oracle.
     *      After this, user HF rises (more collateral in USD → more
     *      "available to withdraw" without HF dropping).
     */
    function _appreciateWavax50pct() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 dec = agg.decimals();

        // +50%
        int256 newPrice = (currentAnswer * 150) / 100;
        MockChainlinkAggregator mock = new MockChainlinkAggregator(newPrice, dec);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    // ─── Tests ────────────────────────────────────────────────────────────

    /**
     * @notice Main test: the strategy withdraws appreciated WAVAX, swaps it to USDC
     *         and repays debt, improving the HF.
     *
     *         Antes: HF estable (~1.37 sin movimiento de precios)
     *         After: HF is better because debt decreased
     */
    function test_DebtRepaymentAuto() public {
        _createLeveragedPosition();
        _appreciateWavax50pct();

        (, , , , , uint256 hfBefore) = POOL.getUserAccountData(user);

        // Parameters: withdraw 10 WAVAX collateral → swap to USDC → repay debt
        bytes memory params = abi.encode(
            WAVAX,   // profitAsset — the appreciated collateral
            AWAVAX,  // profitAToken
            USDC,    // debtAsset   — debt asset (what we want to repay)
            10 ether,// amountToTake — how much WAVAX to withdraw (profit taking)
            1e6,     // minDebtReceived — slippage protection (minimum 1 USDC)
            uint256(2) // interestRateMode — variable
        );

        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(repayStrategy),
            user,
            USDC,  // token for Guardian fee
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, hfBefore, "HF should improve after Debt Repayment");
        assertGt(hfAfter, 1e18,     "HF must be over 1.0 (live position)");
    }

    /**
     * @notice The Guardian fee is correctly collected: 0.5% of debtTokenReceived.
     *         After swapping 10 WAVAX at ~$15 rate = 150 USDC processed.
     *         Fee = 0.5% of 150 USDC = 0.75 USDC.
     */
    function test_GuardianFeeCollected() public {
        _createLeveragedPosition();
        _appreciateWavax50pct();

        bytes memory params = abi.encode(WAVAX, AWAVAX, USDC, 10 ether, uint256(1e6), uint256(2));

        uint256 treasuryBefore = IERC20Min(USDC).balanceOf(treasury);

        vm.prank(agent);
        guardian.executeStrategyAuto(address(repayStrategy), user, USDC, params);

        uint256 treasuryAfter = IERC20Min(USDC).balanceOf(treasury);

        // The fee is 0.5% of debtTokenReceived — must be greater than 0
        assertGt(treasuryAfter, treasuryBefore, "The treasury must receive the fee");
    }

    /**
     * @notice The strategy contract retains no funds after execution.
     *         Everything that enters (WAVAX) exits as USDC toward repayment.
     *         Contract must end with 0 balance.
     */
    function test_StrategyLeavesNoResidue() public {
        _createLeveragedPosition();
        _appreciateWavax50pct();

        bytes memory params = abi.encode(WAVAX, AWAVAX, USDC, 10 ether, uint256(1e6), uint256(2));

        vm.prank(agent);
        guardian.executeStrategyAuto(address(repayStrategy), user, USDC, params);

        // Strategy contract should be clean
        assertEq(IERC20Min(WAVAX).balanceOf(address(repayStrategy)), 0, "WAVAX remained in the contract");
        assertEq(IERC20Min(USDC).balanceOf(address(repayStrategy)),  0, "USDC remained in the contract");
    }

    /**
     * @notice Metadata test: contract exposes correct name and strategyId.
     */
    function test_StrategyMetadata() public view {
        assertEq(repayStrategy.strategyId(), 4);
        assertEq(
            keccak256(bytes(repayStrategy.name())),
            keccak256(bytes("Debt Repayment"))
        );
    }

    /**
     * @notice Security test: only the Guardian can call execute().
     *         Any other address must receive OnlyGuardian.
     */
    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(WAVAX, AWAVAX, USDC, uint256(10 ether), uint256(1e6), uint256(2));
        vm.prank(user);
        vm.expectRevert(DebtRepaymentStrategy.OnlyGuardian.selector);
        repayStrategy.execute(user, params);
    }

    /**
     * @notice Security test: una non-whitelisted strategy is rejected by the Guardian.
     */
    function test_RevertIfStrategyNotWhitelisted() public {
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        vm.stopPrank();

        DebtRepaymentStrategy unlisted = new DebtRepaymentStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        bytes memory params = abi.encode(WAVAX, AWAVAX, USDC, uint256(10 ether), uint256(1e6), uint256(2));
        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.StrategyNotWhitelisted.selector);
        guardian.executeStrategyAuto(address(unlisted), user, USDC, params);
    }
}
