import { isCoin, type Asset } from "../assets";
import { etToUtcMs } from "../calendar/events";
import type { ImpactType } from "../calendar/impact";
import { pastReleases } from "../calendar/past";
import { RELEASES } from "../calendar/releases";
import { canReplay } from "../risk/replay";
import { hourly, YAHOO } from "../risk/series";
import { memo, readBlob, writeBlob } from "../store";
import { binanceKlines } from "./binance";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** The day after one release: high, low and close of each step against the price at the release, in percent. */
export type Replay = { at: number; path: number[] };
export type Scenario = { ok: true; asset: Asset; type: ImpactType; /** Minutes in one step. */ every: number; since: number; rows: Replay[] };
const releasesOf = (type: ImpactType, now: number) => [...new Set([...RELEASES[type].map((date) => etToUtcMs(date, type === "FOMC" ? "14:00" : "08:30")!), ...pastReleases(type, now, 200).map((r) => r.utcMs)])].filter((t) => t + DAY <= now).sort((a, b) => a - b);
const pct = (v: number, base: number) => Number(((v / base - 1) * 100).toFixed(2));

async function coinDay(asset: Asset, at: number): Promise<Replay | null> {
  const rows = await binanceKlines({ symbol: `${asset}USDT`, interval: "5m", startTime: at, endTime: at + DAY - 1, limit: 288 }), base = Number(rows[0]?.[1]);
  if (rows.length < 288 || Number(rows[0][0]) !== at || !(base > 0)) return null;
  const path: number[] = [];
  for (let i = 0; i < 288; i += 3) { const part = rows.slice(i, i + 3); path.push(pct(Math.max(...part.map((r) => Number(r[2]))), base), pct(Math.min(...part.map((r) => Number(r[3]))), base), pct(Number(part[2][4]), base)); }
  return { at, path };
}

/** Past days never change, so each is fetched once and kept. */
async function coinDays(asset: Asset, type: ImpactType, all: number[]): Promise<Replay[]> {
  const key = `scenario-v1-${asset}-${type}`, saved = (await readBlob<Replay[]>(key)) ?? [], known = new Set(saved.map((r) => r.at)), missing = all.filter((t) => !known.has(t)), fresh: Replay[] = [];
  for (let i = 0; i < missing.length; i += 12) fresh.push(...(await Promise.allSettled(missing.slice(i, i + 12).map((t) => coinDay(asset, t)))).flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : [])));
  const rows = [...saved, ...fresh].sort((a, b) => a.at - b.at);
  if (fresh.length) await writeBlob(key, rows);
  return rows;
}

/** Markets that close: hourly candles, which Yahoo keeps for two years. Hours without trading repeat the last price. */
async function sessionDays(asset: keyof typeof YAHOO, all: number[]): Promise<Replay[]> {
  const bars = await hourly(asset, "2y");
  return all.flatMap((at): Replay[] => {
    const before = bars.findLast((b) => b.end <= at);
    if (!before || at - before.end > 4 * DAY) return [];
    const after = bars.filter((b) => b.end > at && b.t < at + DAY);
    if (after.length < 5) return [];
    const path: number[] = [];
    let last = 0;
    for (let h = 0; h < 24; h += 1) { const bar = after.find((b) => Math.floor((b.end - 1 - at) / HOUR) === h); if (bar) last = pct(bar.c, before.c); path.push(bar ? pct(bar.h, before.c) : last, bar ? pct(bar.l, before.c) : last, last); }
    return [{ at, path }];
  });
}

export const getScenario = (asset: Asset, type: ImpactType) => memo(`scenario-${asset}-${type}`, 30 * MIN, async (): Promise<Scenario> => {
  if (!canReplay(asset)) throw new Error("no past days");
  const all = releasesOf(type, Date.now()), coin = isCoin(asset), rows = coin ? await coinDays(asset, type, all) : await sessionDays(asset as keyof typeof YAHOO, all);
  if (rows.length < 5) throw new Error(`${asset} ${type}: only ${rows.length} past days`);
  return { ok: true, asset, type, every: coin ? 15 : 60, since: rows[0].at, rows };
});
