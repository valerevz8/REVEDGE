import { COINS, type Coin } from "../assets";
import { loadBars } from "../forecast/data";
import { BAR_MS, fit, predict, type Bar, type Fitted } from "../forecast/model";
import { memo, readBlob, writeBlob } from "../store";

/**
 * Real move or trap. When a 4h candle closes beyond the highest or lowest price of the previous three
 * days, how often was price still beyond that level 24 hours later? A small logistic regression reads
 * how far it went, how much was traded, who was buying and where the candle closed. All coins, up and
 * down breaks, are pooled for a larger sample, and the published result is walk-forward.
 */
const LOOK = 18, AHEAD = 6, NORMAL = 120, WARMUP = 200;
const KEY = "breakout-model-v2";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export const BREAKOUT_FEATURES = ["over", "volume", "takers", "close", "run"] as const;
export type BreakoutFeature = (typeof BREAKOUT_FEATURES)[number];
const PRIOR = 0.3;
export const STRONG = 0.65, WEAK = 0.5;

type Row = { t: number; i: number; side: 1 | -1; level: number; x: number[]; raw: Record<BreakoutFeature, number>; held: 0 | 1 | null };

function readings(bars: Bar[], i: number, side: 1 | -1, level: number) {
  let sum = 0, volume = 0;
  for (let k = i - 179; k <= i; k += 1) sum += Math.log(bars[k].c / bars[k - 1].c) ** 2;
  for (let k = i - NORMAL; k < i; k += 1) volume += bars[k].v;
  const vol = Math.sqrt(sum / 180), b = bars[i], range = b.h - b.l;
  const raw = {
    over: Math.abs(b.c / level - 1) * 100,
    volume: b.v / (volume / NORMAL),
    takers: (side > 0 ? b.tb / b.v : 1 - b.tb / b.v) * 100,
    close: range > 0 ? ((side > 0 ? b.c - b.l : b.h - b.c) / range) * 100 : 50,
    run: side * (b.c / bars[i - 6].c - 1) * 100,
  };
  const x = [Math.min(4, Math.abs(Math.log(b.c / level)) / vol), Math.max(-2, Math.min(2, Math.log(Math.max(0.05, raw.volume)))), raw.takers - 50, raw.close / 100, side * Math.log(b.c / bars[i - 6].c) / (vol * Math.sqrt(6))];
  return { x, raw };
}

/** The first close beyond the three-day range; further closes within 24 hours belong to the same break. */
function findBreaks(bars: Bar[]): Row[] {
  const rows: Row[] = [], last = { 1: -AHEAD, [-1]: -AHEAD } as Record<number, number>;
  for (let i = WARMUP; i < bars.length; i += 1) {
    const window = bars.slice(i - LOOK, i), high = Math.max(...window.map((b) => b.h)), low = Math.min(...window.map((b) => b.l));
    const side = bars[i].c > high ? 1 : bars[i].c < low ? -1 : 0;
    if (!side || i - last[side] < AHEAD || !(bars[i].v > 0)) continue;
    last[side] = i;
    const level = side > 0 ? high : low, later = bars[i + AHEAD];
    rows.push({ t: bars[i].t + BAR_MS, i, side, level, ...readings(bars, i, side, level), held: later ? ((side > 0 ? later.c > level : later.c < level) ? 1 : 0) : null });
  }
  return rows;
}

export type BreakoutReport = { from: number; to: number; tested: number; held: number; strong: { n: number; held: number }; middle: { n: number; held: number }; weak: { n: number; held: number } };
type Stored = { trainedAt: number; model: Fitted; report: BreakoutReport };

async function train(): Promise<Stored> {
  const rows = (await Promise.all(COINS.map((coin) => loadBars(`${coin}USDT`, 14000)))).flatMap(findBreaks).filter((r) => r.held !== null).sort((a, b) => a.t - b.t);
  const start = Math.floor(rows.length * 0.35), scored: Array<{ p: number; y: number }> = [];
  for (let from = start; from < rows.length; from += 25) {
    const known = rows.filter((r) => r.t + AHEAD * BAR_MS <= rows[from].t);
    const model = fit(known.map((r) => r.x), known.map((r) => r.held!), 1, PRIOR);
    for (const r of rows.slice(from, from + 25)) scored.push({ p: predict(model, r.x).up, y: r.held! });
  }
  if (scored.length < 300) throw new Error("too few breakouts to test");
  const group = (test: (p: number) => boolean) => { const g = scored.filter((s) => test(s.p)); return { n: g.length, held: Number((g.reduce((s, r) => s + r.y, 0) / Math.max(1, g.length)).toFixed(3)) }; };
  return {
    trainedAt: Date.now(), model: fit(rows.map((r) => r.x), rows.map((r) => r.held!), 1, PRIOR),
    report: { from: rows[start].t, to: rows[rows.length - 1].t, tested: scored.length, held: group(() => true).held, strong: group((p) => p >= STRONG), middle: group((p) => p >= WEAK && p < STRONG), weak: group((p) => p < WEAK) },
  };
}

const getModel = () => memo("breakout-model", 60 * 60 * 1000, async (): Promise<Stored> => {
  const saved = await readBlob<Stored>(KEY);
  if (saved && Date.now() - saved.trainedAt < MAX_AGE) return saved;
  try { const fresh = await train(); await writeBlob(KEY, fresh); return fresh; } catch (error) {
    console.error("HALVER breakout training failed", error);
    if (!saved) throw error;
    return saved;
  }
});

export type BreakoutReason = { key: BreakoutFeature; value: number; points: number };
export type AssetBreakout = {
  asset: Coin; price: number; high: number; low: number;
  /** The last 24 hours, whether or not a level broke. */
  now: { change: number; volume: number; takers: number };
  active: { side: "up" | "down"; level: number; at: string; chance: number; stillBeyond: boolean; reasons: BreakoutReason[] } | null;
};
export type Breakouts = { ok: true; report: BreakoutReport; assets: AssetBreakout[] };

export const getBreakouts = () => memo("breakouts", 5 * 60 * 1000, async (): Promise<Breakouts> => {
  const [{ model, report }, ...series] = await Promise.all([getModel(), ...COINS.map((coin) => loadBars(`${coin}USDT`, 400).catch(() => [] as Bar[]))]);
  if (!series[0].length) throw new Error("candles are missing");
  return {
    ok: true, report,
    assets: COINS.map((asset, n) => ({ asset, bars: series[n] })).filter(({ bars }) => bars.length > WARMUP).map(({ asset, bars }): AssetBreakout => {
      const end = bars.length - 1, price = bars[end].c, day = bars.slice(-6), normal = bars.slice(-6 - NORMAL, -6);
      const sum = (list: Bar[], key: "v" | "tb") => list.reduce((s, b) => s + b[key], 0);
      const latest = findBreaks(bars).filter((r) => end - r.i < AHEAD).at(-1);
      let active: AssetBreakout["active"] = null;
      if (latest) {
        const { up, parts } = predict(model, latest.x);
        active = {
          side: latest.side > 0 ? "up" : "down", level: latest.level, at: new Date(latest.t).toISOString(), chance: up,
          stillBeyond: latest.side > 0 ? price > latest.level : price < latest.level,
          reasons: BREAKOUT_FEATURES.map((key, k) => ({ key, value: latest.raw[key], points: parts[k] * up * (1 - up) * 100 })).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
        };
      }
      const range = bars.slice(-LOOK);
      return {
        asset, price, high: Math.max(...range.map((b) => b.h)), low: Math.min(...range.map((b) => b.l)),
        now: { change: (price / bars[end - 6].c - 1) * 100, volume: sum(day, "v") / 6 / (sum(normal, "v") / NORMAL), takers: (sum(day, "tb") / sum(day, "v")) * 100 },
        active,
      };
    }),
  };
});
