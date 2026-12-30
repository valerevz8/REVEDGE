import { ASSETS, isCoin, isStock, type Asset } from "../assets";
import { BANKS } from "../calendar/banks";
import { EVENTS, etToUtcMs, zoneToUtcMs } from "../calendar/events";
import { releaseType } from "../calendar/impact";
import { TOUCHES } from "../calendar/touches";
import { getForecast } from "../forecast/forecast";
import { distanceFor } from "../risk/math";
import { getDayTest, getRisk } from "../risk/risk";
import { memo, within } from "../store";
import type { Release, Today } from "../today";

const HOUR = 3600_000;
/** Everything the verdict on today rests on, for one asset. The verdict itself is made where the clock is: see lib/today.ts. */
export const getToday = (asset: Asset) => memo(`today-${asset}`, 5 * 60 * 1000, async (): Promise<Today> => {
  const [risk, coin, test] = await Promise.all([
    getRisk(asset), isCoin(asset) ? getForecast().then((f) => f.assets.find((a) => a.asset === asset)).catch(() => undefined) : undefined,
    within(12_000, `${asset} day test`, getDayTest(asset)).catch((error) => { console.error("HALVER day test missing", asset, error instanceof Error ? error.message : error); return null; }),
  ]);
  const h = risk.horizons.h24, now = Date.now(), days = ASSETS[asset].kind === "session" ? 5 : 7, back = risk.history.at(-1 - days * risk.perDay) ?? risk.history[0];
  const us = EVENTS.flatMap((e): Release[] => { const name = releaseType(e.title), utc = etToUtcMs(e.date, e.timeET); return name && utc ? [{ name, utc }] : []; });
  const banks = BANKS.flatMap((e): Release[] => { const utc = e.local ? zoneToUtcMs(e.date, e.local.time, e.local.zone) : null; return utc && TOUCHES[e.currency]?.includes(asset) ? [{ name: e.title.replace(" Rate Decision", ""), utc }] : []; });
  return {
    asset, at: risk.at, rough: risk.rough, closes: isStock(asset) ? "stock" : ASSETS[asset].kind === "session" ? "fx" : null, releases: [...us, ...banks].filter((e) => e.utc > now - HOUR && e.utc < now + 26 * HOUR),
    up: coin?.up ?? h.lean?.up ?? 0.5, picked: coin?.test.picked ?? h.lean?.tested.picked ?? null,
    week: Number(((risk.price / back[0] - 1) * 100).toFixed(2)), usual: Number(((Math.exp(risk.horizons.d7.calm) - 1) * 100).toFixed(2)),
    stop: [distanceFor(h, 0.2, true), distanceFor(h, 0.2, false)], test: test && { from: test.from, levels: test.levels },
  };
});
