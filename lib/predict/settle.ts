import { ASSETS, isCoin, type Asset } from "../assets";
import { binanceKlines } from "../halver/binance";
import { yahooChart } from "../market/yahoo";
import { YAHOO } from "../risk/series";
import { memo } from "../store";

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
export const OLDEST = 80 * DAY;

/** Five-minute prices for recent weeks, one-hour prices before that. */
const rowsOf = (asset: keyof typeof YAHOO, age: number) => {
  const [range, interval, size] = age < 4 * DAY ? (["5d", "5m", 5] as const) : age < 27 * DAY ? (["1mo", "5m", 5] as const) : (["3mo", "1h", 60] as const);
  return memo(`settle-${asset}-${range}`, 5 * MINUTE, async () => (await yahooChart(YAHOO[asset], range, interval)).bars.map((b) => ({ end: b.t + size * MINUTE, c: b.c })));
};

/** Move in percent between two moments, both read from the same series. */
export const settle = (asset: Asset, from: number, until: number) => memo(`settled-${asset}-${from}-${until}`, 6 * 60 * MINUTE, async (): Promise<number> => {
  let start: number, end: number;
  if (isCoin(asset)) {
    const at = async (t: number) => Number((await binanceKlines({ symbol: `${asset}USDT`, interval: "1m", startTime: Math.floor(t / MINUTE) * MINUTE, limit: 1 }))[0]?.[1]);
    [start, end] = await Promise.all([at(from), at(until)]);
  } else if (ASSETS[asset].kind === "session") {
    const rows = await rowsOf(asset as keyof typeof YAHOO, Date.now() - from), at = (t: number) => rows.findLast((r) => r.end <= t)?.c ?? NaN;
    [start, end] = [at(from), at(until)];
  } else throw new Error("no price by the minute");
  if (!(start > 0) || !(end > 0)) throw new Error(`${asset} prices missing`);
  return Number(((end / start - 1) * 100).toFixed(4));
});
