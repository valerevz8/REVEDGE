import type { NextRequest } from "next/server";
import { ownPage, reply } from "../account/shared";

export { ownPage, reply };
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
