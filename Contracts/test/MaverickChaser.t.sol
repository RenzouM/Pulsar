// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/MaverickChaserStrategy.sol";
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
 * @title MaverickChaserTest
 * @notice Test de integración para Strategy 5 — Maverick Chaser (Momentum Switch).
 *
 *         Flujo del test (fork de Avalanche mainnet):
 *           1. Crear posición: supply WAVAX, borrow USDC al 80%
 *           2. Simular caída del colateral WAVAX (-25%)
 *           3. Simular que existe un asset "momentum" (en el test lo simulamos
 *              con un segundo token → usamos USDC como destino para simplificar
 *              ya que el MockRouter soporta cualquier par)
 *           4. Ejecutar MaverickChaser vía PulsarGuardian
 *           5. Verificar que el HF mejora
 *
 *         La estrategia:
 *           - Pide flashloan del activo de deuda (USDC)
 *           - Repaga la deuda → desbloquea el colateral
 *           - Retira WAVAX colateral (el "asset falling")
 *           - Swapea WAVAX → MomentumAsset (Asset B)
 *           - Deposita Asset B como nuevo colateral
 *           - Paga el flashloan con lo que queda
 *
 * @dev Requiere: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract MaverickChaserTest -vvv
 *
 *      Nota: En producción, el agente AI identificaría el "momento asset" mediante
 *      RSI y volumen. En este test usamos USDC como momentum asset para simplificar
 *      y aislar la lógica del contrato puro.
 */
contract MaverickChaserTest is Test {
    PulsarGuardian guardian;
    MaverickChaserStrategy maverickStrategy;
    MockSwapRouter mockRouter;

    IAavePool constant POOL    = IAavePool(0x794a61358D6845594F94dc1DB02A252b5b4814aD);
    IAaveOracle constant ORACLE = IAaveOracle(0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C);

    address constant WAVAX  = 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7;
    address constant USDC   = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
    address constant AWAVAX = 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97;
    address constant AUSDC  = 0x625E7708f30cA75bfd92586e17077590C60eb4cD;

    address user;
    address agent;
    address treasury;

    // ─── Setup ────────────────────────────────────────────────────────

    function setUp() public {
        user     = makeAddr("user");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        vm.deal(user, 200 ether);

        // MockRouter: WAVAX(18) → USDC(6), tasa 10:1
        // El router también actúa como "momentum asset" receiver en el test
        mockRouter = new MockSwapRouter(100000, 18, 6);
        deal(USDC, address(mockRouter), 100_000e6);

        // Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // Deploy Strategy 5
        maverickStrategy = new MaverickChaserStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        // Permisos
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(maverickStrategy), true);
        guardian.setAgentAuthorization(agent, true);
        
        // Usuario activa guardian y pre-aprueba
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        deal(USDC, user, 100e6); // fee del Guardian
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────

    /// @dev Crea posición apalancada: 100 WAVAX, pide USDC al 80%.
    function _createLeveragedPosition() internal {
        vm.startPrank(user);

        IWAVAX(WAVAX).deposit{value: 100 ether}();
        IWAVAX(WAVAX).approve(address(POOL), 100 ether);
        POOL.supply(WAVAX, 100 ether, user, 0);

        (, , uint256 availableBorrows, , , ) = POOL.getUserAccountData(user);
        uint256 borrowAmount = (availableBorrows * 80) / (100 * 100);
        POOL.borrow(USDC, borrowAmount, 2, 0, user);

        vm.stopPrank();
    }

    /// @dev Desploma el precio de AVAX -25% manipulando el oráculo.
    function _dropPrice25pct() internal {
        address source = ORACLE.getSourceOfAsset(WAVAX);
        IChainlinkAggregator agg = IChainlinkAggregator(source);
        (, int256 currentAnswer, , , ) = agg.latestRoundData();
        uint8 dec = agg.decimals();

        int256 crashedPrice = (currentAnswer * 75) / 100;
        MockChainlinkAggregator mock = new MockChainlinkAggregator(crashedPrice, dec);

        bytes32 slot = keccak256(abi.encode(WAVAX, 0));
        vm.store(address(ORACLE), slot, bytes32(uint256(uint160(address(mock)))));
    }

    // ─── Tests ────────────────────────────────────────────────────────

    /**
     * @notice Test principal: el guardián ejecuta el Maverick Chaser y mejora el HF.
     *
     *         Escenario:
     *           - WAVAX (colateral) cae -25% → HF baja a zona peligrosa
     *           - El agente detecta que USDC es "momentum" (stablecoin = safe haven)
     *           - La estrategia: flashloan USDC → repaga deuda → retira WAVAX →
     *             swapea WAVAX→USDC → deposita USDC como nuevo colateral → paga FL
     *
     *         Resultado: El colateral ya no cae porque es USDC. HF se estabiliza.
     */
    function test_MaverickChaserAuto() public {
        _createLeveragedPosition();
        _dropPrice25pct();

        (, , , , , uint256 hfBefore) = POOL.getUserAccountData(user);
        assertLt(hfBefore, 1.2e18, "HF deberia ser bajo tras la caida");

        // Swapear 55 WAVAX (failing) → USDC (momentum asset, stable = safe)
        // Con tasa 10:1 → 550 USDC, pero el flashloan+premium es 500.25 USDC
        // → 49.75 USDC quedan depositados como nuevo colateral
        uint256 collateralToSwap = 55 ether;   // 55 WAVAX
        uint256 flashloanAmount  = 500e6;       // 500 USDC para desbloquear
        uint256 minMomentumOut   = 450e6;       // mínimo USDC esperado del swap
        uint256 interestRateMode = 2;

        bytes memory params = abi.encode(
            USDC,           // debtAsset (para flashloan)
            WAVAX,          // failingAsset (el que está cayendo)
            USDC,           // momentumAsset (hacia donde migramos — USDC en este test)
            flashloanAmount,
            collateralToSwap,
            minMomentumOut,
            interestRateMode
        );

        // Usuario aprueba que la estrategia mueva sus aWAVAX
        vm.startPrank(user);
        IERC20Min(AWAVAX).approve(address(maverickStrategy), type(uint256).max);
        vm.stopPrank();

        // Agente dispara
        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(maverickStrategy),
            user,
            USDC,
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, hfBefore, "HF debe mejorar tras el Maverick Chaser");
        assertGt(hfAfter, 1e18,     "HF debe quedar sobre 1.0");
    }

    /**
     * @notice Test de metadata: nombre y strategyId correctos.
     */
    function test_StrategyMetadata() public view {
        assertEq(maverickStrategy.strategyId(), 5);
        assertEq(
            keccak256(bytes(maverickStrategy.name())),
            keccak256(bytes("Maverick Chaser"))
        );
    }

    /**
     * @notice Test de seguridad: solo el Guardian puede ejecutar la estrategia.
     */
    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(
            USDC, WAVAX, USDC,
            uint256(100e6), uint256(10 ether), uint256(80e6), uint256(2)
        );
        vm.prank(user);
        vm.expectRevert(MaverickChaserStrategy.OnlyGuardian.selector);
        maverickStrategy.execute(user, params);
    }

    /**
     * @notice Test de seguridad: el callback solo acepta al Aave Pool.
     */
    function test_OnlyAavePoolCanCallback() public {
        bytes memory emptyParams = abi.encode(
            MaverickChaserStrategy.MaverickData({
                user: user,
                debtAsset: USDC,
                failingAsset: WAVAX,
                momentumAsset: USDC,
                collateralToSwap: 1 ether,
                minMomentumOut: 0,
                interestRateMode: 2
            })
        );
        vm.prank(address(0xBEEF));
        vm.expectRevert(MaverickChaserStrategy.OnlyAavePool.selector);
        maverickStrategy.executeOperation(
            USDC, 100e6, 5e4, address(maverickStrategy), emptyParams
        );
    }
}
