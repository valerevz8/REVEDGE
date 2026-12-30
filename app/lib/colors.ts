"use client";

import { useSyncExternalStore, type CSSProperties } from "react";

/** The two colours a reader picked for rising and falling. Null means HALVER's own, which differ a little by theme. */
export type Pair = { up: string; down: string };
export const PAIRS: Array<Pair & { key: string; name: [id: string, en: string] }> = [
  { key: "teal", up: "#089981", down: "#f23645", name: ["Teal dan merah", "Teal and red"] },
  { key: "blue", up: "#2f80ed", down: "#e8862e", name: ["Biru dan oranye", "Blue and orange"] },
  { key: "mono", up: "#ededed", down: "#6f6f6f", name: ["Putih dan abu", "White and grey"] },
  { key: "gold", up: "#d0a85c", down: "#7a4fd0", name: ["Emas dan ungu", "Gold and violet"] },
  { key: "east", up: "#c4161f", down: "#2ea36f", name: ["Merah naik, hijau turun", "Red up, green down"] },
];
export const SWATCHES = ["#ededed", "#6f6f6f", "#d0a85c", "#e8862e", "#f23645", "#c4161f", "#8e0b13", "#7a4fd0", "#2f80ed", "#22b8cf", "#089981", "#2ea36f", "#8bc34a"];

/** HALVER's own, for samples and as the start of a custom pair. */
export const OWN = { dark: { up: "#37b77f", down: "#b0101a" }, light: { up: "#2f7d55", down: "#8e0b13" } } satisfies Record<string, Pair>;

const STORE = "halver:colors", HEX = /^#[0-9a-f]{6}$/i, listeners = new Set<() => void>();
let pair: Pair | null = null, read = false;
const clean = (v: any): Pair | null => (v && HEX.test(v.up) && HEX.test(v.down) ? { up: v.up.toLowerCase(), down: v.down.toLowerCase() } : null);
const load = () => { if (!read) { read = true; try { pair = clean(JSON.parse(localStorage.getItem(STORE) ?? "null")); } catch { /* HALVER's own */ } } return pair; };
export function setColors(next: Pair | null) {
  pair = next; read = true;
  try { if (next) localStorage.setItem(STORE, JSON.stringify(next)); else localStorage.removeItem(STORE); } catch { /* for this visit only */ }
  listeners.forEach((run) => run());
}
export const useColors = () => useSyncExternalStore((run) => { listeners.add(run); return () => { listeners.delete(run); }; }, load, () => null);

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const light = (c: Rgb) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** The picked colour, moved towards white or black only as far as it takes to be seen on this background. */
export function seen(color: string, dark: boolean, least: number) {
  const from = rgb(color), ground = rgb(dark ? "#15120d" : "#f4f0e7"), goal: Rgb = dark ? [255, 255, 255] : [0, 0, 0];
  for (let k = 0; k <= 1; k += 0.05) { const c = from.map((v, i) => v + (goal[i] - v) * k) as Rgb; if (contrast(c, ground) >= least) return hex(c); }
  return hex(goal);
}
/** How far apart two colours look, roughly: below 130 they are hard to tell apart. */
export const apart = (a: string, b: string) => { const x = rgb(a), y = rgb(b), m = (x[0] + y[0]) / 2; return Math.sqrt((2 + m / 256) * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + (2 + (255 - m) / 256) * (x[2] - y[2]) ** 2); };

export function colorStyle(p: Pair | null, dark: boolean): CSSProperties | undefined {
  if (!p) return undefined;
  const set = (name: string, zone: string, color: string) => { const fill = seen(color, dark, 1.9), ink = contrast(rgb(fill), [255, 255, 255]) >= 3.2 ? "#ffffff" : "#0b0907"; return { [`--${name}`]: fill, [`--${name}-word`]: seen(color, dark, 4.2), [`--${name}-ink`]: ink, [`--${name}-solid`]: fill, [`--${name}-large`]: seen(color, dark, 3.2), [`--zone-${zone}`]: fill }; };
  return { ...set("green", "up", p.up), ...set("red", "down", p.down) } as CSSProperties;
}
