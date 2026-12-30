import { NextResponse } from "next/server";
import { getBoard } from "../../../../lib/predict/board";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json({ ok: true, ...(await getBoard()) }, { headers: cdn(600) });
  } catch (error) {
    console.error("HALVER board error", error);
    return NextResponse.json({ ok: false, error: "Temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
