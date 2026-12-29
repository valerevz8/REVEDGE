import { NextResponse } from "next/server";
import { getForecast } from "../../../../lib/forecast/forecast";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await getForecast(), { headers: cdn(120) });
  } catch (error) {
    console.error("HALVER forecast error", error);
    return NextResponse.json({ ok: false, error: "Forecast temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
