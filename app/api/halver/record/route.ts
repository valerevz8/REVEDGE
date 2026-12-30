import { NextResponse } from "next/server";
import { getRecord } from "../../../../lib/forecast/log";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await getRecord(), { headers: cdn(300, undefined, 3600) });
  } catch (error) {
    console.error("HALVER record error", error);
    return NextResponse.json({ ok: false, error: "Track record temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
