// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MockChainlinkAggregator
 * @notice A minimal Chainlink aggregator mock used exclusively for
 *         Pulsar's fork-based testing. It returns a fixed price that
 *         can be set at deploy time or updated later by the owner.
 *
 *         This allows us to simulate price crashes on a forked mainnet
 *         by swapping the real Chainlink feed with this mock in the
 *         Aave Oracle.
 */
contract MockChainlinkAggregator {
    int256 private _answer;
    uint8 private _decimals;
    uint80 private _roundId;

    constructor(int256 initialAnswer, uint8 initialDecimals) {
        _answer = initialAnswer;
        _decimals = initialDecimals;
        _roundId = 1;
    }

    function latestRoundData()
        external
        view
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        return (
            _roundId,
            _answer,
            block.timestamp,
            block.timestamp,
            _roundId
        );
    }

    function latestAnswer() external view returns (int256) {
        return _answer;
    }

    function decimals() external view returns (uint8) {
        return _decimals;
    }

    /// @notice Update the price (for multi-step demo scenarios)
    function setAnswer(int256 newAnswer) external {
        _answer = newAnswer;
        _roundId++;
    }
}
