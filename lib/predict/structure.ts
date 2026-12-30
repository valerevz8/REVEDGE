import { ASSETS, COINS, isStock, type Asset } from "../assets";
import { candles, type Candle } from "../risk/series";
import type { Point } from "../risk/risk";
import { memo, readBlob, within, writeBlob } from "../store";
import { SHAPES, chanceUp, history, judge, learn, outline, track, type Judged, type Line, type Past, type Shape } from "./pattern";

/** What the chart of one asset shows now, and what became of the same pattern before. */
const DAY = 24 * 60 * 60 * 1000, MAX_AGE = 7 * DAY, SHOWN = 100;
const keyFor = (asset: Asset) => `structure-v1-${asset}`;
/** One asset alone has too few examples of each pattern, so markets that behave alike are counted together. */
const GROUP = (asset: Asset): Asset[] => (ASSETS[asset].kind !== "session" ? COINS : isStock(asset) ? ["SPX", "NASDAQ"] : ["GOLD", "EURUSD", "GBPUSD", "USDJPY", "DXY"]);

type Stored = { trainedAt: number; since: number; past: Past[] };
const pastOf = (asset: Asset) => memo(`structure-past-${asset}`, 60 * 60 * 1000, async (): Promise<Stored> => {
  const saved = await readBlob<Stored>(keyFor(asset));
  if (saved && Date.now() - saved.trainedAt < MAX_AGE) return saved;
  try {
    const bars = await candles(asset, true), session = ASSETS[asset].kind === "session", past = history(bars, track(bars), session ? 30 : 60, session ? [1, 3, 5] : [6, 18, 42]);
    const fresh = { trainedAt: Date.now(), since: bars[0].t, past };
    await writeBlob(keyFor(asset), fresh);
    return fresh;
  } catch (error) {
    if (!saved) throw error;
    return saved;
  }
});

export type Structure = {
  /** The last candles: [close, high, low, opened at]. */ bars: Point[]; daily: boolean;
  trend: -1 | 0 | 1; /** Prices where it turned lately. */ turns: { highs: number[]; lows: number[] };
  found: null | {
    shape: Shape; broke: -1 | 0 | 1; /** Lines and touches count from the first of `bars`. */ upper: Line; lower: Line; highs: number[]; lows: number[]; up: number; down: number;
    /** Chance that the upper level breaks first; missing once it has broken. */ chance: number | null;
    /** The same pattern before, and how often it broke upwards. */ n: number; rose: number | null;
  };
  /** The chance above, tested on past patterns. */ tested: Judged; since: number;
};

export async function getStructure(asset: Asset, bars: Candle[], show: (v: number) => number): Promise<Structure> {
  const group = GROUP(asset), all = (await Promise.allSettled(group.map((a) => within(15_000, `${a} patterns`, pastOf(a))))).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!all.length) throw new Error("no past patterns");
  const { lesson, tested } = await memo(`structure-lesson-${group[0]}-${all.length}`, 60 * 60 * 1000, async () => { const past = all.flatMap((s) => s.past); return { lesson: learn(past), tested: judge(past) }; });
  const list = bars.slice(-400), states = track(list), state = states[states.length - 1], first = Math.max(0, list.length - SHOWN), last = list[list.length - 1], { trend, turns } = outline(list);
  const line = ([i0, v0, i1, v1]: Line): Line => { const from = Math.max(i0, first), v = v0 + ((v1 - v0) * (from - i0)) / Math.max(1, i1 - i0); return [from - first, show(v), i1 - first, show(v1)]; };
  const f = state?.found, k = f ? SHAPES.indexOf(f.shape) : 0;
  return {
    bars: list.slice(first).map((b): Point => [show(b.c), show(b.h), show(b.l), b.t]), daily: ASSETS[asset].kind === "session", trend, turns: { highs: turns.highs.map(show), lows: turns.lows.map(show) },
    found: f && state ? {
      shape: f.shape, broke: state.broke, upper: line(f.upper), lower: line(f.lower), highs: f.highs.map((i) => i - first).filter((i) => i >= 0), lows: f.lows.map((i) => i - first).filter((i) => i >= 0), up: show(f.up), down: show(f.down),
      chance: state.broke ? null : chanceUp(lesson, k, Math.log(last.c / f.down) / Math.log(f.up / f.down)), n: lesson.shapes[k].n, rose: lesson.shapes[k].up,
    } : null,
    tested, since: Math.min(...all.map((s) => s.since)),
  };
}
