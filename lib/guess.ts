import { ASSETS, isAsset, type Asset } from "./assets";
import { addTrading } from "./risk/math";

/** One guess of a reader, next to what HALVER said at that moment. Both are judged by the same two prices. */
export type Guess = {
  key: string; asset: Asset; side: "up" | "down"; /** 1 doubtful, 2 fairly sure, 3 sure. */ sure: 1 | 2 | 3; at: number; until: number; price: number;
  /** HALVER's chance of a rise when the guess was made. */ halver: number; /** Move in percent once it is over. */ change?: number;
};
export const MOST_GUESSES = 500;
const DAY = 24 * 60 * 60 * 1000;

/** Totals cannot be bought or sold and have no price by the minute. */
export const canGuess = (asset: Asset) => ASSETS[asset].kind !== "basket";
/** A day later; markets that close count trading days. */
export const untilOf = (asset: Asset, at: number) => (ASSETS[asset].kind === "session" ? addTrading(at, 1) : at + DAY);
/** Exchange quotes from Yahoo run late, so those results wait a little. */
export const readyAt = (g: Pick<Guess, "asset" | "until">) => g.until + (ASSETS[g.asset].kind === "session" ? 25 : 2) * 60_000;

/** Null while it runs, and when price ended exactly where it began. */
export const right = (g: Guess, side: "up" | "down") => (!g.change ? null : g.change > 0 === (side === "up"));
export const halverSide = (g: Pick<Guess, "halver">) => (g.halver >= 0.5 ? "up" as const : "down" as const);

const good = (v: unknown, most = 1e15): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < most;
export function cleanGuesses(value: unknown): Guess[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((g): Guess[] => {
    if (!g || !isAsset(g.asset) || !canGuess(g.asset) || (g.side !== "up" && g.side !== "down") || ![1, 2, 3].includes(g.sure) || !good(g.at) || !good(g.until) || !good(g.price) || typeof g.halver !== "number" || !(g.halver >= 0 && g.halver <= 1)) return [];
    if (g.until <= g.at || g.until - g.at > 8 * DAY) return [];
    const key = `${g.asset}-${g.at}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ key, asset: g.asset, side: g.side, sure: g.sure, at: g.at, until: g.until, price: g.price, halver: g.halver, ...(typeof g.change === "number" && Math.abs(g.change) < 1000 ? { change: g.change } : {}) }];
  }).sort((a, b) => b.at - a.at).slice(0, MOST_GUESSES);
}
/** A guess never changes after it is made, so two lists simply add up; a known result wins from an unknown one. */
export const mergeGuesses = (a: Guess[], b: Guess[]) => cleanGuesses([...a, ...b].sort((x, y) => Number(y.change !== undefined) - Number(x.change !== undefined)));

export type Score = { n: number; you: number; halver: number };
export function scoreOf(list: Guess[]): Score {
  const done = list.filter((g) => g.change);
  return { n: done.length, you: done.filter((g) => right(g, g.side)).length, halver: done.filter((g) => right(g, halverSide(g))).length };
}
