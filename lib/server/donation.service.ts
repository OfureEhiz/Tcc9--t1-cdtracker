
import { formatEther, isHexString } from "ethers";
import { charityContract, provider } from "@/lib/server/blockchain";
import { prisma } from "@/lib/prisma";

const CONTRACT_ADDRESS = process.env.CHARITY_CONTRACT_ADDRESS!;

export async function verifyDonationTransaction(
  transactionHash: string
) {
  if (!isHexString(transactionHash, 32)) {
    throw new Error("Invalid transaction hash");
  }

  const network = await provider.getNetwork();

  if (Number(network.chainId) !== 11155111) {
    throw new Error("Connected to the wrong blockchain network");
  }

  const receipt = await provider.getTransactionReceipt(transactionHash);

  if (!receipt) {
    throw new Error("Transaction not found or not yet mined");
  }

  if (receipt.status !== 1) {
    throw new Error("Transaction failed");
  }

  if (
    !receipt.to ||
    receipt.to.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()
  ) {
    throw new Error("Transaction did not interact with the charity contract");
  }

  const donations = [];

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) {
      continue;
    }

    const parsed = charityContract.interface.parseLog(log);

    if (!parsed || parsed.name !== "CharityDonationReceived") {
      continue;
    }

    const donorWallet = String(parsed.args[0]);
    const destination = String(parsed.args[1]);
    const causeId = Number(parsed.args[2]);
    const amountWei = BigInt(parsed.args[3]);
    const narration = String(parsed.args[4]);
    const timestamp = BigInt(parsed.args[5]);

    if (amountWei <= BigInt(0)) {
      continue;
    }

    const donation = {
      donorWallet,
      destination,
      causeId,
      amountWei: amountWei.toString(),
      amountETH: formatEther(amountWei),
      narration,
      timestamp: timestamp.toString(),
      donatedAt: new Date(Number(timestamp) * 1000).toISOString(),
      logIndex: log.index,
    };

    donations.push(donation);

    // Save the verified donation in Neon.
    await prisma.donation.upsert({
      where: {
        transactionHash,
      },
      update: {
        donorWallet,
        amount: donation.amountETH,
        causeId,
        narration,
        blockNumber: BigInt(receipt.blockNumber),
        status: "CONFIRMED",
      },
      create: {
        donorWallet,
        amount: donation.amountETH,
        causeId,
        narration,
        transactionHash,
        blockNumber: BigInt(receipt.blockNumber),
        status: "CONFIRMED",
        createdAt: new Date(Number(timestamp) * 1000),
      },
    });
  }

  if (donations.length === 0) {
    throw new Error("No charity donation event found in this transaction");
  }

  return {
    verified: true,
    savedToDatabase: true,
    network: "Sepolia",
    chainId: Number(network.chainId),
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    donations,
  };
}
