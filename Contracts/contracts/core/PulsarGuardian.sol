// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

//  ██████╗ ██╗   ██╗██╗     ███████╗ █████╗ ██████╗
//  ██╔══██╗██║   ██║██║     ██╔════╝██╔══██╗██╔══██╗
//  ██████╔╝██║   ██║██║     ███████╗███████║██████╔╝
//  ██╔═══╝ ██║   ██║██║     ╚════██║██╔══██║██╔══██╗
//  ██║     ╚██████╔╝███████╗███████║██║  ██║██║  ██║
//  ╚═╝      ╚═════╝ ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝
//
//  DeFi Position Guardian • Powered by AI Agents
//  https://usepulsar.xyz

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

/**
 * @title PulsarGuardian
 * @notice Core contract (the "brain") of the PULSAR system.
 *
 *         Supports two operating modes:
 *
 *         MANUAL MODE:
 *         - User pays $5.00/month via x402 as subscription.
 *         - Receives notifications when their HF drops.
 *         - When HF reaches the threshold, receives a button to execute.
 *         - User self-executes by calling executeStrategyManual().
 *
 *         AUTOMATIC MODE:
 *         - No initial payment.
 *         - An AI KITE agent (Agent Passport) monitors and executes automatically.
 *         - Agent calls executeStrategyAuto() with session key.
 *         - Fee: 0.5% of the rescued position.
 *
 * @dev    Uses Ownable so only the owner can manage whitelist and treasury.
 *         Uses ReentrancyGuard to protect strategy execution.
 */
contract PulsarGuardian is Ownable, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    // =========================================================================
    //                              ENUMS
    // =========================================================================

    /// @notice Operating mode of the Guardian for each user.
    enum GuardianMode {
        NONE,       // Not activated
        MANUAL,     // User executes manually (free on-chain, user pays $5/mo off-chain via Kite AI x402)
        AUTOMATIC   // AI agent executes (0.5% fee on-chain from rescued funds, free subscription off-chain)
    }

    // =========================================================================
    //                              STATE
    // =========================================================================

    /// @notice Denominator for basis points calculation (100% = 10,000).
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Treasury address receiving the fees.
    address public treasury;

    /// @notice Success fee for automatic mode in basis points (50 = 0.5%).
    uint16 public AUTO_FEE_BPS = 50;

    /// @notice Active Guardian mode per user.
    mapping(address => GuardianMode) public userMode;

    /// @notice Mapping of whitelisted strategies (address => is allowed).
    mapping(address => bool) public whitelistedStrategies;

    /// @notice Mapping of authorized agents (address => is authorized).
    ///         These are the AI agents (Agent Passports) allowed to execute strategies.
    mapping(address => bool) public authorizedAgents;

    /// @notice Allowed tokens for fee payments (address => is allowed).
    mapping(address => bool) public acceptedFeeTokens;

    /// @notice Preferred strategy configuration per user.
    mapping(address => uint8) public userPreferredStrategy;

    // =========================================================================
    //                              EVENTS
    // =========================================================================

    event GuardianActivated(address indexed user, GuardianMode mode);
    event GuardianDeactivated(address indexed user);
    event StrategyExecutedAuto(
        address indexed user,
        address indexed strategy,
        uint256 amountProcessed,
        uint256 feePaid
    );
    event StrategyExecutedManual(
        address indexed user,
        address indexed strategy,
        uint256 amountProcessed,
        uint256 flatFeePaid
    );
    event StrategyWhitelisted(address indexed strategy, bool status);
    event AgentAuthorized(address indexed agent, bool status);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event UserStrategyUpdated(address indexed user, uint8 strategyId);
    event AutoFeeUpdated(uint256 oldFee, uint256 newFee);
    event FeeTokenUpdated(address indexed token, bool status);

    // =========================================================================
    //                              ERRORS
    // =========================================================================

    error NotAuthorizedAgent();
    error StrategyNotWhitelisted();
    error GuardianNotActive();
    error InvalidTreasury();
    error InvalidStrategy();
    error InvalidMode();
    error ZeroAmount();
    error WrongMode();
    error InvalidFeeToken();
    error FeeTooHigh();

    // =========================================================================
    //                              MODIFIERS
    // =========================================================================

    /// @notice Only authorized agents (Agent Passports) can call.
    modifier onlyAuthorizedAgent() {
        if (!authorizedAgents[msg.sender]) revert NotAuthorizedAgent();
        _;
    }

    /// @notice Only strategies present in the whitelist can be used.
    modifier onlyWhitelistedStrategy(address strategy) {
        if (!whitelistedStrategies[strategy]) revert StrategyNotWhitelisted();
        _;
    }

    // =========================================================================
    //                           CONSTRUCTOR
    // =========================================================================

    /**
     * @param _treasury Address that will receive success fees.
     */
    constructor(address _treasury) Ownable(msg.sender) {
        if (_treasury == address(0)) revert InvalidTreasury();
        treasury = _treasury;
    }

    // =========================================================================
    //                      USER-FACING FUNCTIONS
    // =========================================================================

    /**
     * @notice Activates Guardian in a specific mode.
     * @param mode MANUAL (1) or AUTOMATIC (2).
     */
    function activateGuardian(GuardianMode mode) external {
        if (mode == GuardianMode.NONE) revert InvalidMode();
        userMode[msg.sender] = mode;
        emit GuardianActivated(msg.sender, mode);
    }

    /// @notice Deactivates the Guardian.
    function deactivateGuardian() external {
        userMode[msg.sender] = GuardianMode.NONE;
        emit GuardianDeactivated(msg.sender);
    }

    /// @notice User selects their preferred strategy.
    /// @param _strategyId Strategy ID (1-6).
    function setPreferredStrategy(uint8 _strategyId) external {
        userPreferredStrategy[msg.sender] = _strategyId;
        emit UserStrategyUpdated(msg.sender, _strategyId);
    }

    /// @notice Checks if a user has an active Guardian.
    function isGuardianActive(address user) external view returns (bool) {
        return userMode[user] != GuardianMode.NONE;
    }

    /// @notice Gets the Guardian mode of a user.
    function getUserMode(address user) external view returns (GuardianMode) {
        return userMode[user];
    }

    // =========================================================================
    //                  STRATEGY EXECUTION — AUTOMATIC MODE
    // =========================================================================

    /**
     * @notice Executes a strategy via AI Agent (AUTOMATIC or Gasless MANUAL).
     *         - If AUTOMATIC: Fee is 0.5% of the saved position (on-chain).
     *         - If MANUAL: Agent executes gasless after an off-chain x402 payment, passes feeToken = address(0).
     *
     * @param strategy    Address of the strategy contract to execute.
     * @param user        Address of the user whose position is being protected.
     * @param feeToken    Token to collect the fee in (stablecoin), or zero for no on-chain fee.
     * @param params      Encoded parameters for the specific strategy.
     */
    function executeStrategyAuto(
        address strategy,
        address user,
        address feeToken,
        bytes calldata params
    )
        external
        onlyAuthorizedAgent
        onlyWhitelistedStrategy(strategy)
        nonReentrant
        whenNotPaused
    {
        GuardianMode mode = userMode[user];
        if (mode == GuardianMode.NONE) revert GuardianNotActive();
        if (strategy == address(0)) revert InvalidStrategy();
        // AI Agent can intentionally pass address(0) if no fee applies
        if (feeToken != address(0) && !acceptedFeeTokens[feeToken]) revert InvalidFeeToken();

        // --- Execute the strategy ---
        uint256 amountProcessed = IPulsarStrategy(strategy).execute(user, params);
        if (amountProcessed == 0) revert ZeroAmount();

        // --- Collect success fee: 0.5% of processed position ---
        uint256 feeBps = AUTO_FEE_BPS; // GAS: avoid SLOAD in computation
        uint256 fee = (amountProcessed * feeBps) / BPS_DENOMINATOR;

        if (fee > 0 && feeToken != address(0)) {
            IERC20(feeToken).safeTransferFrom(user, treasury, fee);
        }

        emit StrategyExecutedAuto(user, strategy, amountProcessed, fee);
    }

    // =========================================================================
    //                  STRATEGY EXECUTION — MANUAL MODE
    // =========================================================================

    /**
     * @notice Executes a strategy MANUALLY (called by the user as fallback).
     *         Used only if the off-chain Agent system is down and the user must pay their own Gas.
     *         No on-chain fee is charged in this emergency fallback.
     *
     * @param strategy    Address of the strategy contract to execute.
     * @param params      Encoded parameters for the specific strategy.
     */
    function executeStrategyManual(
        address strategy,
        bytes calldata params
    )
        external
        onlyWhitelistedStrategy(strategy)
        nonReentrant
        whenNotPaused
    {
        if (userMode[msg.sender] != GuardianMode.MANUAL) revert WrongMode();
        if (strategy == address(0)) revert InvalidStrategy();

        // --- Execute the strategy (user is the beneficiary) ---
        uint256 amountProcessed = IPulsarStrategy(strategy).execute(msg.sender, params);
        if (amountProcessed == 0) revert ZeroAmount();

        emit StrategyExecutedManual(msg.sender, strategy, amountProcessed, 0);
    }

    // =========================================================================
    //                      ADMIN FUNCTIONS (OWNER ONLY)
    // =========================================================================

    /**
     * @notice Adds or removes a strategy from the whitelist.
     * @param strategy  Address of the strategy contract.
     * @param status    true = allowed, false = blocked.
     */
    function setStrategyWhitelist(address strategy, bool status) external onlyOwner {
        if (strategy == address(0)) revert InvalidStrategy();
        whitelistedStrategies[strategy] = status;
        emit StrategyWhitelisted(strategy, status);
    }

    /**
     * @notice Authorizes or revokes an agent (Agent Passport).
     * @param agent   Address of the agent.
     * @param status  true = authorized, false = revoked.
     */
    function setAgentAuthorization(address agent, bool status) external onlyOwner {
        authorizedAgents[agent] = status;
        emit AgentAuthorized(agent, status);
    }

    /**
     * @notice Updates the treasury address to receive fees.
     * @param _newTreasury New treasury address.
     */
    function setTreasury(address _newTreasury) external onlyOwner {
        if (_newTreasury == address(0)) revert InvalidTreasury();
        address oldTreasury = treasury;
        treasury = _newTreasury;
        emit TreasuryUpdated(oldTreasury, _newTreasury);
    }

    /**
     * @notice Pauses the execution of strategies.
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Resumes the execution of strategies.
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Updates the success fee in automatic mode (max 5%).
     * @param _newFeeBps New percentage in basis points (ex: 100 = 1%).
     */
    function setAutoFeeBps(uint16 _newFeeBps) external onlyOwner {
        if (_newFeeBps > 500) revert FeeTooHigh(); // Strict 5% limit
        uint256 oldFee = AUTO_FEE_BPS;
        AUTO_FEE_BPS = _newFeeBps;
        emit AutoFeeUpdated(oldFee, _newFeeBps);
    }

    /**
     * @notice Authorizes or revokes a token as a fee payment method.
     * @param token Address of the token.
     * @param status true = allowed, false = blocked.
     */
    function setAcceptedFeeToken(address token, bool status) external onlyOwner {
        if (token == address(0)) revert InvalidFeeToken();
        acceptedFeeTokens[token] = status;
        emit FeeTokenUpdated(token, status);
    }
}
