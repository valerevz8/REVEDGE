import { NextResponse } from "next/server";
import { getSectors } from "../../../lib/market/sectors";
import { cdn } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getSectors(), { headers: cdn(30) });
  } catch (error) {
    console.error("HALVER sectors error", error);
    return NextResponse.json({ error: "Live sector data temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
