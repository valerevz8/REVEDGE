import { EVENTS, etToUtcMs } from "../calendar/events";
import { IMPACT, releaseType, type ImpactType } from "../calendar/impact";
import { RELEASES } from "../calendar/releases";
import { ASSETS, isCoin, type Asset, type Kind } from "../assets";
import { BAR_MS } from "../forecast/model";
import { binanceKlines } from "../halver/binance";
import { memo, readBlob, writeBlob } from "../store";
import { Z_STEP, type Horizon, type HorizonKey } from "./math";
import { basketWeights, candles, hourly, type Candle, type Weights, type YAHOO } from "./series";

/**
 * Stop risk: how often price touched a level this far away within the horizon, measured on every candle
 * of the last five years (ten for gold, the S&P 500 and the rupiah) and scaled by current volatility.
 * Direction is close to a coin flip; the size of moves is not, which is why this number can be trusted,
 * and every asset is tested the same way.
 */
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const Z = 61, HOUR = 60 * 60 * 1000, DAY = 24 * HOUR;
const keyFor = (asset: Asset) => `risk-model-v2-${asset}`;
type Setup = { bars: number; weights: [number, number, number]; stops: number[] };
type Plan = { year: number; month: number; perDay: number; refit: number; setup: Record<HorizonKey, Setup> };
// Volatility = recent, 30-day and one-year readings. The longer the horizon, the more it returns to normal.
const AROUND: Plan = { year: 2190, month: 180, perDay: 6, refit: 180, setup: {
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
const planOf = (kind: Kind) => (kind === "session" ? SESSION : AROUND);
const KEYS: HorizonKey[] = ["h24", "h72", "d7"];

export type Bucket = { said: number; was: number; n: number };
/** One real past stretch: log moves at 24 moments plus the lowest and highest point, all in hundredths of a sigma. */
export type Path = { p: number[]; lo: number; hi: number };
export type RiskReport = {
  from: number; to: number; days: number; buckets: Bucket[]; error: number; /** Smallest and largest distance tested. */ stops: [number, number];
  /** Share of all stretches since `since` that ended higher, and how often price ended inside the 80% range. */
  rose: number; since: number; covered: number;
};
type Trained = { touch: number[]; /** Size of the 80% range in sigmas. */ q80: number; report: RiskReport; paths: Path[] };
type Stored = { trainedAt: number; weights?: Weights; stretch: Record<ImpactType, number>; horizons: Record<HorizonKey, Trained> };

type Vol = readonly [number, number, number];
/** Volatility per candle at the close of every candle; empty until a year of history exists. */
function volatility(bars: Candle[], { year, month }: Plan) {
  const squares = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) ** 2 : 0));
  const sums = [0];
  for (const s of squares) sums.push(sums[sums.length - 1] + s);
  let recent = 0;
  return bars.map((_, i): Vol | null => {
    recent = 0.94 * recent + 0.06 * squares[i];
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

type Row = { t: number; s: number; up: number; down: number; end: number };
function outcomes(bars: Candle[], vols: Array<Vol | null>, plan: Plan, key: HorizonKey): Row[] {
  const setup = plan.setup[key], rows: Row[] = [];
  for (let i = plan.year; i + setup.bars < bars.length; i += 1) {
    let hi = 0, lo = 0;
    for (let k = 1; k <= setup.bars; k += 1) { hi = Math.max(hi, Math.log(bars[i + k].h / bars[i].c)); lo = Math.max(lo, -Math.log(bars[i + k].l / bars[i].c)); }
    rows.push({ t: bars[i].end, s: sigmaOf(vols[i]!, setup), up: hi, down: lo, end: Math.log(bars[i + setup.bars].c / bars[i].c) });
  }
  return rows;
}

function trainHorizon(rows: Row[], plan: Plan, key: HorizonKey): Omit<Trained, "paths"> {
  const { bars: ahead } = plan.setup[key], typical = quantile(rows.map((r) => r.s), 0.5);
  const stops = plan.setup[key].stops.length ? plan.setup[key].stops : [0.5, 0.8, 1.1, 1.6, 2.4].map((m) => nice(m * typical));
  const sizes = (list: Row[]) => list.flatMap((r) => [r.up / r.s, r.down / r.s]);
  // Walk-forward: each answer uses only days that had already finished.
  const start = Math.floor(rows.length * 0.35);
  const tally = Array.from({ length: 10 }, () => ({ said: 0, was: 0, n: 0 }));
  let inside = 0;
  for (let from = start; from < rows.length; from += plan.refit) {
    const past = rows.slice(0, from - ahead), known = survival(sizes(past)), q = quantile(past.map((r) => Math.abs(r.end) / r.s), 0.8);
    for (const r of rows.slice(from, from + plan.refit)) {
      if (Math.abs(r.end) <= q * r.s) inside += 1;
      for (const stop of stops) for (const size of [r.up, r.down]) {
        const p = lookup(known, stop / r.s), b = tally[Math.min(9, Math.floor(p * 10))];
        b.said += p; b.was += size >= stop ? 1 : 0; b.n += 1;
      }
    }
  }
  const used = tally.filter((b) => b.n >= 200), total = used.reduce((s, b) => s + b.n, 0);
  const buckets = used.map((b) => ({ said: Number((b.said / b.n).toFixed(3)), was: Number((b.was / b.n).toFixed(3)), n: b.n }));
  return {
    touch: survival(sizes(rows)), q80: quantile(rows.map((r) => Math.abs(r.end) / r.s), 0.8),
    report: {
      from: rows[start].t, to: rows[rows.length - 1].t, days: Math.floor((rows.length - start) / plan.perDay), buckets, stops: [stops[0], stops[stops.length - 1]],
      error: Number((buckets.reduce((s, b) => s + Math.abs(b.said - b.was) * b.n, 0) / total).toFixed(4)),
      rose: Number((rows.filter((r) => r.end > 0).length / rows.length).toFixed(4)), since: rows[0].t, covered: Number((inside / (rows.length - start)).toFixed(4)),
    },
  };
}

const PATHS = 132, POINTS = 24;
/** Fits any number of closes onto the 24 steps the chart draws. */
function resample(values: number[]) {
  const line = [0, ...values];
  return Array.from({ length: POINTS }, (_, k) => { const at = ((k + 1) / POINTS) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(at)); return line[i] + (line[i + 1] - line[i]) * (at - i); });
}

/** Finer closes for drawing past stretches. Without them the 4h or daily closes are used. */
async function finer(asset: Asset): Promise<Candle[]> {
  if (ASSETS[asset].kind === "session") return hourly(asset as keyof typeof YAHOO, "2y").catch(() => []);
  if (!isCoin(asset)) return [];
  const last = Math.floor(Date.now() / HOUR) * HOUR;
  const rows = (await Promise.all(Array.from({ length: 9 }, (_, i) => { const endTime = last - 1 - i * 1000 * HOUR; return binanceKlines({ symbol: `${asset}USDT`, interval: "1h", limit: 1000, endTime, startTime: endTime - 1000 * HOUR + 1 }); }))).flat();
  return rows.map((r) => ({ t: Number(r[0]), end: Number(r[0]) + HOUR, h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), date: "" })).sort((a, b) => a.t - b.t);
}

function drawPaths(bars: Candle[], vols: Array<Vol | null>, plan: Plan, key: HorizonKey, fine: Candle[]): Path[] {
  const setup = plan.setup[key], session = plan === SESSION, last = bars.length - 1 - setup.bars;
  const from = fine.length ? bars.findIndex((b) => b.end >= fine[0].t) : last - (session ? 480 : 2190);
  const byDate = new Map<string, number[]>();
  if (session) for (const b of fine) byDate.set(b.date, [...(byDate.get(b.date) ?? []), b.c]);
  // Hourly and daily candles can differ in level (futures change contract), so each day is tied to its own close.
  const out: Path[] = [], room = last - Math.max(plan.year, from);
  for (let n = 0; n < PATHS && room >= PATHS; n += 1) {
    const i = Math.max(plan.year, from) + Math.floor((room * (n + 0.5)) / PATHS), vol = vols[i];
    if (!vol) continue;
    const s = sigmaOf(vol, setup), base = bars[i].c, next = bars.slice(i + 1, i + 1 + setup.bars), end = next[next.length - 1];
    const closes = session ? next.flatMap((b) => { const day = byDate.get(b.date) ?? []; return day.map((c) => (c * b.c) / day[day.length - 1]); }) : fine.length ? fine.slice(lowerBound(fine, bars[i].end), lowerBound(fine, end.end)).map((b) => b.c) : next.map((b) => b.c);
    const z = (v: number) => Math.round((Math.log(v / base) / s) * 100);
    const p = resample((closes.length ? closes : next.map((b) => b.c)).map((c) => Math.log(c / base) / s)).map((v) => Math.round(v * 100));
    p[POINTS - 1] = z(end.c);
    out.push({ p, lo: Math.min(0, z(Math.min(...next.map((b) => b.l)))), hi: Math.max(0, z(Math.max(...next.map((b) => b.h)))) });
  }
  return out;
}
function lowerBound(list: Candle[], t: number) { let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].t < t) lo = mid + 1; else hi = mid; } return lo; }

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
  const [bars, fine] = await Promise.all([candles(asset, true, weights), finer(asset)]);
  if (bars.length < plan.year * 3) throw new Error(`not enough ${asset} candles`);
  const vols = volatility(bars, plan), rows = Object.fromEntries(KEYS.map((key) => [key, outcomes(bars, vols, plan, key)])) as Record<HorizonKey, Row[]>;
  return {
    trainedAt: Date.now(), ...(weights ? { weights } : {}), stretch: releaseStretch(bars, rows.h24, kind),
    horizons: Object.fromEntries(KEYS.map((key) => [key, { ...trainHorizon(rows[key], plan, key), paths: drawPaths(bars, vols, plan, key, fine) }])) as Stored["horizons"],
  };
}

const getModel = (asset: Asset) => memo(`risk-model-${asset}`, 60 * 60 * 1000, async (): Promise<Stored> => {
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
  calm: number; events: RiskEvent[]; report: RiskReport; paths: Path[]; /** End of the horizon. */ until: number;
  /** Price ended this far away or closer, up or down, 8 times out of 10 (log distance). */ range: number;
};
/** Past candles for the chart, oldest first: [close, high, low, opened at]. */
export type Point = [number, number, number, number];
export type AssetRisk = {
  asset: Asset; price: number; /** Volatility now against its one-year normal. */ pace: number;
  at: string; trainedAt: string; closedAt: string; /** Candles per day in `history`. */ perDay: number; history: Point[];
  horizons: Record<HorizonKey, RiskHorizon>;
};

/** Trading time only: weekends do not count for markets that close. */
const weekend = (t: number) => { const d = new Date(t).getUTCDay(); return d === 0 || d === 6; };
function tradingMs(from: number, to: number) { let sum = 0; for (let t = from; t < to;) { const next = Math.min(to, (Math.floor(t / DAY) + 1) * DAY); if (!weekend(t)) sum += next - t; t = next; } return sum; }
function addTrading(from: number, days: number) { let t = from; for (let left = days * DAY; left > 0;) { const next = (Math.floor(t / DAY) + 1) * DAY; if (weekend(t)) { t = next; continue; } const step = Math.min(left, next - t); left -= step; t += step; } return t; }

const digits = (value: number) => Number(value.toPrecision(7));
async function history(asset: Asset, bars: Candle[]): Promise<{ perDay: number; history: Point[] }> {
  const point = (list: Candle[]): Point => [digits(list[list.length - 1].c), digits(Math.max(...list.map((b) => b.h))), digits(Math.min(...list.map((b) => b.l))), list[0].t];
  if (ASSETS[asset].kind !== "session") return { perDay: 6, history: bars.slice(-180).map((b) => point([b])) };
  const fine = await hourly(asset as keyof typeof YAHOO, "1mo").catch(() => []);
  if (fine.length < 60) return { perDay: 1, history: bars.slice(-30).map((b) => point([b])) };
  const size = asset === "SPX" ? 1 : 4, groups: Candle[][] = [];
  for (const b of fine) { const group = groups[groups.length - 1]; if (group && group.length < size && group[0].date === b.date) group.push(b); else groups.push([b]); }
  return { perDay: asset === "SPX" ? 7 : 6, history: groups.map(point) };
}

export const getRisk = (asset: Asset) => memo(`risk-${asset}`, 5 * 60 * 1000, async (): Promise<AssetRisk> => {
  const model = await getModel(asset), { kind } = ASSETS[asset], plan = planOf(kind), session = kind === "session";
  const bars = await candles(asset, false, model.weights), past = await history(asset, bars);
  const now = Date.now(), last = bars[bars.length - 1], vols = volatility(bars, plan), vol = vols[vols.length - 1];
  // Four days covers a long weekend; for coins one missed candle is already too old.
  if (!vol || now - last.end > (session ? 5 * DAY : BAR_MS + 10 * 60 * 1000)) throw new Error(`latest ${asset} candles are missing`);
  const releases = EVENTS.flatMap((e) => { const type = releaseType(e.title), utcMs = etToUtcMs(e.date, e.timeET); return type && utcMs && utcMs > now ? [{ type, title: e.title, utcMs }] : []; });
  const start = session ? now : last.end;
  const horizons = Object.fromEntries(KEYS.map((key) => {
    const { touch, report, paths, q80 } = model.horizons[key], setup = plan.setup[key], days = setup.bars / plan.perDay, calm = sigmaOf(vol, setup);
    const until = session ? addTrading(start, days) : start + days * DAY;
    const events = releases.filter((e) => e.utcMs < Math.max(until, now + (session ? 0 : days * DAY))).map((e): RiskEvent => ({ ...e, at: Math.max(0, Math.min(1, (session ? tradingMs(start, e.utcMs) : e.utcMs - start) / (days * DAY))) }));
    // A release widens its own day; over several days that extra is spread out.
    const extra = events.reduce((s, e) => s + (model.stretch[e.type] ** 2 - 1) / days, 0), sigma = calm * Math.sqrt(1 + extra);
    return [key, { sigma, calm, touch, events, report, paths, until, range: q80 * sigma }];
  })) as Record<HorizonKey, RiskHorizon>;
  return { asset, price: digits(last.c), pace: Math.sqrt(vol[0] / vol[2]), at: new Date(now).toISOString(), trainedAt: new Date(model.trainedAt).toISOString(), closedAt: new Date(last.end).toISOString(), ...past, horizons };
});
