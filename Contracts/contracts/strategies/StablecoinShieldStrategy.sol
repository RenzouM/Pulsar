// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces
/**
 * @title StablecoinShieldStrategy
 * @notice Strategy 3 — "Stablecoin Shield" / "Panic Button"
 *         Type: STATIC
 *
 *         Logic (atomic transaction):
 *         1. Flashloan to cover the operation.
 *         2. Withdraw volatile collateral from user (e.g., WBTC, ETH).
 *         3. Swap: Volatile asset → Stablecoin (WBTC → USDC).
 *         4. Deposit stablecoin as new collateral.
 *         5. Repay flashloan with remaining funds.
 *
 *         Result: HF becomes very safe because the collateral is now stable.
 *                 Portfolio value is "frozen" (effective stop-loss).
 *
 * @dev    Params (abi.encode):
 *         - address volatileAsset:    Volatile token to withdraw (WETH, WAVAX, WBTC).
 *         - address stablecoin:      Destination stable token (USDC, USDT).
 *         - uint256 volatileAmount:  Amount of volatile collateral to convert.
 *         - uint256 flashLoanAmount: Amount of stablecoin to flashloan to maintain HF.
 *         - uint256 minStableOut:    Slippage protection for the swap.
 */
contract StablecoinShieldStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    struct ShieldData {
        address user;
        address volatileAsset;
        address stablecoin;
        uint256 volatileAmount;
        uint256 minStableOut;
    }

    error OnlyGuardian();
    error OnlyAavePool();
    error FlashLoanFailed();

    modifier onlyGuardian() {
        if (msg.sender != guardian) revert OnlyGuardian();
        _;
    }

    constructor(
        address _aavePool,
        address _swapRouter,
        address _guardian
    ) {
        aavePool = IPool(_aavePool);
        flashLoanPool = IPoolFlashLoan(_aavePool);
        swapRouter = ISwapRouter(_swapRouter);
        guardian = _guardian;
    }

    /// @inheritdoc IPulsarStrategy
    function execute(
        address user,
        bytes calldata params
    ) external onlyGuardian returns (uint256 amountProcessed) {
        (
            address volatileAsset,
            address stablecoin,
            uint256 volatileAmount,
            uint256 flashLoanAmount,
            uint256 minStableOut
        ) = abi.decode(params, (address, address, uint256, uint256, uint256));

        bytes memory flashParams = abi.encode(
            ShieldData({
                user: user,
                volatileAsset: volatileAsset,
                stablecoin: stablecoin,
                volatileAmount: volatileAmount,
                minStableOut: minStableOut
            })
        );

        // Request flashloan in stablecoin
        flashLoanPool.flashLoanSimple(
            address(this),
            stablecoin,
            flashLoanAmount,
            flashParams,
            0
        );

        return flashLoanAmount;
    }

    /**
     * @notice Flashloan callback.
     * @dev    Executes the shield logic atomically.
     */
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        if (msg.sender != address(aavePool)) revert OnlyAavePool();
        if (initiator != address(this)) revert FlashLoanFailed();

        ShieldData memory data = abi.decode(params, (ShieldData));

        // 1. Supply flashloan as collateral to be able to withdraw volatile asset
        //    (if HF is too low, we couldn't withdraw without depositing first)
        IERC20(data.stablecoin).approve(address(aavePool), amount);
        aavePool.supply(data.stablecoin, amount, data.user, 0);

        // 2. Withdraw volatile collateral from user
        //    NOTE: User must have given credit delegation to this contract
        //    and approved the withdrawal, though in Aave V3 withdrawals to third parties
        //    now require approval from the aToken or similar
        //    (In Aave V3, if one calls withdraw instead of the user, the user needs to have given `approve` on the aToken to this contract).

        // Assuming we have approval to spend aToken:
        // We have the user send us the aToken or withdraw on their behalf if we can:
        address aTokenVolatile = _getAToken(data.volatileAsset);
        IERC20(aTokenVolatile).transferFrom(data.user, address(this), data.volatileAmount);

        // Now the contract burns its own aToken to withdraw the underlying token
        uint256 withdrawn = aavePool.withdraw(
            data.volatileAsset,
            data.volatileAmount,
            address(this)
        );

        // 3. Swap: Volatile → Stablecoin (e.g., WAVAX → USDC)
        address[] memory path = new address[](2);
        path[0] = data.volatileAsset;
        path[1] = data.stablecoin;

        IERC20(data.volatileAsset).approve(address(swapRouter), withdrawn);

        uint256[] memory amounts = swapRouter.swapExactTokensForTokens(
            withdrawn,
            data.minStableOut,
            path,
            address(this),
            block.timestamp + 300
        );
        uint256 stableReceived = amounts[amounts.length - 1];

        // 4. Calculate deficit to repay flashloan
        uint256 totalOwed = amount + premium;

        // Since we took a large flashloan (e.g., 600 USDC) but the swap maybe returned 350 USDC
        // We need to withdraw the difference from the user's collateral (since we advanced 600 USDC in step 1)
        if (totalOwed > stableReceived) {
            uint256 shortfall = totalOwed - stableReceived;
            // We need user approval (on aToken of the stablecoin) to withdraw this difference
            address aTokenStable = _getAToken(data.stablecoin);
            IERC20(aTokenStable).transferFrom(data.user, address(this), shortfall);

            aavePool.withdraw(data.stablecoin, shortfall, address(this));
        } else if (stableReceived > totalOwed) {
            // If for some reason we got more than borrowed, we return it to the user by depositing it
            uint256 remainder = stableReceived - totalOwed;
            IERC20(data.stablecoin).approve(address(aavePool), remainder);
            aavePool.supply(data.stablecoin, remainder, data.user, 0);
        }

        // 5. Approve flashloan repayment
        IERC20(asset).approve(address(aavePool), totalOwed);

        // Guardian will charge its fee from the user's wallet because we return `data.volatileAmount`
        return true;
    }

    // Generic helper to find the aToken
    function _getAToken(address asset) internal view returns (address) {
        if (asset == 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7) {
            return 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97; // aWAVAX
        } else if (asset == 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E) {
            return 0x625E7708f30cA75bfd92586e17077590C60eb4cD; // aUSDC
        }
        return address(0);
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Stablecoin Shield";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 3;
    }
}
