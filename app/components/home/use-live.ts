"use client";

import { useEffect, useState } from "react";
import { sharedFetch } from "../../lib/shared-fetch";

/** Latest answer of one endpoint, refreshed while the page is open. The last good answer stays when a refresh fails. */
export function useLive<T>(url: string | null, everyMs: number): { data: T | null; failed: boolean } {
  const [state, setState] = useState<{ url: string | null; data: T | null; failed: boolean }>({ url: null, data: null, failed: false });
  useEffect(() => {
    if (!url) return;
    let active = true, soon = 0;
    const load = async () => {
      try {
        const response = await sharedFetch(url);
        if (!response.ok) throw new Error(url);
        const data = (await response.json()) as T;
        if (active) setState({ url, data, failed: false });
      } catch {
        if (active) setState((old) => (old.url === url ? { ...old, failed: true } : { url, data: null, failed: true }));
        // Slow answers get a second chance soon, instead of after the whole interval.
        if (active && everyMs > 30_000) { window.clearTimeout(soon); soon = window.setTimeout(load, 20_000); }
      }
    };
    void load();
    const timer = window.setInterval(load, everyMs);
    return () => { active = false; window.clearInterval(timer); window.clearTimeout(soon); };
  }, [url, everyMs]);
  return state.url === url ? state : { data: null, failed: false };
}

/** Re-renders every `ms`, for countdowns. Zero until the page has mounted, so server and browser agree. */
export function useNow(ms: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [ms]);
  return now;
}
