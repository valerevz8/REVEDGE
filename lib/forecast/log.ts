import { COINS } from "../assets";
import { appendBlob, memo, readBlob } from "../store";
import { loadBars } from "./data";
import { getModel, type Asset, type Forecast } from "./forecast";
import { BAR_MS } from "./model";

const KEY = "forecast-log-v1";
const DAY = 24 * 60 * 60 * 1000;

/** Written before the outcome exists and never edited afterwards. The outcome is looked up when the record is read. */
export type LogEntry = { asset: Asset; from: number; loggedAt: number; up: number; lean: "BULLISH" | "BEARISH" | "NEUTRAL"; price: number; low: number; high: number };
type Log = { entries: LogEntry[] };

const dayOf = (t: number) => Math.floor(t / DAY);

/** Keeps the first forecast of each UTC day per coin, so days do not overlap and nothing can be picked afterwards. */
export async function logForecast(forecast: Forecast) {
  const from = Date.parse(forecast.candleClosedAt);
  // One attempt per candle and instance; the day's entry is almost always there already.
  await memo(`forecast-logged-${from}`, 4 * 60 * 60 * 1000, async () => {
    const saved = await appendBlob<Log>(KEY, (log) => add(log, forecast, from));
    if (!saved) throw new Error("not saved"); // forgotten by memo, so the next request tries again
  }).catch(() => undefined);
}

function add(saved: Log | null, forecast: Forecast, from: number): Log | null {
  const entries = saved?.entries ?? [];
  const fresh = forecast.assets
    .filter((a) => !entries.some((e) => e.asset === a.asset && dayOf(e.from) >= dayOf(from)))
    .map((a): LogEntry => ({ asset: a.asset, from, loggedAt: Date.now(), up: a.up, lean: a.lean, price: a.price, low: a.low, high: a.high }));
  return fresh.length ? { entries: [...entries, ...fresh] } : null;
}

export type ScoredEntry = LogEntry & { until: number; result: { price: number; movePct: number; inside: boolean; /** null when no side was named */ hit: boolean | null } | null };

export const getRecord = () => memo("forecast-record", 5 * 60 * 1000, async () => {
  const [model, log] = await Promise.all([getModel(), readBlob<Log>(KEY)]);
  const entries = log?.entries ?? [];
  const oldest = Math.min(...entries.map((e) => e.from));
  const count = entries.length ? Math.ceil((Date.now() - oldest) / BAR_MS) + 2 : 0;
  const closes = Object.fromEntries(await Promise.all(COINS.map(async (asset) =>
    [asset, new Map(entries.some((e) => e.asset === asset) ? (await loadBars(`${asset}USDT`, count)).map((bar) => [bar.t + BAR_MS, bar.c]) : [])]))) as Record<Asset, Map<number, number>>;
  const live = entries.map((e): ScoredEntry => {
    const until = e.from + DAY;
    const price = closes[e.asset].get(until);
    return { ...e, until, result: price === undefined ? null : {
      price, movePct: (price / e.price - 1) * 100, inside: price >= e.low && price <= e.high,
      hit: e.lean === "NEUTRAL" ? null : e.lean === "BULLISH" ? price > e.price : price < e.price,
    } };
  }).sort((a, b) => b.from - a.from);
  const summary = (asset: Asset) => {
    const done = live.filter((e) => e.asset === asset && e.result);
    const calls = done.filter((e) => e.result!.hit !== null);
    return { scored: done.length, inside: done.filter((e) => e.result!.inside).length, calls: calls.length, hits: calls.filter((e) => e.result!.hit).length };
  };
  return {
    ok: true as const,
    since: entries.length ? new Date(oldest).toISOString() : null,
    assets: COINS.flatMap((asset) => { const m = model.assets[asset]; return m ? [{ asset, test: m.report, recent: m.recent, live: summary(asset) }] : []; }),
    entries: live.slice(0, 240),
  };
});
export type ForecastRecord = Awaited<ReturnType<typeof getRecord>>;
