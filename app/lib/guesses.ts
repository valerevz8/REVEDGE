"use client";

import { useEffect, useSyncExternalStore } from "react";
import { cleanGuesses, mergeGuesses, readyAt, type Guess } from "../../lib/guess";
import { useAccount } from "./account";

/** Guesses of this reader: in this browser, and in the account too once someone signs in. */
const STORE = "halver:guesses", OWNER = "halver:guesses-owner", NONE: Guess[] = [];
let list: Guess[] = NONE, read = false, user: string | null = null, sending: Promise<unknown> = Promise.resolve();
const busy = new Set<string>(), listeners = new Set<() => void>();
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* for this visit only */ } };
const show = (next: Guess[]) => { list = next; keep(STORE, next.length ? JSON.stringify(next) : null); listeners.forEach((run) => run()); };
function open() { if (read) return; read = true; try { list = cleanGuesses(JSON.parse(kept(STORE) ?? "[]")); } catch { list = NONE; } }

/** The server adds this list to its own and answers with both, so nothing made on another device is lost. */
function send() {
  if (!user) return;
  const mine = user;
  sending = sending.then(async () => {
    const answer = await fetch("/api/account/guesses", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guesses: list }), signal: AbortSignal.timeout(15_000) });
    if (!answer.ok || user !== mine) return;
    show(mergeGuesses(list, cleanGuesses((await answer.json()).guesses)));
  }).catch(() => undefined);
}
function enter(next: string | null) {
  if (next === user && read) return;
  open(); user = next;
  const owner = kept(OWNER);
  // A shared computer: what belongs to an account leaves with it.
  if (owner && owner !== next) { keep(OWNER, null); show(NONE); }
  if (next) { keep(OWNER, next); send(); }
}
/** Looks up how finished guesses ended. */
async function settle() {
  const due = list.filter((g) => g.change === undefined && Date.now() > readyAt(g) && !busy.has(g.key)).slice(0, 6);
  if (!due.length) return;
  const found = await Promise.all(due.map(async (g) => {
    busy.add(g.key);
    try {
      const answer = await fetch(`/api/halver/settle?asset=${g.asset}&from=${g.at}&until=${g.until}`, { signal: AbortSignal.timeout(20_000) });
      if (answer.status === 410) return { key: g.key, change: null };
      const change = answer.ok ? Number((await answer.json()).change) : NaN;
      return Number.isFinite(change) ? { key: g.key, change } : null;
    } catch { return null; } finally { busy.delete(g.key); }
  }));
  if (!found.some(Boolean)) return;
  // Results that can no longer be looked up count as unchanged, which leaves them out of the score.
  show(list.map((g) => { const f = found.find((x) => x?.key === g.key); return f ? { ...g, change: f.change ?? 0 } : g; }));
  send();
}

const subscribe = (run: () => void) => { open(); listeners.add(run); return () => { listeners.delete(run); }; };
export function useGuesses(): Guess[] {
  const { ready, person } = useAccount(), id = person?.id ?? null;
  useEffect(() => { if (ready) enter(id); }, [ready, id]);
  useEffect(() => { void settle(); const timer = window.setInterval(() => void settle(), 60_000); return () => window.clearInterval(timer); }, []);
  return useSyncExternalStore(subscribe, () => list, () => NONE);
}
export function addGuess(g: Guess) { show(mergeGuesses([g], list)); send(); }
