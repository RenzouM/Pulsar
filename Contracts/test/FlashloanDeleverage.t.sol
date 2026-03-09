// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/FlashloanDeleverageStrategy.sol";
import "../contracts/mocks/MockSwapRouter.sol";
import "../contracts/mocks/MockChainlinkAggregator.sol";

// ─── Interfaces mínimas ─────────────────────────────────────────────────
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
    function getAssetPrice(address asset) external view returns (uint256);
    function getSourceOfAsset(address asset) external view returns (address);
}

interface IChainlinkAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

// ─── Test Contract ───────────────────────────────────────────────────────

/**
 * @title FlashloanDeleverageTest
 * @notice Test de integración para Strategy 2 — Flashloan Deleverage (Autosave).
 *
 *         Flujo del test (fork de Avalanche mainnet):
 *           1. Crear posición apalancada: supply WAVAX, borrow USDC al 90%
 *           2. Simular caída de precio: AVAX -30% (HF cae a ~0.79)
 *           3. Ejecutar Flashloan Deleverage vía PulsarGuardian
 *           4. Verificar que el HF se recupera a zona segura
 *
 *         La estrategia:
 *           - Pide flashloan de USDC (el activo de deuda)
 *           - Repaga parte de la deuda → libera LTV
 *           - Retira WAVAX colateral (patrón aToken)
 *           - Swapea WAVAX → USDC para cubrir el flashloan
 *           - HF sube porque la posición se achica pero sobrevive
 *
 * @dev Requiere: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract FlashloanDeleverageTest -vvv
 */
contract FlashloanDeleverageTest is Test {
    PulsarGuardian guardian;
    FlashloanDeleverageStrategy deleverageStrategy;
    MockSwapRouter mockRouter;

    IAavePool constant POOL   = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    address constant WAVAX  = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC   = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    address constant AWAVAX = 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97;  // aToken WAVAX
    address constant AUSDC  = 0x625E7708f30cA75bfd92586e17077590C60eb4cD;  // aToken USDC

    address user;
    address agent;
    address treasury;

    // ─── Setup ────────────────────────────────────────────────────────

    function setUp() public {
        user     = makeAddr("user");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // 1. MockRouter: WAVAX(18) → USDC(6), tasa 10:1
        //    rate=100000 → amountOut = amountIn * 100000 / 10000 * 10^(6-18) = 10 USDC per WAVAX
        mockRouter = new MockSwapRouter(100000, 18, 6);
        deal(USDC, address(mockRouter), 100_000e6);

        // 2. Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // 3. Deploy Strategy 2
        deleverageStrategy = new FlashloanDeleverageStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        // 4. Permisos
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(deleverageStrategy), true);
        guardian.setAgentAuthorization(agent, true);
        
        // 5. Usuario activa guardian y pre-aprueba
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        deal(USDC, user, 100e6); // para pagar el fee del Guardian
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────

    /// @dev Crea posición apalancada: 100 WAVAX colateral, pide USDC al 90% de capacidad.
    function _createLeveragedPosition() internal {
        vm.startPrank(user);

        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        // availableBorrows en 8 decimales (USD). USDC tiene 6 decimales → /100
        uint256 borrowAmount = (availableBorrows * 90) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        vm.stopPrank();
    }

    /// @dev Desploma el precio de AVAX -30% manipulando el oráculo de Chainlink.
    function _crashPrice() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 dec = agg.decimals();

        int256 crashedPrice = (currentAnswer * 70) / 100;
        MockChainlinkAggregator mock = new MockChainlinkAggregator(crashedPrice, dec);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    // ─── Tests ────────────────────────────────────────────────────────

    /**
     * @notice Test principal: el guardián ejecuta el deleverage automático y salva la posición.
     *
     *         Antes: HF ~0.79 (LIQUIDATABLE) — precio de AVAX cayó 30%
     *         Después: HF > 1.0 (posición reducida pero viva)
     */
    function test_FlashloanDeleverageAuto() public {
        _createLeveragedPosition();
        _crashPrice();

        (, , , , , uint256 hfBefore) = POOL.getUserAccountData(user);
        assertLt(hfBefore, 1.1e18, "HF deberia ser bajo tras el crash");

        // Parámetros de la estrategia:
        // Flashloan 600 USDC → repaga esa deuda → libera LTV
        // Retira 60 WAVAX como colateral → swapea a USDC → cubre el flashloan
        uint256 collateralToWithdraw = 60 ether;  // 60 WAVAX
        uint256 flashloanAmount      = 600e6;       // 600 USDC
        uint256 minAmountOut         = 500e6;       // slippage: mínimo 500 USDC del swap
        uint256 interestRateMode     = 2;           // variable rate

        bytes memory params = abi.encode(
            USDC,                   // debtAsset
            WAVAX,                  // collateralAsset
            flashloanAmount,
            collateralToWithdraw,
            minAmountOut,
            interestRateMode
        );

        // El usuario aprueba que la estrategia mueva sus aTokens de WAVAX
        vm.startPrank(user);
        IERC20Min(AWAVAX).approve(address(deleverageStrategy), type(uint256).max);
        vm.stopPrank();

        // Agente dispara la estrategia
        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(deleverageStrategy),
            user,
            USDC,   // token del fee
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, hfBefore, "HF debe mejorar tras el deleverage");
        assertGt(hfAfter, 1e18,     "HF debe quedar sobre 1.0 (posicion viva)");
    }

    /**
     * @notice Test de metadata: el contrato expone nombre y strategyId correctos.
     */
    function test_StrategyMetadata() public view {
        assertEq(deleverageStrategy.strategyId(), 2);
        assertEq(
            keccak256(bytes(deleverageStrategy.name())),
            keccak256(bytes("Flashloan Deleverage"))
        );
    }

    /**
     * @notice Test de seguridad: solo el Guardian puede llamar execute().
     */
    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(
            USDC, WAVAX, uint256(100e6), uint256(10 ether), uint256(80e6), uint256(2)
        );
        vm.prank(user);
        vm.expectRevert(FlashloanDeleverageStrategy.OnlyGuardian.selector);
        deleverageStrategy.execute(user, params);
    }

    /**
     * @notice Test de seguridad: el callback executeOperation solo acepta llamadas del Aave Pool.
     */
    function test_OnlyAavePoolCanCallback() public {
        bytes memory emptyParams = abi.encode(
            FlashloanDeleverageStrategy.FlashLoanData({
                user: user,
                debtAsset: USDC,
                collateralAsset: WAVAX,
                collateralToWithdraw: 1 ether,
                minAmountOut: 0,
                interestRateMode: 2
            })
        );
        vm.prank(address(0xBEEF)); // cualquiera que NO sea el pool
        vm.expectRevert(FlashloanDeleverageStrategy.OnlyAavePool.selector);
        deleverageStrategy.executeOperation(USDC, 100e6, 5e4, address(deleverageStrategy), emptyParams);
    }

    /**
     * @notice Test de cobertura para el helper interno `_getAToken`
     */
    function test_GetATokenCoverage() public {
        FlashloanDeleverageHarness harness = new FlashloanDeleverageHarness(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        assertEq(harness.exposed_getAToken(0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7), 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97);
        assertEq(harness.exposed_getAToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E), 0x625E7708f30cA75bfd92586e17077590C60eb4cD);
        assertEq(harness.exposed_getAToken(0x50b7545627a5162F82A992c33b87aDc75187B218), 0x078f358208685046a11C85e8ad32895DED33A249);
        assertEq(harness.exposed_getAToken(0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB), 0xe50fA9b3c56FfB159cB0FCA61F5c9D750e8128c8);
        assertEq(harness.exposed_getAToken(address(0x123)), address(0));
    }
}

contract FlashloanDeleverageHarness is FlashloanDeleverageStrategy {
    constructor(address _aavePool, address _swapRouter, address _guardian)
        FlashloanDeleverageStrategy(_aavePool, _swapRouter, _guardian) {}

    function exposed_getAToken(address asset) external view returns (address) {
        return _getAToken(asset);
    }
}
