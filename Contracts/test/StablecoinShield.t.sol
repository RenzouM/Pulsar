// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/StablecoinShieldStrategy.sol";
import "../contracts/mocks/MockSwapRouter.sol";
import "../contracts/mocks/MockChainlinkAggregator.sol";

// Interfaces mínimas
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
    function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external;
    function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf) external;
    function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) external returns (uint256);
    function setUserUseReserveAsCollateral(address asset, bool useAsCollateral) external;
}

interface IAaveOracle {
    function getAssetPrice(address asset) external view returns (uint256);
    function getSourceOfAsset(address asset) external view returns (address);
}

interface IChainlinkAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

contract StablecoinShieldTest is Test {
    PulsarGuardian guardian;
    StablecoinShieldStrategy shieldStrategy;
    MockSwapRouter mockRouter;

    IAavePool constant POOL = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);
    
    address constant WAVAX = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    address constant AWAVAX = 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97;
    address constant AUSDC = 0x625E7708f30cA75bfd92586e17077590C60eb4cD;
    
    address user;
    address agent;
    address treasury;

    function setUp() public {
        user = makeAddr("user");
        agent = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // 1. Deploy Mock Router
        // WAVAX (18) to USDC (6). Rate 10000 = 1:1. 
        // 1 WAVAX ≈ $10 => 1e18 WAVAX = 10 * 1e6 USDC
        // Rate format: amountOut = (amountIn * rate) / 10000 => rate = 100000 -> 1 WAVAX = 10 USDC
        mockRouter = new MockSwapRouter(100000, 18, 6);

        // Fund mock router with plenty of USDC to pay out swaps
        deal(USDC, address(mockRouter), 100_000e6);

        // 2. Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // 3. Deploy Strategy
        shieldStrategy = new StablecoinShieldStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        // 4. Setup Guardian
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(shieldStrategy), true);
        guardian.setAgentAuthorization(agent, true);
        
        // Setup user
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        // User needs to approve Guardian to take fee (Stablecoin)
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        
        // Give user some USDC to pay fee
        deal(USDC, user, 100e6);
        vm.stopPrank();
    }

    function _createLeveragedPosition() internal {
        vm.startPrank(user);
        
        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        
        // availableBorrows in 8-decimal USD. USDC is 6-decimal
        // Borrow 90% of max capacity
        uint256 borrowAmount = (availableBorrows * 90) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        vm.stopPrank();
    }

    function _crashPrice() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 decimals = agg.decimals();

        // 30% crash
        int256 crashedPrice = (currentAnswer * 70) / 100;

        MockChainlinkAggregator mock = new MockChainlinkAggregator(crashedPrice, decimals);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    function test_StablecoinShieldAuto() public {
        _createLeveragedPosition();
        
        // HF drops
        _crashPrice();
        
        (, , , , , uint256 hfBeforeRescue) = POOL.getUserAccountData(user);
        assertLt(hfBeforeRescue, 1.1e18, "HF should be low");

        // Execute Strategy via Guardian as Agent
        uint256 volatileAmount = 99 ether; // shield 99 WAVAX
        
        // Let's adjust mock router to 10 : 1 to provide enough output to overcome the drop
        mockRouter.setRate(100000); // 1 WAVAX = 10 USDC
        
        // 99 WAVAX -> 990 USDC. 
        // Flashloan amount: 1000 USDC (enough to completely replace the collateral temporarily)
        uint256 flashloanAmount = 1000e6;
        uint256 minStableOut = 900e6; // expect ~990 USDC

        bytes memory params = abi.encode(
            WAVAX,
            USDC,
            volatileAmount,
            flashloanAmount,
            minStableOut
        );

        // User must approve the strategy to withdraw their aTokens
        vm.startPrank(user);
        IERC20Min(AWAVAX).approve(address(shieldStrategy), type(uint256).max);
        IERC20Min(AUSDC).approve(address(shieldStrategy), type(uint256).max);
        vm.stopPrank();

        // Execute
        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(shieldStrategy),
            user,
            USDC, // fee token
            params
        );

        (, , , , , uint256 hfAfterRescue) = POOL.getUserAccountData(user);
        
        assertGt(hfAfterRescue, hfBeforeRescue, "HF should improve after shield");
        assertGt(hfAfterRescue, 1e18, "HF should be safe");
    }

    function test_StrategyMetadata() public view {
        assertEq(shieldStrategy.strategyId(), 3);
        assertEq(
            keccak256(bytes(shieldStrategy.name())),
            keccak256(bytes("Stablecoin Shield"))
        );
    }

    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(
            WAVAX, USDC, uint256(10 ether), uint256(100e6), uint256(90e6)
        );
        vm.prank(user);
        vm.expectRevert(StablecoinShieldStrategy.OnlyGuardian.selector);
        shieldStrategy.execute(user, params);
    }

    function test_OnlyAavePoolCanCallback() public {
        bytes memory emptyParams = abi.encode(
            StablecoinShieldStrategy.ShieldData({
                user: user,
                volatileAsset: WAVAX,
                stablecoin: USDC,
                volatileAmount: 1 ether,
                minStableOut: 0
            })
        );
        vm.prank(address(0xBEEF));
        vm.expectRevert(StablecoinShieldStrategy.OnlyAavePool.selector);
        shieldStrategy.executeOperation(USDC, 100e6, 5e4, address(shieldStrategy), emptyParams);
    }

    /**
     * @notice Test de cobertura para el helper interno `_getAToken`
     */
    function test_GetATokenCoverage() public {
        StablecoinShieldHarness harness = new StablecoinShieldHarness(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        assertEq(harness.exposed_getAToken(0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7), 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97);
        assertEq(harness.exposed_getAToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E), 0x625E7708f30cA75bfd92586e17077590C60eb4cD);
        assertEq(harness.exposed_getAToken(address(0x123)), address(0));
    }
}

contract StablecoinShieldHarness is StablecoinShieldStrategy {
    constructor(address _aavePool, address _swapRouter, address _guardian)
        StablecoinShieldStrategy(_aavePool, _swapRouter, _guardian) {}

    function exposed_getAToken(address asset) external view returns (address) {
        return _getAToken(asset);
    }
}
