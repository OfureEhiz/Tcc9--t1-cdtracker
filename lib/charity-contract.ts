import {
  Contract,
  type InterfaceAbi,
  type Signer,
  isAddress,
} from "ethers";

import charityDonationTrackerAbi from "@/lib/abi/CharityDonationTracker.json";

const contractAddress =
  process.env.NEXT_PUBLIC_CHARITY_CONTRACT_ADDRESS;

export function getCharityDonationTracker(signer: Signer) {
  if (!contractAddress || !isAddress(contractAddress)) {
    throw new Error("Invalid charity contract address.");
  }

  return new Contract(
    contractAddress,
    charityDonationTrackerAbi as InterfaceAbi,
    signer
  );
}