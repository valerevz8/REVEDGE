import { NextRequest } from "next/server";
import { dropDevice, findDevice, getKeys, mayJoin, saveDevice } from "../../../lib/alerts/store";
import { cleanDevice, goodEndpoint } from "../../../lib/alerts/types";
import { attempt, bodyOf, ownPage, reply } from "./shared";

export const dynamic = "force-dynamic";

/** The public half of the key a browser needs, and whether checks run by themselves here: only the published site has a schedule. */
export const GET = () => attempt(async () => ({ key: (await getKeys()).publicKey, scheduled: process.env.HALVER_CONTEXT === "production" }));

/** Turns alerts on for one browser, or changes what it wants to hear about. */
export async function PUT(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const device = cleanDevice(await bodyOf(request));
  if (!device) return reply(400, { ok: false, reason: "invalid" });
  try {
    // One visitor cannot fill the list with made-up browsers. Those already on it change their choices freely.
    if (!(await findDevice(device.subscription.endpoint)) && !(await mayJoin(request.headers.get("x-nf-client-connection-ip")))) return reply(429, { ok: false, reason: "limit" });
  } catch { return reply(503, { ok: false, reason: "unavailable" }); }
  return attempt(async () => { await saveDevice(device); return {}; });
}

/** Turns them off and removes everything kept for that browser. Knowing its push address is the proof that it is yours. */
export async function DELETE(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const endpoint = (await bodyOf(request))?.endpoint;
  if (!goodEndpoint(endpoint)) return reply(400, { ok: false, reason: "invalid" });
  return attempt(async () => { await dropDevice(endpoint); return {}; });
}
