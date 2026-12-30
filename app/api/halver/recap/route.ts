import { NextRequest, NextResponse } from "next/server";
import { RECAP_TYPES } from "../../../../lib/calendar/past";
import { getRecap } from "../../../../lib/halver/recap";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const type = (request.nextUrl.searchParams.get("type") ?? "").toUpperCase();
  if (!RECAP_TYPES.includes(type)) return NextResponse.json({ ok: false, error: "Unknown release type" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json(await getRecap(type), { headers: cdn(600, "type", 3600) });
  } catch (error) {
    console.error("HALVER recap error", error);
    return NextResponse.json({ ok: false, error: "Recap temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
