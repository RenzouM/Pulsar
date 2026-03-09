const { ethers } = require("ethers");
const provider = new ethers.JsonRpcProvider("https://api.avax.network/ext/bc/C/rpc");
async function main() {
  const USDC = "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E";
  const aToken = "0x625E7708f30cA75bfd92586e17077590C60eb4cD"; // has lots of USDC
  for (let i = 0; i < 20; i++) {
    const slot = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["address", "uint256"], [aToken, i]));
    const val = await provider.getStorage(USDC, slot);
    if (val !== "0x" && val !== "0x0000000000000000000000000000000000000000000000000000000000000000") {
      console.log(`Slot ${i}: ${val}`);
    }
  }
}
main();
