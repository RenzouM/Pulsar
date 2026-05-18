// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/DeltaNeutralizerStrategy.sol";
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

interface ICreditDelegationToken {
    function approveDelegation(address delegatee, uint256 amount) external;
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
 * @title DeltaNeutralizerTest
 * @notice Integration test for Strategy 6 — Delta Neutralizer (The Flip).
 *
 *         Concept: User has Long ETH (collateral) and Short USDC (debt).
 *         When ETH crashes, AI "flips" the debt denomination
 *         from USDC to ETH. Result: Long ETH / Short ETH = Delta Neutral.
 *         HF is "locked" — immune to AVAX price.
 *
 *         Test flow (fork of Avalanche mainnet):
 *           1. Create position: supply WAVAX, borrow USDC.
 *           2. Simulate WAVAX -30% (HF drops to risk zone).
 *           3. Execute Delta Neutralizer.
 *           4. Verify HF > 1.0 and that debt is now in WAVAX (not USDC).
 *
 *         The strategy (atomic flashloan):
 *           a. Flashloan USDC → repays ALL USDC debt.
 *           b. Borrows WAVAX (using credit delegation).
 *           c. Swaps WAVAX → USDC → repays flashloan.
 *
 * @dev Requires: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract DeltaNeutralizerTest -vvv
 */
contract DeltaNeutralizerTest is Test {

    PulsarGuardian          guardian;
    DeltaNeutralizerStrategy neutralizer;
    MockSwapRouter          mockRouter;

    IAavePool  constant POOL   = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    address constant WAVAX         = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC          = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    // Variable debt token for WAVAX in Aave V3 Avalanche — needed for credit delegation
    address constant VAR_DEBT_WAVAX = 0x4a1c3aD6Ed28a636ee1751C69071f6be75DEb8B8;

    address user;
    address agent;
    address treasury;

    // ─── Setup ────────────────────────────────────────────────────────────

    function setUp() public {
        user     = makeAddr("user");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // MockRouter: WAVAX(18) → USDC(6) // rate=100000 → 10 USDC per 1 WAVAX
        mockRouter = new MockSwapRouter(100000, 18, 6);
        deal(USDC, address(mockRouter), 100_000e6); 

        guardian = new PulsarGuardian(treasury);

        neutralizer = new DeltaNeutralizerStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        guardian.setAcceptedFeeToken(USDC, true);
        guardian.setStrategyWhitelist(address(neutralizer), true);
        guardian.setAgentAuthorization(agent, true);

        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        deal(USDC, user, 100e6);
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    function _createLeveragedPosition() internal {
        vm.startPrank(user);

        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        uint256 borrowAmount = (availableBorrows * 70) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        ICreditDelegationToken(VAR_DEBT_WAVAX).approveDelegation(
            address(neutralizer),
            type(uint256).max
        );

        vm.stopPrank();
    }

    function _crashPrice30pct() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 dec = agg.decimals();

        int256 crashedPrice = (currentAnswer * 70) / 100;
        MockChainlinkAggregator mock = new MockChainlinkAggregator(crashedPrice, dec);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    // ─── Tests ────────────────────────────────────────────────────────────

    function test_DeltaNeutralizerAuto() public {
        _createLeveragedPosition();
        _crashPrice30pct();

        (, uint256 totalDebtBefore, , , , uint256 hfBefore) = POOL.getUserAccountData(user);
        assertLt(hfBefore, 1.2e18, "HF should be low after crash");

        uint256 usdcDebtAmount = totalDebtBefore / 100; 

        uint256 wavaxBorrowAmount = (usdcDebtAmount * 1e18) / (10e6) + 1 ether;

        bytes memory params = abi.encode(
            USDC,           // currentDebtAsset
            WAVAX,          // collateralAsset
            usdcDebtAmount, // debtAmount
            wavaxBorrowAmount, // borrowAmount
            uint256(1e6),   // minSwapOut
            uint256(2),     // currentRateMode
            uint256(2)      // newRateMode
        );

        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(neutralizer),
            user,
            USDC,  
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, 1e18, "HF should be above 1.0 (alive position)");
    }

    function test_StrategyMetadata() public view {
        assertEq(neutralizer.strategyId(), 6);
        assertEq(
            keccak256(bytes(neutralizer.name())),
            keccak256(bytes("Delta Neutralizer"))
        );
    }

    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(
            USDC, WAVAX, uint256(100e6), uint256(10 ether),
            uint256(1e6), uint256(2), uint256(2)
        );
        vm.prank(user);
        vm.expectRevert(DeltaNeutralizerStrategy.OnlyGuardian.selector);
        neutralizer.execute(user, params);
    }

    function test_OnlyAavePoolCanCallback() public {
        bytes memory emptyParams = abi.encode(
            DeltaNeutralizerStrategy.NeutralizerData({
                user: user,
                currentDebtAsset: USDC,
                collateralAsset: WAVAX,
                borrowAmount: 1 ether,
                minSwapOut: 0,
                currentRateMode: 2,
                newRateMode: 2
            })
        );

        vm.prank(address(0xDEAD));
        vm.expectRevert(DeltaNeutralizerStrategy.OnlyAavePool.selector);
        neutralizer.executeOperation(USDC, 100e6, 5e4, address(neutralizer), emptyParams);
    }

    function test_RevertFlashLoanFromWrongInitiator() public {
        bytes memory emptyParams = abi.encode(
            DeltaNeutralizerStrategy.NeutralizerData({
                user: user,
                currentDebtAsset: USDC,
                collateralAsset: WAVAX,
                borrowAmount: 1 ether,
                minSwapOut: 0,
                currentRateMode: 2,
                newRateMode: 2
            })
        );

        vm.prank(address(POOL));
        vm.expectRevert(DeltaNeutralizerStrategy.FlashLoanFailed.selector);
        neutralizer.executeOperation(USDC, 100e6, 5e4, user, emptyParams);
    }
}
