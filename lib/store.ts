import { getStore } from "@netlify/blobs";

// Blobs hold the last good copy of slow or rate-limited data. A storage failure must never take a page down.
const STORE = "revedge-intelligence";

export async function readBlob<T>(key: string): Promise<T | null> {
  try { return (await getStore(STORE).get(key, { type: "json" })) as T | null; } catch { return null; }
}

export async function writeBlob(key: string, value: unknown) {
  try { await getStore(STORE).setJSON(key, value); } catch (error) { console.error("HALVER store write failed", key, error); }
}

const memory = new Map<string, { at: number; value: Promise<unknown> }>();

/** Shares one in-flight or recent result between requests handled by the same function instance. */
export function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  memory.set(key, { at: Date.now(), value });
  value.catch(() => { if (memory.get(key)?.value === value) memory.delete(key); });
  return value;
}

/** Shared CDN copy for `seconds`, then refreshed in the background for the same time. Browsers always ask the CDN. */
export const cdn = (seconds: number, vary?: string): Record<string, string> => ({
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${seconds}, stale-while-revalidate=${seconds}`,
  ...(vary ? { "Netlify-Vary": `query=${vary}` } : {}),
});
