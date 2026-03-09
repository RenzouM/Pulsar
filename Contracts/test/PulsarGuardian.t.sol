// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/core/PulsarGuardian.sol";

// ─── Mock de Estrategia ───────────────────────────────────────────────────────
/**
 * @dev Mock minimalista que implementa IPulsarStrategy.
 *      Devuelve un amountProcessed configurable para poder controlar el fee.
 */
contract MockStrategy {
    uint256 public returnAmount;
    bool public shouldRevert;

    constructor(uint256 _returnAmount) {
        returnAmount = _returnAmount;
    }

    function setReturnAmount(uint256 _amount) external { returnAmount = _amount; }
    function setShouldRevert(bool _revert) external { shouldRevert = _revert; }

    function execute(address /*user*/, bytes calldata /*params*/) external returns (uint256) {
        if (shouldRevert) revert("MockStrategy: forced revert");
        return returnAmount;
    }

    function name() external pure returns (string memory) { return "MockStrategy"; }
    function strategyId() external pure returns (uint8) { return 99; }
}

// ─── Mock de Token ERC20 ─────────────────────────────────────────────────────
/**
 * @dev ERC20 minimalista sin OZ para el test. Acepta transferFrom sin validaciones
 *      para probar el flujo del fee de forma controlada.
 */
contract MockToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    string public name = "MockUSDC";
    uint8 public decimals = 6;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "ERC20: insufficient balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(balanceOf[from] >= amount, "ERC20: insufficient balance");
        require(allowance[from][msg.sender] >= amount, "ERC20: insufficient allowance");
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

// ─── Test Suite Principal ─────────────────────────────────────────────────────
/**
 * @title PulsarGuardianTest
 * @notice Tests comprehensivos para PulsarGuardian.sol usando Foundry.
 *
 *         Cubre:
 *           1. Estado inicial y constantes
 *           2. Activación/desactivación del Guardian (modos)
 *           3. Whitelist de estrategias y autorización de agentes
 *           4. Treasury y fees (setters + validaciones)
 *           5. Preferencias de usuario
 *           6. executeStrategyAuto — flujo completo, fees, eventos, errores
 *           7. executeStrategyManual — flujo completo, fees, eventos, errores
 *           8. Tests de seguridad (onlyOwner, onlyAgent, reentrancy-guard)
 *           9. Fuzz tests para fees
 */
contract PulsarGuardianTest is Test {

    PulsarGuardian public guardian;
    MockStrategy   public strategy;
    MockToken      public usdc;

    address public owner;
    address public user1;
    address public user2;
    address public agent;
    address public treasury;

    // Valores de estrategia mock: procesa 1_000 USDC → fee = 0.5% = 5 USDC
    uint256 constant PROCESSED_AMOUNT = 1_000e6;
    uint256 constant EXPECTED_AUTO_FEE = 5e6;    // 0.5% de 1000 USDC

    // ─── Setup ─────────────────────────────────────────────────────────────

    function setUp() public {
        owner    = address(this); // el deployer es el owner en Ownable
        user1    = makeAddr("user1");
        user2    = makeAddr("user2");
        agent    = makeAddr("agent");
        treasury = makeAddr("treasury");

        // Deploy contratos
        guardian = new PulsarGuardian(treasury);
        strategy = new MockStrategy(PROCESSED_AMOUNT);
        usdc     = new MockToken();

        // Fondear usuarios con USDC (para pagar fees)
        usdc.mint(user1, 10_000e6);
        usdc.mint(user2, 10_000e6);

        // Configurar guardian
        guardian.setAcceptedFeeToken(0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E, true);
        guardian.setStrategyWhitelist(address(strategy), true);
        guardian.setAgentAuthorization(agent, true);
                guardian.setAcceptedFeeToken(address(usdc), true); // Fix: authorize MockToken
    }

    // =========================================================================
    //  1. ESTADO INICIAL
    // =========================================================================

    function test_InitialState() public view {
        assertEq(guardian.owner(), owner);
        assertEq(guardian.treasury(), treasury);
        assertEq(guardian.AUTO_FEE_BPS(), 50);
        assertEq(guardian.BPS_DENOMINATOR(), 10_000);
    }

    function test_InitialUserState() public view {
        assertFalse(guardian.isGuardianActive(user1));
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.NONE));
        assertEq(guardian.userPreferredStrategy(user1), 0);
    }

    // =========================================================================
    //  2. ACTIVACIÓN Y MODOS
    // =========================================================================

    function test_ActivateGuardianManual() public {
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.MANUAL);

        assertTrue(guardian.isGuardianActive(user1));
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.MANUAL));
    }

    function test_ActivateGuardianAutomatic() public {
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);

        assertTrue(guardian.isGuardianActive(user1));
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.AUTOMATIC));
    }

    function test_RevertActivateGuardianNone() public {
        vm.prank(user1);
        vm.expectRevert(PulsarGuardian.InvalidMode.selector);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.NONE);
    }

    function test_DeactivateGuardian() public {
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.MANUAL);
        assertTrue(guardian.isGuardianActive(user1));

        vm.prank(user1);
        guardian.deactivateGuardian();
        assertFalse(guardian.isGuardianActive(user1));
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.NONE));
    }

    function test_SwitchMode() public {
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.MANUAL);
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.MANUAL));

        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        assertEq(uint8(guardian.getUserMode(user1)), uint8(PulsarGuardian.GuardianMode.AUTOMATIC));
    }

    function test_EventGuardianActivated() public {
        vm.expectEmit(true, false, false, true);
        emit PulsarGuardian.GuardianActivated(user1, PulsarGuardian.GuardianMode.AUTOMATIC);

        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
    }

    function test_EventGuardianDeactivated() public {
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.MANUAL);

        vm.expectEmit(true, false, false, false);
        emit PulsarGuardian.GuardianDeactivated(user1);

        vm.prank(user1);
        guardian.deactivateGuardian();
    }

    // =========================================================================
    //  3. WHITELIST Y AGENTES
    // =========================================================================

    function test_WhitelistStrategy() public {
        address newStrategy = makeAddr("strat");
        guardian.setStrategyWhitelist(newStrategy, true);
        assertTrue(guardian.whitelistedStrategies(newStrategy));

        guardian.setStrategyWhitelist(newStrategy, false);
        assertFalse(guardian.whitelistedStrategies(newStrategy));
    }

    function test_RevertWhitelistZeroAddress() public {
        vm.expectRevert(PulsarGuardian.InvalidStrategy.selector);
        guardian.setStrategyWhitelist(address(0), true);
    }

    function test_AuthorizeAgent() public {
        address newAgent = makeAddr("newAgent");
        guardian.setAgentAuthorization(newAgent, true);
        assertTrue(guardian.authorizedAgents(newAgent));

        guardian.setAgentAuthorization(newAgent, false);
        assertFalse(guardian.authorizedAgents(newAgent));
    }

    function test_OnlyOwnerCanWhitelist() public {
        vm.prank(user1);
        vm.expectRevert();
        guardian.setStrategyWhitelist(makeAddr("strat"), true);
    }

    function test_OnlyOwnerCanAuthorizeAgent() public {
        vm.prank(user1);
        vm.expectRevert();
        guardian.setAgentAuthorization(makeAddr("agent"), true);
    }

    function test_EventStrategyWhitelisted() public {
        address newStrat = makeAddr("strat");
        vm.expectEmit(true, false, false, true);
        emit PulsarGuardian.StrategyWhitelisted(newStrat, true);
        guardian.setStrategyWhitelist(newStrat, true);
    }

    function test_EventAgentAuthorized() public {
        address newAgent = makeAddr("agent2");
        vm.expectEmit(true, false, false, true);
        emit PulsarGuardian.AgentAuthorized(newAgent, true);
        guardian.setAgentAuthorization(newAgent, true);
    }

    // =========================================================================
    //  4. TREASURY Y FEES
    // =========================================================================

    function test_SetTreasury() public {
        address newT = makeAddr("newTreasury");
        guardian.setTreasury(newT);
        assertEq(guardian.treasury(), newT);
    }

    function test_RevertSetTreasuryZero() public {
        vm.expectRevert(PulsarGuardian.InvalidTreasury.selector);
        guardian.setTreasury(address(0));
    }

    function test_EventTreasuryUpdated() public {
        address newT = makeAddr("newTreasury");
        vm.expectEmit(true, true, false, false);
        emit PulsarGuardian.TreasuryUpdated(treasury, newT);
        guardian.setTreasury(newT);
    }

    function test_OnlyOwnerCanSetTreasury() public {
        vm.prank(user1);
        vm.expectRevert();
        guardian.setTreasury(makeAddr("t"));
    }

    function test_PauseUnpause() public {
        guardian.pause();
        assertTrue(guardian.paused());

        guardian.unpause();
        assertFalse(guardian.paused());
    }

    function test_RevertOnlyOwnerCanPause() public {
        vm.prank(user1);
        vm.expectRevert(); // OwnableUnauthorizedAccount
        guardian.pause();
    }

    function test_AutoFeeBpsUpdated() public {
        guardian.setAutoFeeBps(100);
        assertEq(guardian.AUTO_FEE_BPS(), 100);

        vm.expectRevert(PulsarGuardian.FeeTooHigh.selector);
        guardian.setAutoFeeBps(600); // Max is 500
    }

    function test_SetAcceptedFeeToken() public {
        guardian.setAcceptedFeeToken(address(usdc), false);
        assertFalse(guardian.acceptedFeeTokens(address(usdc)));

        vm.expectRevert(PulsarGuardian.InvalidFeeToken.selector);
        guardian.setAcceptedFeeToken(address(0), true);
    }


    // =========================================================================
    //  5. PREFERENCIAS DE USUARIO
    // =========================================================================

    function test_SetPreferredStrategy() public {
        vm.prank(user1);
        guardian.setPreferredStrategy(3);
        assertEq(guardian.userPreferredStrategy(user1), 3);
    }

    function test_EventUserStrategyUpdated() public {
        vm.expectEmit(true, false, false, true);
        emit PulsarGuardian.UserStrategyUpdated(user1, 2);
        vm.prank(user1);
        guardian.setPreferredStrategy(2);
    }

    // =========================================================================
    //  6. EXECUTE STRATEGY AUTO
    // =========================================================================

    /// @dev Setup helper: user1 activa modo AUTO y da allowance de USDC al guardian.
    modifier withAutoUser() {
        vm.startPrank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        usdc.approve(address(guardian), type(uint256).max);
        vm.stopPrank();
        _;
    }

    function test_ExecuteStrategyAuto_Success() public withAutoUser {
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 userBefore     = usdc.balanceOf(user1);

        vm.prank(agent);
        guardian.executeStrategyAuto(
            address(strategy),
            user1,
            address(usdc),
            ""
        );

        // Treasury recibe el 0.5% de PROCESSED_AMOUNT
        assertEq(usdc.balanceOf(treasury), treasuryBefore + EXPECTED_AUTO_FEE);
        // User paga el fee
        assertEq(usdc.balanceOf(user1), userBefore - EXPECTED_AUTO_FEE);
    }

    function test_ExecuteStrategyAuto_EmitsEvent() public withAutoUser {
        vm.expectEmit(true, true, false, true);
        emit PulsarGuardian.StrategyExecutedAuto(user1, address(strategy), PROCESSED_AMOUNT, EXPECTED_AUTO_FEE);

        vm.prank(agent);
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");
    }

    function test_RevertAuto_NotAgent() public withAutoUser {
        vm.prank(user1); // usuario, NO agente
        vm.expectRevert(PulsarGuardian.NotAuthorizedAgent.selector);
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");
    }

    function test_RevertAuto_StrategyNotWhitelisted() public withAutoUser {
        address badStrategy = makeAddr("bad");
        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.StrategyNotWhitelisted.selector);
        guardian.executeStrategyAuto(badStrategy, user1, address(usdc), "");
    }

    function test_RevertAuto_GuardianNotActive() public {
        // user1 no tiene guardian
        
        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.GuardianNotActive.selector);
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");
    }

    function test_RevertAuto_ZeroAmount() public withAutoUser {
        strategy.setReturnAmount(0); // la estrategia devuelve 0

        vm.prank(agent);
        vm.expectRevert(PulsarGuardian.ZeroAmount.selector);
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");
    }

    /// @notice Si feeToken es address(0), no intenta cobrar el fee (lo ignora silenciosamente).
    function test_Auto_NoFeeIfTokenZero() public withAutoUser {
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(agent);
        guardian.executeStrategyAuto(address(strategy), user1, address(0), "");

        // Treasury no recibe nada
        assertEq(usdc.balanceOf(treasury), treasuryBefore);
    }

    function test_RevertAutoWhenPaused() public withAutoUser {
        guardian.pause();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSignature("EnforcedPause()"));
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");
    }

    // =========================================================================
    //  7. EXECUTE STRATEGY MANUAL
    // =========================================================================

    /// @dev Setup helper: user1 activa modo MANUAL y da allowance.
    modifier withManualUser() {
        vm.startPrank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.MANUAL);
        usdc.approve(address(guardian), type(uint256).max);
        vm.stopPrank();
        _;
    }

    function test_ExecuteStrategyManual_Success() public withManualUser {
        vm.prank(user1);
        guardian.executeStrategyManual(address(strategy), "");
    }

    function test_ExecuteStrategyManual_EmitsEvent() public withManualUser {
        vm.expectEmit(true, true, false, true);
        emit PulsarGuardian.StrategyExecutedManual(user1, address(strategy), PROCESSED_AMOUNT, 0);

        vm.prank(user1);
        guardian.executeStrategyManual(address(strategy), "");
    }

    function test_RevertManual_WrongMode_Auto() public {
        // user1 tiene modo AUTO, no MANUAL
        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);

        vm.prank(user1);
        usdc.approve(address(guardian), type(uint256).max);

        vm.prank(user1);
        vm.expectRevert(PulsarGuardian.WrongMode.selector);
        guardian.executeStrategyManual(address(strategy), "");
    }

    function test_RevertManual_StrategyNotWhitelisted() public withManualUser {
        vm.prank(user1);
        vm.expectRevert(PulsarGuardian.StrategyNotWhitelisted.selector);
        guardian.executeStrategyManual(makeAddr("bad"), "");
    }

    function test_RevertManual_ZeroAmount() public withManualUser {
        strategy.setReturnAmount(0);

        vm.prank(user1);
        vm.expectRevert(PulsarGuardian.ZeroAmount.selector);
        guardian.executeStrategyManual(address(strategy), "");
    }

    function test_RevertManualWhenPaused() public withManualUser {
        guardian.pause();
        vm.prank(user1);
        vm.expectRevert(abi.encodeWithSignature("EnforcedPause()"));
        guardian.executeStrategyManual(address(strategy), "");
    }

    // =========================================================================
    //  8. SEGURIDAD
    // =========================================================================

    /**
     * @notice El contrato constructor rechaza treasury = address(0).
     */
    function test_RevertConstructorZeroTreasury() public {
        vm.expectRevert(PulsarGuardian.InvalidTreasury.selector);
        new PulsarGuardian(address(0));
    }

    /**
     * @notice executeStrategyAuto NO puede ser llamado recursivamente (ReentrancyGuard).
     *         Simulamos una estrategia que intenta re-entrar al guardian.
     */
    function test_ReentrancyGuardOnAuto() public {
        // Creamos una estrategia que intenta llamar executeStrategyAuto de vuelta
        ReentrantMockStrategy reentrant = new ReentrantMockStrategy(address(guardian));
        guardian.setStrategyWhitelist(address(reentrant), true);

        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);
        vm.prank(user1);
        usdc.approve(address(guardian), type(uint256).max);

        vm.prank(agent);
        vm.expectRevert(); // ReentrancyGuard lanza ReentrancyGuardReentrantCall
        guardian.executeStrategyAuto(address(reentrant), user1, address(usdc), "");
    }

    // =========================================================================
    //  9. FUZZ TESTS
    // =========================================================================

    /**
     * @notice El fee automático siempre es exactamente el 0.5% del monto procesado.
     */
    function testFuzz_AutoFeeCalculation(uint128 amount) public {
        vm.assume(amount > 0);

        strategy.setReturnAmount(uint256(amount));

        vm.prank(user1);
        guardian.activateGuardian(PulsarGuardian.GuardianMode.AUTOMATIC);

        // Fondear user1 con suficiente USDC para cualquier fee
        usdc.mint(user1, type(uint128).max);
        vm.prank(user1);
        usdc.approve(address(guardian), type(uint256).max);

        uint256 expectedFee = (uint256(amount) * 50) / 10_000;
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(agent);
        guardian.executeStrategyAuto(address(strategy), user1, address(usdc), "");

        assertEq(usdc.balanceOf(treasury) - treasuryBefore, expectedFee);
    }


}

// ─── Helper: Estrategia Reentrante ───────────────────────────────────────────
/**
 * @dev Estrategia maliciosa que intenta re-entrar al guardian durante su ejecución.
 *      Usada para verificar que ReentrancyGuard funciona correctamente.
 */
contract ReentrantMockStrategy {
    PulsarGuardian public guardian;

    constructor(address _guardian) {
        guardian = PulsarGuardian(_guardian);
    }

    function execute(address user, bytes calldata) external returns (uint256) {
        // Intenta re-entrar al guardian — debe fallar por ReentrancyGuard
        guardian.executeStrategyAuto(address(this), user, address(0), "");
        return 1e6;
    }

    function name() external pure returns (string memory) { return "Reentrant"; }
    function strategyId() external pure returns (uint8) { return 98; }
}
