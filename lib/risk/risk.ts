import { EVENTS, etToUtcMs } from "../calendar/events";
import { IMPACT, releaseType, type ImpactType } from "../calendar/impact";
import { RELEASES } from "../calendar/releases";
import { ASSETS, isPair, isStock, type Asset, type Kind } from "../assets";
import { BAR_MS } from "../forecast/model";
import { getDirection, type Direction, type SpanKey } from "../predict/direction";
import { memo, readBlob, within, writeBlob } from "../store";
import { addTrading, tradingMs, weekend, END_MAX, END_STEP, Z_STEP, cutsFor, endBelow, type Horizon, type HorizonKey } from "./math";
import { getSpotGold } from "../market/gold";
import { levelOf, type DayTest, type Level } from "../today";
import { basketWeights, recentHours, candles, hourly, type Candle, type Weights, type YAHOO } from "./series";

/**
 * Stop risk: how often price touched a level this far away within the horizon, measured on every candle
 * of the last five years (ten for gold, currencies and indices) and scaled by current volatility.
 * Direction is close to a coin flip; the size of moves is not, which is why this number can be trusted,
 * and every asset is tested the same way.
 */
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const Z = 61, HOUR = 60 * 60 * 1000, DAY = 24 * HOUR;
const keyFor = (asset: Asset) => `risk-model-v8-${asset}`;
/** The four-hour horizon exists only for markets that trade day and night. */
type PerHorizon<T> = { h4?: T } & Record<Exclude<HorizonKey, "h4">, T>;
type Setup = { bars: number; weights: [number, number, number]; stops: number[] };
type Plan = { year: number; month: number; perDay: number; refit: number; /** How slowly the recent reading forgets. */ fade?: number; setup: PerHorizon<Setup> };
// Volatility = recent, 30-day and one-year readings. The longer the horizon, the more it returns to normal.
const AROUND: Plan = { year: 2190, month: 180, perDay: 6, refit: 180, setup: {
  h4: { bars: 1, weights: [0.6, 0.2, 0.2], stops: [0.004, 0.006, 0.01, 0.015, 0.025] },
  h24: { bars: 6, weights: [0.6, 0.2, 0.2], stops: [0.01, 0.015, 0.02, 0.03, 0.05] },
  h72: { bars: 18, weights: [0.4, 0.2, 0.4], stops: [0.015, 0.025, 0.035, 0.05, 0.08] },
  d7: { bars: 42, weights: [0.3, 0.3, 0.4], stops: [0.025, 0.04, 0.06, 0.08, 0.12] },
} };
// Markets that close: the horizons are 1, 3 and 5 trading days, and stops are tested relative to a usual move.
const SESSION: Plan = { year: 252, month: 21, perDay: 1, refit: 60, setup: {
  h24: { bars: 1, weights: [0.6, 0.2, 0.2], stops: [] },
  h72: { bars: 3, weights: [0.4, 0.2, 0.4], stops: [] },
  d7: { bars: 5, weights: [0.3, 0.3, 0.4], stops: [] },
} };
/** Gold, the dollar index and the large currency pairs trade almost around the clock on weekdays, so their four hours come from two years of one-hour candles. */
const HOURLY = { year: 1500, month: 480, perDay: 23, refit: 250, fade: 0.985, setup: { h4: { bars: 4, weights: [0.4, 0.4, 0.2], stops: [] } } } as unknown as Plan;
const byHour = (asset: Asset) => asset === "GOLD" || asset === "DXY" || isPair(asset);
const closedHours = (asset: Asset, range: string) => hourly(asset as keyof typeof YAHOO, range).then((bars) => bars.filter((b) => b.end <= Date.now()));
const planOf = (kind: Kind) => (kind === "session" ? SESSION : AROUND);
const keysOf = (plan: Plan): HorizonKey[] => (plan.setup.h4 ? ["h4", "h24", "h72", "d7"] : ["h24", "h72", "d7"]);

/**
 * Four hours are short enough for the clock to matter: the US open moves about twice as much as a weekend night.
 * Six 4-hour slots of the UTC day, weekdays first and then weekends, each against the average.
 */
const slotOf = (t: number) => { const d = new Date(t); return (d.getUTCDay() % 6 === 0 ? 6 : 0) + Math.floor(d.getUTCHours() / 4); };
/** How much wider the four hours after a release are, on top of the hour itself. Measured on BTC minute candles: 32 FOMC days, 46 of the others. */
const RUSH: Record<ImpactType, number> = { FOMC: 2, CPI: 1.5, NFP: 1.25, PPI: 1.2 };
/** Currencies react harder: 71 FOMC days and 107 NFP days on EUR/USD, GBP/USD and USD/JPY, 2012 to 2022. CPI and PPI keep the BTC figure. */
const PAIR_RUSH: Record<ImpactType, number> = { ...RUSH, FOMC: 2.4, NFP: 1.45 };
/** Steps for the size of the last 4-hour candle, in sigmas. */
const TURN = [0.15, 0.5, 1, 2], PULL = 300;
const turnOf = (z: number) => TURN.filter((edge) => Math.abs(z) > edge).length;
/** After a 4-hour candle of each size, how often the next one went the other way; small samples are pulled to one half. */
type Turns = { share: number[]; n: number[]; /** Share of all 4-hour stretches that rose. */ rose: number };
function turning(rows: Row[]): Turns {
  const n: number[] = new Array(TURN.length + 1).fill(0), back = [...n];
  let up = 0;
  for (const r of rows) { const k = turnOf(r.z); n[k] += 1; if ((r.end > 0) !== (r.z > 0)) back[k] += 1; if (r.end > 0) up += 1; }
  return { share: n.map((c, k) => Number(((back[k] + PULL / 2) / (c + PULL)).toFixed(4))), n, rose: up / Math.max(1, rows.length) };
}
const turnUp = (t: Turns, z: number) => { const back = t.share[turnOf(z)]; return (z > 0 ? 1 - back : back) + t.rose - 0.5; };
/** Size of a usual move in each slot against the average; single wild candles are capped. */
function clockOf(rows: Row[]) {
  const sum: number[] = new Array(12).fill(0), n = [...sum];
  let all = 0;
  for (const r of rows) { const v = Math.min(16, (r.end / r.s) ** 2); sum[r.slot] += v; n[r.slot] += 1; all += v; }
  return sum.map((v, k) => Number(Math.sqrt(n[k] < 50 ? 1 : v / n[k] / (all / rows.length)).toFixed(3)));
}
const timed = (rows: Row[], clock: number[]) => rows.map((r) => ({ ...r, s: r.s * clock[r.slot] }));

export type Bucket = { said: number; was: number; n: number };
export type RiskReport = {
  from: number; to: number; days: number; buckets: Bucket[]; error: number; /** Smallest and largest distance tested. */ stops: [number, number];
  /** Share of all stretches since `since` that ended higher, and how often price ended inside the 80% and the 90% range. */
  rose: number; since: number; covered: number; covered90: number;
  /** Average gap, in share points, between the stated and real chance of ending in a zone. */ zones: number;
  /** Four hours only: how often the direction reading was right, over how many tested stretches. */ turn?: { hit: number; n: number };
};
type Trained = { touch: number[]; /** Size of the 80% and 90% ranges in sigmas. */ q80: number; q90: number; /** Share of past stretches that ended below each step, in sigmas. */ ends: number[]; /** Four hours only. */ clock?: number[]; turns?: Turns; report: RiskReport };
type Stored = { trainedAt: number; weights?: Weights; stretch: Record<ImpactType, number>; horizons: PerHorizon<Trained> };

type Vol = readonly [number, number, number];
/** Volatility per candle at the close of every candle; empty until a year of history exists. */
function volatility(bars: Candle[], { year, month, fade = 0.94 }: Plan) {
  const squares = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) ** 2 : 0));
  const sums = [0];
  for (const s of squares) sums.push(sums[sums.length - 1] + s);
  let recent = 0;
  return bars.map((_, i): Vol | null => {
    recent = fade * recent + (1 - fade) * squares[i];
    if (i < year) return null;
    return [recent, (sums[i + 1] - sums[i + 1 - month]) / month, (sums[i + 1] - sums[i + 1 - year]) / year];
  });
}
const sigmaOf = (v: Vol, { bars, weights: w }: Setup) => Math.sqrt((w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) * bars);
const quantile = (values: number[], q: number) => { const list = [...values].sort((a, b) => a - b); return list[Math.min(list.length - 1, Math.floor(q * list.length))] ?? 0; };
const nice = (v: number) => Number(v.toPrecision(2));

/** Share of samples at or beyond each z, up and down moves pooled: neither side was reliably larger. */
function survival(sizes: number[]) {
  const counts = new Array(Z + 1).fill(0);
  for (const s of sizes) counts[Math.min(Z, Math.floor(s / Z_STEP + 1e-9) + 1)] += 1;
  let left = sizes.length;
  return Array.from({ length: Z }, (_, i) => { left -= counts[i]; return Number((left / Math.max(1, sizes.length)).toFixed(4)); });
}
const lookup = (touch: number[], z: number) => { const at = z / Z_STEP, i = Math.floor(at); return i >= Z - 1 ? touch[Z - 1] : touch[i] + (touch[i + 1] - touch[i]) * (at - i); };

/** Share of stretches that ended below each step from −5 to 5 sigmas. */
function endings(rows: Row[]) {
  const steps = Math.round((2 * END_MAX) / END_STEP) + 1, list = rows.map((r) => r.end / r.s).sort((a, b) => a - b);
  let at = 0;
  return Array.from({ length: steps }, (_, i) => { while (at < list.length && list[at] < -END_MAX + i * END_STEP) at += 1; return Number((at / Math.max(1, list.length)).toFixed(4)); });
}

type Row = { t: number; slot: number; /** The candle just closed, in sigmas. */ z: number; s: number; up: number; down: number; end: number };
function outcomes(bars: Candle[], vols: Array<Vol | null>, plan: Plan, key: HorizonKey): Row[] {
  const setup = plan.setup[key]!, rows: Row[] = [];
  for (let i = plan.year; i + setup.bars < bars.length; i += 1) {
    let hi = 0, lo = 0;
    for (let k = 1; k <= setup.bars; k += 1) { hi = Math.max(hi, Math.log(bars[i + k].h / bars[i].c)); lo = Math.max(lo, -Math.log(bars[i + k].l / bars[i].c)); }
    const s = sigmaOf(vols[i]!, setup);
    rows.push({ t: bars[i].end, slot: slotOf(bars[i].end), z: Math.log(bars[i].c / bars[i - setup.bars].c) / s, s, up: hi, down: lo, end: Math.log(bars[i + setup.bars].c / bars[i].c) });
  }
  return rows;
}

function trainHorizon(rows: Row[], plan: Plan, key: HorizonKey): Trained {
  const { bars: ahead, stops: fixed } = plan.setup[key]!, short = key === "h4", typical = quantile(rows.map((r) => r.s), 0.5);
  const stops = fixed.length ? fixed : [0.5, 0.8, 1.1, 1.6, 2.4].map((m) => nice(m * typical));
  const sizes = (list: Row[]) => list.flatMap((r) => [r.up / r.s, r.down / r.s]);
  // Walk-forward: each answer uses only days that had already finished.
  const start = Math.floor(rows.length * 0.35);
  const tally = Array.from({ length: 10 }, () => ({ said: 0, was: 0, n: 0 }));
  // The zones on the chart are tested the same way: stated chance of ending there against what happened.
  const cuts = cutsFor(typical), edges = [...cuts.map((c) => Math.log(1 - c)).reverse(), 0, ...cuts.map((c) => Math.log(1 + c))];
  const ended = Array.from({ length: 20 }, () => ({ said: 0, was: 0, n: 0 }));
  let inside = 0, wide = 0, right = 0;
  for (let from = start; from < rows.length; from += plan.refit) {
    const seen = rows.slice(0, from - ahead), block = rows.slice(from, from + plan.refit), clock = short ? clockOf(seen) : null, turns = short ? turning(seen) : null;
    const past = clock ? timed(seen, clock) : seen, known = survival(sizes(past)), ends = past.map((r) => Math.abs(r.end) / r.s), q = quantile(ends, 0.8), q9 = quantile(ends, 0.9), before = endings(past);
    if (turns) for (const r of block) if ((turnUp(turns, r.z) > 0.5) === (r.end > 0)) right += 1;
    for (const r of clock ? timed(block, clock) : block) {
      if (Math.abs(r.end) <= q * r.s) inside += 1;
      if (Math.abs(r.end) <= q9 * r.s) wide += 1;
      for (let e = 0; e <= edges.length; e += 1) {
        const from = e ? edges[e - 1] : -Infinity, to = edges[e] ?? Infinity, h = { sigma: r.s, ends: before };
        const p = (to === Infinity ? 1 : endBelow(h, to)) - (from === -Infinity ? 0 : endBelow(h, from)), b = ended[Math.min(19, Math.floor(p * 20))];
        b.said += p; b.was += r.end >= from && r.end < to ? 1 : 0; b.n += 1;
      }
      for (const stop of stops) for (const size of [r.up, r.down]) {
        const p = lookup(known, stop / r.s), b = tally[Math.min(9, Math.floor(p * 10))];
        b.said += p; b.was += size >= stop ? 1 : 0; b.n += 1;
      }
    }
  }
  const used = tally.filter((b) => b.n >= 200), total = used.reduce((s, b) => s + b.n, 0);
  const buckets = used.map((b) => ({ said: Number((b.said / b.n).toFixed(3)), was: Number((b.was / b.n).toFixed(3)), n: b.n }));
  const clock = short ? clockOf(rows) : undefined, every = clock ? timed(rows, clock) : rows;
  const spots = ended.filter((b) => b.n >= 200), spotted = spots.reduce((s, b) => s + b.n, 0);
  return {
    touch: survival(sizes(every)), ends: endings(every), q80: quantile(every.map((r) => Math.abs(r.end) / r.s), 0.8), q90: quantile(every.map((r) => Math.abs(r.end) / r.s), 0.9), ...(clock ? { clock, turns: turning(rows) } : {}),
    report: {
      from: rows[start].t, to: rows[rows.length - 1].t, days: Math.floor((rows.length - start) / plan.perDay), buckets, stops: [stops[0], stops[stops.length - 1]],
      error: Number((buckets.reduce((s, b) => s + Math.abs(b.said - b.was) * b.n, 0) / total).toFixed(4)),
      rose: Number((rows.filter((r) => r.end > 0).length / rows.length).toFixed(4)), since: rows[0].t, covered: Number((inside / (rows.length - start)).toFixed(4)), covered90: Number((wide / (rows.length - start)).toFixed(4)),
      zones: Number((spots.reduce((s, b) => s + Math.abs(b.said - b.was), 0) / spotted).toFixed(4)), ...(short ? { turn: { hit: Number((right / (rows.length - start)).toFixed(4)), n: Math.floor((rows.length - start) / ahead) } } : {}),
    },
  };
}

/** How much wider a release day is than an ordinary one, pulled towards "no difference" because the sample is small. */
function releaseStretch(bars: Candle[], rows: Row[], kind: Kind): Record<ImpactType, number> {
  const types = Object.keys(IMPACT) as ImpactType[];
  // Coins follow BTC here, whose releases were measured minute by minute.
  if (kind !== "session") return Object.fromEntries(types.map((t) => [t, IMPACT[t].stretch])) as Record<ImpactType, number>;
  const offset = bars.length - rows.length - 1; // rows[k] looks ahead from bars[k + offset], so the day it covers is the next one
  const first = RELEASES.CPI[0], all = new Set(Object.values(RELEASES).flat());
  const days = rows.map((r, k) => ({ date: bars[k + offset + 1].date, z: Math.max(r.up, r.down) / r.s })).filter((d) => d.date >= first);
  const mean = (list: typeof days) => list.reduce((s, d) => s + d.z, 0) / Math.max(1, list.length), usual = mean(days.filter((d) => !all.has(d.date)));
  return Object.fromEntries(types.map((type) => {
    const on = new Set(RELEASES[type]), mine = days.filter((d) => on.has(d.date)), ratio = usual > 0 ? mean(mine) / usual : 1;
    return [type, mine.length < 20 ? 1 : Number(Math.max(1, Math.min(1.6, 1 + ((ratio - 1) * mine.length) / (mine.length + 15))).toFixed(2))];
  })) as Record<ImpactType, number>;
}

async function train(asset: Asset): Promise<Stored> {
  const { kind } = ASSETS[asset], plan = planOf(kind);
  const weights = asset === "TOTAL2" || asset === "TOTAL3" ? await basketWeights(asset) : undefined;
  const bars = await candles(asset, true, weights);
  if (bars.length < plan.year * 3) throw new Error(`not enough ${asset} candles`);
  const vols = volatility(bars, plan), rows = Object.fromEntries(keysOf(plan).map((key) => [key, outcomes(bars, vols, plan, key)])) as Record<HorizonKey, Row[]>;
  const short = byHour(asset) ? await closedHours(asset, "2y") : null, extra = short ? { h4: trainHorizon(outcomes(short, volatility(short, HOURLY), HOURLY, "h4"), HOURLY, "h4") } : {};
  return {
    trainedAt: Date.now(), ...(weights ? { weights } : {}), stretch: releaseStretch(bars, rows.h24, kind),
    horizons: { ...Object.fromEntries(keysOf(plan).map((key) => [key, trainHorizon(rows[key], plan, key)])), ...extra } as Stored["horizons"],
  };
}

export const getModel = (asset: Asset) => memo(`risk-model-${asset}`, 60 * 60 * 1000, async (): Promise<Stored> => {
  const saved = await readBlob<Stored>(keyFor(asset));
  if (saved && Date.now() - saved.trainedAt < MAX_AGE) return saved;
  try {
    const fresh = await train(asset);
    await writeBlob(keyFor(asset), fresh);
    return fresh;
  } catch (error) {
    console.error("HALVER risk training failed", asset, error);
    if (!saved) throw error;
    return saved;
  }
});

/** `at` is where the release falls inside the horizon, from 0 to 1. */
export type RiskEvent = { type: ImpactType; title: string; utcMs: number; at: number };
export type RiskHorizon = Horizon & {
  /** The same reading without the releases inside the horizon. */
  calm: number; events: RiskEvent[]; report: RiskReport; /** End of the horizon. */ until: number;
  /** Price ended this far away or closer, up or down, 8 times out of 10, and 9 out of 10 (log distance). */ range: number; wide: number;
  /** Four hours only. `last` is the move over the past four hours in percent; after `n` like it, price turned around `back` of the time. */
  turn?: { up: number; last: number; back: number; n: number; tested: boolean };
  /** The lean over one, three and seven days with what pushes it. Coins take their 24 hours from the forecast instead. */
  lean?: Pick<Direction["spans"][SpanKey], "up" | "why" | "tested">;
  /** Four hours only: how lively these hours usually are, against the average. */ clock?: number;
};
/** Past candles for the chart, oldest first: [close, high, low, opened at]. */
export type Point = [number, number, number, number];
export type AssetRisk = {
  asset: Asset; price: number; /** Volatility now against its one-year normal. */ pace: number;
  /** Size expected of the next day against an ordinary one of the past year, releases included. */ rough: number;
  at: string; trainedAt: string; closedAt: string; /** Candles per day in `history`. */ perDay: number; history: Point[]; /** The last 48 one-hour candles, coins, gold and currency pairs. */ hours?: Point[];
  horizons: PerHorizon<RiskHorizon>;
};


const digits = (value: number) => Number(value.toPrecision(7));
async function history(asset: Asset, bars: Candle[]): Promise<{ perDay: number; history: Point[] }> {
  const point = (list: Candle[]): Point => [digits(list[list.length - 1].c), digits(Math.max(...list.map((b) => b.h))), digits(Math.min(...list.map((b) => b.l))), list[0].t];
  if (ASSETS[asset].kind !== "session") return { perDay: 6, history: bars.slice(-180).map((b) => point([b])) };
  const fine = await hourly(asset as keyof typeof YAHOO, "1mo").catch(() => []);
  if (fine.length < 60) return { perDay: 1, history: bars.slice(-30).map((b) => point([b])) };
  const size = isStock(asset) ? 1 : 4, groups: Candle[][] = [];
  for (const b of fine) { const group = groups[groups.length - 1]; if (group && group.length < size && group[0].date === b.date) group.push(b); else groups.push([b]); }
  return { perDay: isStock(asset) ? 7 : 6, history: groups.map(point) };
}

export const getRisk = (asset: Asset) => memo(`risk-${asset}`, 5 * 60 * 1000, async (): Promise<AssetRisk> => {
  const model = await getModel(asset), { kind } = ASSETS[asset], plan = planOf(kind), session = kind === "session";
  const half = byHour(asset) ? await closedHours(asset, "6mo").catch(() => []) : [], scale = asset === "GOLD" ? (await getSpotGold()).ratio : 1;
  const bars = await candles(asset, false, model.weights), [past, loaded] = await Promise.all([history(asset, bars), kind === "coin" ? recentHours(asset, 48).catch(() => []) : []]);
  const fine = byHour(asset) ? half.slice(-48) : loaded;
  const now = Date.now(), last = bars[bars.length - 1], vols = volatility(bars, plan), vol = vols[vols.length - 1];
  // Four days covers a long weekend; for coins one missed candle is already too old.
  if (!vol || now - last.end > (session ? 5 * DAY : BAR_MS + 10 * 60 * 1000)) throw new Error(`latest ${asset} candles are missing`);
  const releases = EVENTS.flatMap((e) => { const type = releaseType(e.title), utcMs = etToUtcMs(e.date, e.timeET); return type && utcMs && utcMs > now ? [{ type, title: e.title, utcMs }] : []; });
  const start = session ? now : last.end, rush = isPair(asset) || asset === "DXY" ? PAIR_RUSH : RUSH;
  /** The next four hours, counted from this moment and across the two slots they run through. */
  const four = (base: number): RiskHorizon => {
    const { touch, report, ends, q80, q90, clock, turns } = model.horizons.h4!, until = session ? addTrading(now, 1 / 6) : now + 4 * HOUR, left = 1 - (now % (4 * HOUR)) / (4 * HOUR);
    const lively = Math.sqrt(left * clock![slotOf(now)] ** 2 + (1 - left) * clock![slotOf(until)] ** 2), calm = base * lively;
    const events = releases.filter((e) => e.utcMs < until).map((e): RiskEvent => ({ ...e, at: Math.min(1, (e.utcMs - now) / (until - now)) }));
    const sigma = events.reduce((s, e) => s * (1 + (rush[e.type] - 1) * Math.sqrt(1 - e.at)), calm);
    const close = fine.at(-1)?.c, before = fine.at(-5)?.c, z = close && before ? Math.log(close / before) / base : null;
    // The reading is used only where its own test beat a coin flip by more than luck allows.
    const tested = Boolean(report.turn && report.turn.hit > 0.5 + 1 / Math.sqrt(report.turn.n));
    const turn = z === null ? undefined : { up: tested ? turnUp(turns!, z) : report.rose, last: (close! / before! - 1) * 100, back: turns!.share[turnOf(z)], n: turns!.n[turnOf(z)], tested };
    return { sigma, calm, touch, ends, events, report, until, range: q80 * sigma, wide: q90 * sigma, clock: lively, ...(turn ? { turn } : {}) };
  };
  const hourVol = half.length > HOURLY.year ? volatility(half, HOURLY).at(-1) : null;
  const short = !model.horizons.h4 ? null : byHour(asset) ? (hourVol ? four(sigmaOf(hourVol, HOURLY.setup.h4!)) : null) : four(sigmaOf(vol, plan.setup.h4!));
  // The page keeps working on past frequencies when the direction reading is not ready.
  const lean = await within(20_000, `${asset} direction`, getDirection(asset, model.weights)).catch((error) => { console.error("HALVER direction missing", asset, error instanceof Error ? error.message : error); return null; });
  const leanOf = (key: HorizonKey) => { const d = key === "h4" || (kind === "coin" && key === "h24") ? null : lean?.spans[key]; return d ? { lean: { up: d.up, why: d.why, tested: d.tested } } : {}; };
  const horizons = Object.fromEntries([...(short ? [["h4", short]] : []), ...keysOf(plan).filter((key) => key !== "h4").map((key) => {
    const { touch, report, ends, q80, q90 } = model.horizons[key]!, setup = plan.setup[key]!, days = setup.bars / plan.perDay;
    const calm = sigmaOf(vol, setup), until = session ? addTrading(start, days) : start + days * DAY;
    const events = releases.filter((e) => e.utcMs < Math.max(until, now + (session ? 0 : days * DAY))).map((e): RiskEvent => ({ ...e, at: Math.max(0, Math.min(1, (session ? tradingMs(start, e.utcMs) : e.utcMs - start) / (days * DAY))) }));
    // A release widens its own day; over several days that extra is spread out.
    const extra = events.reduce((s, e) => s + (model.stretch[e.type] ** 2 - 1) / days, 0), sigma = calm * Math.sqrt(1 + extra);
    return [key, { sigma, calm, touch, ends, events, report, until, range: q80 * sigma, wide: q90 * sigma, ...leanOf(key) }];
  })]) as PerHorizon<RiskHorizon>;
  const sized = (list: Point[]) => (scale === 1 ? list : list.map(([c, h, l, t]): Point => [digits(c * scale), digits(h * scale), digits(l * scale), t]));
  return { asset, price: digits((fine.at(-1)?.c ?? last.c) * scale), pace: Math.sqrt(vol[0] / vol[2]), rough: Number((horizons.h24.sigma / Math.sqrt(vol[2] * plan.setup.h24.bars)).toFixed(3)), at: new Date(now).toISOString(), trainedAt: new Date(model.trainedAt).toISOString(), closedAt: new Date(last.end).toISOString(), perDay: past.perDay, history: sized(past.history), ...(fine.length ? { hours: sized(fine.map((b): Point => [digits(b.c), digits(b.h), digits(b.l), b.t])) } : {}), horizons };
});

/** One finished day: the range HALVER's method gave at its start, and where price ended. */
export type PastDay = { t: number; low: number; high: number; close: number; move: number; inside: boolean; /** Releases that day. */ events: ImpactType[] };
export type Brief = { asset: Asset; price: number; pace: number; /** Usual liveliness of the six 4-hour slots of the UTC day, weekdays and then weekends. */ clock?: number[]; days: PastDay[] };

/** The small print of one asset: how wild it is now, its usual hours, and how the last seven days went. */
export const getBrief = (asset: Asset) => memo(`brief-${asset}`, 5 * 60 * 1000, async (): Promise<Brief> => {
  const model = await getModel(asset), { kind } = ASSETS[asset], plan = planOf(kind), setup = plan.setup.h24, bars = await candles(asset, false, model.weights);
  const vols = volatility(bars, plan), vol = vols[vols.length - 1], days: PastDay[] = [];
  if (!vol) throw new Error(`not enough ${asset} candles`);
  for (let i = bars.length - 1 - setup.bars; i >= 0 && days.length < 7; i -= 1) {
    // Crypto days start at 00:00 UTC, which is 07:00 in Jakarta; the others are trading days.
    if (kind !== "session" && bars[i].end % DAY !== 0) continue;
    const v = vols[i], end = bars[i + setup.bars];
    if (!v) break;
    const events = (Object.keys(RELEASES) as ImpactType[]).filter((type) => RELEASES[type].includes(end.date) || EVENTS.some((e) => e.date === end.date && releaseType(e.title) === type));
    const extra = events.reduce((s, type) => s + model.stretch[type] ** 2 - 1, 0), reach = model.horizons.h24.q80 * sigmaOf(v, setup) * Math.sqrt(1 + extra), move = Math.log(end.c / bars[i].c);
    days.push({ t: kind === "session" ? end.t : bars[i].end, low: digits(bars[i].c * Math.exp(-reach)), high: digits(bars[i].c * Math.exp(reach)), close: digits(end.c), move: Math.exp(move) - 1, inside: Math.abs(move) <= reach, events });
  }
  const scale = asset === "GOLD" ? (await getSpotGold()).ratio : 1;
  return { asset, price: digits(bars[bars.length - 1].c * scale), pace: Math.sqrt(vol[0] / vol[2]), ...(model.horizons.h4?.clock ? { clock: model.horizons.h4.clock } : {}), days: days.reverse() };
});

/** Size of a usual move at each past close, for one, three and seven days; null before a year of candles exists. */
export function pastSigma(asset: Asset, bars: Candle[]): Record<SpanKey, Array<number | null>> {
  const plan = planOf(ASSETS[asset].kind), vols = volatility(bars, plan), of = (key: SpanKey) => vols.map((v) => (v ? sigmaOf(v, plan.setup[key]) : null));
  return { h24: of("h24"), h72: of("h72"), d7: of("d7") };
}

/**
 * Were the days HALVER calls rough really rough? Every past day is sorted by what was known at its start, and counted as
 * wild when it moved over one and a half times as far as the usual day of the year before it.
 */
export const getDayTest = (asset: Asset) => memo(`day-test-${asset}`, 60 * 60 * 1000, async (): Promise<DayTest> => {
  const key = `day-test-v1-${asset}`, saved = await readBlob<DayTest & { at: number }>(key);
  if (saved && Date.now() - saved.at < MAX_AGE) return saved;
  const model = await getModel(asset), { kind } = ASSETS[asset], plan = planOf(kind), setup = plan.setup.h24, bars = await candles(asset, true, model.weights), vols = volatility(bars, plan);
  const count = (): Record<Level, { n: number; wild: number }> => ({ go: { n: 0, wild: 0 }, care: { n: 0, wild: 0 }, wait: { n: 0, wild: 0 } }), levels = count(), sizes: number[] = [];
  let from = 0;
  for (let i = 1; i + setup.bars < bars.length; i += 1) {
    if (kind !== "session" && bars[i].end % DAY !== 0) continue;
    const day = bars.slice(i + 1, i + 1 + setup.bars), size = Math.log(Math.max(bars[i].c, ...day.map((b) => b.h)) / Math.min(bars[i].c, ...day.map((b) => b.l))), v = vols[i], year = sizes.slice(-250);
    sizes.push(size);
    if (!v || year.length < 200) continue;
    const date = day[day.length - 1].date, extra = (Object.keys(RELEASES) as ImpactType[]).filter((type) => RELEASES[type].includes(kind === "session" ? date : isoOf(bars[i].end))).reduce((s, type) => s + model.stretch[type] ** 2 - 1, 0);
    const level = levels[levelOf((sigmaOf(v, setup) * Math.sqrt(1 + extra)) / Math.sqrt(v[2] * setup.bars))];
    from ||= bars[i].end; level.n += 1; if (size > 1.5 * quantile(year, 0.5)) level.wild += 1;
  }
  const test = { from, levels, at: Date.now() };
  await writeBlob(key, test);
  return test;
});
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
