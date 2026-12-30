import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import webpush from "web-push";
import { appendBlob, memo, within } from "../store";
import type { Device } from "./types";

/**
 * One record per browser, named after its push address, and beside it a list of what was already sent there. They are
 * apart because the page writes the first and the check writes the second, possibly at the same moment.
 */
const store = () => getStore({ name: "halver-alerts", consistency: "strong" });
export const nameOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");
export type Sent = Record<string, number>;
const KEYS = "keys/vapid", MOST = 2000;

/** Signs what HALVER sends. Made once by the site itself and never leaves the store. */
export const getKeys = () => memo("alert-keys", 60 * 60 * 1000, async (): Promise<{ publicKey: string; privateKey: string }> => {
  const read = async () => { const { blobs } = await within(4000, "list alert keys", store().list({ prefix: "keys/" })); return blobs.length ? ((await within(4000, "read alert keys", store().get(KEYS, { type: "json" }))) as { publicKey: string; privateKey: string }) : null; };
  const saved = await read();
  if (saved) return saved;
  const { modified } = await within(4000, "write alert keys", store().setJSON(KEYS, webpush.generateVAPIDKeys(), { onlyIfNew: true }));
  const made = await read();
  if (!made) throw new Error(modified ? "alert keys unreadable" : "alert keys not saved");
  return made;
});

export const saveDevice = (device: Device) => within(4000, "write device", store().setJSON(`device/${nameOf(device.subscription.endpoint)}`, device));
type Joined = { total: number; by: Record<string, number> };
const PER_VISITOR = 10, PER_DAY = 1000;
/** Counts new browsers per visitor and per day. Only a one-day fingerprint of the address is kept, never the address. */
export async function mayJoin(address: string | null): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10), who = createHash("sha256").update(`${day}:${address ?? "unknown"}`).digest("hex").slice(0, 16);
  let full = false;
  const step = (saved: Joined | null): Joined | null => {
    const j = saved ?? { total: 0, by: {} };
    full = j.total >= PER_DAY || (j.by[who] ?? 0) >= PER_VISITOR;
    return full ? null : { total: j.total + 1, by: { ...j.by, [who]: (j.by[who] ?? 0) + 1 } };
  };
  for (let attempt = 0; attempt < 3; attempt += 1) { if (await appendBlob<Joined>(`alerts-joined-${day}`, step)) return !full; if (full) return false; }
  return true; // The counter could not be saved; a real person should not be turned away for that.
}
export async function dropDevice(endpoint: string) {
  const name = nameOf(endpoint);
  await within(4000, "delete device", Promise.all([store().delete(`device/${name}`), store().delete(`sent/${name}`)]));
}
/** Reading a name that does not exist hung in local tests, so the list decides. */
export async function findDevice(endpoint: string): Promise<Device | null> {
  const key = `device/${nameOf(endpoint)}`, { blobs } = await within(4000, "find device", store().list({ prefix: key }));
  return blobs.length ? ((await within(4000, "read device", store().get(key, { type: "json" }))) as Device | null) : null;
}
export async function allDevices(): Promise<Array<{ device: Device; sent: Sent }>> {
  const [devices, sents] = await within(8000, "list devices", Promise.all([store().list({ prefix: "device/" }), store().list({ prefix: "sent/" })]));
  const has = new Set(sents.blobs.map((b) => b.key)), out: Array<{ device: Device; sent: Sent }> = [], keys = devices.blobs.map((b) => b.key).slice(0, MOST);
  for (let i = 0; i < keys.length; i += 40) {
    const part = await Promise.all(keys.slice(i, i + 40).map(async (key) => {
      const sentKey = key.replace("device/", "sent/");
      const [device, sent] = await within(5000, "read device", Promise.all([store().get(key, { type: "json" }) as Promise<Device | null>, has.has(sentKey) ? (store().get(sentKey, { type: "json" }) as Promise<Sent | null>) : null])).catch(() => [null, null] as const);
      // Without the list of what was sent, everything would be sent again; it waits for the next check instead.
      return device && (sent || !has.has(sentKey)) ? { device, sent: sent ?? {} } : null;
    }));
    out.push(...part.filter((d) => d !== null));
  }
  return out;
}
export const saveSent = (endpoint: string, sent: Sent) => within(4000, "write sent", store().setJSON(`sent/${nameOf(endpoint)}`, Object.fromEntries(Object.entries(sent).filter(([, t]) => Date.now() - t < 45 * 24 * 3600_000))));

export type Note = { title: string; body: string; /** Page to open. */ url: string; /** A newer note with the same tag replaces the older one. */ tag: string };
/** "gone" when the browser no longer accepts notes from HALVER. */
export async function send(device: Device, note: Note, ttl = 3600): Promise<"sent" | "gone" | "failed"> {
  const { publicKey, privateKey } = await getKeys();
  try {
    await webpush.sendNotification(device.subscription, JSON.stringify(note), { vapidDetails: { subject: "https://halver.netlify.app", publicKey, privateKey }, TTL: ttl, urgency: "high", timeout: 8000 });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("HALVER push failed", status ?? "", error instanceof Error ? error.message : error);
    return "failed";
  }
}
