#!/bin/bash
#
# PULSAR MVP DEMO — Avalanche Mainnet Fork using Anvil
#
# This script:
#   1. Starts an Anvil fork of Avalanche C-Chain mainnet
#   2. Runs the demo script against the fork
#   3. Cleans up the Anvil process
#
# Usage: bash scripts/run-demo.sh
#

set -e

AVALANCHE_RPC=${AVALANCHE_RPC_URL:-"https://api.avax.network/ext/bc/C/rpc"}
ANVIL_PORT=8545

echo ""
echo "🚀 PULSAR MVP DEMO — Starting Avalanche Mainnet Fork"
echo "═══════════════════════════════════════════════════════"
echo ""

# Start Anvil fork in background
echo "⏳ Forking Avalanche C-Chain via Anvil..."
anvil --fork-url "$AVALANCHE_RPC" \
      --port $ANVIL_PORT \
      --chain-id 43114 \
      --silent &

ANVIL_PID=$!

# Wait for Anvil to be ready
sleep 3

# Check if Anvil started successfully
if ! kill -0 $ANVIL_PID 2>/dev/null; then
  echo "❌ Failed to start Anvil. Check your RPC URL."
  exit 1
fi

echo "✅ Anvil fork running on http://localhost:$ANVIL_PORT (PID: $ANVIL_PID)"
echo ""

# Run the demo script using Hardhat with localhost network
npx hardhat run scripts/demo-fork.js --network localhost

# Cleanup
echo ""
echo "🧹 Shutting down Anvil fork..."
kill $ANVIL_PID 2>/dev/null || true
echo "✅ Done!"
