
import { formatEther } from "ethers";
import { charityContract, provider } from "@/lib/server/blockchain";
import {
  getCachedHistory,
  getHistoryLogs,
} from "@/lib/server/history-rpc";

const CONTRACT_ADDRESS = process.env.CHARITY_CONTRACT_ADDRESS;
const DEPLOYMENT_BLOCK = 12262864;
const CHUNK_SIZE = 9000;

export async function getDonationHistory(
  page = 1,
  limit = 20
) {
  if (!Number.isInteger(page) || page < 1) {
    throw new Error("Invalid page number");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("Limit must be between 1 and 100");
  }

  if (!CONTRACT_ADDRESS) {
    throw new Error("Charity contract address is missing");
  }

  return getCachedHistory(
    `donations:${page}:${limit}`,
    async () => {
      const network = await provider.getNetwork();

      if (Number(network.chainId) !== 11155111) {
        throw new Error("Connected to the wrong network");
      }

      const latestBlock = await provider.getBlockNumber();

      const donationEvent = charityContract.interface.getEvent(
        "CharityDonationReceived"
      );

      if (!donationEvent) {
        throw new Error("Donation event not found");
      }

      const logs: Awaited<ReturnType<typeof provider.getLogs>> = [];

      // Retrieve blockchain events in batches of 9,000 blocks.
      for (
        let fromBlock = DEPLOYMENT_BLOCK;
        fromBlock <= latestBlock;
        fromBlock += CHUNK_SIZE
      ) {
        const toBlock = Math.min(
          fromBlock + CHUNK_SIZE - 1,
          latestBlock
        );

        const batchLogs = await getHistoryLogs({
          address: CONTRACT_ADDRESS,
          fromBlock,
          toBlock,
          topics: [donationEvent.topicHash],
        });

        logs.push(...batchLogs);
      }

      const donations = logs.map((log) => {
        const parsed = charityContract.interface.parseLog(log);

        if (!parsed) {
          throw new Error("Unable to decode donation event");
        }

        const donorWallet = String(parsed.args[0]);
        const destination = String(parsed.args[1]);
        const causeId = Number(parsed.args[2]);
        const amountWei = BigInt(parsed.args[3]);
        const narration = String(parsed.args[4]);
        const timestamp = BigInt(parsed.args[5]);

        return {
          donorWallet,
          destination,
          causeId,
          amountWei: amountWei.toString(),
          amountETH: formatEther(amountWei),
          narration,
          timestamp: timestamp.toString(),
          donatedAt: new Date(
            Number(timestamp) * 1000
          ).toISOString(),
          transactionHash: log.transactionHash,
          blockNumber: log.blockNumber,
          logIndex: log.index,
        };
      });

      donations.sort(
        (a, b) =>
          b.blockNumber - a.blockNumber ||
          b.logIndex - a.logIndex
      );

      const startIndex = (page - 1) * limit;

      return {
        network: "Sepolia",
        chainId: 11155111,
        latestBlock,
        total: donations.length,
        page,
        limit,
        totalPages: Math.ceil(donations.length / limit),
        donations: donations.slice(startIndex, startIndex + limit),
      };
    }
  );
}
