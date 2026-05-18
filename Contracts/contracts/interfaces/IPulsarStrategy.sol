// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IPulsarStrategy
 * @notice Common interface that all PULSAR strategy contracts must implement.
 *         PulsarGuardian calls `execute()` generically, regardless of which strategy it is.
 *
 * @dev Each strategy receives necessary parameters in `params` (encoded with abi.encode)
 *      because each needs different data. The interface is uniform so the Guardian
 *      doesn't need to know the internal details of each strategy.
 */
interface IPulsarStrategy {
    /**
     * @notice Executes the strategy logic for a specific user.
     * @param user          The address of the user whose position is being protected.
     * @param params        Extra data encoded in bytes (abi.encode) that each strategy
     *                      decodes according to its internal needs.
     * @return amountProcessed  Total amount processed (in debt token), used by
     *                          the Guardian to calculate the success fee (0.5%).
     */
    function execute(
        address user,
        bytes calldata params
    ) external returns (uint256 amountProcessed);

    /**
     * @notice Returns the human-readable name of the strategy.
     * @return Name of the strategy (e.g., "Collateral Boost", "Flashloan Deleverage").
     */
    function name() external pure returns (string memory);

    /**
     * @notice Returns the unique numeric ID of the strategy.
     * @return Strategy ID (1-6).
     */
    function strategyId() external pure returns (uint8);
}
