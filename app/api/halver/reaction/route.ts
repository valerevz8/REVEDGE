import { NextRequest, NextResponse } from "next/server";
import { getReaction } from "../../../../lib/halver/reaction";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const eventMs = Number(searchParams.get("eventMs"));
  const expected = Number(searchParams.get("expectedMovePct"));
  const symbol = (searchParams.get("symbol") || "BTCUSDT").toUpperCase();
  if (!(eventMs > 0) || !SYMBOLS.includes(symbol)) return NextResponse.json({ ok: false, error: "eventMs and a supported symbol are required" }, { status: 400 });
  try {
    return NextResponse.json(await getReaction(eventMs, expected > 0 ? expected : undefined, symbol), { headers: cdn(15, "eventMs|expectedMovePct|symbol") });
  } catch (error) {
    console.error("HALVER reaction engine error", error);
    return NextResponse.json({ ok: false, error: "Reaction data temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
