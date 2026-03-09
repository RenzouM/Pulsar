// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";
import "../contracts/strategies/CollateralBoostStrategy.sol";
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
    function getSourceOfAsset(address asset) external view returns (address);
}

interface IChainlinkAggregator {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

// ─── Test Contract ───────────────────────────────────────────────────────

/**
 * @title CollateralBoostTest
 * @notice Test de integración para Strategy 1 — Collateral Boost (Mean Reversion).
 *
 *         Esta es la estrategia defensiva más sencilla y al mismo tiempo la más
 *         "democrática": funciona con capital PROPIO del usuario (no necesita flashloan).
 *
 *         Flujo del test (fork de Avalanche mainnet):
 *           1. Crear posición apalancada: supply WAVAX, borrow USDC al 90%
 *           2. Simular una caída de precio: AVAX -20% (HF cae a zona peligrosa)
 *           3. El usuario ya tiene USDC extras en su wallet (su "reserva de emergencia")
 *           4. Ejecutar Collateral Boost vía PulsarGuardian (modo AUTO)
 *           5. Verificar que el HF mejora significativamente
 *
 *         La estrategia (sin flashloan):
 *           - Toma USDC de la wallet del usuario (capital propio)
 *           - Swapea USDC → WAVAX a precio de mercado (vía MockRouter)
 *           - Deposita el WAVAX comprado como colateral adicional en Aave
 *           - HF sube porque hay más colateral respaldando la misma deuda
 *
 *         Ventaja vs flashloan strategies:
 *           - Más simple: no genera deuda temporal ni fee de flashloan (~0.05%)
 *           - Semántica clara: "comprar la caída" ("buy the dip")
 *           - Útil cuando el usuario cree que el activo se recuperará
 *
 * @dev Requiere: forge test --fork-url https://api.avax.network/ext/bc/C/rpc --match-contract CollateralBoostTest -vvv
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

        // MockRouter: USDC(6) → WAVAX(18), tasa inversa a la del Shield
        // 1 USDC → 0.1 WAVAX (si AVAX ≈ $10), rate = 1000 / 10000 = 0.1
        // amountOut = amountIn * rate / 10000, con ajuste de decimales:
        //   inputDecimals=6, outputDecimals=18 → el router ajusta automáticamente
        // rate = 1000 → por cada 1 USDC (1e6) → 0.1 WAVAX (1e17)
        mockRouter = new MockSwapRouter(1000, 6, 18);
        // Fondear el router con WAVAX para que pueda entregar colateral
        deal(WAVAX, address(mockRouter), 10_000 ether);

        // Deploy Guardian
        guardian = new PulsarGuardian(treasury);

        // Deploy Strategy 1
        boostStrategy = new CollateralBoostStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        // Permisos
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(boostStrategy), true);
        guardian.setAgentAuthorization(agent, true);
        
        // Usuario activa guardian en modo AUTO
        vm.startPrank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        vm.stopPrank();
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    /// @dev Crea posición apalancada: 100 WAVAX colateral, USDC al 90%.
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

    /// @dev Desploma el precio de AVAX -20% manipulando el oráculo de Chainlink.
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
     * @notice Test principal: el Collateral Boost mejora el HF inyectando USDC propios.
     *
     *         Antes: HF ~1.08 tras caída del 20%
     *         Después: HF > 1.15 con colateral extra
     *
     *         El usuario tiene 500 USDC en su wallet.
     *         Inyecta 400 USDC → compra WAVAX → deposita en Aave.
     *         El 0.5% de 400 USDC = 2 USDC queda en el treasury como fee de Guardian.
     */
    function test_CollateralBoostAuto() public {
        _createLeveragedPosition();
        _dropPrice20pct();

        (, , , , , uint256 hfBefore) = POOL.getUserAccountData(user);
        assertLt(hfBefore, 1.15e18, "HF deberia ser bajo tras la caida");

        // El usuario tiene USDC "de reserva" en su wallet (aparte de lo que pidió prestado)
        uint256 boostAmount = 400e6; // 400 USDC a inyectar como colateral extra
        deal(USDC, user, boostAmount + 10e6); // +10 USDC buffer para el fee del Guardian

        bytes memory params = abi.encode(
            USDC,       // stablecoin
            WAVAX,      // collateralAsset (lo que compramos con la stable)
            boostAmount,
            1e14        // minAmountOut: mínimo de WAVAX esperado (con slippage)
        );

        // Usuario aprueba:
        //   a) que la estrategia tome su USDC para el swap
        //   b) que el guardian descuente el fee de su wallet
        vm.startPrank(user);
        IERC20Min(USDC).approve(address(boostStrategy), boostAmount);
        IERC20Min(USDC).approve(address(guardian), type(uint256).max);
        vm.stopPrank();

        // Agente dispara la estrategia
        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(boostStrategy),
            user,
            USDC,
            params
        );

        (, , , , , uint256 hfAfter) = POOL.getUserAccountData(user);

        assertGt(hfAfter, hfBefore, "HF debe mejorar tras el Collateral Boost");
        assertGt(hfAfter, 1e18,     "HF debe estar sobre 1.0 (posicion viva)");
    }

    /**
     * @notice El fee del Guardian se cobra correctamente desde la wallet del usuario.
     *         fee = 0.5% de boostAmount = 0.5% de 400 USDC = 2 USDC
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

        assertEq(treasuryAfter - treasuryBefore, expectedFee, "Fee del treasury incorrecto");
    }

    /**
     * @notice El contrato no retiene activos después de ejecutarse.
     *         Todo el WAVAX comprado va a Aave como colateral del usuario.
     *         El contrato de estrategia debe quedar con balance 0.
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

        // El contrato de estrategia debe quedar limpio (sin fondos atrapados)
        assertEq(IERC20Min(USDC).balanceOf(address(boostStrategy)),  0, "USDC quedaron en el contrato");
        assertEq(IERC20Min(WAVAX).balanceOf(address(boostStrategy)), 0, "WAVAX quedaron en el contrato");
    }

    /**
     * @notice Test de metadata: nombre y strategyId correctos.
     */
    function test_StrategyMetadata() public view {
        assertEq(boostStrategy.strategyId(), 1);
        assertEq(
            keccak256(bytes(boostStrategy.name())),
            keccak256(bytes("Collateral Boost"))
        );
    }

    /**
     * @notice Test de seguridad: solo el Guardian puede llamar execute().
     */
    function test_OnlyGuardianCanExecute() public {
        bytes memory params = abi.encode(USDC, WAVAX, uint256(100e6), uint256(1e14));
        vm.prank(user);
        vm.expectRevert(CollateralBoostStrategy.OnlyGuardian.selector);
        boostStrategy.execute(user, params);
    }

    /**
     * @notice Test de seguridad: estrategia no whitelisted es rechazada por el Guardian.
     */
    function test_RevertIfStrategyNotWhitelisted() public {
        vm.prank(user);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);

        CollateralBoostStrategy unlisted = new CollateralBoostStrategy(
            address(POOL),
            address(mockRouter),
            address(guardian)
        );

        bytes memory params = abi.encode(USDC, WAVAX, uint256(100e6), uint256(1e14));
        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.StrategyNotWhitelisted.selector);
        guardian.executeStrategyAuto(address(unlisted), user, USDC, params);
    }

    /**
     * @notice Test de seguridad: un no-agente no puede ejecutar en modo auto.
     */
    function test_RevertIfNotAgent() public {
        _createLeveragedPosition();
        deal(USDC, user, 500e6);

        bytes memory params = abi.encode(USDC, WAVAX, uint256(400e6), uint256(1e14));
        vm.prank(user); // usuario, no agente
        vm.expectRevert(PulsarGuardian.NotAuthorizedAgent.selector);
        guardian.executeStrategyAuto(address(boostStrategy), user, USDC, params);
    }
}
