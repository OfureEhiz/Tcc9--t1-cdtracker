import "server-only";

import {
  Contract,
  JsonRpcProvider,
  isAddress,
  type InterfaceAbi,
} from "ethers";

import charityDonationTrackerAbi from "@/lib/abi/CharityDonationTracker.json";

const rpcUrl = process.env.SEPOLIA_RPC_URL;
const contractAddress = process.env.CHARITY_CONTRACT_ADDRESS;

if (!rpcUrl) {
  throw new Error("SEPOLIA_RPC_URL is not configured");
}

if (!contractAddress) {
  throw new Error("CHARITY_CONTRACT_ADDRESS is not configured");
}

if (!isAddress(contractAddress)) {
  throw new Error("Invalid Charity Donation Tracker contract address");
}

// Connect to Ethereum Sepolia.
export const provider = new JsonRpcProvider(rpcUrl);

// Connect to our deployed Charity Donation Tracker contract.
export const charityContract = new Contract(
  contractAddress,
  charityDonationTrackerAbi as InterfaceAbi,
  provider
);
