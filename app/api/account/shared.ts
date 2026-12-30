import { getUser } from "@netlify/identity";
import { NextRequest, NextResponse } from "next/server";

export const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "Netlify-CDN-Cache-Control": "no-store" } });
/** Changes are accepted from this site's own pages only; a cookie alone would also travel with a request made elsewhere. */
export function ownPage(request: NextRequest) {
  const origin = request.headers.get("origin");
  try { return Boolean(origin) && new URL(origin!).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host")); } catch { return false; }
}
export async function run(work: (user: string) => Promise<object>) {
  const user = await getUser().catch(() => null);
  if (!user?.id) return reply(401, { ok: false, reason: "signed-out" });
  try { return reply(200, { ok: true, ...(await work(user.id)) }); } catch (error) {
    console.error("HALVER account error", error instanceof Error ? error.message : error);
    return reply(503, { ok: false, reason: "unavailable" });
  }
}
