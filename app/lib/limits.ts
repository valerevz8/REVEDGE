"use client";

import { useSyncExternalStore } from "react";
import { keep, kept } from "./kept";

/** What someone allows themselves in one day. Kept in this browser only. */
export type Limits = { on: boolean; /** Percent of the capital. */ loss: number; trades: number };
const STORE = "halver:limits", START: Limits = { on: false, loss: 3, trades: 3 }, listeners = new Set<() => void>();
let limits = START, read = false;
const load = () => { if (!read) { read = true; try { const v = JSON.parse(kept(STORE) ?? "null"); if (v) limits = { on: v.on === true, loss: Number(v.loss) > 0 ? Math.min(100, Number(v.loss)) : START.loss, trades: Number(v.trades) >= 1 ? Math.min(99, Math.round(Number(v.trades))) : START.trades }; } catch { /* start */ } } return limits; };
export const useLimits = () => useSyncExternalStore((run) => { listeners.add(run); return () => { listeners.delete(run); }; }, load, () => START);
export function setLimits(next: Limits) { limits = next; read = true; keep(STORE, JSON.stringify(next)); listeners.forEach((run) => run()); }
/** The same calendar day where the reader is. */
export const isToday = (t: number) => new Date(t).toDateString() === new Date().toDateString();
