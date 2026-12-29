import { NextResponse } from "next/server";
import { getNews } from "../../../lib/news/ingest";
import { cdn } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { events, generatedAt } = await getNews();
    return NextResponse.json({ stories: events.slice(0, 5), updatedAt: generatedAt }, { headers: cdn(30) });
  } catch (error) {
    console.error("HALVER news error", error);
    return NextResponse.json({ error: "News temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
