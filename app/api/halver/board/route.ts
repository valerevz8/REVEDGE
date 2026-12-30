import { NextResponse } from "next/server";
import { ASSET_KEYS } from "../../../../lib/assets";
import { getBoard } from "../../../../lib/predict/board";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const board = await getBoard();
    return NextResponse.json({ ok: true, ...board }, { headers: cdn(board.rows.length < ASSET_KEYS.length ? 60 : 600, undefined, 3600) });
  } catch (error) {
    console.error("HALVER board error", error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
