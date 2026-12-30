import { ASSETS, isPair, isStock, type Asset } from "../assets";
import { loadBars } from "../forecast/data";
import { BAR_MS } from "../forecast/model";
import { binanceKlines } from "../halver/binance";
import { getTotals } from "../market/market";
import { yahooChart } from "../market/yahoo";
import { xauDays } from "./xau-history";

/** A closed candle: opened at t, closed at end. `date` is the local trading day of markets that close. */
export type Candle = { t: number; end: number; h: number; l: number; c: number; date: string };
const HOUR = 3600_000, DAY = 24 * HOUR;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const YAHOO = { GOLD: "GC=F", EURUSD: "EURUSD=X", GBPUSD: "GBPUSD=X", USDJPY: "JPY=X", SPX: "^GSPC", NASDAQ: "^IXIC", DXY: "DX-Y.NYB", USDIDR: "IDR=X" } as const;
/** Yahoo gives today's clock offset for every candle, so in the other half of the year a day opens at 23:00 the evening before. */
const sessionDay = (t: number, offset: number) => isoDay(t + offset + 2 * HOUR);
const weekday = (date: string) => { const d = new Date(`${date}T00:00:00Z`).getUTCDay(); return d > 0 && d < 6; };
/** Currency quotes from Yahoo carry bad ticks; exchange prices do not. */
export const noisy = (asset: Asset) => asset === "USDIDR" || isPair(asset);

// Largest coins with Binance history back to 2020. Together they are most of TOTAL3 outside stablecoins;
// everything else is assumed to move with them.
const BASKET = { BNB: "binancecoin", XRP: "ripple", SOL: "solana", TRX: "tron", DOGE: "dogecoin", ADA: "cardano", LINK: "chainlink", XLM: "stellar", BCH: "bitcoin-cash", LTC: "litecoin", AVAX: "avalanche-2", HBAR: "hedera-hashgraph", DOT: "polkadot", UNI: "uniswap" };
export const BASKET_SIZE = Object.keys(BASKET).length;
/** Coins held of each member, scaled up to the whole market, plus the part that does not move (stablecoins). */
export type Weights = { units: Record<string, number>; fixed: number };

export async function basketWeights(asset: "TOTAL2" | "TOTAL3"): Promise<Weights> {
  const totals = await getTotals();
  if (!totals?.caps) throw new Error("market totals unavailable");
  const { caps, stable, total3 } = totals;
  const symbols = Object.keys(BASKET) as Array<keyof typeof BASKET>;
  const last = await Promise.all([...symbols, "ETH"].map(async (s) => [s, Number((await binanceKlines({ symbol: `${s}USDT`, interval: "1h", limit: 1 })).at(-1)?.[4])] as const));
  const priceOf = Object.fromEntries(last), known = symbols.reduce((s, k) => s + (caps[BASKET[k]] ?? 0), 0);
  const scale = (total3 - stable) / known;
  if (!(known > 0) || !(scale >= 1) || !(scale < 4)) throw new Error("basket does not add up");
  const units: Record<string, number> = Object.fromEntries(symbols.map((k) => [k, ((caps[BASKET[k]] ?? 0) * scale) / priceOf[k]]));
  if (asset === "TOTAL2") units.ETH = caps.ethereum / priceOf.ETH;
  return { units, fixed: stable };
}

async function basketCandles({ units, fixed }: Weights, count: number): Promise<Candle[]> {
  const symbols = Object.keys(units).filter((s) => units[s] > 0);
  const series = await Promise.all(symbols.map(async (s) => new Map((await loadBars(`${s}USDT`, count)).map((b) => [b.t, b]))));
  const base = series.reduce((a, b) => (a.size <= b.size ? a : b));
  return [...base.keys()].sort((a, b) => a - b).flatMap((t) => {
    let h = fixed, l = fixed, c = fixed;
    // Adding the highs assumes the coins peak together, so the range errs slightly on the wide side.
    for (const [i, s] of symbols.entries()) { const b = series[i].get(t); if (!b) return []; h += b.h * units[s]; l += b.l * units[s]; c += b.c * units[s]; }
    return [{ t, end: t + BAR_MS, h, l, c, date: isoDay(t) }];
  });
}

/** Yahoo's currency candles carry single bad ticks; a wick far beyond anything recent is cut and a lone jump that reverses is dropped. */
export function clean(bars: Candle[], daily = false) {
  const size = bars.map((b, i) => (i ? Math.abs(Math.log(b.c / bars[i - 1].c)) : 0));
  const typical = (i: number) => { const list = size.slice(Math.max(0, i - 60), i).sort((a, b) => a - b); return Math.max(0.0008, list[list.length >> 1] ?? 0.002); };
  return bars.flatMap((b, i) => {
    if (i < 20 || i === bars.length - 1) return [b];
    const limit = typical(i) * 8, before = bars[i - 1].c, after = bars[i + 1].c, jump = Math.abs(Math.log(b.c / before)), kept = Math.abs(Math.log(after / before));
    // A currency does not leap six ordinary days and give nearly all of it back on the next.
    if (daily && jump > typical(i) * 6 && kept < jump * 0.25) return [];
    if (jump > limit * 1.5 && kept < limit * 0.5) return [];
    const top = Math.max(b.c, before) * Math.exp(limit), low = Math.min(b.c, before) * Math.exp(-limit);
    return [{ ...b, h: Math.min(b.h, top), l: Math.max(b.l, low) }];
  });
}

/** Spot gold up to early 2022, then the COMEX contract from the point where Yahoo follows one that really trades. */
async function goldCandles(long: boolean): Promise<Candle[]> {
  const { bars, offset, running } = await yahooChart(YAHOO.GOLD, long ? "5y" : "2y", "1d"), thin = bars.findLastIndex((b, i) => i < bars.length - 3 && b.v < 5000 && bars[i + 1].v < 5000);
  const recent = bars.slice(thin + 2).map((b): Candle => ({ t: b.t, end: b.t + DAY, h: b.h, l: b.l, c: b.c, date: sessionDay(b.t, offset) })).filter((b) => weekday(b.date) && b.date !== running);
  if (!long) return recent;
  const old = xauDays().filter((b) => b.t < recent[0].t), scale = recent[0].c / old[old.length - 1].c;
  // The two stretches are joined without a jump: only the size of moves matters here, not the price level.
  return [...old.map((b): Candle => ({ t: b.t, end: b.t + DAY, h: b.h * scale, l: b.l * scale, c: b.c * scale, date: isoDay(b.t) })), ...recent];
}

async function sessionCandles(asset: keyof typeof YAHOO, range: string): Promise<Candle[]> {
  const { bars, offset, running } = await yahooChart(YAHOO[asset], range, "1d");
  const days = new Map<string, Candle>();
  for (const b of bars) { const date = sessionDay(b.t, offset); if (weekday(date) && date !== running) days.set(date, { ...b, end: b.t + (isStock(asset) ? 6.5 * HOUR : DAY), date }); }
  const list = [...days.values()].sort((a, b) => a.t - b.t);
  return noisy(asset) ? clean(list, true) : list;
}

export async function hourly(asset: keyof typeof YAHOO, range: string): Promise<Candle[]> {
  const { bars, offset } = await yahooChart(YAHOO[asset], range, "1h");
  const list = bars.map((b) => ({ ...b, end: b.t + HOUR, date: isoDay(b.t + offset) }));
  return noisy(asset) ? clean(list) : list;
}

/** The latest one-hour candles of a coin, closed ones only. */
export async function recentHours(asset: Asset, count: number): Promise<Candle[]> {
  const rows = await binanceKlines({ symbol: `${asset}USDT`, interval: "1h", limit: count + 1 }), now = Date.now();
  return rows.map((r) => ({ t: Number(r[0]), end: Number(r[0]) + HOUR, h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), date: isoDay(Number(r[0])) })).filter((b) => b.c > 0 && b.end <= now);
}

/** Closed candles, oldest first. `long` is everything used for training, otherwise just enough for today's volatility. */
export function candles(asset: Asset, long: boolean, weights?: Weights): Promise<Candle[]> {
  const kind = ASSETS[asset].kind;
  if (asset === "GOLD") return goldCandles(long);
  if (kind === "session") return sessionCandles(asset as keyof typeof YAHOO, long ? "10y" : "2y");
  if (kind === "basket") return basketCandles(weights!, long ? 11000 : 3000);
  return loadBars(`${asset}USDT`, long ? 11000 : 3000).then((list) => list.map((b) => ({ t: b.t, end: b.t + BAR_MS, h: b.h, l: b.l, c: b.c, date: isoDay(b.t) })));
}
