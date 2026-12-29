import { NextResponse } from "next/server";
import { getEvents } from "../../../lib/halver/events";
import { cdn } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getEvents(), { headers: cdn(30) });
  } catch (error) {
    console.error("HALVER intelligence engine error", error);
    return NextResponse.json({ ok: false, error: "intelligence engine unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
