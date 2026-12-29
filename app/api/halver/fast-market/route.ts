import { NextResponse } from "next/server";
import { getFastMarket } from "../../../../lib/halver/fast";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getFastMarket(), { headers: cdn(15) });
  } catch (error) {
    console.error("HALVER fast market error", error);
    return NextResponse.json({ ok: false, error: "Fast market data temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
