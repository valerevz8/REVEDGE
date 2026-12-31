import { COINS, type Coin } from "../assets";
import { loadBars } from "../forecast/data";
import { BAR_MS, type Bar } from "../forecast/model";
import { BIG, CVD_PUSH, VOLUME_PUSH, type Setups, type SetupTest } from "../radar";
import { memo, readBlob, writeBlob } from "../store";

/**
 * The one combination that told a side apart in testing: a 4H close beyond the three-day range, with CVD pushing the same way
 * and volume well above normal. CVD, oscillators, averages, momentum and macro on their own, or all together in one model,
 * stayed close to a coin flip on the side of a big move.
 */
const DAY_BARS = 6, LOOK = 18, NORMAL = 180, SPREAD = 360, YEAR = 2190, MAX_AGE = 7 * 24 * 3600_000, KEY = "radar-setups-v1";

const sums = (list: number[]) => { const out = [0]; for (const v of list) out.push(out[out.length - 1] + v); return out; };
/** For every closed candle: how hard CVD pushed over a day against the last sixty, volume against thirty days, and the range before it. */
function readings(bars: Bar[]) {
  const volume = sums(bars.map((b) => b.v)), delta = sums(bars.map((b) => 2 * b.tb - b.v)), day = bars.map((_, i) => { const v = i + 1 >= DAY_BARS ? volume[i + 1] - volume[i + 1 - DAY_BARS] : 0; return v > 0 ? (delta[i + 1] - delta[i + 1 - DAY_BARS]) / v : 0; });
  const first = sums(day), second = sums(day.map((v) => v * v));
  return (i: number) => {
    const mean = (first[i + 1] - first[i + 1 - SPREAD]) / SPREAD, sd = Math.sqrt(Math.max(1e-12, (second[i + 1] - second[i + 1 - SPREAD]) / SPREAD - mean * mean));
    let high = -Infinity, low = Infinity;
    for (let k = i - LOOK; k < i; k += 1) { high = Math.max(high, bars[k].h); low = Math.min(low, bars[k].l); }
    return { cvd: (day[i] - mean) / sd, volume: (volume[i + 1] - volume[i + 1 - DAY_BARS]) / DAY_BARS / ((volume[i + 1] - volume[i + 1 - NORMAL]) / NORMAL), high, low };
  };
}
type Reading = ReturnType<ReturnType<typeof readings>>;
/** Close beyond the range, CVD, volume: which of the three are in place for one side. */
const met = (r: Reading, close: number, side: 1 | -1): [boolean, boolean, boolean] => [side > 0 ? close > r.high : close < r.low, r.cvd * side > CVD_PUSH, r.volume > VOLUME_PUSH];

export function testSetups(series: Bar[][]): SetupTest {
  const count = () => ({ n: 0, same: 0, other: 0 }), out = { up: count(), down: count(), any: { n: 0, up: 0, down: 0 }, from: Infinity };
  for (const bars of series) {
    const read = readings(bars), squares = sums(bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) ** 2 : 0))), last = { 1: -DAY_BARS, [-1]: -DAY_BARS } as Record<number, number>;
    for (let i = YEAR; i + DAY_BARS < bars.length; i += 1) {
      const far = BIG * Math.sqrt(((squares[i + 1] - squares[i + 1 - YEAR]) / YEAR) * DAY_BARS), close = bars[i].c;
      // Which side got there first within a day; a candle that reached both counts for the side it closed on.
      const after = () => { for (let k = i + 1; k <= i + DAY_BARS; k += 1) { const up = Math.log(bars[k].h / close) >= far, down = Math.log(close / bars[k].l) >= far; if (up || down) return up && down ? (bars[k].c > close ? 1 : -1) : up ? 1 : -1; } return 0; };
      out.from = Math.min(out.from, bars[i].t);
      if (i % DAY_BARS === 0) { const end = after(); out.any.n += 1; if (end > 0) out.any.up += 1; else if (end < 0) out.any.down += 1; }
      for (const side of [1, -1] as const) {
        if (i - last[side] < DAY_BARS || !met(read(i), close, side).every(Boolean)) continue;
        last[side] = i;
        const end = after(), row = side > 0 ? out.up : out.down;
        row.n += 1; if (end === side) row.same += 1; else if (end) row.other += 1;
      }
    }
  }
  return out;
}
const getTest = () => memo("radar-setups", 3600_000, async (): Promise<SetupTest | null> => {
  const saved = await readBlob<{ at: number; test: SetupTest }>(KEY);
  if (saved && Date.now() - saved.at < MAX_AGE) return saved.test;
  try { const test = testSetups(await Promise.all(COINS.map((coin) => loadBars(`${coin}USDT`, 14000)))); await writeBlob(KEY, { at: Date.now(), test }); return test; } catch (error) {
    console.error("HALVER setup test failed", error);
    return saved?.test ?? null;
  }
});

export function setupsNow(bars: Bar[]): Omit<Setups, "test"> {
  const read = readings(bars), end = bars.length - 1, now = read(end), week = bars.slice(-42);
  const side = (dir: 1 | -1) => {
    // Complete when all three held at a close within the last day.
    let at: number | null = null;
    for (let i = end; i > end - DAY_BARS; i -= 1) if (met(read(i), bars[i].c, dir).every(Boolean)) at = bars[i].t + BAR_MS;
    const level = dir > 0 ? now.high : now.low;
    return { level, met: met(now, bars[end].c, dir), at };
  };
  let run = 0;
  return { cvd: Number(now.cvd.toFixed(2)), net: Math.round(bars.slice(-DAY_BARS).reduce((s, b) => s + (2 * b.tb - b.v) * b.c, 0)), volume: Number(now.volume.toFixed(2)), up: side(1), down: side(-1), week: week.map((b): [number, number, number] => [b.t + BAR_MS, b.c, Math.round((run += (2 * b.tb - b.v) * b.c))]) };
}
export async function getSetups(asset: Coin): Promise<Setups> {
  const [bars, test] = await Promise.all([loadBars(`${asset}USDT`, 1000), getTest()]);
  if (bars.length < SPREAD + 50) throw new Error(`not enough ${asset} candles for the setups`);
  return { ...setupsNow(bars), test };
}
