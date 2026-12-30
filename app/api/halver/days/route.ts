import { NextResponse } from "next/server";
import { getDays } from "../../../../lib/risk/days";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily moves of every market side by side, so the browser can weigh someone's positions without sending them anywhere. */
export async function GET() {
  try { return NextResponse.json(await getDays(), { headers: cdn(1800, undefined, 86_400) }); } catch (error) {
    console.error("HALVER days error", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
