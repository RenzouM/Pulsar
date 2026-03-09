# PULSAR 🌪️

PULSAR is a decentralized protection protocol built on Avalanche, designed to safeguard DeFi positions against volatility and liquidation risks.

## Project Structure

This repository contains:
- `Contracts/`: Smart contracts implemented in Solidity using **Foundry** and **Hardhat**.
- `Frontend/`: Modern web interface built with **Next.js 15**, **Thirdweb SDK**, and **Tailwind CSS**.

---

## 🛠️ Smart Contracts (`/Contracts`)

The core logic of PULSAR resides in its strategies which automate risk management.

### Prerequisites
- [Foundry](https://book.getfoundry.sh/getting-started/installation) (for tests)
- [Node.js](https://nodejs.org/) & npm

### Installation
```bash
cd Contracts
npm install
forge install
```

### Running Tests
We use Foundry for high-performance testing and Hardhat for specific integration scenarios.

**Run Foundry Tests (Unit):**
```bash
npm run test
```

**Run Fork Tests (Avalanche Mainnet):**
Many strategies require forking the Avalanche C-Chain to interact with real protocols.
```bash
npm run test:fork
```

**Run Hardhat Tests:**
```bash
npm run test:hardhat
```

**Run Project Demo:**
Executes a demonstration script of the protocol's flows.
```bash
npm run demo
```

**Check Coverage:**
```bash
npm run coverage:core
```

---

## 💻 Frontend (`/Frontend`)

A premium dashboard to manage your protected positions.

### Prerequisites
- Node.js 18+
- npm

### Installation
```bash
cd Frontend
npm install
```

### Development
Wait for the development server to start and visit `http://localhost:3000`.
```bash
npm run dev
```

### Environment Setup
Create a `.env.local` file in the `Frontend` directory based on common Next.js/Thirdweb requirements:
```env
NEXT_PUBLIC_THIRDWEB_CLIENT_ID=your_client_id
```

---

## 🛡️ Key Strategies Included
- **Stablecoin Shield**: Protects against depegging events.
- **Flashloan Deleverage**: Automates debt reduction using flashloans to prevent liquidation.
- **Collateral Boost**: Increases health factors during market drops.
- **Debt Repayment**: Scheduled or rule-based debt clearing.

---

## 📜 License
ISC License
