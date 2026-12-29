import { admin, getUser } from "@netlify/identity";
import { NextRequest, NextResponse } from "next/server";
import { deleteAccount, readAccount, writeAccount } from "../../../lib/account";
import { cleanPositions } from "../../../lib/position";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "Netlify-CDN-Cache-Control": "no-store" } });
/** Changes are accepted from this site's own pages only; a cookie alone would also travel with a request made elsewhere. */
function ownPage(request: NextRequest) {
  const origin = request.headers.get("origin");
  try { return Boolean(origin) && new URL(origin!).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host")); } catch { return false; }
}
async function run(work: (user: string) => Promise<object>) {
  const user = await getUser().catch(() => null);
  if (!user?.id) return reply(401, { ok: false, reason: "signed-out" });
  try { return reply(200, { ok: true, ...(await work(user.id)) }); } catch (error) {
    console.error("HALVER account error", error instanceof Error ? error.message : error);
    return reply(503, { ok: false, reason: "unavailable" });
  }
}

export const GET = () => run(readAccount);

export async function PUT(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const text = await request.text();
  if (text.length > 20_000) return reply(413, { ok: false, reason: "too-large" });
  let body: { positions?: unknown };
  try { body = JSON.parse(text); } catch { return reply(400, { ok: false, reason: "invalid" }); }
  if (!Array.isArray(body?.positions)) return reply(400, { ok: false, reason: "invalid" });
  return run((user) => writeAccount(user, cleanPositions(body.positions)));
}

/** Removes the saved positions first, then the login itself, so nothing is left behind without an owner. */
export async function DELETE(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  return run(async (user) => { await deleteAccount(user); await admin.deleteUser(user); return {}; });
}
