type Shared = { ok: boolean; json: () => Promise<any> };
const cache = new Map<string, { at: number; value: Promise<Shared> }>();
const TTL = (url: string) => (url.startsWith("/api/calendar") || url.startsWith("/api/halver/surprise") ? 10 * 60_000 : url.startsWith("/api/halver/forecast") ? 60_000 : 10_000);

/**
 * Several panels ask for the same data on the same timer. This gives them one request, and a tab in
 * the background keeps its last answer instead of polling for nobody.
 */
export function sharedFetch(url: string): Promise<Shared> {
  const hit = cache.get(url);
  if (hit && (Date.now() - hit.at < TTL(url) || document.visibilityState === "hidden")) return hit.value;
  const value = fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25_000) }).then(async (response) => {
    const text = await response.text();
    if (!response.ok) cache.delete(url);
    return { ok: response.ok, json: async () => JSON.parse(text) };
  });
  value.catch(() => cache.delete(url));
  cache.set(url, { at: Date.now(), value });
  return value;
}
