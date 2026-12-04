import { formatEther, isAddress } from "ethers";
import { charityContract } from "@/lib/server/blockchain";

export async function getCharityContractInfo() {
  const primaryAdministrator = String(
    await charityContract
      .getFunction("primaryAdministrator")
      .staticCall()
  );

  const administratorCount = String(
    await charityContract
      .getFunction("administratorCount")
      .staticCall()
  );

  const isPrimaryAdministrator = Boolean(
    await charityContract
      .getFunction("isAdministrator")
      .staticCall(primaryAdministrator)
  );

  return {
    primaryAdministrator,
    administratorCount,
    isPrimaryAdministrator,
  };
}

export async function getCharityBalanceForAdministrator(
  administratorWallet: string
) {
  if (!isAddress(administratorWallet)) {
    throw new Error("Invalid administrator wallet address");
  }

  const isAdministrator = Boolean(
    await charityContract
      .getFunction("isAdministrator")
      .staticCall(administratorWallet)
  );

  if (!isAdministrator) {
    throw new Error("Wallet is not an administrator");
  }

  const balance = await charityContract
    .getFunction("getCharityBalance")
    .staticCall({ from: administratorWallet });

  return {
    balanceWei: balance.toString(),
    balanceETH: formatEther(balance),
  };
}