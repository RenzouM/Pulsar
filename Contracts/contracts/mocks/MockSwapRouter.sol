// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title MockSwapRouter
 * @notice Simulates a DEX swap router for strategy testing.
 *         Instead of doing a real swap, it burns the input token and
 *         mints/transfers the output token at a configurable exchange rate.
 *
 * @dev For fork tests, we pre-fund this contract with output tokens
 *      so it can "pay out" the swapped amount.
 */
contract MockSwapRouter {
    /// @notice Exchange rate in basis points (10000 = 1:1)
    ///         For example, if swapping WAVAX ($9) -> USDC ($1), set rate to 90000 (9:1)
    uint256 public rate;
    uint256 public inputDecimals;
    uint256 public outputDecimals;

    constructor(uint256 _rate, uint256 _inputDecimals, uint256 _outputDecimals) {
        rate = _rate;
        inputDecimals = _inputDecimals;
        outputDecimals = _outputDecimals;
    }

    function setRate(uint256 _rate) external {
        rate = _rate;
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 /* deadline */
    ) external returns (uint256[] memory amounts) {
        require(path.length >= 2, "Invalid path");

        address tokenIn = path[0];
        address tokenOut = path[path.length - 1];

        // Pull input tokens from caller
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);

        // Calculate output: adjust for decimal differences
        // amountOut = amountIn * rate / 10000, adjusted for decimals
        uint256 amountOut;
        if (outputDecimals >= inputDecimals) {
            amountOut = (amountIn * rate * (10 ** (outputDecimals - inputDecimals))) / 10000;
        } else {
            amountOut = (amountIn * rate) / (10000 * (10 ** (inputDecimals - outputDecimals)));
        }

        require(amountOut >= amountOutMin, "Insufficient output");

        // Transfer output tokens to recipient
        IERC20(tokenOut).transfer(to, amountOut);

        amounts = new uint256[](path.length);
        amounts[0] = amountIn;
        amounts[path.length - 1] = amountOut;
    }
}
