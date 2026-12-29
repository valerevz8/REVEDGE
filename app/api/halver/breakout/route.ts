import { NextResponse } from "next/server";
import { getBreakouts } from "../../../../lib/risk/breakout";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await getBreakouts(), { headers: cdn(180) });
  } catch (error) {
    console.error("HALVER breakout error", error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
