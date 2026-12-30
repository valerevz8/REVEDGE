import { NextRequest } from "next/server";
import { dropDevice, findDevice, nameOf, send } from "../../../../lib/alerts/store";
import { goodEndpoint } from "../../../../lib/alerts/types";
import { attempt, bodyOf, ownPage, reply } from "../shared";

export const dynamic = "force-dynamic";
const last = new Map<string, number>();

/** Sends one example, so people can see that it arrives. */
export async function POST(request: NextRequest) {
  if (!ownPage(request)) return reply(403, { ok: false, reason: "origin" });
  const endpoint = (await bodyOf(request))?.endpoint;
  if (!goodEndpoint(endpoint)) return reply(400, { ok: false, reason: "invalid" });
  const name = nameOf(endpoint);
  if (Date.now() - (last.get(name) ?? 0) < 2000) return reply(429, { ok: false, reason: "wait" });
  last.set(name, Date.now());
  return attempt(async () => {
    const device = await findDevice(endpoint);
    if (!device) return { result: "gone" };
    const id = device.lang === "id", result = await send(device, { title: id ? "Notifikasi HALVER nyala" : "HALVER alerts are on", body: id ? "Kabar posisi, rilis besar, dan pola chart masuk lewat sini." : "News about your positions, big releases and chart patterns arrives here.", url: "/", tag: "test" }, 120);
    if (result === "gone") await dropDevice(endpoint);
    return { result };
  });
}
