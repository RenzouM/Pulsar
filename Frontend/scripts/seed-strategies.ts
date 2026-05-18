/**
 * Seed script for Firestore strategies collection
 * Run with: npx tsx scripts/seed-strategies.ts
 */

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as path from 'path';

// Load environment variables
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env.local') });

const strategies = [
  {
    id: "S1_collateral_boost",
    name: "Collateral Boost",
    alias: "Mean Reversion",
    type: "static",
    usesFlashloan: false,
    requiresWalletFunds: true,
    description: "Buy the dip — swaps stablecoins to collateral to lower avg entry price and boost HF.",
  },
  {
    id: "S2_flashloan_deleverage",
    name: "Flashloan Deleverage",
    alias: "Autosave",
    type: "dynamic",
    usesFlashloan: true,
    requiresWalletFunds: false,
    description: "Self-contained position reduction using flashloans. No external capital needed.",
  },
  {
    id: "S3_stablecoin_shield",
    name: "Stablecoin Shield",
    alias: "Panic Button",
    type: "dynamic",
    usesFlashloan: true,
    requiresWalletFunds: false,
    description: "Emergency retreat — swaps volatile collateral to stables to freeze portfolio value.",
  },
  {
    id: "S4_debt_repayment",
    name: "Debt Repayment",
    alias: "Profit Taker",
    type: "dynamic",
    usesFlashloan: false,
    requiresWalletFunds: false,
    description: "Uses appreciated collateral to pay down debt and lock in gains.",
  },
  {
    id: "S5_maverick_chaser",
    name: "Maverick Chaser",
    alias: "Momentum Switch",
    type: "dynamic",
    usesFlashloan: true,
    requiresWalletFunds: false,
    description: "Swaps failing collateral to a high-momentum asset. Aggressive, opt-in only.",
  },
  {
    id: "S6_delta_neutralizer",
    name: "Delta Neutralizer",
    alias: "The Flip",
    type: "dynamic",
    usesFlashloan: true,
    requiresWalletFunds: false,
    description: "Restructures debt denomination to match collateral, achieving delta neutrality.",
  },
];

async function seedStrategies() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  
  if (!projectId) {
    console.error("FIREBASE_PROJECT_ID environment variable is not set");
    process.exit(1);
  }

  // Initialize Firebase
  if (getApps().length === 0) {
    initializeApp({
      credential: cert({ projectId }),
    });
  }

  const db = getFirestore();

  console.log("Seeding strategies to Firestore...");
  
  for (const strategy of strategies) {
    const docRef = db.collection('strategies').doc(strategy.id);
    await docRef.set(strategy);
    console.log(`  ✓ Seeded: ${strategy.id} - ${strategy.name}`);
  }

  console.log("\nDone! Seeded 6 strategies.");
}

seedStrategies().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
