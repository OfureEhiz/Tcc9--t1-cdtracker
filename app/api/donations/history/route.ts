import { getDonationHistory } from "@/lib/server/donation-history.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const page = Number(searchParams.get("page") ?? "1");
    const limit = Number(searchParams.get("limit") ?? "20");

    if (!Number.isInteger(page) || page < 1) {
      return Response.json(
        { status: "error", message: "Invalid page number" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return Response.json(
        { status: "error", message: "Limit must be between 1 and 100" },
        { status: 400 }
      );
    }

    const history = await getDonationHistory(page, limit);

    return Response.json({
      status: "success",
      ...history,
    });

  } catch (error) {
    console.error("Donation history retrieval failed:", error);

    return Response.json(
      {
        status: "error",
        message: "Unable to retrieve donation history",
      },
      { status: 502 }
    );
  }
}