import { verifyDonationTransaction } from "@/lib/server/donation.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (
      !body ||
      typeof body.transactionHash !== "string"
    ) {
      return Response.json(
        {
          status: "error",
          message: "A transaction hash is required",
        },
        { status: 400 }
      );
    }

    const result = await verifyDonationTransaction(
      body.transactionHash
    );

    return Response.json({
      status: "success",
      ...result,
    });
  } catch (error) {
    console.error("Donation verification failed:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Donation verification failed";

    const clientErrors = [
      "Invalid transaction hash",
      "Transaction not found or not yet mined",
      "Transaction failed",
      "Transaction did not interact with the charity contract",
      "No charity donation event found in this transaction",
    ];

    return Response.json(
      {
        status: "error",
        message: clientErrors.includes(message)
          ? message
          : "Unable to verify donation transaction",
      },
      {
        status: clientErrors.includes(message) ? 422 : 502,
      }
    );
  }
}