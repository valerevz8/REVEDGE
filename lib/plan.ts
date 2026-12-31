import type { Asset } from "./assets";

/** The levels today turns on, and what became of days that closed beyond one. */
export type Plan = {
  asset: Asset; at: number; /** Levels are closed over by daily candles, otherwise by 4-hour ones. */ daily: boolean;
  /** Prices where it turned lately, lowest first, near ones joined. */ levels: number[];
  /** A level closer than this share of the price is where price already is. */ gap: number;
  /** Breaks of the nearest level in the past, and how many were still beyond it a day later. */
  test: { from: number; up: { n: number; held: number }; down: { n: number; held: number } } | null;
  /** Usual liveliness of the six 4-hour slots of the UTC day, weekdays and then weekends. */ clock?: number[];
};

/** Levels within one gap of each other are one level: the middle of them. */
export function join(points: number[], gap: number): number[] {
  const out: number[][] = [];
  for (const v of [...points].sort((a, b) => a - b)) { const last = out.at(-1); if (last && Math.log(v / last[0]) <= gap) last.push(v); else out.push([v]); }
  return out.map((g) => g[g.length >> 1]);
}
export const above = (levels: number[], price: number, gap: number) => levels.filter((v) => v > price * (1 + gap));
export const below = (levels: number[], price: number, gap: number) => levels.filter((v) => v < price * (1 - gap)).reverse();
