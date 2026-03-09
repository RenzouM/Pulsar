// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IPulsarStrategy
 * @notice Interface común que todos los contratos de estrategia de PULSAR deben implementar.
 *         El PulsarGuardian llama a `execute()` de forma genérica, sin importar qué estrategia sea.
 *
 * @dev Cada estrategia recibe los parámetros necesarios en `params` (codificados con abi.encode)
 *      porque cada una necesita datos diferentes. La interfaz es uniforme para que el Guardian
 *      no necesite saber los detalles internos de cada estrategia.
 */
interface IPulsarStrategy {
    /**
     * @notice Ejecuta la lógica de la estrategia para un usuario específico.
     * @param user          La dirección del usuario cuya posición se protege.
     * @param params        Datos extra codificados en bytes (abi.encode) que cada estrategia 
     *                      decodifica según sus necesidades internas.
     * @return amountProcessed  La cantidad total procesada (en token de deuda), utilizada por
     *                          el Guardian para calcular el fee de éxito (0.5%).
     */
    function execute(
        address user,
        bytes calldata params
    ) external returns (uint256 amountProcessed);

    /**
     * @notice Devuelve el nombre legible de la estrategia.
     * @return Nombre de la estrategia (ej: "Collateral Boost", "Flashloan Deleverage").
     */
    function name() external pure returns (string memory);

    /**
     * @notice Devuelve el ID numérico único de la estrategia.
     * @return ID de la estrategia (1-6).
     */
    function strategyId() external pure returns (uint8);
}
