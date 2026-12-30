import { getStore } from "@netlify/blobs";

// Blobs hold the last good copy of slow or rate-limited data. A storage failure must never take a page down.
const STORE = "revedge-intelligence";

// The Blobs client retries a failing request five times with five-second pauses. Pages cannot wait for that.
export function within<T>(ms: number, label: string, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} took over ${ms}ms`)), ms); })]).finally(() => clearTimeout(timer));
}

export async function readBlob<T>(key: string): Promise<T | null> {
  try {
    return (await within(1500, `read ${key}`, getStore(STORE).get(key, { type: "json" }))) as T | null;
  } catch (error) {
    console.error("HALVER store read failed", key, error instanceof Error ? error.message : error);
    return null;
  }
}

export async function writeBlob(key: string, value: unknown) {
  try {
    await within(2500, `write ${key}`, getStore(STORE).setJSON(key, value));
  } catch (error) {
    console.error("HALVER store write failed", key, error instanceof Error ? error.message : error);
  }
}

/**
 * Read, change and save one record. The save is refused when another request changed it in between, so a
 * log can only grow. Reading a key that does not exist yet never gets an answer from Blobs, which looks
 * the same as an outage; in that case it is only created if it is really absent, never overwritten.
 */
export async function appendBlob<T>(key: string, change: (saved: T | null) => T | null): Promise<T | null> {
  try {
    const store = getStore(STORE);
    const saved = await within(1500, `read ${key}`, store.getWithMetadata(key, { type: "json" })).catch(() => null);
    const next = change((saved?.data ?? null) as T | null);
    if (next === null) return (saved?.data ?? null) as T | null;
    const { modified } = await within(2500, `write ${key}`, store.setJSON(key, next, saved?.etag ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }));
    if (!modified) throw new Error("changed by another request or not readable right now");
    console.log("HALVER store appended", key);
    return next;
  } catch (error) {
    console.error("HALVER store append failed", key, error instanceof Error ? error.message : error);
    return null;
  }
}

const memory = new Map<string, { at: number; value: Promise<unknown> }>();

/** Shares one in-flight or recent result between requests handled by the same function instance. */
export function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  memory.delete(key);
  // Some keys carry a moment chosen by the visitor, so the oldest entries make room.
  if (memory.size >= 400) memory.delete(memory.keys().next().value!);
  memory.set(key, { at: Date.now(), value });
  value.catch(() => { if (memory.get(key)?.value === value) memory.delete(key); });
  return value;
}

/**
 * Shared CDN copy for `seconds`. After that a visitor still gets it at once, up to `stale` seconds old, while a new one
 * is made in the background. Browsers always ask the CDN. Without `vary` anything behind the ? is ignored.
 */
export const cdn = (seconds: number, vary?: string, stale = seconds): Record<string, string> => ({
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${seconds}, stale-while-revalidate=${stale}`,
  "Netlify-Vary": `query=${vary ?? "none"}`,
});
