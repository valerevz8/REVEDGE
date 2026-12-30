"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "./account";

export const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const keep = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* for this visit only */ } };

/**
 * A list that only grows: in this browser, and in the account too once someone signs in. The server adds this
 * list to its own and answers with both, so nothing made on another device is lost.
 */
export function keptList<T>(name: string, clean: (value: unknown) => T[], merge: (a: T[], b: T[]) => T[]) {
  const store = `halver:${name}`, owned = `${store}-owner`, none: T[] = [], listeners = new Set<() => void>();
  let list = none, read = false, user: string | null = null, sending: Promise<unknown> = Promise.resolve();
  const open = () => { if (read) return; read = true; try { list = clean(JSON.parse(kept(store) ?? "[]")); } catch { list = none; } };
  const show = (next: T[]) => { list = next; keep(store, next.length ? JSON.stringify(next) : null); listeners.forEach((run) => run()); };
  const send = () => {
    if (!user) return;
    const mine = user;
    sending = sending.then(async () => {
      const answer = await fetch(`/api/account/${name}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ list }), signal: AbortSignal.timeout(15_000) });
      if (!answer.ok || user !== mine) return;
      show(merge(list, clean((await answer.json()).list)));
    }).catch(() => undefined);
  };
  const enter = (next: string | null) => {
    if (next === user && read) return;
    open(); user = next;
    const owner = kept(owned);
    // A shared computer: what belongs to an account leaves with it.
    if (owner && owner !== next) { keep(owned, null); show(none); }
    if (next) { keep(owned, next); send(); }
  };
  const subscribe = (run: () => void) => { open(); listeners.add(run); return () => { listeners.delete(run); }; };
  return {
    now: () => list, show, send,
    add: (item: T) => { open(); show(merge([item], list)); send(); },
    use(): T[] {
      const { ready, person } = useAccount(), id = person?.id ?? null;
      useEffect(() => { if (ready) enter(id); }, [ready, id]);
      return useSyncExternalStore(subscribe, () => list, () => none);
    },
  };
}
