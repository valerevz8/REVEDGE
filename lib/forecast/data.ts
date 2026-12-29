import { binanceKlines } from "../halver/binance";
import { BAR_MS, type Bar, type Daily } from "./model";

const toBar = (row: any[]): Bar => ({ t: Number(row[0]), h: Number(row[2]), l: Number(row[3]), c: Number(row[4]), v: Number(row[5]), tb: Number(row[9]) });

/** Closed 4h candles only, oldest first. */
export async function loadBars(symbol: string, count: number): Promise<Bar[]> {
  const now = Date.now();
  const lastOpen = Math.floor(now / BAR_MS) * BAR_MS;
  const pages = Math.ceil(count / 1000);
  const chunks = await Promise.all(Array.from({ length: pages }, (_, i) => {
    const endTime = lastOpen - 1 - i * 1000 * BAR_MS;
    return binanceKlines({ symbol, interval: "4h", limit: 1000, endTime, startTime: endTime - 1000 * BAR_MS + 1 });
  }));
  const seen = new Map<number, Bar>();
  for (const row of chunks.flat()) { const bar = toBar(row); if (bar.c > 0 && bar.t + BAR_MS <= now) seen.set(bar.t, bar); }
  return [...seen.values()].sort((a, b) => a.t - b.t);
}

export async function loadDaily(symbol: string, range: string): Promise<Daily[]> {
  try {
    const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`, { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return [];
    const result = (await response.json())?.chart?.result?.[0];
    const closes: unknown[] = result?.indicators?.quote?.[0]?.close ?? [];
    return (result?.timestamp ?? [])
      .map((t: number, i: number) => ({ t: t * 1000, c: Number(closes[i]) }))
      .filter((row: Daily) => Number.isFinite(row.c) && row.c > 0);
  } catch {
    return [];
  }
}
