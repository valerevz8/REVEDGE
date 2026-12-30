import { ASSETS, type Asset } from "../assets";
import { memo, within } from "../store";
import { candles } from "./series";

/** Daily moves of everything that can be traded, on the days that all of those markets were open. */
export type Days = { ok: true; dates: string[]; moves: Partial<Record<Asset, number[]>> };
const MOST = 250;

export const getDays = () => memo("days-together", 60 * 60_000, async (): Promise<Days> => {
  const assets = (Object.keys(ASSETS) as Asset[]).filter((a) => ASSETS[a].kind !== "basket");
  const loaded = (await Promise.allSettled(assets.map(async (a) => {
    // Coins trade around the clock: the last candle of a day is that day's close.
    const days = new Map((await within(12_000, `${a} days`, candles(a, false))).map((b) => [b.date, b.c]));
    return [a, days] as const;
  }))).flatMap((r) => (r.status === "fulfilled" && r.value[1].size > 100 ? [r.value] : []));
  const markets = loaded.filter(([a]) => ASSETS[a].kind === "session"), base = markets[0] ?? loaded[0];
  if (!base) throw new Error("no daily prices");
  const today = new Date().toISOString().slice(0, 10), dates = [...base[1].keys()].filter((d) => d < today && loaded.every(([, days]) => days.has(d))).sort().slice(-MOST - 1);
  if (dates.length < 60) throw new Error("too few days in common");
  return { ok: true, dates: dates.slice(1), moves: Object.fromEntries(loaded.map(([a, days]) => [a, dates.slice(1).map((d, i) => Number((days.get(d)! / days.get(dates[i])! - 1).toFixed(5)))])) };
});
