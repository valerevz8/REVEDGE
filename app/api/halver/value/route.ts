import { NextRequest, NextResponse } from "next/server";
import { ASSETS, isAsset } from "../../../../lib/assets";
import { getValue } from "../../../../lib/risk/value";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const asset = request.nextUrl.searchParams.get("asset") ?? "BTC";
  if (!isAsset(asset) || ASSETS[asset].kind === "basket") return NextResponse.json({ ok: false, error: "Unknown asset" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json({ ok: true, ...(await getValue(asset)) }, { headers: cdn(7200, "asset") });
  } catch (error) {
    console.error("HALVER value error", asset, error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
