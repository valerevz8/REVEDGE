import { ASSETS, isCoin, type Asset } from "../assets";
import { binanceKlines } from "../halver/binance";
import { getSpotGold } from "../market/gold";
import { yahooChart } from "../market/yahoo";
import { memo } from "../store";
import { YAHOO, clean, noisy, type Candle } from "./series";

/** What happened to people who bought on any day in the past and simply held. */
const DAY = 24 * 60 * 60 * 1000;
export const HOLD_MONTHS = [3, 6, 12, 24, 36] as const;
export type HoldStats = { /** Starting days counted. */ n: number; /** Share that ended higher. */ up: number; q10: number; q25: number; q50: number; q75: number; q90: number; worst: number; /** Middle value of the deepest dip below the buying price along the way. */ dip: number };
export type HoldSpan = { months: number; /** Periods of this length that do not overlap. */ apart: number; once: HoldStats; monthly: HoldStats; /** Starts about as far below the peak as today. */ alike: { n: number; up: number; q50: number } | null };
export type Hold = { asset: Asset; price: number; since: number; /** Distance from the highest close so far, 0 or below. */ fall: number; history: Array<[close: number, t: number]>; spans: HoldSpan[] };

export async function daily(asset: Asset): Promise<Array<{ t: number; c: number; l: number }>> {
  if (isCoin(asset)) {
    const today = Math.floor(Date.now() / DAY) * DAY, seen = new Map<number, { t: number; c: number; l: number }>();
    const pages = await Promise.all(Array.from({ length: 4 }, (_, i) => { const endTime = today - 1 - i * 1000 * DAY; return binanceKlines({ symbol: `${asset}USDT`, interval: "1d", limit: 1000, startTime: endTime - 1000 * DAY + 1, endTime }).catch((error) => { if (i === 0) throw error; return []; }); }));
    for (const row of pages.flat()) { const t = Number(row[0]), c = Number(row[4]); if (c > 0) seen.set(t, { t, c, l: Number(row[3]) }); }
    // A page that failed would leave a hole; keep only the unbroken stretch up to today.
    const list = [...seen.values()].sort((a, b) => a.t - b.t), hole = list.findLastIndex((b, i) => i > 0 && b.t - list[i - 1].t > 5 * DAY);
    return hole > 0 ? list.slice(hole) : list;
  }
  const symbol = YAHOO[asset as keyof typeof YAHOO], { bars } = await yahooChart(symbol, "25y", "1d").catch(() => yahooChart(symbol, "10y", "1d"));
  const list = bars.map((b): Candle => ({ ...b, end: b.t + DAY, date: "" }));
  return noisy(asset) ? clean(list, true) : list;
}

const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
const short = (v: number) => Number(v.toFixed(4));
function stats(moves: number[], dips: number[]): HoldStats {
  const list = [...moves].sort((a, b) => a - b);
  return { n: list.length, up: short(list.filter((v) => v > 0).length / list.length), q10: short(at(list, 0.1)), q25: short(at(list, 0.25)), q50: short(at(list, 0.5)), q75: short(at(list, 0.75)), q90: short(at(list, 0.9)), worst: short(list[0]), dip: short(at([...dips].sort((a, b) => a - b), 0.5)) };
}

export const getHold = (asset: Asset) => memo(`hold-${asset}`, 60 * 60 * 1000, async (): Promise<Hold> => {
  if (ASSETS[asset].kind === "basket") throw new Error("a rebuilt basket holds only the coins that survived");
  const days = await daily(asset), month = isCoin(asset) ? 365 / 12 : 21, c = days.map((d) => d.c), n = c.length;
  if (n < month * 18) throw new Error(`not enough ${asset} days`);
  let peak = 0;
  const falls = c.map((v) => { peak = Math.max(peak, v); return v / peak - 1; }), fall = falls[n - 1];
  const spans = HOLD_MONTHS.flatMap((months): HoldSpan[] => {
    const ahead = Math.round(months * month), starts = n - ahead;
    if (Math.floor((n - 1) / ahead) < 3) return []; // fewer than three separate periods says nothing
    const once: number[] = [], monthly: number[] = [], dips: number[] = [], drops: number[] = [], alike: number[] = [];
    // Lowest low of the next `ahead` days, for every start, in one pass.
    const queue: number[] = [], lows = new Array<number>(n);
    for (let i = n - 1; i >= 0; i -= 1) { while (queue.length && days[queue[queue.length - 1]].l >= days[i].l) queue.pop(); queue.push(i); while (queue[0] > i + ahead) queue.shift(); lows[i] = days[queue[0]].l; }
    for (let i = 0; i < starts; i += 1) {
      const move = c[i + ahead] / c[i] - 1;
      once.push(move); dips.push(Math.min(0, lows[i] / c[i] - 1));
      let units = 0, worst = 0;
      for (let k = 0; k < months; k += 1) { const now = c[i + Math.round(k * month)]; units += 1 / now; worst = Math.min(worst, (units * now) / (k + 1) - 1); }
      monthly.push((c[i + ahead] * units) / months - 1); drops.push(worst);
      if (Math.abs(falls[i] - fall) <= 0.1) alike.push(move);
    }
    const near = alike.length >= 60 ? stats(alike, [0]) : null;
    return [{ months, apart: Math.floor((n - 1) / ahead), once: stats(once, dips), monthly: stats(monthly, drops), alike: near && { n: near.n, up: near.up, q50: near.q50 } }];
  });
  // Gold candles follow the COMEX contract; the prices shown are spot.
  const scale = asset === "GOLD" ? (await getSpotGold()).ratio : 1;
  const back = Math.round(36 * month), every = isCoin(asset) ? 7 : 5;
  return { asset, price: c[n - 1] * scale, since: days[0].t, fall: short(fall), history: days.slice(-back).filter((_, i, list) => (list.length - 1 - i) % every === 0).map((d) => [Number((d.c * scale).toPrecision(6)), d.t]), spans };
});
