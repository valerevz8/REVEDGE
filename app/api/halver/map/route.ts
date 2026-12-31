import { NextResponse } from "next/server";
import { ASSET_KEYS } from "../../../../lib/assets";
import { getMap } from "../../../../lib/halver/map";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const map = await getMap();
    return NextResponse.json({ ok: true, ...map }, { headers: cdn(map.rows.length < ASSET_KEYS.length || map.rows.some((r) => !r.day) ? 60 : 300, undefined, 3600) });
  } catch (error) {
    console.error("HALVER map error", error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
