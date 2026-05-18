// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/AaveV3Interfaces.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPulsarStrategy} from "../interfaces/IPulsarStrategy.sol";

// Minimal Aave V3 interfaces
/**
 * @title FlashloanDeleverageStrategy
 * @notice Strategy 2 — "Flashloan Deleverage" / "Autosave"
 *         Type: STATIC
 *
 *         Logic (atomic transaction):
 *         1. Flashloan the debt asset (e.g., 1,000 USDC).
 *         2. Repays part of the user's debt → debt decreases.
 *         3. Protocol releases withdrawal capacity.
 *         4. Withdraws a portion of collateral (e.g., ETH equivalent to ~1,005 USDC).
 *         5. Swaps withdrawn collateral → debt asset (ETH → USDC).
 *         6. Repays Flashloan + fee.
 *
 *         Result: HF rises. Position shrinks but survives.
 *         Cost: Only gas + flashloan fee (~0.05%). No external capital.
 *
 * @dev    Params (abi.encode):
 *         - address debtAsset:           Debt token (USDC).
 *         - address collateralAsset:     Collateral token (WETH, WAVAX).
 *         - uint256 flashloanAmount:     Amount to borrow via flashloan.
 *         - uint256 collateralToWithdraw: Amount of collateral to withdraw.
 *         - uint256 minAmountOut:        Slippage protection for the swap.
 *         - uint256 interestRateMode:    1 = stable, 2 = variable.
 */
contract FlashloanDeleverageStrategy is IPulsarStrategy, IFlashLoanSimpleReceiver {
    using SafeERC20 for IERC20;

    IPool public immutable aavePool;
    IPoolFlashLoan public immutable flashLoanPool;
    ISwapRouter public immutable swapRouter;
    address public immutable guardian;

    /// @dev Temporary data during flashloan execution.
    struct FlashLoanData {
        address user;
        address debtAsset;
        address collateralAsset;
        uint256 collateralToWithdraw;
        uint256 minAmountOut;
        uint256 interestRateMode;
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
            address debtAsset,
            address collateralAsset,
            uint256 flashloanAmount,
            uint256 collateralToWithdraw,
            uint256 minAmountOut,
            uint256 interestRateMode
        ) = abi.decode(params, (address, address, uint256, uint256, uint256, uint256));

        // Encode data for the flashloan callback
        bytes memory flashParams = abi.encode(
            FlashLoanData({
                user: user,
                debtAsset: debtAsset,
                collateralAsset: collateralAsset,
                collateralToWithdraw: collateralToWithdraw,
                minAmountOut: minAmountOut,
                interestRateMode: interestRateMode
            })
        );

        // Start the flashloan — the executeOperation callback runs atomically
        flashLoanPool.flashLoanSimple(
            address(this),   // receiver
            debtAsset,        // asset
            flashloanAmount,  // amount
            flashParams,      // params
            0                 // referralCode
        );

        return flashloanAmount;
    }

    /**
     * @notice Aave callback executed during the flashloan.
     * @dev    This function is called by the Aave Pool after receiving the funds.
     *         ALL LOGIC runs inside this function atomically.
     */
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        // Security: only the Aave Pool can call this callback
        if (msg.sender != address(aavePool)) revert OnlyAavePool();
        if (initiator != address(this)) revert FlashLoanFailed();

        FlashLoanData memory data = abi.decode(params, (FlashLoanData));

        // 1. Repay part of the user's debt with the flashloan funds
        //    This frees withdrawal capacity (LTV improves)
        IERC20(data.debtAsset).approve(address(aavePool), amount);
        aavePool.repay(data.debtAsset, amount, data.interestRateMode, data.user);

        // 2. Withdraw collateral using the aToken pattern
        //    The user transfers their aTokens to this contract, which then burns them
        //    to obtain the underlying token (requires prior user approval)
        address aTokenCollateral = _getAToken(data.collateralAsset);
        IERC20Minimal(aTokenCollateral).transferFrom(
            data.user,
            address(this),
            data.collateralToWithdraw
        );
        uint256 withdrawn = aavePool.withdraw(
            data.collateralAsset,
            data.collateralToWithdraw,
            address(this)
        );

        // 3. Swap: Collateral → Debt asset (e.g., ETH → USDC)
        address[] memory path = new address[](2);
        path[0] = data.collateralAsset;
        path[1] = data.debtAsset;

        IERC20(data.collateralAsset).approve(address(swapRouter), withdrawn);

        swapRouter.swapExactTokensForTokens(
            withdrawn,
            data.minAmountOut,
            path,
            address(this),
            block.timestamp + 300
        );

        // 4. Repay flashloan + premium
        uint256 totalOwed = amount + premium;
        IERC20(asset).approve(address(aavePool), totalOwed);

        return true;
    }

    /// @dev Returns the aToken address for a given asset on Avalanche C-Chain.
    function _getAToken(address asset) internal pure returns (address) {
        if (asset == 0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7) {
            return 0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97; // aWAVAX
        } else if (asset == 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E) {
            return 0x625E7708f30cA75bfd92586e17077590C60eb4cD; // aUSDC
        } else if (asset == 0x50b7545627a5162F82A992c33b87aDc75187B218) {
            return 0x078f358208685046a11C85e8ad32895DED33A249; // aWBTC
        } else if (asset == 0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB) {
            return 0xe50fA9b3c56FfB159cB0FCA61F5c9D750e8128c8; // aWETH
        }
        return address(0);
    }

    /// @inheritdoc IPulsarStrategy
    function name() external pure returns (string memory) {
        return "Flashloan Deleverage";
    }

    /// @inheritdoc IPulsarStrategy
    function strategyId() external pure returns (uint8) {
        return 2;
    }
}
