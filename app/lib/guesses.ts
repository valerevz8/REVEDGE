"use client";

import { useEffect } from "react";
import { cleanGuesses, mergeGuesses, readyAt, type Guess } from "../../lib/guess";
import { keptList } from "./kept";

const guesses = keptList<Guess>("guesses", cleanGuesses, mergeGuesses), busy = new Set<string>();

/** Looks up how finished guesses ended. */
async function settle() {
  const due = guesses.now().filter((g) => g.change === undefined && Date.now() > readyAt(g) && !busy.has(g.key)).slice(0, 6);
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
  guesses.show(guesses.now().map((g) => { const f = found.find((x) => x?.key === g.key); return f ? { ...g, change: f.change ?? 0 } : g; }));
  guesses.send();
}

export function useGuesses(): Guess[] {
  const list = guesses.use();
  useEffect(() => { void settle(); const timer = window.setInterval(() => void settle(), 60_000); return () => window.clearInterval(timer); }, []);
  return list;
}
export const addGuess = guesses.add;
