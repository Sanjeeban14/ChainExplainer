# ChainExplainer

ChainExplainer is a full-stack Ethereum transaction explorer and explainer built with React on the frontend and Node.js/Express on the backend. It lets users enter a transaction hash or wallet address and receive a human-friendly explanation of what happened, including transaction type, token movement, swap activity, and basic risk warnings.

## What it does

- Explains Ethereum transactions in simple language
- Supports wallet-address lookup for recent transactions
- Identifies common transaction types such as:
  - ETH transfers
  - token transfers
  - approvals
  - swaps
  - NFT transfers
  - contract interactions
- Highlights possible risk signals such as:
  - unlimited approvals
  - unknown contracts
  - high-value transfers
- Provides a clean, modern UI with basic and advanced views

## Tech stack

- Frontend: React, Tailwind CSS, React Scripts
- Backend: Node.js, Express
- Blockchain data: Etherscan API
- Other libraries: Axios, dotenv, CORS

## Project structure

```text
backend/
  etherscan.js      # Etherscan API helper functions
  explainer.js      # Transaction classification and explanation logic
  server.js         # Express API server

frontend/
  src/
    components/     # UI components
    pages/          # Pages such as Home
    services/       # API calls to the backend
    utils/          # Helper functions
```

## Prerequisites

Before running the project, make sure you have:

- Node.js 18+ installed
- npm installed
- An Etherscan API key

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/Sanjeeban14/ChainExplainer
cd ChainExplainer
```

### 2. Backend setup

```bash
cd backend
npm install
```

Create a `.env` file inside the `backend` folder:

```env
PORT=5000
ETHERSCAN_API_KEY=your_etherscan_api_key_here
```

Run the backend server:

```bash
node server.js
```

The backend will start on:

```text
http://localhost:5000
```

### 3. Frontend setup

Open a new terminal and run:

```bash
cd frontend
npm install
npm start
```

The frontend will start on:

```text
http://localhost:3000
```

## API endpoints

The backend exposes the following routes:

- `GET /health` - health check
- `GET /transactions/:address` - fetch recent transactions for an address
- `GET /explain/:address` - explain recent transactions for an address
- `GET /transaction/:hash` - fetch a single transaction by hash
- `GET /explain_tx/:hash` - explain a single transaction
- `GET /internal/:hash` - fetch internal transactions for a hash
- `GET /explain_internaltx/:hash` - explain internal transactions
- `GET /analyze/:hash` - analyze a transaction and return a summary with risk data

## How to use

1. Open the frontend in your browser.
2. Paste either:
   - a transaction hash, or
   - a wallet address
3. The app will fetch data from the backend and show a readable explanation.

## Notes

- The app currently targets Ethereum mainnet data via Etherscan.
- A valid Etherscan API key is required for the backend to work.
- Some advanced transaction parsing depends on the availability of transaction logs and internal transactions.

