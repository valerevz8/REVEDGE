import { ASSETS, isCoin, type Asset } from "../assets";
import { EVENTS, etToUtcMs } from "../calendar/events";
import { releaseType, type ImpactType } from "../calendar/impact";
import { RELEASES } from "../calendar/releases";
import { fit, predict, type Fitted } from "../forecast/model";
import { BIG, LARGE_HOUR, radarOf, type Radar, type RadarLevel, type RadarTest, type RadarWhy, type Started } from "../radar";
import { memo, readBlob, writeBlob } from "../store";
import { getSetups } from "./setup";
import { basketWeights, candles, recentHours, type Candle } from "./series";

const HOUR = 3600_000, DAY = 24 * HOUR, MAX_AGE = 7 * DAY;
const KEYS = ["last", "day", "week", "month"] as const;
type Setup = { perDay: number; year: number; spans: [number, number, number, number]; round: boolean };
const AROUND: Setup = { perDay: 6, year: 2190, spans: [1, 6, 42, 180], round: true }, SESSION: Setup = { perDay: 1, year: 252, spans: [1, 2, 5, 21], round: false };
const setupOf = (asset: Asset) => (ASSETS[asset].kind === "session" ? SESSION : AROUND);

// Every release that has come out or is planned, by the moment it moves markets.
const NEWS: Array<{ type: ImpactType; at: number }> = [
  ...(Object.keys(RELEASES) as ImpactType[]).flatMap((type) => RELEASES[type].map((date) => ({ type, at: etToUtcMs(date, type === "FOMC" ? "14:00" : "08:30")! }))),
  ...EVENTS.flatMap((e) => { const type = releaseType(e.title), at = etToUtcMs(e.date, e.timeET); return type && at ? [{ type, at }] : []; }),
].sort((a, b) => a.at - b.at);
const newsIn = (from: number, to: number) => NEWS.find((n) => n.at > from && n.at <= to);

/** Everything known at the close of candle i about the day that follows; null before a year of history exists. */
function readings(bars: Candle[], { perDay, year, spans, round }: Setup) {
  const move = [0], wide = [0];
  for (let i = 0; i < bars.length; i += 1) {
    move.push(move[i] + (i ? Math.log(bars[i].c / bars[i - 1].c) ** 2 : 0));
    // The candle's own height, joined to the close before it so that a gap counts too.
    const top = i ? Math.max(bars[i].h, bars[i - 1].c) : bars[i].h, low = i ? Math.min(bars[i].l, bars[i - 1].c) : bars[i].l;
    wide.push(wide[i] + Math.log(top / low) ** 2 / (4 * Math.LN2));
  }
  return bars.map((b, i) => {
    if (i < year) return null;
    const usual = Math.sqrt(((move[i + 1] - move[i + 1 - year]) / year) * perDay);
    if (!(usual > 0)) return null;
    const pace = spans.map((n) => Math.sqrt(((wide[i + 1] - wide[i + 1 - n]) / n) * perDay) / usual), at = new Date(b.end), hour = Math.floor(at.getUTCHours() / 4), week = at.getUTCDay();
    const clock = round ? [week === 0 || week === 6 ? 1 : 0, week === 5 && hour >= 4 ? 1 : 0, ...[0, 1, 2, 3, 4].map((k) => (hour === k ? 1 : 0))] : [week === 5 || week === 6 ? 1 : 0];
    const news = newsIn(b.end, round ? b.end + DAY : nextClose(b.end));
    return { usual, pace, news, x: [...pace.map((p) => Math.log(Math.max(0.02, p))), ...clock, news ? 1 : 0] };
  });
}
/** End of the trading day that follows, with weekends skipped. */
function nextClose(end: number) { let t = end + DAY; while ([0, 6].includes(new Date(t - HOUR).getUTCDay())) t += DAY; return t; }

/** How far price went up and down over the next day, in usual days. */
const reach = (bars: Candle[], i: number, n: number, usual: number) => { const next = bars.slice(i + 1, i + 1 + n); return next.length < n ? null : { up: Math.log(Math.max(...next.map((b) => b.h)) / bars[i].c) / usual, down: Math.log(bars[i].c / Math.min(...next.map((b) => b.l))) / usual }; };

type Stored = { trainedAt: number; model: Fitted; base: number; /** Share of big days that reached it above, and below. */ above: number; below: number; test: RadarTest };
const learn = (xs: number[][], ys: number[], ahead: number) => fit(xs, ys, ahead, 0.5, 5);

export function train(bars: Candle[], setup: Setup): Omit<Stored, "trainedAt"> {
  const rows = readings(bars, setup).flatMap((r, i) => { const w = r && reach(bars, i, setup.perDay, r.usual); return r && w ? [{ i, x: r.x, up: w.up >= BIG ? 1 : 0, down: w.down >= BIG ? 1 : 0, big: w.up >= BIG || w.down >= BIG ? 1 : 0 }] : []; });
  if (rows.length < 500) throw new Error("not enough history for the radar");
  const share = (list: number[]) => list.reduce((s, v) => s + v, 0) / Math.max(1, list.length), start = Math.floor(rows.length * 0.4), folds = 8, step = Math.ceil((rows.length - start) / folds);
  const levels: Record<RadarLevel, number[]> = { calm: [], raised: [], high: [] };
  for (let from = start; from < rows.length; from += step) {
    // Only days that were over before the tested stretch began.
    const known = rows.filter((r) => r.i + setup.perDay <= rows[from].i), model = learn(known.map((r) => r.x), known.map((r) => r.big), setup.perDay), base = share(known.map((r) => r.big));
    for (const r of rows.slice(from, from + step)) levels[radarOf(predict(model, r.x).up, base)].push(r.big);
  }
  const all = [...levels.calm, ...levels.raised, ...levels.high], real = share(all), marked = [...levels.raised, ...levels.high], days = (n: number) => Math.round(n / setup.perDay), big = rows.filter((r) => r.big);
  const sum = (key: RadarLevel) => ({ days: days(levels[key].length), real: Number(share(levels[key]).toFixed(3)) });
  return {
    model: learn(rows.map((r) => r.x), rows.map((r) => r.big), setup.perDay), base: share(rows.map((r) => r.big)), above: share(big.map((r) => r.up)), below: share(big.map((r) => r.down)),
    test: { from: bars[rows[start].i].end, days: days(all.length), base: Number(real.toFixed(3)), levels: { calm: sum("calm"), raised: sum("raised"), high: sum("high") }, works: days(marked.length) >= 30 && share(marked) >= 1.35 * real },
  };
}

const getModel = (asset: Asset) => memo(`radar-model-${asset}`, HOUR, async (): Promise<Stored> => {
  const key = `radar-v1-${asset}`, saved = await readBlob<Stored>(key);
  if (saved && Date.now() - saved.trainedAt < MAX_AGE) return saved;
  try {
    const weights = asset === "TOTAL2" || asset === "TOTAL3" ? await basketWeights(asset) : undefined, fresh = { trainedAt: Date.now(), ...train(await candles(asset, true, weights), setupOf(asset)) };
    await writeBlob(key, fresh);
    return fresh;
  } catch (error) {
    console.error("HALVER radar training failed", asset, error);
    if (!saved) throw error;
    return saved;
  }
});

/** The newest large hour of the last day; hours within a day of an earlier one belong to that one. */
export function startedIn(hours: Candle[], usual: number, now: number): Started | null {
  let last: Started | null = null;
  for (let i = 1; i < hours.length; i += 1) {
    const move = Math.log(hours[i].c / hours[i - 1].c);
    if (Math.abs(move) < LARGE_HOUR * usual || (last && hours[i].end - last.at < DAY)) continue;
    last = { side: move > 0 ? 1 : -1, at: hours[i].end, move: Math.exp(move) - 1, from: hours[i - 1].c };
  }
  return last && now - last.at < DAY ? last : null;
}

export const getRadar = (asset: Asset) => memo(`radar-${asset}`, 5 * 60_000, async (): Promise<Radar> => {
  const setup = setupOf(asset), coin = ASSETS[asset].kind === "coin", weights = asset === "TOTAL2" || asset === "TOTAL3" ? await basketWeights(asset) : undefined;
  const [stored, bars, hours, setups] = await Promise.all([getModel(asset), candles(asset, false, weights), coin ? recentHours(asset, 72).catch(() => []) : [], isCoin(asset) ? getSetups(asset).catch((error) => { console.error("HALVER setups missing", asset, error instanceof Error ? error.message : error); return null; }) : null]);
  const now = Date.now(), read = readings(bars, setup).at(-1);
  if (!read) throw new Error(`not enough ${asset} candles for the radar`);
  // Read at this moment, a release that has just come out is no longer ahead.
  const ahead = newsIn(now, setup.round ? now + DAY : nextClose(Math.max(now, bars[bars.length - 1].end)));
  const x = [...read.x.slice(0, -1), ahead ? 1 : 0], { up: chance, parts } = predict(stored.model, x), slope = chance * (1 - chance) * 100, clock = parts.slice(KEYS.length, -1).reduce((s, v) => s + v, 0);
  const why: RadarWhy[] = [
    { key: "day", value: read.pace[1], points: (parts[0] + parts[1]) * slope }, { key: "week", value: read.pace[2], points: parts[2] * slope }, { key: "month", value: read.pace[3], points: parts[3] * slope },
    { key: "clock", value: 0, points: clock * slope }, ...(ahead ? [{ key: "news" as const, value: ahead.at, name: ahead.type, points: parts[parts.length - 1] * slope }] : []),
  ];
  const round = (v: number) => Number(v.toFixed(4));
  return {
    asset, at: new Date(now).toISOString(), session: !setup.round, size: round(Math.exp(BIG * read.usual) - 1), chance: round(chance), base: round(stored.base), level: radarOf(chance, stored.base),
    up: round(chance * stored.above), down: round(chance * stored.below), why: why.map((w) => ({ ...w, value: w.key === "news" ? w.value : round(w.value), points: Number(w.points.toFixed(2)) })), test: stored.test, started: startedIn(hours, read.usual, now), setups,
  };
});
