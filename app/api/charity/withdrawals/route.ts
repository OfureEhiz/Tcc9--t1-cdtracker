
import { getWithdrawalHistory } from "@/lib/server/withdrawal-history.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const page = Number(searchParams.get("page") ?? "1");
    const limit = Number(searchParams.get("limit") ?? "10");

    if (!Number.isInteger(page) || page < 1) {
      return Response.json(
        { status: "error", message: "Invalid page number" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return Response.json(
        { status: "error", message: "Invalid limit" },
        { status: 400 }
      );
    }

    const history = await getWithdrawalHistory(page, limit);

    return Response.json({
      status: "success",
      ...history,
    });

  } catch (error) {
    console.error("Outgoing funds history failed:", error);

    return Response.json(
      {
        status: "error",
        message: "Unable to retrieve outgoing funds history",
      },
      { status: 502 }
    );
  }
}
