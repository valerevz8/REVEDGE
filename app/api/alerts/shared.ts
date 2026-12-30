import { NextRequest, NextResponse } from "next/server";

export const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "Netlify-CDN-Cache-Control": "no-store" } });
/** Changes are accepted from this site's own pages only. */
export function ownPage(request: NextRequest) {
  const origin = request.headers.get("origin");
  try { return Boolean(origin) && new URL(origin!).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host")); } catch { return false; }
}
export async function bodyOf(request: NextRequest): Promise<any> {
  const text = await request.text();
  if (text.length > 20_000) return null;
  try { return JSON.parse(text); } catch { return null; }
}
export async function attempt(work: () => Promise<object>) {
  try { return reply(200, { ok: true, ...(await work()) }); } catch (error) {
    console.error("HALVER alerts error", error instanceof Error ? error.message : error);
    return reply(503, { ok: false, reason: "unavailable" });
  }
}
