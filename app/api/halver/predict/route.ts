import { NextRequest, NextResponse } from "next/server";
import { isAsset } from "../../../../lib/assets";
import { getPredictions } from "../../../../lib/predict/predict";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const asset = request.nextUrl.searchParams.get("asset") ?? "BTC";
  if (!isAsset(asset)) return NextResponse.json({ ok: false, error: "Unknown asset" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json({ ok: true, ...(await getPredictions(asset)) }, { headers: cdn(300, "asset", 1800) });
  } catch (error) {
    console.error("HALVER predict error", asset, error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
