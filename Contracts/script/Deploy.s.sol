// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "forge-std/console.sol";

import "../contracts/core/PulsarGuardian.sol";
import "../contracts/token/PulsarToken.sol";
import "../contracts/strategies/CollateralBoostStrategy.sol";
import "../contracts/strategies/FlashloanDeleverageStrategy.sol";
import "../contracts/strategies/StablecoinShieldStrategy.sol";
import "../contracts/strategies/DebtRepaymentStrategy.sol";
import "../contracts/strategies/MaverickChaserStrategy.sol";
import "../contracts/strategies/DeltaNeutralizerStrategy.sol";

/**
 * @title DeployScript
 * @dev Master script to deploy PULSAR contracts on EVM-compatible networks (Avalanche C-Chain / Fuji).
 *      Must be executed mapping the correct environment variables:
 *      forge script script/Deploy.s.sol --rpc-url $AVALANCHE_RPC --broadcast --verify --etherscan-api-key $SNOWTRACE_API_KEY
 */
contract DeployScript is Script {
    function run() external {
        // 1. Fetch configurations from .env
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address expectedTreasury = vm.envOr("TREASURY_ADDRESS", address(0));
        address swapRouterAddress = vm.envOr("SWAP_ROUTER", address(0xb4315e873dBcf96Ffd0acd8EA43f689D8c20fB30)); // Default: TraderJoe V2.1
        address dataProviderAddress = vm.envOr("DATA_PROVIDER", address(0));

        // Determine Aave V3 addresses based on chainId
        address aavePool;

        if (block.chainid == 43114) {
            // Avalanche C-Chain Mainnet
            aavePool = 0x794a61358D6845594F94dc1DB02A252b5b4814aD;
            if (dataProviderAddress == address(0)) {
                dataProviderAddress = 0x50ddd0Cd4266299527d25De9CBb55fE0EB8dAc30;
            }
            console.log("Deploying to Avalanche Mainnet (43114)");
        } else if (block.chainid == 43113) {
            // Avalanche Fuji Testnet
            aavePool = 0x1775ECC8362dB6CaB0c7A9C0957cF656A5276c29;
            if (dataProviderAddress == address(0)) {
                dataProviderAddress = 0x69FA688f1Dc47d4B5d8029D5A35FB7a548310654;
            }
            console.log("Deploying to Avalanche Fuji (43113)");
        } else {
            console.log("Warning: Using Mainnet addresses for unknown chain id:", block.chainid);
            aavePool = 0x794a61358D6845594F94dc1DB02A252b5b4814aD;
        }

        vm.startBroadcast(deployerPrivateKey);

        // Derive deployer address from private key
        address deployerAddress = vm.addr(deployerPrivateKey);
        
        if (expectedTreasury == address(0)) {
            expectedTreasury = deployerAddress;
            console.log("No TREASURY_ADDRESS provided, using deployer as treasury.");
        }

        console.log("========== Starting PULSAR Deployment ==========");
        console.log("Deployer:", deployerAddress);
        console.log("Treasury:", expectedTreasury);
        console.log("Aave Pool:", aavePool);
        console.log("Swap Router:", swapRouterAddress);

        // 2. Deploy PulsarToken (PLSR)
        PulsarToken token = new PulsarToken(deployerAddress);
        console.log("1. PulsarToken deployed at:", address(token));

        // 3. Deploy PulsarGuardian
        PulsarGuardian guardian = new PulsarGuardian(expectedTreasury);
        console.log("2. PulsarGuardian deployed at:", address(guardian));

        // 4. Configure Fee Tokens on the Guardian (USDC on Avalanche)
        address usdcAddress = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E;
        guardian.setAcceptedFeeToken(usdcAddress, true);
        
        // 5. Deploy Strategies
        console.log("--- Deploying Strategies ---");

        // S1: Collateral Boost
        CollateralBoostStrategy s1 = new CollateralBoostStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian),
            dataProviderAddress
        );
        guardian.setStrategyWhitelist(address(s1), true);
        console.log("S1 CollateralBoost deployed at:", address(s1));

        // S2: Flashloan Deleverage
        FlashloanDeleverageStrategy s2 = new FlashloanDeleverageStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian)
        );
        guardian.setStrategyWhitelist(address(s2), true);
        console.log("S2 FlashloanDeleverage deployed at:", address(s2));

        // S3: Stablecoin Shield
        StablecoinShieldStrategy s3 = new StablecoinShieldStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian),
            0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C // Aave Oracle Mainnet default
        );
        guardian.setStrategyWhitelist(address(s3), true);
        console.log("S3 StablecoinShield deployed at:", address(s3));

        // S4: Debt Repayment
        DebtRepaymentStrategy s4 = new DebtRepaymentStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian)
        );
        guardian.setStrategyWhitelist(address(s4), true);
        console.log("S4 DebtRepayment deployed at:", address(s4));

        // S5: Maverick Chaser
        MaverickChaserStrategy s5 = new MaverickChaserStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian),
            0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C // Aave Oracle Mainnet default
        );
        guardian.setStrategyWhitelist(address(s5), true);
        console.log("S5 MaverickChaser deployed at:", address(s5));

        // S6: Delta Neutralizer
        DeltaNeutralizerStrategy s6 = new DeltaNeutralizerStrategy(
            aavePool,
            swapRouterAddress,
            address(guardian)
        );
        guardian.setStrategyWhitelist(address(s6), true);
        console.log("S6 DeltaNeutralizer deployed at:", address(s6));

        console.log("========== Deployment Complete ==========");

        vm.stopBroadcast();
    }
}
