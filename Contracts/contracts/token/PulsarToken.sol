// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

//  ██████╗ ██╗   ██╗██╗     ███████╗ █████╗ ██████╗
//  ██╔══██╗██║   ██║██║     ██╔════╝██╔══██╗██╔══██╗
//  ██████╔╝██║   ██║██║     ███████╗███████║██████╔╝
//  ██╔═══╝ ██║   ██║██║     ╚════██║██╔══██║██╔══██╗
//  ██║     ╚██████╔╝███████╗███████║██║  ██║██║  ██║
//  ╚═╝      ╚═════╝ ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝
//
//  PULSAR Token • Governance & Utility
//  https://pulsar.finance

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title PulsarToken (PLSR)
 * @notice Governance and utility token for the PULSAR protocol.
 *
 *         Features:
 *         - Standard ERC-20 with 18 decimals.
 *         - Burnable: any holder can burn their tokens (future deflation).
 *         - Permit (EIP-2612): off-chain signing for gasless approve (ideal for UX).
 *         - Capped mint: owner can mint up to MAX_SUPPLY.
 *
 *         Token use cases:
 *         1. Governance — Voting on protocol proposals.
 *         2. Fee discounts — Holders get discounts on rescue fees.
 *         3. Staking — PLSR staking for protocol revenue sharing.
 *         4. Incentives — Rewards for active users and early adopters.
 *
 * @dev    Initial supply is minted to the deployer. Additional supply can
 *         be minted by the owner up to MAX_SUPPLY, enabling
 *         progressive distribution (vesting, incentives, partnerships).
 */
contract PulsarToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
    /// @notice Maximum token supply: 100 million PLSR.
    uint256 public constant MAX_SUPPLY = 100_000_000 * 10 ** 18;

    /// @notice Initial supply minted at deploy: 40% of max (for treasury + team + liquidity).
    uint256 public constant INITIAL_SUPPLY = 40_000_000 * 10 ** 18;

    // =========================================================================
    //                              ERRORS
    // =========================================================================

    /// @notice Max supply exceeded.
    error ExceedsMaxSupply();

    /// @notice Mint amount is zero.
    error ZeroMintAmount();

    // =========================================================================
    //                              EVENTS
    // =========================================================================

    /// @notice Emitted when additional tokens are minted.
    event TokensMinted(address indexed to, uint256 amount);

    // =========================================================================
    //                           CONSTRUCTOR
    // =========================================================================

    /**
     * @param _treasury Address that receives the initial supply.
     *                  Typically a multisig or deployer that then distributes.
     */
    constructor(address _treasury)
        ERC20("Pulsar", "PLSR")
        ERC20Permit("Pulsar")
        Ownable(msg.sender)
    {
        _mint(_treasury, INITIAL_SUPPLY);
    }

    // =========================================================================
    //                      OWNER FUNCTIONS
    // =========================================================================

    /**
     * @notice Mints additional tokens up to MAX_SUPPLY.
     *         Only the owner can call this function.
     *
     * @param to     Address that receives the tokens.
     * @param amount Amount of tokens to mint (in wei, 18 decimals).
     *
     * @dev Intended use: vesting schedules, protocol incentives,
     *      partnership allocations, staking rewards.
     */
    function mint(address to, uint256 amount) external onlyOwner {
        if (amount == 0) revert ZeroMintAmount();
        if (totalSupply() + amount > MAX_SUPPLY) revert ExceedsMaxSupply();

        _mint(to, amount);
        emit TokensMinted(to, amount);
    }

    /**
     * @notice Returns how many tokens remain to be minted.
     * @return Amount of tokens available for future minting.
     */
    function remainingMintableSupply() external view returns (uint256) {
        return MAX_SUPPLY - totalSupply();
    }
}
