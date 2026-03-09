import "@nomicfoundation/hardhat-toolbox";
import "@nomicfoundation/hardhat-foundry";
import "dotenv/config";

/** @type import('hardhat/config').HardhatUserConfig */
const config = {
  solidity: {
    version: "0.8.26",
    settings: {
      evmVersion: "cancun",
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    // Anvil fork — used for the MVP demo
    // Start with: anvil --fork-url <AVALANCHE_RPC> --chain-id 43114
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 43114,
    },
    // Hardhat's built-in network (for unit tests without fork)
    hardhat: {
      chainId: 43114,
    },
  },
};

export default config;
