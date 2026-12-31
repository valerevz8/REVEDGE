"use client";

import { useSyncExternalStore } from "react";

/** Who is signed in, shared by every part of the page. The login library is only loaded once someone needs it. */
export type Person = { id: string; email: string };
export type Mode = "login" | "signup" | "forgot" | "reset" | "account";
type State = { ready: boolean; person: Person | null; /** Has Pro. False until the server has said so. */ pro: boolean; /** The account window, when open. */ open: Mode | null; /** Shown once after coming back from an email link. */ note: "confirmed" | "link-failed" | null };

let state: State = { ready: false, person: null, pro: false, open: null, note: null }, started = false;
const listeners = new Set<() => void>(), SERVER = state;
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((run) => run()); };
export const identity = () => import("@netlify/identity");
const personOf = (user: { id: string; email?: string } | null): Person | null => (user ? { id: user.id, email: user.email ?? "" } : null);

/** The plan is asked once per person. A failed answer is tried again later, and until then Pro stays locked. */
let asked = "";
async function askPlan(user: string, tries = 0) {
  try {
    const answer = await fetch("/api/account/plan", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (state.person?.id !== user) return;
    if (answer.ok) return set({ pro: (await answer.json())?.pro === true });
    if (answer.status === 401) return;
  } catch { /* try again below */ }
  if (tries < 3 && state.person?.id === user) setTimeout(() => void askPlan(user, tries + 1), 4000 * (tries + 1));
}
const setPerson = (person: Person | null, more: Partial<State> = {}) => {
  const same = person?.id === state.person?.id;
  set({ ...more, person, ...(same ? {} : { pro: false }) });
  if (!person) asked = "";
  else if (asked !== person.id) { asked = person.id; void askPlan(person.id); }
};

async function start() {
  const link = /(?:confirmation|recovery|invite|email_change|access)_token=|[#&]error=/.test(window.location.hash), cookie = /(?:^|; )nf_jwt=/.test(document.cookie);
  if (!link && !cookie) return set({ ready: true });
  try {
    const lib = await identity();
    lib.onAuthChange((_, user) => setPerson(personOf(user)));
    if (link) {
      try {
        const result = await lib.handleAuthCallback();
        if (result?.type === "recovery") set({ open: "reset" });
        else if (result?.type === "confirmation") set({ open: "account", note: "confirmed" });
      } catch { set({ open: "login", note: "link-failed" }); }
    }
    setPerson(personOf(await lib.getUser()), { ready: true });
  } catch { set({ ready: true }); }
}
function subscribe(run: () => void) {
  listeners.add(run);
  if (!started) { started = true; void start(); }
  return () => { listeners.delete(run); };
}
export const useAccount = () => useSyncExternalStore(subscribe, () => state, () => SERVER);
export const openAccount = (open: Mode | null) => set({ open, ...(open ? {} : { note: null }) });
export const signedIn = (user: { id: string; email?: string } | null) => setPerson(personOf(user));

export type Problem = "wrong" | "unconfirmed" | "taken" | "closed" | "wait" | "weak" | "off" | "other";
/** The service answers in English sentences; these are the cases a reader can do something about. */
export function problemOf(error: unknown): Problem {
  const text = error instanceof Error ? error.message : String(error), status = (error as { status?: number })?.status;
  if (status === 429 || /rate limit/i.test(text)) return "wait";
  if (/not confirmed/i.test(text)) return "unconfirmed";
  if (/already (been )?registered|already exists/i.test(text)) return "taken";
  if (/signups? not allowed|signup.*disabled/i.test(text)) return "closed";
  if (/password.*(short|least|weak|characters)/i.test(text)) return "weak";
  if (/no user found|password invalid|invalid.*(grant|login|credentials|password)/i.test(text)) return "wrong";
  if (status === 404 || status === 502 || /not (available|configured|enabled)|unreachable|settings/i.test(text)) return "off";
  return "other";
}
