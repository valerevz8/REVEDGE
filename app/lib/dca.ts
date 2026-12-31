"use client";

import { useSyncExternalStore } from "react";
import { isAsset, type Asset } from "../../lib/assets";
import { keep, kept } from "./kept";

/** What someone means to put in every month, and what they already hold. Both stay in this browser. */
export type Money = "Rp" | "$";
export type Saving = { amount: string; unit: Money; months: number; /** Day of the month, 1 to 28. */ day: number; tilt: boolean };
export type Piece = { asset: Asset | "CASH"; amount: number };
export type Holdings = { unit: Money; list: Piece[] };

function box<T>(name: string, start: T, clean: (v: any) => T) {
  const listeners = new Set<() => void>(); let value = start, read = false;
  const load = () => { if (!read) { read = true; try { const v = JSON.parse(kept(name) ?? "null"); if (v) value = clean(v); } catch { /* start */ } } return value; };
  return { use: () => useSyncExternalStore((run) => { listeners.add(run); return () => { listeners.delete(run); }; }, load, () => start), set: (next: T) => { value = next; read = true; keep(name, JSON.stringify(next)); listeners.forEach((run) => run()); } };
}
const unitOf = (v: unknown): Money => (v === "$" ? "$" : "Rp");
export const saving = box<Saving>("halver:saving", { amount: "", unit: "Rp", months: 12, day: 1, tilt: true }, (v) => ({ amount: String(v.amount ?? "").slice(0, 20), unit: unitOf(v.unit), months: [12, 24, 36].includes(v.months) ? v.months : 12, day: Math.min(28, Math.max(1, Math.round(Number(v.day) || 1))), tilt: v.tilt !== false }));
export const MOST_PIECES = 12;
export const holdings = box<Holdings>("halver:holdings", { unit: "Rp", list: [] }, (v) => ({ unit: unitOf(v.unit), list: Array.isArray(v.list) ? v.list.filter((p: any) => (p?.asset === "CASH" || isAsset(p?.asset)) && Number(p.amount) > 0).map((p: any) => ({ asset: p.asset, amount: Number(p.amount) })).slice(0, MOST_PIECES) : [] }));

/** Estimates are rounded to three digits, so they do not look more exact than they are. */
export const about = (v: number) => (v ? Number(v.toPrecision(3)) : 0);
/** Whole rupiah, or dollars with cents when small. */
export const cashText = (v: number, unit: Money, id: boolean) => `${unit}${v.toLocaleString(id ? "id-ID" : "en-US", { maximumFractionDigits: unit === "Rp" || v >= 100 ? 0 : 2 })}`;
