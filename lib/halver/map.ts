import { ASSET_KEYS, ASSETS } from "../assets";
import type { DayMap, MapRow } from "../map";
import { getValue } from "../risk/value";
import { memo, readBlob, within, writeBlob } from "../store";
import { getBias } from "./bias";
import { getToday } from "./today";

const KEY = "day-map-v1";
export const getMap = () => memo("day-map", 3 * 60_000, async (): Promise<DayMap> => {
  const all = await Promise.allSettled(ASSET_KEYS.map(async (asset): Promise<MapRow> => {
    const [bias, today, value] = await Promise.all([
      within(20_000, `${asset} bias`, getBias(asset)), within(20_000, `${asset} day`, getToday(asset)).catch(() => null),
      ASSETS[asset].kind === "basket" ? null : within(15_000, `${asset} value`, getValue(asset)).catch(() => null),
    ]);
    return { asset, bull: bias.bull, past: { trade: bias.past.trade.slice(-14).map((p) => p[1]), invest: bias.past.invest.slice(-14).map((p) => p[1]) }, day: today && { rough: today.rough, closes: today.closes, releases: today.releases }, score: value?.score ?? null };
  }));
  const fresh = all.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])), missing = fresh.length < ASSET_KEYS.length || fresh.some((r) => !r.day);
  // One slow asset must not hold up the others: its last line is shown until it answers, for half a day at most.
  const saved = missing ? await readBlob<DayMap>(KEY) : null, old = saved && Date.now() - Date.parse(saved.at) < 12 * 3600_000 ? saved.rows : [];
  const rows = ASSET_KEYS.flatMap((asset) => { const row = fresh.find((r) => r.asset === asset), before = old.find((r) => r.asset === asset); return row ? [row.day ? row : { ...row, day: before?.day ?? null }] : before ? [before] : []; }), map = { at: new Date().toISOString(), rows };
  if (!rows.length) throw new Error("no assets");
  if (!missing) await writeBlob(KEY, map);
  return map;
});
