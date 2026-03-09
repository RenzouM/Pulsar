// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/mocks/MockChainlinkAggregator.sol";

/**
 * @title PulsarForkTest
 * @notice Tests de integración contra un fork de Avalanche C-Chain mainnet.
 *         Verifican el flujo completo de Pulsar:
 *         - Crear posición apalancada en Aave V3
 *         - Simular crash de precio manipulando el oracle de Chainlink
 *         - Ejecutar rescate (repago de deuda)
 *         - Validar que el Health Factor se restaura
 *
 * @dev Requiere fork de Avalanche: forge test --fork-url https://api.avax.network/ext/bc/C/rpc -vvv
 *      Nada de esto toca la red real. Anvil/forge crean una copia local aislada.
 */

// ─── Interfaces mínimas de Aave V3 ──────────────────────────────────

interface IAavePool {
    function getUserAccountData(address user)
        external
        view
        returns (
            uint256 totalCollateralBase,
            uint256 totalDebtBase,
            uint256 availableBorrowsBase,
            uint256 currentLiquidationThreshold,
            uint256 ltv,
            uint256 healthFactor
        );

    function supply(
        address asset,
        uint256 amount,
        address onBehalfOf,
        uint16 referralCode
    ) external;

    function borrow(
        address asset,
        uint256 amount,
        uint256 interestRateMode,
        uint16 referralCode,
        address onBehalfOf
    ) external;

    function repay(
        address asset,
        uint256 amount,
        uint256 interestRateMode,
        address onBehalfOf
    ) external returns (uint256);
}

interface IAaveOracle {
    function getAssetPrice(address asset) external view returns (uint256);
    function getSourceOfAsset(address asset) external view returns (address);
}

interface IChainlinkAggregator {
    function latestRoundData()
        external
        view
        returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

interface IWAVAX {
    function deposit() external payable;
    function approve(address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

// ─── Test contract ───────────────────────────────────────────────────

contract PulsarForkTest is Test {
    // Avalanche C-Chain addresses
    IAavePool constant POOL =
        IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE =
        IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    IWAVAX constant WAVAX =
        IWAVAX(0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7);
    IERC20Min constant USDC =
        IERC20Min(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E);

    // _assetsSources mapping slot in AaveOracle on Avalanche
    uint256 constant ORACLE_SOURCES_SLOT = 0;

    address user;

    // ═══════════════════════════════════════════════════════════════════
    //                           SETUP
    // ═══════════════════════════════════════════════════════════════════

    function setUp() public {
        // Create a fresh test user with AVAX
        user = makeAddr("pulsarDemoUser");
        vm.deal(user, 200 ether); // 200 AVAX
    }

    // ═══════════════════════════════════════════════════════════════════
    //                      HELPER FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════

    /// @notice Creates a leveraged position: supply WAVAX, borrow USDC
    function _createPosition(uint256 avaxAmount, uint256 borrowPercent)
        internal
        returns (uint256 borrowedAmount)
    {
        vm.startPrank(user);

        // Wrap AVAX → WAVAX
        WAVAX.deposit{value: avaxAmount}();
        WAVAX.approve(address(POOL), avaxAmount);

        // Supply WAVAX as collateral
        POOL.supply(address(WAVAX), avaxAmount, user, 0);

        // Calculate how much USDC to borrow
        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        // availableBorrows is in 8-decimal USD, USDC is 6-decimal
        borrowedAmount = (availableBorrows * borrowPercent) / (100 * 100); // /100 for percent, /100 for 8→6 decimals

        // Borrow USDC (variable rate = 2)
        POOL.borrow(address(USDC), borrowedAmount, 2, 0, user);

        vm.stopPrank();
    }

    /// @notice Crashes AVAX price by deploying a mock Chainlink feed
    function _crashPrice(uint256 dropPercent)
        internal
        returns (MockChainlinkAggregator mock)
    {
        // Read current price from Chainlink
        address source = ORACLE.getSourceOfAsset(address(WAVAX));
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 decimals = agg.decimals();

        // Calculate crashed price
        int256 crashedPrice =
            (currentAnswer * int256(100 - dropPercent)) / 100;

        // Deploy mock aggregator
        mock = new MockChainlinkAggregator(crashedPrice, decimals);

        // Override the Oracle's source mapping (slot 0) for WAVAX
        bytes32 slot = keccak256(
            abi.encode(address(WAVAX), ORACLE_SOURCES_SLOT)
        );
        vm.store(
            address(ORACLE),
            slot,
            bytes32(uint256(uint160(address(mock))))
        );
    }

    /// @notice Helper to get health factor as a readable number (18 decimals)
    function _getHF(address account) internal view returns (uint256) {
        (, , , , , uint256 hf) = POOL.getUserAccountData(account);
        return hf;
    }

    // ═══════════════════════════════════════════════════════════════════
    //                          TESTS
    // ═══════════════════════════════════════════════════════════════════

    /// @notice Test: Position can be created successfully on forked Aave
    function test_CreatePosition() public {
        uint256 borrowed = _createPosition(100 ether, 90);

        assertGt(borrowed, 0, "Should have borrowed USDC");

        uint256 hf = _getHF(user);
        assertGt(hf, 1e18, "HF should be above 1.0");
        assertLt(hf, 2e18, "HF should be below 2.0 (leveraged)");

        // User should have USDC in wallet
        uint256 usdcBal = USDC.balanceOf(user);
        assertGt(usdcBal, 0, "User should hold borrowed USDC");
    }

    /// @notice Test: Price crash reduces Health Factor correctly
    function test_PriceCrashReducesHF() public {
        _createPosition(100 ether, 90);

        uint256 hfBefore = _getHF(user);

        // 30% crash
        _crashPrice(30);

        uint256 hfAfter = _getHF(user);

        assertLt(hfAfter, hfBefore, "HF should decrease after crash");
        assertLt(
            hfAfter,
            1e18,
            "HF should be below 1.0 (liquidatable) after 30% crash on 90% LTV"
        );
    }

    /// @notice Test: Debt repayment restores Health Factor
    function test_DebtRepaymentRestoresHF() public {
        _createPosition(100 ether, 90);

        // Crash the price
        _crashPrice(30);

        uint256 hfAfterCrash = _getHF(user);
        assertLt(hfAfterCrash, 1e18, "HF should be < 1.0 after crash");

        // === PULSAR RESCUE: repay 50% of debt ===
        vm.startPrank(user);
        uint256 usdcBal = USDC.balanceOf(user);
        uint256 repayAmount = usdcBal / 2;

        USDC.approve(address(POOL), repayAmount);
        POOL.repay(address(USDC), repayAmount, 2, user);
        vm.stopPrank();

        uint256 hfAfterRescue = _getHF(user);

        assertGt(
            hfAfterRescue,
            hfAfterCrash,
            "HF should increase after repayment"
        );
        assertGt(
            hfAfterRescue,
            1e18,
            "HF should be above 1.0 after rescue"
        );
    }

    /// @notice Test: Full Pulsar flow end-to-end
    function test_FullPulsarFlow() public {
        // 1. Create leveraged position (95% of max borrow → HF ≈ 1.13)
        uint256 borrowed = _createPosition(100 ether, 95);
        uint256 hfInitial = _getHF(user);

        emit log_named_decimal_uint("HF after position", hfInitial, 18);
        assertGt(hfInitial, 1e18, "Initial HF > 1.0");
        assertLt(hfInitial, 1.2e18, "Initial HF < 1.2 (tight leverage)");

        // 2. Crash AVAX price 30%
        _crashPrice(30);
        uint256 hfCrash = _getHF(user);

        emit log_named_decimal_uint("HF after crash", hfCrash, 18);
        assertLt(hfCrash, 1e18, "Crashed HF < 1.0 (liquidatable)");

        // 3. Pulsar rescues: repay 60% of USDC debt
        vm.startPrank(user);
        uint256 repayAmount = (USDC.balanceOf(user) * 60) / 100;
        USDC.approve(address(POOL), repayAmount);
        POOL.repay(address(USDC), repayAmount, 2, user);
        vm.stopPrank();

        uint256 hfRescued = _getHF(user);

        emit log_named_decimal_uint("HF after rescue", hfRescued, 18);
        assertGt(hfRescued, 1e18, "Rescued HF > 1.0");
        assertGt(hfRescued, hfCrash, "Rescued HF > Crashed HF");

        // 4. Verify no liquidation happened (collateral still there)
        (uint256 collateral, , , , , ) = POOL.getUserAccountData(user);
        assertGt(collateral, 0, "Collateral should still exist");
    }

    /// @notice Test: Small crash does NOT trigger liquidation (control case)
    function test_SmallCrashStaysSafe() public {
        _createPosition(100 ether, 60); // conservative leverage

        uint256 hfBefore = _getHF(user);
        assertGt(hfBefore, 1.5e18, "Should start with healthy HF");

        // 10% crash — should not be liquidatable
        _crashPrice(10);
        uint256 hfAfter = _getHF(user);

        assertGt(hfAfter, 1e18, "Should still be safe after small crash");
        assertLt(hfAfter, hfBefore, "HF should still decrease");
    }

    /// @notice Test: Multiple oracle price steps
    function test_GradualPriceDrop() public {
        _createPosition(100 ether, 85);

        uint256 hf1 = _getHF(user);

        // First drop: 10%
        _crashPrice(10);
        uint256 hf2 = _getHF(user);
        assertLt(hf2, hf1, "HF decreases with 10% drop");
        assertGt(hf2, 1e18, "Still safe at 10%");

        // To apply a second drop, we need to modify the mock
        // The mock is already deployed, so we use setAnswer
        address source = ORACLE.getSourceOfAsset(address(WAVAX));
        MockChainlinkAggregator mock = MockChainlinkAggregator(source);
        (, int256 currentPrice, , , ) = mock.latestRoundData();

        // Drop another 15% from current (already crashed) price
        int256 newPrice = (currentPrice * 85) / 100;
        mock.setAnswer(newPrice);

        uint256 hf3 = _getHF(user);
        assertLt(hf3, hf2, "HF decreases further");
    }

    /// @notice Test: Oracle mock returns correct values
    function test_MockAggregator() public {
        int256 price = 900000000; // $9.00 with 8 decimals
        uint8 dec = 8;

        MockChainlinkAggregator mock = new MockChainlinkAggregator(price, dec);

        (uint80 roundId, int256 answer, , , ) = mock.latestRoundData();
        assertEq(answer, price, "Price should match");
        assertEq(roundId, 1, "Round ID should be 1");
        assertEq(mock.decimals(), dec, "Decimals should match");

        // Update price
        mock.setAnswer(800000000);
        (, int256 newAnswer, , , ) = mock.latestRoundData();
        assertEq(newAnswer, 800000000, "Updated price should match");
    }
}
