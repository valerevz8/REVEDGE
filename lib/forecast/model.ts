import { codeOf, leanOf, track } from "../predict/pattern";
import { EDGE, pickedOf, type Picked } from "../predict/side";

/**
 * HALVER direction forecast.
 *
 * A small, strongly regularised logistic regression on closed 4h candles. It answers one question:
 * "given readings like these, how often was price higher after the horizon?" The percentage is that
 * probability, and each reason is that input's real share of it, so nothing on the page is decorative.
 *
 * The published accuracy is walk-forward: every tested candle is scored by a model that was fitted
 * only on candles that had already resolved at that moment.
 */
export type Bar = { t: number; h: number; l: number; c: number; v: number; tb: number };
export type Daily = { t: number; c: number };
export type Inputs = { bars: Bar[]; other: Bar[]; dxy: Daily[]; ndx: Daily[]; us10y: Daily[] };

export const BAR_MS = 4 * 60 * 60 * 1000;
export const FEATURES = ["trend", "momentum1d", "momentum7d", "range", "flow", "relative", "dollar", "nasdaq", "yields", "structure"] as const;
export type Feature = (typeof FEATURES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const WARMUP = 200;
// Prior standard deviations of the coefficients (on standardised inputs). Deliberately tight: markets
// offer weak signals, and a loose prior turns noise into confident-looking percentages.
const PRIOR_SD = 0.15;
const INTERCEPT_SD = 0.1;

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
export const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Change over `sessions` completed sessions, in units of its own recent volatility. */
export function macroSeries(rows: Daily[], sessions: number) {
  const out: Array<{ readyAt: number; z: number; pct: number }> = [];
  for (let i = sessions + 60; i < rows.length; i += 1) {
    const moves: number[] = [];
    for (let k = i - 59; k <= i; k += 1) moves.push(rows[k].c / rows[k - 1].c - 1);
    const pct = rows[i].c / rows[i - sessions].c - 1;
    const scale = sd(moves) * Math.sqrt(sessions);
    // A session is usable only a full day after it opened, so a backtest never sees an unfinished one.
    out.push({ readyAt: rows[i].t + DAY_MS, z: scale > 0 ? clamp(pct / scale, -3, 3) : 0, pct: pct * 100 });
  }
  return out;
}

export function asOf<T extends { readyAt: number }>(rows: T[], t: number): T | null {
  let lo = 0, hi = rows.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (rows[mid].readyAt <= t) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  // More than a week old means the feed is missing, not that the market was quiet.
  return found >= 0 && t - rows[found].readyAt < 7 * DAY_MS ? rows[found] : null;
}

export type Row = { t: number; close: number; x: number[]; raw: Record<Feature, number | null>; /** Per-candle volatility used for the price range. */
  vol: number };

export function buildRows({ bars, other, dxy, ndx, us10y }: Inputs): Row[] {
  const n = bars.length;
  const lr = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) : 0));
  const otherClose = new Map(other.map((b) => [b.t, b.c]));
  const k = 2 / 121;
  let ema = bars[0]?.c ?? 0;
  const emas = bars.map((b) => (ema = b.c * k + ema * (1 - k)));
  const share: number[] = bars.map((_, i) => {
    if (i < 5) return 0.5;
    let v = 0, tb = 0;
    for (let j = i - 5; j <= i; j += 1) { v += bars[j].v; tb += bars[j].tb; }
    return v > 0 ? tb / v : 0.5;
  });
  const series = { dxy: macroSeries(dxy, 5), ndx: macroSeries(ndx, 5), us10y: macroSeries(us10y, 5) };
  const shapes = track(bars), rows: Row[] = [];
  for (let i = WARMUP; i < n; i += 1) {
    const vol = sd(lr.slice(i - 179, i + 1));
    if (!(vol > 0)) continue;
    let ew = 0, ws = 0;
    for (let j = 0; j < 60; j += 1) { const weight = 0.94 ** j; ew += weight * lr[i - j] ** 2; ws += weight; }
    // Ranges follow recent volatility, tempered by the 30-day level so one calm day does not shrink them.
    const rangeVol = Math.sqrt(0.7 * (ew / ws) + 0.3 * vol ** 2);
    const at = bars[i].t + BAR_MS;
    const c = bars[i].c;
    const back = (m: number) => Math.log(c / bars[i - m].c);
    const window = bars.slice(i - 179, i + 1);
    const hi = Math.max(...window.map((b) => b.h)), lo = Math.min(...window.map((b) => b.l));
    const recentShare = share.slice(i - 179, i + 1);
    const o0 = otherClose.get(bars[i].t), o1 = otherClose.get(bars[i - 42].t);
    const rel = o0 && o1 ? Math.log(o0 / o1) - back(42) : null;
    const d = asOf(series.dxy, at), q = asOf(series.ndx, at), y = asOf(series.us10y, at);
    const position = hi > lo ? (c - lo) / (hi - lo) : 0.5;
    const flowSd = sd(recentShare);
    rows.push({
      t: at,
      close: c,
      vol: rangeVol,
      raw: {
        trend: (c / emas[i] - 1) * 100,
        momentum1d: (Math.exp(back(6)) - 1) * 100,
        momentum7d: (Math.exp(back(42)) - 1) * 100,
        range: position * 100,
        flow: share[i] * 100,
        relative: rel === null ? null : rel * 100,
        dollar: d?.pct ?? null,
        nasdaq: q?.pct ?? null,
        yields: y?.pct ?? null,
        structure: codeOf(shapes[i]),
      },
      x: [
        clamp(Math.log(c / emas[i]) / (vol * Math.sqrt(120)), -3, 3),
        clamp(back(6) / (vol * Math.sqrt(6)), -3, 3),
        clamp(back(42) / (vol * Math.sqrt(42)), -3, 3),
        position * 2 - 1,
        flowSd > 0 ? clamp((share[i] - mean(recentShare)) / flowSd, -3, 3) : 0,
        rel === null ? 0 : clamp(rel / (vol * Math.sqrt(42)), -3, 3),
        d?.z ?? 0,
        q?.z ?? 0,
        y?.z ?? 0,
        leanOf(shapes[i]),
      ],
    });
  }
  return rows;
}

export type Fitted = { mean: number[]; sd: number[]; w: number[] };

function solve(A: number[][], b: number[]) {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i += 1) {
    let p = i;
    for (let r = i + 1; r < n; r += 1) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = i + 1; r < n; r += 1) { const f = m[r][i] / m[i][i]; for (let c = i; c <= n; c += 1) m[r][c] -= f * m[i][c]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) { let s = m[i][n]; for (let c = i + 1; c < n; c += 1) s -= m[i][c] * x[c]; x[i] = s / m[i][i]; }
  return x as number[];
}

/** `horizon` bars overlap, so each one carries 1/horizon of an independent observation. */
export function fit(xs: number[][], ys: number[], horizon: number, priorSd = PRIOR_SD, interceptSd = INTERCEPT_SD): Fitted {
  const p = xs[0].length;
  const mu = Array.from({ length: p }, (_, j) => mean(xs.map((x) => x[j])));
  const sg = Array.from({ length: p }, (_, j) => sd(xs.map((x) => x[j])) || 1);
  const z = xs.map((x) => [1, ...x.map((v, j) => (v - mu[j]) / sg[j])]);
  const weight = 1 / horizon;
  const penalty = [1 / interceptSd ** 2, ...new Array(p).fill(1 / priorSd ** 2)];
  let w = new Array(p + 1).fill(0) as number[];
  for (let step = 0; step < 12; step += 1) {
    const g = w.map((v, j) => penalty[j] * v);
    const H = w.map((_, i) => w.map((__, j) => (i === j ? penalty[i] : 0)));
    for (let r = 0; r < z.length; r += 1) {
      const row = z[r];
      let s = 0; for (let j = 0; j <= p; j += 1) s += w[j] * row[j];
      const q = sigmoid(s), e = (q - ys[r]) * weight, h = q * (1 - q) * weight;
      for (let i = 0; i <= p; i += 1) { g[i] += e * row[i]; for (let j = 0; j <= i; j += 1) H[i][j] += h * row[i] * row[j]; }
    }
    for (let i = 0; i <= p; i += 1) for (let j = i + 1; j <= p; j += 1) H[i][j] = H[j][i];
    const delta = solve(H, g);
    w = w.map((v, j) => v - delta[j]);
    if (Math.max(...delta.map(Math.abs)) < 1e-6) break;
  }
  return { mean: mu, sd: sg, w };
}

export function predict(model: Fitted, x: number[]) {
  const parts = x.map((v, j) => model.w[j + 1] * ((v - model.mean[j]) / model.sd[j]));
  return { up: sigmoid(model.w[0] + parts.reduce((s, v) => s + v, 0)), base: model.w[0], parts };
}

export type TestReport = {
  from: number; to: number; calls: number; independent: number;
  hitRate: number; upRate: number;
  /** Results only for candles where the page would have named a side. */
  leaning: { independent: number; hitRate: number | null }; picked: Picked;
  range: { target: number; covered: number };
};
/** One past day the model had not seen: the odds it gave, the range it drew (log distance) and the move that followed. */
export type TestDay = { t: number; up: number; reach: number; move: number };
export type Evaluation = { report: TestReport; slope: number; recent: TestDay[] };
const RECENT_DAYS = 60;

/** Closer to 50% than this and the page says neutral instead of naming a side. */
export const LEAN_EDGE = EDGE;
export const RANGE_TARGET = 0.8;

const logit = (p: number) => Math.log(p / (1 - p));
/** Pulls a raw probability towards 50% by the amount past forecasts turned out to be overconfident. */
export const calibrate = (p: number, slope: number) => sigmoid(slope * logit(p));

export function lookahead(rows: Row[], horizon: number) {
  const byTime = new Map(rows.map((r) => [r.t, r.close]));
  return rows.flatMap((r) => {
    const later = byTime.get(r.t + horizon * BAR_MS);
    return later === undefined ? [] : [{ r, move: Math.log(later / r.close), y: later > r.close ? 1 : 0, size: Math.abs(Math.log(later / r.close)) / (r.vol * Math.sqrt(horizon)) }];
  });
}

export function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

/** One-parameter calibration: the slope that best maps raw log-odds to what happened, kept in 0..1. */
function calibrationSlope(scored: Array<{ p: number; y: number }>, horizon: number) {
  let a = 0.5;
  for (let step = 0; step < 25; step += 1) {
    let g = 0, h = 0;
    for (const s of scored) { const z = logit(s.p), q = sigmoid(a * z); g += (q - s.y) * z / horizon; h += q * (1 - q) * z * z / horizon; }
    if (!(h > 0)) break;
    const next = clamp(a - g / h, 0, 1);
    if (Math.abs(next - a) < 1e-6) { a = next; break; }
    a = next;
  }
  return a;
}

export function walkForward(rows: Row[], horizon: number, minTrain = 6 * 365, refitEvery = 540): Evaluation | null {
  const usable = lookahead(rows, horizon);
  const scored: Array<{ p: number; y: number; t: number; inside: boolean; reach: number; move: number }> = [];
  for (let start = minTrain; start < usable.length; start += refitEvery) {
    const cutoff = usable[start].r.t - horizon * BAR_MS;
    const train = usable.slice(0, start).filter((e) => e.r.t <= cutoff);
    const model = fit(train.map((e) => e.r.x), train.map((e) => e.y), horizon);
    const width = quantile(train.map((e) => e.size), RANGE_TARGET);
    for (const e of usable.slice(start, start + refitEvery)) scored.push({ p: predict(model, e.r.x).up, y: e.y, t: e.r.t, inside: e.size <= width, reach: width * e.r.vol * Math.sqrt(horizon), move: e.move });
  }
  if (scored.length < 500) return null;
  const slope = calibrationSlope(scored, horizon);
  const hit = (list: typeof scored) => list.filter((s) => (s.p >= 0.5 ? 1 : 0) === s.y).length / list.length;
  const leaning = scored.filter((s) => Math.abs(calibrate(s.p, slope) - 0.5) >= LEAN_EDGE);
  return {
    slope,
    // One forecast a day (00:00 UTC), so neighbouring days do not share the same 24 hours.
    recent: scored.filter((s) => s.t % DAY_MS === 0).slice(-RECENT_DAYS).map((s) => ({ t: s.t, up: calibrate(s.p, slope), reach: s.reach, move: s.move })),
    report: {
      from: scored[0].t, to: scored[scored.length - 1].t,
      calls: scored.length, independent: Math.floor(scored.length / horizon),
      hitRate: hit(scored), upRate: mean(scored.map((s) => s.y)),
      leaning: { independent: Math.floor(leaning.length / horizon), hitRate: leaning.length >= 30 * horizon ? hit(leaning) : null },
      picked: pickedOf(scored.map((s) => ({ t: s.t, up: calibrate(s.p, slope), right: (s.p >= 0.5 ? 1 : 0) === s.y })), horizon),
      range: { target: RANGE_TARGET, covered: mean(scored.map((s) => (s.inside ? 1 : 0))) },
    },
  };
}
