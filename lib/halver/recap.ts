import { pastReleases } from "../calendar/past";
import { memo } from "../store";
import { binanceKlines } from "./binance";

const MIN = 60_000;
const STEPS = { m15: 15, h1: 60, h4: 240, h24: 1440 } as const;
export type RecapStep = keyof typeof STEPS;
export type RecapRow = { date: string; utcMs: number; price: number; moves: Record<RecapStep, number | null>; high: number; low: number; path: number[] };

/** How BTC moved after one release, from five-minute candles. A step that has not happened yet stays null. */
async function one({ date, utcMs }: { date: string; utcMs: number }): Promise<RecapRow | null> {
  const now = Date.now();
  const rows = await binanceKlines({ symbol: "BTCUSDT", interval: "5m", startTime: utcMs, endTime: Math.min(now, utcMs + 1440 * MIN - 1), limit: 288 });
  const candles = rows.map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]) }));
  const price = candles[0]?.t === utcMs ? candles[0].o : 0;
  if (!(price > 0)) return null;
  const pct = (value: number) => Number(((value / price - 1) * 100).toFixed(2));
  const moves = Object.fromEntries(Object.entries(STEPS).map(([key, minutes]) => {
    const candle = candles.find((c) => c.t === utcMs + (minutes - 5) * MIN);
    return [key, candle && utcMs + minutes * MIN <= now ? pct(candle.c) : null];
  })) as RecapRow["moves"];
  // Every half hour is enough to draw the shape of the day.
  const path = [0, ...candles.filter((_, i) => i % 6 === 5).map((c) => pct(c.c))];
  return { date, utcMs, price, moves, high: pct(Math.max(...candles.map((c) => c.h))), low: pct(Math.min(...candles.map((c) => c.l))), path };
}

export const getRecap = (type: string) => memo(`recap-${type}`, 10 * 60 * 1000, async () => {
  const releases = pastReleases(type, Date.now());
  const rows = (await Promise.all(releases.map((release) => one(release).catch(() => null)))).filter((row): row is RecapRow => row !== null);
  if (releases.length && !rows.length) throw new Error("recap candles unavailable");
  // The middle value: with six releases, one crash day would otherwise set the "usual" move by itself.
  const usual = (key: RecapStep) => {
    const sizes = rows.flatMap((row) => row.moves[key] ?? []).map(Math.abs).sort((a, b) => a - b), mid = sizes.length >> 1;
    return sizes.length ? Number((sizes.length % 2 ? sizes[mid] : (sizes[mid - 1] + sizes[mid]) / 2).toFixed(2)) : null;
  };
  return { ok: true as const, type, rows, typical: { m15: usual("m15"), h1: usual("h1"), h4: usual("h4"), h24: usual("h24") }, source: "Binance spot 5m klines" };
});
export type Recap = Awaited<ReturnType<typeof getRecap>>;
