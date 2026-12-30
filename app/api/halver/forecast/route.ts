import { NextResponse } from "next/server";
import { getForecast } from "../../../../lib/forecast/forecast";
import { logForecast } from "../../../../lib/forecast/log";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const forecast = await getForecast();
    await logForecast(forecast);
    return NextResponse.json(forecast, { headers: cdn(120, undefined, 1800) });
  } catch (error) {
    console.error("HALVER forecast error", error);
    return NextResponse.json({ ok: false, error: "Forecast temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
