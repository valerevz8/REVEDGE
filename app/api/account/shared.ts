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

/** Adds what this browser has to what the account has, and answers with both together. */
export async function addTo<T>(request: NextRequest, clean: (value: unknown) => T[], add: (user: string, more: T[]) => Promise<object>) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const text = await request.text();
  if (text.length > 200_000) return reply(413, { ok: false, reason: "too-large" });
  let body: { list?: unknown };
  try { body = JSON.parse(text); } catch { return reply(400, { ok: false, reason: "invalid" }); }
  if (!Array.isArray(body?.list)) return reply(400, { ok: false, reason: "invalid" });
  return run((user) => add(user, clean(body.list)));
}
