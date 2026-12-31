"use client";

import { useSyncExternalStore } from "react";
import type { Choices } from "../../lib/alerts/types";
import type { Guess } from "../../lib/guess";
import type { SavedPosition } from "../../lib/position";

/** Alerts of this browser: whether they can work here, whether they are on, and what they are about. */
export type Where = "checking" | "none" | /** iPhone and iPad allow them only for a site on the home screen. */ "install" | "blocked" | "off" | "on";
type State = { where: Where; busy: boolean; problem: "failed" | "service" | null; open: boolean; choices: Choices; /** False on test versions, where checks need an open page. */ scheduled: boolean };
const STORE = "halver:alerts", START: Choices = { positions: true, events: true, patterns: ["BTC"], guesses: true, brief: true, weekly: true, turns: true, radar: true };

let state: State = { where: "checking", busy: false, problem: null, open: false, choices: START, scheduled: true }, started = false;
let positions: SavedPosition[] | null = null, guesses: Guess[] = [], lang: "id" | "en" = "id", told = "", timer = 0;
const listeners = new Set<() => void>(), SERVER = state;
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((run) => run()); };
const worker = () => navigator.serviceWorker.getRegistration("/");
const current = async () => (await worker())?.pushManager.getSubscription() ?? null;
const ask = async (path: string, method: string, body?: object) => {
  const answer = await fetch(`/api/alerts${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(20_000), ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  if (!answer.ok) throw new Error(`alerts ${answer.status}`);
  return answer.json();
};

async function start() {
  try { const saved = JSON.parse(localStorage.getItem(STORE) ?? "null"); if (saved) set({ choices: { positions: saved.positions !== false, events: saved.events !== false, patterns: Array.isArray(saved.patterns) ? saved.patterns : START.patterns, guesses: saved.guesses !== false, brief: saved.brief !== false, weekly: saved.weekly !== false, turns: saved.turns !== false, radar: saved.radar !== false } }); } catch { /* the usual choices */ }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return set({ where: apple ? "install" : "none" });
  }
  if (Notification.permission === "denied") return set({ where: "blocked" });
  const on = Notification.permission === "granted" && Boolean(await current().catch(() => null));
  set({ where: on ? "on" : "off" });
  if (on) { void ask("", "GET").then((a) => set({ scheduled: a.scheduled })).catch(() => undefined); later(); }
}
function subscribe(run: () => void) {
  listeners.add(run);
  if (!started) { started = true; void start(); }
  return () => { listeners.delete(run); };
}
export const useAlerts = () => useSyncExternalStore(subscribe, () => state, () => SERVER);
export function openAlerts(open: boolean) {
  set({ open, problem: null });
  if (open) void ask("", "GET").then((a) => set({ scheduled: a.scheduled })).catch(() => undefined);
}

async function tell(subscription: PushSubscription) {
  const { choices } = state, body = { subscription: subscription.toJSON(), choices, positions: choices.positions ? positions ?? [] : [], guesses: choices.guesses ? guesses.filter((g) => g.change === undefined).slice(0, 20) : [], lang }, text = JSON.stringify(body);
  if (text === told) return;
  await ask("", "PUT", body);
  told = text;
}
/** Several changes in a row become one save. Nothing is sent before the page knows its positions, or an empty list would replace them. */
function later() {
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => { if (state.where !== "on" || positions === null) return; try { const s = await current(); if (s) await tell(s); else set({ where: "off" }); } catch { timer = window.setTimeout(later, 30_000); } }, 800);
}
/** Keeps what HALVER watches the same as what this page shows. */
export function keepAlerts(list: SavedPosition[], open: Guess[], id: boolean) { positions = list; guesses = open; lang = id ? "id" : "en"; if (state.where === "on") later(); }

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
export async function turnOn() {
  if (state.busy) return;
  set({ busy: true, problem: null });
  try {
    // Asked first: Safari only shows the question as a direct answer to the tap.
    const allowed = await Notification.requestPermission();
    if (allowed !== "granted") return set({ where: allowed === "denied" ? "blocked" : "off" });
    const { key, scheduled } = await ask("", "GET");
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const { pushManager } = await navigator.serviceWorker.ready, options = { userVisibleOnly: true, applicationServerKey: bytes(key) };
    const made = await pushManager.subscribe(options).catch(async () => { await (await pushManager.getSubscription())?.unsubscribe(); return pushManager.subscribe(options); }).catch(() => null);
    if (!made) return set({ problem: "service" });
    told = ""; await tell(made);
    set({ where: "on", scheduled });
    await ask("/test", "POST", { endpoint: made.endpoint }).catch(() => undefined);
  } catch { set({ problem: "failed" }); } finally { set({ busy: false }); }
}
export async function turnOff() {
  if (state.busy) return;
  set({ busy: true, problem: null });
  try {
    const made = await current();
    if (made) { await ask("", "DELETE", { endpoint: made.endpoint }); await made.unsubscribe(); }
    told = ""; set({ where: "off" });
  } catch { set({ problem: "failed" }); } finally { set({ busy: false }); }
}
export function choose(next: Partial<Choices>) {
  const choices = { ...state.choices, ...next };
  set({ choices });
  try { localStorage.setItem(STORE, JSON.stringify(choices)); } catch { /* for this visit only */ }
  if (state.where === "on") later();
}
export async function sendTest(): Promise<boolean> {
  try {
    const made = await current(), answer = made && (await ask("/test", "POST", { endpoint: made.endpoint }));
    if (answer?.result === "gone") { await made!.unsubscribe(); set({ where: "off" }); }
    return answer?.result === "sent";
  } catch { return false; }
}
/** On test versions nothing runs by itself, so an open page asks for the check. */
export const askForCheck = () => { if (state.where === "on" && !state.scheduled) void ask("/run", "POST").catch(() => undefined); };
