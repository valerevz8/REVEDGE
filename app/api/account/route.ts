import { admin } from "@netlify/identity";
import { NextRequest } from "next/server";
import { deleteAccount, readAccount, writeAccount } from "../../../lib/account";
import { cleanPositions } from "../../../lib/position";
import { ownPage, reply, run } from "./shared";

export const dynamic = "force-dynamic";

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
