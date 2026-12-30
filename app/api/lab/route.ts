import { NextRequest, NextResponse } from "next/server";
import { directions, gate } from "../../../lib/lab";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, a = q.get("a") ?? "BTC";
  try { return NextResponse.json(q.get("m") === "gate" ? await gate(a) : await directions(a, Number(q.get("s") ?? 0), q.get("p") === "1")); } catch (e) { return NextResponse.json({ error: String(e) }, { status: 500 }); }
}
