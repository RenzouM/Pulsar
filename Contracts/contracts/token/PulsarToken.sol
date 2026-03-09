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
 * @notice Token de gobernanza y utilidad del protocolo PULSAR.
 *
 *         Funcionalidades:
 *         - ERC-20 estándar con 18 decimales.
 *         - Burnable: cualquier holder puede quemar sus tokens (deflación futura).
 *         - Permit (EIP-2612): firmado off-chain para approve sin gas (ideal para UX).
 *         - Mint con cap: el owner puede mintear hasta MAX_SUPPLY.
 *
 *         Casos de uso del token:
 *         1. Gobernanza — Votación en propuestas del protocolo.
 *         2. Fee discounts — Holders obtienen descuentos en fees de rescate.
 *         3. Staking — Staking de PLSR para compartir revenue del protocolo.
 *         4. Incentivos — Recompensas para usuarios activos y early adopters.
 *
 * @dev    El supply inicial se mintea al deployer. Supply adicional puede
 *         ser minteado por el owner hasta alcanzar MAX_SUPPLY, permitiendo
 *         distribución progresiva (vesting, incentivos, partnerships).
 */
contract PulsarToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
    /// @notice Supply máximo del token: 100 millones de PLSR.
    uint256 public constant MAX_SUPPLY = 100_000_000 * 10 ** 18;

    /// @notice Supply inicial minteado en deploy: 40% del max (para treasury + equipo + liquidez).
    uint256 public constant INITIAL_SUPPLY = 40_000_000 * 10 ** 18;

    // =========================================================================
    //                              ERRORS
    // =========================================================================

    /// @notice Se excede el supply máximo.
    error ExceedsMaxSupply();

    /// @notice La cantidad a mintear es cero.
    error ZeroMintAmount();

    // =========================================================================
    //                              EVENTS
    // =========================================================================

    /// @notice Emitido cuando se mintean tokens adicionales.
    event TokensMinted(address indexed to, uint256 amount);

    // =========================================================================
    //                           CONSTRUCTOR
    // =========================================================================

    /**
     * @param _treasury Dirección que recibe el supply inicial.
     *                  Típicamente un multisig o el deployer que luego distribuye.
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
     * @notice Mintea tokens adicionales hasta el MAX_SUPPLY.
     *         Solo el owner puede llamar esta función.
     *
     * @param to     Dirección que recibe los tokens.
     * @param amount Cantidad de tokens a mintear (en wei, 18 decimales).
     *
     * @dev Uso previsto: vesting schedules, incentivos de protocolo,
     *      partnership allocations, recompensas de staking.
     */
    function mint(address to, uint256 amount) external onlyOwner {
        if (amount == 0) revert ZeroMintAmount();
        if (totalSupply() + amount > MAX_SUPPLY) revert ExceedsMaxSupply();

        _mint(to, amount);
        emit TokensMinted(to, amount);
    }

    /**
     * @notice Devuelve cuántos tokens quedan por mintear.
     * @return Cantidad de tokens disponibles para futuro minteo.
     */
    function remainingMintableSupply() external view returns (uint256) {
        return MAX_SUPPLY - totalSupply();
    }
}
