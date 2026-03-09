/**
 * PULSAR MVP Demo — Avalanche Mainnet Fork
 *
 * This script creates a leveraged Aave V3 position from scratch on a
 * forked Avalanche C-Chain. By using EVM snapshots, we can sequentially
 * demonstrate 3 different Pulsar rescue strategies on the same initial setup!
 *
 * Flow:
 *   1. Create highly leveraged position: Deposit 100 WAVAX, Borrow 95% max USDC.
 *   2. Demo 1 (Collateral Boost): Crash 10%, Inject USDC, Swap to WAVAX, Deposit.
 *   3. Demo 2 (Flashloan Deleverage): Crash 10%, Flashloan USDC, Repay Debt, Withdraw WAVAX, Swap.
 *   4. Demo 3 (Stablecoin Shield): Crash 10%, Flashloan USDC, Deposit USDC, Withdraw WAVAX, Swap.
 *
 * Usage:
 *   npm run demo
 */

import hre from "hardhat";
const { ethers } = hre;

const AAVE_POOL = "0x794a61358D6845594F94dc1DB02A252b5b4814aD";
const AAVE_ORACLE = "0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C";
const AAVE_POOL_DATA_PROVIDER = "0x243Aa95cAC2a25651eda86e80bEe66114413c43b";

const WAVAX = "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7";
const USDC = "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E";
const aWAVAX_ADDRESS = "0x6d80113e533a2C0fe82EaBD35f1875DcEA89Ea97";
const aUSDC_ADDRESS = "0x625E7708f30cA75bfd92586e17077590C60eb4cD";

// ─── Minimal ABIs ────────────────────────────────────────────────────
const POOL_ABI = [
  "function getUserAccountData(address user) view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)",
  "function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode)",
  "function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf)",
  "function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) returns (uint256)",
];

const ORACLE_ABI = [
  "function getAssetPrice(address asset) view returns (uint256)",
  "function getSourceOfAsset(address asset) view returns (address)",
];

const CHAINLINK_AGG_ABI = [
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
];

const WAVAX_ABI = [
  "function deposit() payable",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address recipient, uint256 amount) returns (bool)",
];

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address recipient, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
];

const DATA_PROVIDER_ABI = [
  "function getUserReserveData(address asset, address user) view returns (uint256 currentATokenBalance, uint256 currentStableDebtTokenBalance, uint256 currentVariableDebtTokenBalance, uint256 principalStableDebtBalance, uint256 scaledVariableDebtBalance, uint256 stableBorrowRate, uint256 liquidityRate, uint40 stableRateLastUpdated, bool usageAsCollateralEnabled)",
];

// ─── Helpers ─────────────────────────────────────────────────────────
function formatHF(hf) {
  return Number(ethers.formatUnits(hf, 18)).toFixed(4);
}
function formatUSD(value) {
  return Number(ethers.formatUnits(value, 8)).toFixed(2);
}

function hfStatus(hf) {
  const val = Number(ethers.formatUnits(hf, 18));
  if (val > 2) return "🟢 SAFE";
  if (val > 1.5) return "🟡 WATCH";
  if (val > 1.2) return "🟠 WARNING";
  if (val > 1.05) return "🔴 DANGER";
  if (val > 1.0) return "🔴 CRITICAL";
  return "💀 LIQUIDATABLE";
}

async function printPosition(pool, user, label) {
  const data = await pool.getUserAccountData(user);
  const hf = formatHF(data.healthFactor);
  const status = hfStatus(data.healthFactor);

  console.log(`\n  ${label}`);
  console.log(`  Collateral:       $${formatUSD(data.totalCollateralBase)}`);
  console.log(`  Debt:             $${formatUSD(data.totalDebtBase)}`);
  console.log(`  Health Factor:    ${hf}  ${status}\n`);
  return data;
}

async function crashPrice(oracle, percentage) {
  console.log(`\n⚡ Simulating a ${percentage}% AVAX price crash...`);
  const avaxSource = await oracle.getSourceOfAsset(WAVAX);
  const aggregator = new ethers.Contract(
    avaxSource,
    CHAINLINK_AGG_ABI,
    ethers.provider,
  );
  const roundData = await aggregator.latestRoundData();
  const currentAnswer = roundData.answer;
  const decimals = await aggregator.decimals();

  const priceBefore = Number(currentAnswer) / 10 ** Number(decimals);
  console.log(`  Price before: $${priceBefore.toFixed(2)}`);

  const multiplier = BigInt(100 - percentage);
  const crashedPrice = (currentAnswer * multiplier) / 100n;
  const priceAfter = Number(crashedPrice) / 10 ** Number(decimals);
  console.log(
    `  Price after crash: $${priceAfter.toFixed(2)} (-${percentage}%)`,
  );

  const MockFactory = await ethers.getContractFactory(
    "MockChainlinkAggregator",
  );
  const mockAgg = await MockFactory.deploy(crashedPrice, Number(decimals));
  await mockAgg.waitForDeployment();
  const mockAddress = await mockAgg.getAddress();

  const oracleSlot = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "uint256"],
      [WAVAX, 0],
    ),
  );

  await hre.network.provider.send("hardhat_setStorageAt", [
    AAVE_ORACLE,
    oracleSlot,
    ethers.zeroPadValue(mockAddress, 32),
  ]);

  return { priceBefore, priceAfter };
}

async function stealUSDC(recipient, amountFormatted) {
  await hre.network.provider.request({
    method: "hardhat_impersonateAccount",
    params: [aUSDC_ADDRESS],
  });
  await hre.network.provider.send("hardhat_setBalance", [
    aUSDC_ADDRESS,
    "0x1000000000000000000",
  ]);
  const aUsdcSigner = await ethers.getSigner(aUSDC_ADDRESS);
  const usdcForRouter = new ethers.Contract(USDC, ERC20_ABI, aUsdcSigner);
  await usdcForRouter.transfer(
    recipient,
    ethers.parseUnits(amountFormatted, 6),
  );
}

async function setupGuardian(demoAddress) {
  const GuardianFactory = await ethers.getContractFactory("PulsarGuardian");
  const guardian = await GuardianFactory.deploy(demoAddress);
  await guardian.waitForDeployment();
  return guardian;
}

async function printSummary(
  title,
  priceBefore,
  priceAfter,
  percentage,
  hfInitial,
  hfCrash,
  hfFinal,
) {
  console.log("┌─────────────────────────────────────────────────┐");
  console.log(`│ ${title.padEnd(47)} │`);
  console.log("├─────────────────────────────────────────────────┤");
  console.log(
    `│  AVAX price:     $${priceBefore.toFixed(2)} → $${priceAfter.toFixed(
      2,
    )} (-${percentage}%)          │`,
  );
  console.log(
    `│  HF (initial):   ${hfInitial.toFixed(2)} 🔴 DANGER                │`,
  );
  console.log(
    `│  HF (crash):     ${hfCrash.toFixed(2)} 💀 LIQUIDATABLE           │`,
  );
  console.log(
    `│  HF (rescued):   ${hfFinal.toFixed(2)} 🛡️  SAVED                 │`,
  );
  console.log("└─────────────────────────────────────────────────┘\n");
}

// ─── Demonstrations ──────────────────────────────────────────────────

// Strategy 1 — Collateral Boost
async function demoStrategy1(demoWallet, pool, oracle) {
  console.log("\n" + "═".repeat(60));
  console.log("💎 DEMO 1: Strategy 1 — Collateral Boost");
  console.log("═".repeat(60));
  console.log("  Action: Inject USDC from wallet → Swap to WAVAX → Deposit");

  const demoAddress = await demoWallet.getAddress();

  const initData = await pool.getUserAccountData(demoAddress);
  const hfInitial = Number(ethers.formatUnits(initData.healthFactor, 18));

  const { priceBefore, priceAfter } = await crashPrice(oracle, 10);
  const crashData = await printPosition(pool, demoAddress, "💥 AFTER CRASH");
  const hfCrash = Number(ethers.formatUnits(crashData.healthFactor, 18));

  await stealUSDC(demoAddress, "1000"); // User has 1000 USDC extra to save position

  const MockRouterFactory = await ethers.getContractFactory("MockSwapRouter");
  const mockRouter = await MockRouterFactory.deploy(1000, 6, 18); // 1 USDC -> 0.1 WAVAX
  await mockRouter.waitForDeployment();
  const mockRouterAddress = await mockRouter.getAddress();

  // Provide liquidity to MockRouter
  const supplyAmount = ethers.parseEther("1000");
  const wavax = new ethers.Contract(WAVAX, WAVAX_ABI, demoWallet);
  await wavax.deposit({ value: supplyAmount });
  await wavax.transfer(mockRouterAddress, supplyAmount);

  const guardian = await setupGuardian(demoAddress);
  const guardianAddress = await guardian.getAddress();

  const StrategyFactory = await ethers.getContractFactory(
    "CollateralBoostStrategy",
  );
  const strategy = await StrategyFactory.deploy(
    AAVE_POOL,
    mockRouterAddress,
    guardianAddress,
  );
  await strategy.waitForDeployment();
  const strategyAddress = await strategy.getAddress();

  await guardian.setStrategyWhitelist(strategyAddress, true);
  await guardian.setAgentAuthorization(demoAddress, true);
  await guardian.activateGuardian(2);

  const usdc = new ethers.Contract(USDC, ERC20_ABI, demoWallet);
  await usdc.approve(strategyAddress, ethers.MaxUint256);
  await usdc.approve(guardianAddress, ethers.MaxUint256);

  const boostAmount = ethers.parseUnits("500", 6); // Inject 500 USDC
  const minAmountOut = 0n;

  const txParams = ethers.AbiCoder.defaultAbiCoder().encode(
    ["address", "address", "uint256", "uint256"],
    [USDC, WAVAX, boostAmount, minAmountOut],
  );

  console.log("\n🛡️  Pulsar Guardian activating rescue...");
  await guardian.executeStrategyAuto(
    strategyAddress,
    demoAddress,
    USDC,
    txParams,
  );
  console.log("  ✅ Position restructured successfully!");

  const finalData = await printPosition(pool, demoAddress, "✅ AFTER RESCUE");
  const hfFinal = Number(ethers.formatUnits(finalData.healthFactor, 18));

  await printSummary(
    "STRATEGY 1 SUMMARY",
    priceBefore,
    priceAfter,
    10,
    hfInitial,
    hfCrash,
    hfFinal,
  );
}

// Strategy 2 — Flashloan Deleverage
async function demoStrategy2(demoWallet, pool, oracle) {
  console.log("\n" + "═".repeat(60));
  console.log("📉 DEMO 2: Strategy 2 — Flashloan Deleverage");
  console.log("═".repeat(60));
  console.log(
    "  Action: Flashloan USDC → Repay Debt → Withdraw WAVAX → Swap to USDC → Repay FL",
  );

  const demoAddress = await demoWallet.getAddress();

  const initData = await pool.getUserAccountData(demoAddress);
  const hfInitial = Number(ethers.formatUnits(initData.healthFactor, 18));

  const { priceBefore, priceAfter } = await crashPrice(oracle, 10);
  const crashData = await printPosition(pool, demoAddress, "💥 AFTER CRASH");
  const hfCrash = Number(ethers.formatUnits(crashData.healthFactor, 18));

  const MockRouterFactory = await ethers.getContractFactory("MockSwapRouter");
  const mockRouter = await MockRouterFactory.deploy(100000, 18, 6); // 1 WAVAX -> 10 USDC
  await mockRouter.waitForDeployment();
  const mockRouterAddress = await mockRouter.getAddress();
  await stealUSDC(mockRouterAddress, "10000");

  const guardian = await setupGuardian(demoAddress);
  const guardianAddress = await guardian.getAddress();

  const StrategyFactory = await ethers.getContractFactory(
    "FlashloanDeleverageStrategy",
  );
  const strategy = await StrategyFactory.deploy(
    AAVE_POOL,
    mockRouterAddress,
    guardianAddress,
  );
  await strategy.waitForDeployment();
  const strategyAddress = await strategy.getAddress();

  await guardian.setStrategyWhitelist(strategyAddress, true);
  await guardian.setAgentAuthorization(demoAddress, true);
  await guardian.activateGuardian(2);

  const aWAVAX = new ethers.Contract(aWAVAX_ADDRESS, ERC20_ABI, demoWallet);
  await aWAVAX.approve(strategyAddress, ethers.MaxUint256);

  await stealUSDC(demoAddress, "100"); // for guardian fee
  const usdc = new ethers.Contract(USDC, ERC20_ABI, demoWallet);
  await usdc.approve(guardianAddress, ethers.MaxUint256);

  const collateralToWithdraw = ethers.parseEther("60"); // 60 WAVAX
  const flashloanAmount = 500000000n; // 500 USDC
  const minAmountOut = 0n;
  const interestRateMode = 2n;

  const txParams = ethers.AbiCoder.defaultAbiCoder().encode(
    ["address", "address", "uint256", "uint256", "uint256", "uint256"],
    [
      USDC,
      WAVAX,
      flashloanAmount,
      collateralToWithdraw,
      minAmountOut,
      interestRateMode,
    ],
  );

  console.log("\n🛡️  Pulsar Guardian activating rescue...");
  await guardian.executeStrategyAuto(
    strategyAddress,
    demoAddress,
    USDC,
    txParams,
  );
  console.log("  ✅ Position restructured successfully!");

  const finalData = await printPosition(pool, demoAddress, "✅ AFTER RESCUE");
  const hfFinal = Number(ethers.formatUnits(finalData.healthFactor, 18));

  await printSummary(
    "STRATEGY 2 SUMMARY",
    priceBefore,
    priceAfter,
    10,
    hfInitial,
    hfCrash,
    hfFinal,
  );
}

// Strategy 3 — Stablecoin Shield
async function demoStrategy3(demoWallet, pool, oracle) {
  console.log("\n" + "═".repeat(60));
  console.log("🛡️  DEMO 3: Strategy 3 — Stablecoin Shield");
  console.log("═".repeat(60));
  console.log(
    "  Action: Flashloan USDC → Deposit USDC to boost HF → Withdraw WAVAX → Swap to USDC → Repay FL",
  );

  const demoAddress = await demoWallet.getAddress();

  const initData = await pool.getUserAccountData(demoAddress);
  const hfInitial = Number(ethers.formatUnits(initData.healthFactor, 18));

  const { priceBefore, priceAfter } = await crashPrice(oracle, 10);
  const crashData = await printPosition(pool, demoAddress, "💥 AFTER CRASH");
  const hfCrash = Number(ethers.formatUnits(crashData.healthFactor, 18));

  const MockRouterFactory = await ethers.getContractFactory("MockSwapRouter");
  const mockRouter = await MockRouterFactory.deploy(110000, 18, 6); // 1 WAVAX -> 11 USDC
  await mockRouter.waitForDeployment();
  const mockRouterAddress = await mockRouter.getAddress();
  await stealUSDC(mockRouterAddress, "10000");

  const guardian = await setupGuardian(demoAddress);
  const guardianAddress = await guardian.getAddress();

  const StrategyFactory = await ethers.getContractFactory(
    "StablecoinShieldStrategy",
  );
  const strategy = await StrategyFactory.deploy(
    AAVE_POOL,
    mockRouterAddress,
    guardianAddress,
  );
  await strategy.waitForDeployment();
  const strategyAddress = await strategy.getAddress();

  await guardian.setStrategyWhitelist(strategyAddress, true);
  await guardian.setAgentAuthorization(demoAddress, true);
  await guardian.activateGuardian(2);

  const aWAVAX = new ethers.Contract(aWAVAX_ADDRESS, ERC20_ABI, demoWallet);
  const aUSDC = new ethers.Contract(aUSDC_ADDRESS, ERC20_ABI, demoWallet);
  await aWAVAX.approve(strategyAddress, ethers.MaxUint256);
  await aUSDC.approve(strategyAddress, ethers.MaxUint256);

  await stealUSDC(demoAddress, "100"); // for guardian fee
  const usdc = new ethers.Contract(USDC, ERC20_ABI, demoWallet);
  await usdc.approve(guardianAddress, ethers.MaxUint256);

  const volatileAmount = ethers.parseEther("99");
  const flashloanAmount = 1000000000n; // 1000 USDC
  const minStableOut = 0n;

  const txParams = ethers.AbiCoder.defaultAbiCoder().encode(
    ["address", "address", "uint256", "uint256", "uint256"],
    [WAVAX, USDC, volatileAmount, flashloanAmount, minStableOut],
  );

  console.log("\n🛡️  Pulsar Guardian activating rescue...");
  const tx = await guardian.executeStrategyAuto(
    strategyAddress,
    demoAddress,
    USDC,
    txParams,
  );
  const receipt = await tx.wait();

  const executeEvent = receipt.logs.find(
    (log) => log.fragment && log.fragment.name === "StrategyExecutedAuto",
  );
  if (executeEvent) {
    console.log(
      `  💸 Guardian Fee Paid: ${ethers.formatUnits(
        executeEvent.args[3],
        6,
      )} USDC`,
    );
  }

  console.log("  ✅ Position restructured successfully!");

  const finalData = await printPosition(pool, demoAddress, "✅ AFTER RESCUE");
  const hfFinal = Number(ethers.formatUnits(finalData.healthFactor, 18));

  await printSummary(
    "STRATEGY 3 SUMMARY",
    priceBefore,
    priceAfter,
    10,
    hfInitial,
    hfCrash,
    hfFinal,
  );
}

// ─── Main Execution ──────────────────────────────────────────────────
async function main() {
  console.log("\n🚀 PULSAR MVP DEMO — Avalanche Mainnet Fork");
  console.log("   Everything runs locally. No real funds are used.\n");

  const [demoWallet] = await ethers.getSigners();
  const demoAddress = await demoWallet.getAddress();
  console.log(`📍 Demo wallet: ${demoAddress}`);

  const pool = new ethers.Contract(AAVE_POOL, POOL_ABI, demoWallet);
  const oracle = new ethers.Contract(AAVE_ORACLE, ORACLE_ABI, ethers.provider);

  // STEP 1: Create Leveraged Position (Once)
  console.log("\n📦 STEP 1: Creating a leveraged Aave V3 position...");
  const supplyAmount = ethers.parseEther("100");
  const wavax = new ethers.Contract(WAVAX, WAVAX_ABI, demoWallet);
  await wavax.deposit({ value: supplyAmount });
  await wavax.approve(AAVE_POOL, supplyAmount);
  await pool.supply(WAVAX, supplyAmount, demoAddress, 0);

  let accountData = await pool.getUserAccountData(demoAddress);
  const maxBorrow = accountData.availableBorrowsBase;
  const borrowUSD = (maxBorrow * 95n) / 100n;
  const borrowAmount = borrowUSD / 100n;
  await pool.borrow(USDC, borrowAmount, 2, 0, demoAddress);

  await printPosition(
    pool,
    demoAddress,
    "📊 INITIAL POSITION CREATED — High Leverage, Tight HF",
  );

  // Run demos using EVM snapshots so each strategy starts from the EXACT SAME initial position setup
  let snapshotId = await hre.network.provider.send("evm_snapshot", []);

  await demoStrategy1(demoWallet, pool, oracle);

  // Revert state back & snapshot again
  await hre.network.provider.send("evm_revert", [snapshotId]);
  snapshotId = await hre.network.provider.send("evm_snapshot", []);

  await demoStrategy2(demoWallet, pool, oracle);

  // Revert state back & snapshot again
  await hre.network.provider.send("evm_revert", [snapshotId]);
  snapshotId = await hre.network.provider.send("evm_snapshot", []);

  await demoStrategy3(demoWallet, pool, oracle);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
