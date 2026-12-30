import { NextRequest, NextResponse } from "next/server";
import { isAsset } from "../../../../lib/assets";
import { canGuess, readyAt } from "../../../../lib/guess";
import { OLDEST, settle } from "../../../../lib/predict/settle";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";

/** How far one asset moved between two past moments. The answer never changes, so it is kept for a day. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, asset = q.get("asset"), minute = (key: string) => Math.floor(Number(q.get(key)) / 60_000) * 60_000, from = minute("from"), until = minute("until"), no = { headers: { "Cache-Control": "no-store" } };
  if (!isAsset(asset) || !canGuess(asset) || !(from > 0) || !(until > from) || until - from > 8 * 86_400_000) return NextResponse.json({ ok: false, reason: "invalid" }, { status: 400, ...no });
  if (Date.now() < readyAt({ asset, until })) return NextResponse.json({ ok: false, reason: "early" }, { status: 425, ...no });
  if (Date.now() - from > OLDEST) return NextResponse.json({ ok: false, reason: "too-old" }, { status: 410, ...no });
  try {
    return NextResponse.json({ ok: true, change: await settle(asset, from, until) }, { headers: cdn(86_400, "asset|from|until") });
  } catch (error) {
    console.error("HALVER settle error", asset, error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, ...no });
  }
}
