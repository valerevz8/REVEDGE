import { NextRequest, NextResponse } from "next/server";
import { ASSETS, isAsset } from "../../../../lib/assets";
import { getHold } from "../../../../lib/risk/hold";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const asset = request.nextUrl.searchParams.get("asset") ?? "BTC";
  if (!isAsset(asset) || ASSETS[asset].kind === "basket") return NextResponse.json({ ok: false, error: "Unknown asset" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json({ ok: true, ...(await getHold(asset)) }, { headers: cdn(21600, "asset") });
  } catch (error) {
    console.error("HALVER hold error", asset, error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
