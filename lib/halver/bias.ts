import { ASSETS, isCoin, isStock, type Asset } from "../assets";
import { bullOf, inLens, sideOfBull, WAIT, type After, type Bias, type Lens, type Sign, type SignKey, type Vote } from "../bias";
import { loadBars } from "../forecast/data";
import { asOf, macroSeries, sd } from "../forecast/model";
import { macro } from "../predict/direction";
import { basketWeights, candles } from "../risk/series";
import { memo, readBlob, within, writeBlob } from "../store";

type Day = { t: number; h: number; l: number; c: number; /** 20-day average leaning on recent days, the same one the chart's reasons use. */ ema: number; /** Share of the volume bought aggressively. */ taker: number | null };
type Macro = Awaited<ReturnType<typeof macro>>;
type Wind = Partial<Record<keyof Macro, 1 | -1>>;
/** Which way each outside market usually pushes this one. Left out where it is nearly the same market. */
function windOf(asset: Asset): Wind {
  if (ASSETS[asset].kind !== "session") return { dollar: -1, yields: -1, nasdaq: 1, vix: -1 };
  if (isStock(asset)) return { dollar: -1, yields: -1, vix: -1 };
  return { GOLD: { dollar: -1, yields: -1 }, EURUSD: { yields: -1 }, GBPUSD: { yields: -1 }, USDJPY: { dollar: 1, yields: 1, vix: -1 }, USDIDR: { dollar: 1, yields: 1, vix: 1 }, DXY: { yields: 1 } }[asset as string] as Wind ?? {};
}

/** One entry per day. Crypto never closes, so its days end with the newest 4-hour candle. */
async function daysOf(asset: Asset, long: boolean): Promise<Day[]> {
  const { kind } = ASSETS[asset];
  const follow = (bars: Array<{ c: number }>, k: number) => { let e = bars[0]?.c ?? 0; return bars.map((b) => (e = b.c * k + e * (1 - k))); };
  if (kind === "session") { const list = await candles(asset, long), ema = follow(list, 2 / 21); return list.map((b, i) => ({ t: b.end, h: b.h, l: b.l, c: b.c, ema: ema[i], taker: null })); }
  const bars = isCoin(asset) ? (await loadBars(`${asset}USDT`, long ? 11000 : 3000)).map((b) => ({ end: b.t + 4 * 3600_000, h: b.h, l: b.l, c: b.c, v: b.v, tb: b.tb })) : (await candles(asset, long, await basketWeights(asset as "TOTAL2" | "TOTAL3"))).map((b) => ({ ...b, v: 0, tb: 0 }));
  const out: Day[] = [], ema = follow(bars, 2 / 121);
  for (let i = bars.length % 6; i + 6 <= bars.length; i += 6) { const part = bars.slice(i, i + 6), v = part.reduce((s, b) => s + b.v, 0); out.push({ t: part[5].end, h: Math.max(...part.map((b) => b.h)), l: Math.min(...part.map((b) => b.l)), c: part[5].c, ema: ema[i + 5], taker: v > 0 ? part.reduce((s, b) => s + b.tb, 0) / v : null }); }
  return out;
}

/** Reads every sign at the end of each day, from day `from` on. */
function read(days: Day[], asset: Asset, m: Macro, from: number): Array<{ t: number; signs: Sign[] }> {
  const session = ASSETS[asset].kind === "session", wind = windOf(asset), W = session ? 5 : 7, M = session ? 21 : 30, Q = session ? 63 : 90, Y = session ? 252 : 365;
  const series = Object.fromEntries((Object.keys(wind) as Array<keyof Macro>).map((k) => [k, macroSeries(m[k], 5)])) as Partial<Record<keyof Macro, ReturnType<typeof macroSeries>>>;
  const lr = days.map((d, i) => (i ? Math.log(d.c / days[i - 1].c) : 0)), sum = [0];
  for (const d of days) sum.push(sum[sum.length - 1] + d.c);
  const avg = (i: number, n: number) => (sum[i + 1] - sum[i + 1 - n]) / n, out: Array<{ t: number; signs: Sign[] }> = [];
  for (let i = Math.max(from, 200); i < days.length; i += 1) {
    const d = days[i], vol = sd(lr.slice(i - 59, i + 1)), signs: Sign[] = [];
    if (!(vol > 0)) continue;
    // A sign points somewhere once the distance is a quarter of an ordinary move over that stretch.
    const add = (key: SignKey, to: number, from: number, span: number) => { const z = Math.log(to / from) / (vol * Math.sqrt(span)); signs.push({ key, vote: (z > 0.25 ? 1 : z < -0.25 ? -1 : 0) as Vote, value: Number(((to / from - 1) * 100).toFixed(2)) }); };
    add("day", d.c, days[i - 1].c, 1); add("week", d.c, days[i - W].c, W); add("avg20", d.c, d.ema, 7);
    if (d.taker !== null) { const usual = days.slice(i - 29, i + 1).flatMap((x) => (x.taker === null ? [] : [x.taker])), gap = d.taker - usual.reduce((s, v) => s + v, 0) / usual.length; signs.push({ key: "flow", vote: (gap > 0.004 ? 1 : gap < -0.004 ? -1 : 0) as Vote, value: Number((d.taker * 100).toFixed(1)) }); }
    add("month", d.c, days[i - M].c, M); add("avg50", d.c, avg(i, 50), 17);
    const now = days.slice(i - 9, i + 1), old = days.slice(i - 19, i - 9), top = (l: Day[]) => Math.max(...l.map((x) => x.h)), low = (l: Day[]) => Math.min(...l.map((x) => x.l)), swing = (top(now) > top(old) && low(now) > low(old) ? 1 : top(now) < top(old) && low(now) < low(old) ? -1 : 0) as Vote;
    signs.push({ key: "swings", vote: swing, value: swing });
    add("avg200", d.c, avg(i, 200), 67); add("cross", avg(i, 50), avg(i, 200), 50); add("quarter", d.c, days[i - Q].c, Q);
    const year = days.slice(Math.max(0, i - Y + 1), i + 1), hi = top(year), lo = low(year), at = hi > lo ? (d.c - lo) / (hi - lo) : 0.5;
    signs.push({ key: "year", vote: (at > 0.6 ? 1 : at < 0.4 ? -1 : 0) as Vote, value: Math.round(at * 100) });
    for (const key of Object.keys(wind) as Array<keyof Macro>) { const s = asOf(series[key]!, d.t); if (s) signs.push({ key, vote: (Math.abs(s.z) < 0.25 ? 0 : s.z > 0 ? wind[key]! : -wind[key]!) as Vote, value: Number(s.pct.toFixed(2)) }); }
    out.push({ t: d.t, signs });
  }
  return out;
}

const LENSES: Lens[] = ["trade", "invest"], MAX_AGE = 7 * 86_400_000;
type Test = NonNullable<Bias["test"]>;
/** What followed days in each state. Every day is read with only what was known then. */
const getTest = (asset: Asset) => memo(`bias-test-${asset}`, 60 * 60_000, async (): Promise<Test> => {
  const key = `bias-test-v3-${asset}`, saved = await readBlob<Test & { at: number }>(key);
  if (saved && Date.now() - saved.at < MAX_AGE) return saved;
  const [days, m] = await Promise.all([daysOf(asset, true), macro("10y")]), session = ASSETS[asset].kind === "session";
  const rows = read(days, asset, m, 0), first = days.length - rows.length, wind = Object.keys(windOf(asset)).length, blank = () => ({ n: 0, soon: 0, later: 0 });
  // Days before the macro history begins would be judged on fewer signs than today is.
  const start = rows.findIndex((r) => r.signs.filter((s) => s.key in windOf(asset)).length === wind), after = {} as Test["after"];
  for (const lens of LENSES) {
    const count: After = { bull: blank(), bear: blank(), even: blank(), all: blank() }, wait = (n: number) => (session ? Math.round((n * 5) / 7) || 1 : n), soon = wait(WAIT[lens].soon), later = wait(WAIT[lens].later);
    for (let k = Math.max(0, start); k + later < rows.length; k += 1) {
      const c = days[first + k].c, side = sideOfBull(bullOf(inLens(rows[k].signs, lens)));
      for (const box of [count[side], count.all]) { box.n += 1; if (days[first + k + soon].c > c) box.soon += 1; if (days[first + k + later].c > c) box.later += 1; }
    }
    after[lens] = count;
  }
  const test = { from: rows[Math.max(0, start)].t, after, at: Date.now() };
  await writeBlob(key, test);
  return test;
});

export const getBias = (asset: Asset) => memo(`bias-${asset}`, 5 * 60_000, async (): Promise<Bias> => {
  const [days, m, test] = await Promise.all([daysOf(asset, false), macro("1y"), within(20_000, `${asset} bias test`, getTest(asset)).catch((error) => { console.error("HALVER bias test missing", asset, error instanceof Error ? error.message : error); return null; })]);
  const rows = read(days, asset, m, days.length - 30), last = rows.at(-1);
  if (!last) throw new Error(`not enough history for ${asset}`);
  const past = (lens: Lens) => rows.map((r): [number, number] => [r.t, Number(bullOf(inLens(r.signs, lens)).toFixed(3))]);
  return { asset, at: last.t, session: ASSETS[asset].kind === "session", signs: last.signs, bull: { trade: bullOf(inLens(last.signs, "trade")), invest: bullOf(inLens(last.signs, "invest")) }, past: { trade: past("trade"), invest: past("invest") }, test: test && { from: test.from, after: test.after } };
});
