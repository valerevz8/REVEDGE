import { NextResponse } from "next/server";
import { getMarket } from "../../../lib/market/market";
import { cdn } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getMarket(), { headers: cdn(15) });
  } catch (error) {
    console.error("HALVER market error", error);
    return NextResponse.json({ error: "Live market data temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
