import {
  getCharityBalanceForAdministrator,
} from "@/lib/server/charity.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const wallet = searchParams.get("wallet");

    if (!wallet) {
      return Response.json(
        {
          status: "error",
          message: "Administrator wallet address is required",
        },
        { status: 400 }
      );
    }

    const balance = await getCharityBalanceForAdministrator(wallet);

    return Response.json({
      status: "success",
      network: "Sepolia",
      chainId: 11155111,
      wallet,
      ...balance,
    });
  } catch (error) {
    console.error("Charity balance retrieval failed:", error);

    return Response.json(
      {
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to retrieve charity balance",
      },
      { status: 400 }
    );
  }
}