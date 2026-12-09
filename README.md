# Charity Donation Tracker

A blockchain-based charity donation platform built to provide transparent donation tracking and secure charity fund management. The application connects a web interface to a Solidity smart contract deployed on the Ethereum Sepolia test network, with a backend and database for recording and retrieving donation information.

## Project Overview

The Charity Donation Tracker allows users to connect their Ethereum wallets, donate to a charity smart contract, and view donation activity. Authorized administrators can manage charity funds through the smart contract.

The project combines blockchain technology with a web application backend and database to support transparent and traceable charity fund management.

## Features

### Donation Management
- Connect an Ethereum wallet.
- Make ETH donations to the charity smart contract.
- Record and verify donation transactions.
- View donation history.

### Administrator Management
- Restrict administrative operations to authorized wallets.
- Support a maximum of three administrators.
- Allow the primary administrator to remove administrators.
- Protect administrative functions against unauthorized access.

### Charity Fund Management
- View the charity contract balance as an authorized administrator.
- Withdraw charity funds.
- Transfer charity funds to a specified recipient.
- Emit smart contract events for important transactions.

### Backend and Database
- Backend API routes for donation verification and history retrieval.
- Database integration using Prisma ORM.
- Neon PostgreSQL database support.
- Donation and withdrawal records stored for application history.

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | CSS |
| Blockchain | Solidity, Ethereum Sepolia |
| Smart Contract Development | Foundry |
| Ethereum Integration | ethers.js |
| Smart Contract Security | OpenZeppelin |
| Backend | Next.js API Routes |
| Database | PostgreSQL, Neon |
| ORM | Prisma |
| Deployment | Vercel |

## Smart Contract

**Contract:** `CharityDonationTracker.sol`

The smart contract is located in:

`contracts/src/CharityDonationTracker.sol`

The contract supports:
- Receiving charity donations.
- Tracking donation events.
- Managing authorized administrators.
- Withdrawing charity funds.
- Transferring funds to recipients.
- Protecting sensitive operations with access control and reentrancy protection.

### Contract Deployment

- Network: Ethereum Sepolia
- Contract address: `0xcae798ef46735b404c8727611f8e23affcf5fa25`

## Project Structure

```text
Tcc9--t1-cdtracker/
├── app/
│   ├── api/
│   └── ...
├── contracts/
│   ├── src/
│   │   └── CharityDonationTracker.sol
│   ├── script/
│   │   └── DeployCharityDonationTracker.s.sol
│   └── test/
│       └── CharityDonationTracker.t.sol
├── lib/
│   ├── server/
│   ├── abi/
│   └── ...
├── prisma/
│   └── schema.prisma
├── public/
├── README.md
└── package.json
```

## Getting Started

### Prerequisites

Install the following tools:

- Node.js and npm
- Git
- Foundry
- MetaMask or another Ethereum wallet
- A Neon PostgreSQL database
- An Ethereum Sepolia RPC provider

### 1. Clone the Repository

```bash
git clone https://github.com/Eneojo1804/Tcc9--t1-cdtracker.git
cd Tcc9--t1-cdtracker
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root and configure the environment variables required by the application:

```env
DATABASE_URL="your_neon_postgresql_connection_string"
SEPOLIA_RPC_URL="your_sepolia_rpc_url"
CHARITY_CONTRACT_ADDRESS="your_deployed_contract_address"
```

Use your own credentials and RPC provider details. Never commit private keys, database passwords, or other secrets to GitHub.

### 4. Generate the Prisma Client

```bash
npx prisma generate
```

### 5. Run Database Migrations

```bash
npx prisma migrate deploy
```

### 6. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Smart Contract Development and Testing

Navigate to the contracts directory:

```bash
cd contracts
```

Install Foundry dependencies if required:

```bash
forge install
```

Run the smart contract tests:

```bash
forge test -vv
```

Build the contracts:

```bash
forge build
```

## Deployment

The web application is configured for deployment through Vercel.

The smart contract is deployed separately to Ethereum Sepolia using Foundry.

Do not expose deployment private keys or other sensitive credentials.

## Security Considerations

- Administrative functions are protected by access control.
- The primary administrator has additional administrator-management privileges.
- Reentrancy protection is applied to sensitive fund operations.
- Transaction verification is handled by the backend.
- Environment variables are used to protect sensitive configuration.

## Project Purpose

The Charity Donation Tracker demonstrates how blockchain technology can support transparency and accountability in charitable giving by making donation transactions verifiable on a public blockchain.

It combines smart contract development, frontend integration, backend API development, and database management in one application.

## Author

Developed as a blockchain and web application project.
