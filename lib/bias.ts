import type { Asset } from "./assets";

/**
 * Bullish or bearish today: how many signs people follow point up and how many point down right now. It reads the state
 * the market is in. It is not the chance of a rise tomorrow, which is a different number and stays near one half.
 */
export const SIGNS = ["day", "week", "avg20", "flow", "month", "avg50", "swings", "avg200", "cross", "quarter", "year", "dollar", "yields", "nasdaq", "vix"] as const;
export type SignKey = (typeof SIGNS)[number];
export type Part = "short" | "middle" | "long" | "macro";
export const PART: Record<SignKey, Part> = { day: "short", week: "short", avg20: "short", flow: "short", month: "middle", avg50: "middle", swings: "middle", avg200: "long", cross: "long", quarter: "long", year: "long", dollar: "macro", yields: "macro", nasdaq: "macro", vix: "macro" };
/** Traders look at the days and weeks around them and at macro, investors at the months. */
export type Lens = "trade" | "invest";
export const LENS: Record<Lens, Part[]> = { trade: ["short", "middle", "macro"], invest: ["middle", "long"] };
export type Vote = -1 | 0 | 1;
export type Sign = { key: SignKey; vote: Vote; /** In percent, or -1, 0, 1 for the swings. */ value: number };

export type Side = "bull" | "bear" | "even";
/**
 * Share of the signs pointing up; one that points nowhere counts for half. Two undecided ones are always added, so that
 * even full agreement never reads as certainty.
 */
export const bullOf = (signs: Sign[]) => (signs.reduce((s, x) => s + (x.vote + 1) / 2, 0) + 1) / (signs.length + 2);
export const sideOfBull = (bull: number): Side => (bull >= 0.575 ? "bull" : bull <= 0.425 ? "bear" : "even");
/** The side after a new reading: it has to pass the line clearly, or the old side stays. */
export function settled(bull: number, before: Side | null): Side {
  const side = sideOfBull(bull);
  if (!before || side === before) return side;
  return side === "bull" ? (bull >= 0.6 ? side : before) : side === "bear" ? (bull <= 0.4 ? side : before) : bull > 0.44 && bull < 0.56 ? side : before;
}
export const inLens = (signs: Sign[], lens: Lens) => signs.filter((s) => LENS[lens].includes(PART[s.key]));

/** What came after days in the same state: how many, and the share that was higher after a short and a longer wait. */
export type After = Record<Side | "all", { n: number; soon: number; later: number }>;
export const WAIT: Record<Lens, { soon: number; later: number }> = { trade: { soon: 1, later: 7 }, invest: { soon: 30, later: 90 } };
export type Bias = {
  asset: Asset; at: number; /** Counts in trading days. */ session: boolean; signs: Sign[]; bull: Record<Lens, number>;
  /** The same reading at the end of the last days, oldest first, today last. */ past: Record<Lens, Array<[t: number, bull: number]>>;
  test: { from: number; after: Record<Lens, After> } | null;
};
