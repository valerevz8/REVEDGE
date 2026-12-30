import { NextRequest, NextResponse } from "next/server";
import { isAsset } from "../../../../lib/assets";
import { IMPACT, type ImpactType } from "../../../../lib/calendar/impact";
import { getScenario } from "../../../../lib/halver/scenario";
import { canReplay } from "../../../../lib/risk/replay";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** How one asset moved in the 24 hours after every past release of one kind. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, asset = q.get("asset"), type = (q.get("type") ?? "").toUpperCase(), no = { headers: { "Cache-Control": "no-store" } };
  if (!isAsset(asset) || !canReplay(asset) || !(type in IMPACT)) return NextResponse.json({ ok: false, reason: "invalid" }, { status: 400, ...no });
  try { return NextResponse.json(await getScenario(asset, type as ImpactType), { headers: cdn(1800, "asset|type", 86_400) }); } catch (error) {
    console.error("HALVER scenario error", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, ...no });
  }
}
