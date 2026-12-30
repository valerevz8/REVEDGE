import { NextRequest } from "next/server";
import { addGuesses, readGuesses } from "../../../../lib/account";
import { cleanGuesses } from "../../../../lib/guess";
import { ownPage, reply, run } from "../shared";

export const dynamic = "force-dynamic";

export const GET = () => run(readGuesses);

/** Adds what this browser has to what the account has, and answers with both together. */
export async function PUT(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const text = await request.text();
  if (text.length > 150_000) return reply(413, { ok: false, reason: "too-large" });
  let body: { guesses?: unknown };
  try { body = JSON.parse(text); } catch { return reply(400, { ok: false, reason: "invalid" }); }
  if (!Array.isArray(body?.guesses)) return reply(400, { ok: false, reason: "invalid" });
  return run((user) => addGuesses(user, cleanGuesses(body.guesses)));
}
