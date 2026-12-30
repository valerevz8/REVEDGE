import { ASSETS, isCoin, type Asset } from "../assets";
import { loadBars, loadDaily } from "../forecast/data";
import { asOf, buildRows, clamp, fit, macroSeries, mean, predict, sd, sigmoid, type Bar, type Daily, type Fitted } from "../forecast/model";
import { candles, type Candle, type Weights } from "../risk/series";
import { codeOf, leanOf, track } from "./pattern";
import { memo, readBlob, writeBlob } from "../store";
import { pickedOf, type Picked } from "./side";

/**
 * Which way price leans over one, three and seven days, for every asset. The same small regression as the 24-hour coin
 * forecast, with one difference: its base is how often the asset rose in the past, and the readings only move it as far
 * as they earned in testing. Readings that never helped end up moving nothing.
 */
export const SPANS = ["h24", "h72", "d7"] as const;
export type SpanKey = (typeof SPANS)[number];
export const READINGS = ["trend", "momentum1d", "momentum7d", "range", "flow", "relative", "dollar", "yields", "nasdaq", "vix", "structure"] as const;
export type Reading = (typeof READINGS)[number];
export type Why = { key: Reading; /** Push on the chance of a rise, in percentage points. */ points: number; value: number };
export type Tested = { from: number; to: number; /** Separate stretches tested. */ n: number; hit: number; /** How often price simply rose. */ rose: number; picked: Picked };

const DAY = 24 * 60 * 60 * 1000, MAX_AGE = 7 * DAY;
/** Candles in one, three and seven days: 4-hour candles for crypto, trading days for the rest. */
export const aheadOf = (asset: Asset): Record<SpanKey, number> => (ASSETS[asset].kind === "session" ? { h24: 1, h72: 3, d7: 5 } : { h24: 6, h72: 18, d7: 42 });
type Row = { t: number; c: number; x: number[]; raw: Array<number | null> };
type One = { model: Fitted; slope: number; tested: Tested; /** Said in the test, before the outcome could be known: [time, chance of a rise]. */ said: Array<[number, number]> };
type Stored = { trainedAt: number; spans: Record<SpanKey, One> };
const keyFor = (asset: Asset) => `direction-v3-${asset}`;

type Macro = Record<"dollar" | "yields" | "nasdaq" | "vix", Daily[]>;
export const macro = (range: string) => memo(`direction-macro-${range}`, 10 * 60 * 1000, async (): Promise<Macro> => {
  const [dollar, yields, nasdaq, vix] = await Promise.all(["DX-Y.NYB", "^TNX", "^IXIC", "^VIX"].map((s) => loadDaily(s, range)));
  // Trained without one of them, a model would ignore it for a week. Today's reading can do without: a missing one pushes nothing.
  const missing = [dollar, yields, nasdaq, vix].filter((l) => l.length <= 80).length;
  if (missing > (range === "10y" ? 0 : 3)) throw new Error("macro series unavailable");
  return { dollar, yields, nasdaq, vix };
});
const within5 = (m: Macro) => Object.fromEntries(Object.entries(m).map(([k, rows]) => [k, macroSeries(rows, 5)])) as Record<keyof Macro, ReturnType<typeof macroSeries>>;

/** A market is not its own reason: the dollar index is not explained by the dollar. */
const own = (asset: Asset, key: keyof Macro) => (asset === "DXY" && key === "dollar") || (asset === "NASDAQ" && key === "nasdaq");

function sessionRows(asset: Asset, bars: Candle[], m: Macro): Row[] {
  const lr = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) : 0)), series = within5(m), shapes = track(bars), k = 2 / 21, rows: Row[] = [];
  let ema = bars[0]?.c ?? 0;
  bars.forEach((b, i) => {
    ema = b.c * k + ema * (1 - k);
    if (i < 61) return;
    const vol = sd(lr.slice(i - 59, i + 1)), month = bars.slice(i - 21, i + 1), hi = Math.max(...month.map((x) => x.h)), lo = Math.min(...month.map((x) => x.l)), back = (n: number) => Math.log(b.c / bars[i - n].c), at = hi > lo ? (b.c - lo) / (hi - lo) : 0.5;
    if (!(vol > 0)) return;
    const [dollar, yields, nasdaq, vix] = (["dollar", "yields", "nasdaq", "vix"] as const).map((key) => (own(asset, key) ? null : asOf(series[key], b.end)));
    rows.push({ t: b.end, c: b.c,
      raw: [(b.c / ema - 1) * 100, (Math.exp(back(1)) - 1) * 100, (Math.exp(back(5)) - 1) * 100, at * 100, null, null, dollar?.pct ?? null, yields?.pct ?? null, nasdaq?.pct ?? null, vix?.pct ?? null, codeOf(shapes[i])],
      x: [clamp(Math.log(b.c / ema) / (vol * Math.sqrt(20)), -3, 3), clamp(back(1) / vol, -3, 3), clamp(back(5) / (vol * Math.sqrt(5)), -3, 3), at * 2 - 1, 0, 0, dollar?.z ?? 0, yields?.z ?? 0, nasdaq?.z ?? 0, vix?.z ?? 0, leanOf(shapes[i])] });
  });
  return rows;
}

async function coinRows(asset: Asset, bars: Bar[], m: Macro, count: number): Promise<Row[]> {
  const other = await loadBars(asset === "BTC" ? "ETHUSDT" : "BTCUSDT", count), vix = macroSeries(m.vix, 5), traded = isCoin(asset);
  return buildRows({ bars, other, dxy: m.dollar, ndx: m.nasdaq, us10y: m.yields }).map(({ t, close, raw, x }) => {
    const v = asOf(vix, t), [trend, day, week, range, flow, relative, dollar, nasdaq, yields, structure] = x;
    return { t, c: close, raw: [raw.trend, raw.momentum1d, raw.momentum7d, raw.range, traded ? raw.flow : null, raw.relative, raw.dollar, raw.yields, raw.nasdaq, v?.pct ?? null, raw.structure], x: [trend, day, week, range, traded ? flow : 0, relative, dollar, yields, nasdaq, v?.z ?? 0, structure] };
  });
}

/** Every reading at the close of every candle. `long` is for training. */
async function rowsOf(asset: Asset, long: boolean, weights?: Weights): Promise<Row[]> {
  const m = await macro(long ? "10y" : "1y"), count = long ? 11000 : 500;
  if (isCoin(asset)) return coinRows(asset, await loadBars(`${asset}USDT`, count), m, count);
  const bars = await candles(asset, long, weights);
  if (ASSETS[asset].kind === "session") return sessionRows(asset, long ? bars : bars.slice(-260), m).filter((r) => !long || r.t > m.vix[80].t);
  return coinRows(asset, (long ? bars : bars.slice(-count)).map((b) => ({ t: b.t, h: b.h, l: b.l, c: b.c, v: 0, tb: 0 })), m, count);
}

const share = ({ w }: Fitted, parts: number[], slope: number) => sigmoid(w[0] + slope * parts.reduce((s, v) => s + v, 0));
/** How far past readings deserved to move the base: 1 as fitted, 0 not at all. */
function slopeOf(scored: Array<{ base: number; sum: number; y: number }>, ahead: number) {
  let a = 0.5;
  for (let step = 0; step < 25; step += 1) {
    let g = 0, h = 0;
    for (const s of scored) { const q = sigmoid(s.base + a * s.sum); g += ((q - s.y) * s.sum) / ahead; h += (q * (1 - q) * s.sum * s.sum) / ahead; }
    if (!(h > 0)) return 0;
    const next = clamp(a - g / h, 0, 1);
    if (Math.abs(next - a) < 1e-6) return next;
    a = next;
  }
  return a;
}

function trainSpan(rows: Row[], ahead: number, perDay: number): One {
  const list = rows.map((r, i) => ({ r, y: rows[i + ahead] ? (rows[i + ahead].c > r.c ? 1 : 0) : null })), known = list.filter((e): e is { r: Row; y: 0 | 1 } => e.y !== null);
  const learn = (part: typeof known) => fit(part.map((e) => e.r.x), part.map((e) => e.y), ahead);
  const refit = 90 * perDay, first = Math.max(Math.floor(known.length * 0.35), 500), scored: Array<{ base: number; sum: number; y: number; t: number; up: number; right: boolean }> = [], said: One["said"] = [];
  for (let from = first; from < list.length; from += refit) {
    // Only stretches that had ended by then teach the model, and only finished tests set how much it may say.
    const model = learn(known.slice(0, Math.max(0, from - ahead))), slope = scored.length ? slopeOf(scored.slice(0, Math.max(0, scored.length - ahead)), ahead) : 0.5;
    for (const { r, y } of list.slice(from, from + refit)) {
      const { parts } = predict(model, r.x), up = share(model, parts, slope);
      said.push([r.t, up]);
      if (y !== null) scored.push({ base: model.w[0], sum: parts.reduce((s, v) => s + v, 0), y, t: r.t, up, right: up >= 0.5 === (y === 1) });
    }
  }
  if (scored.length < 300) throw new Error("not enough history");
  const since = Date.now() - 260 * DAY;
  return {
    model: learn(known), slope: slopeOf(scored, ahead), said: said.filter(([t]) => t > since && (perDay === 1 || t % DAY === 0)).map(([t, up]) => [t, Number(up.toFixed(4))]),
    tested: { from: scored[0].t, to: scored[scored.length - 1].t, n: Math.floor(scored.length / ahead), hit: mean(scored.map((s) => (s.right ? 1 : 0))), rose: mean(scored.map((s) => s.y)), picked: pickedOf(scored, ahead) },
  };
}

const getModel = (asset: Asset, weights?: Weights) => memo(`direction-model-${asset}`, 60 * 60 * 1000, async (): Promise<Stored> => {
  const saved = await readBlob<Stored>(keyFor(asset));
  if (saved && Date.now() - saved.trainedAt < MAX_AGE) return saved;
  try {
    const rows = await rowsOf(asset, true, weights), ahead = aheadOf(asset), perDay = ASSETS[asset].kind === "session" ? 1 : 6;
    const fresh: Stored = { trainedAt: Date.now(), spans: Object.fromEntries(SPANS.map((key) => [key, trainSpan(rows, ahead[key], perDay)])) as Stored["spans"] };
    await writeBlob(keyFor(asset), fresh);
    return fresh;
  } catch (error) {
    console.error("HALVER direction training failed", asset, error);
    if (!saved) throw error;
    return saved;
  }
});

export type Direction = { t: number; spans: Record<SpanKey, { up: number; /** The chance before any reading. */ base: number; why: Why[]; tested: Tested; /** Chance of a rise said at past closes, by time. */ said: Map<number, number> }> };
export const getDirection = (asset: Asset, weights?: Weights) => memo(`direction-${asset}`, 5 * 60 * 1000, async (): Promise<Direction> => {
  const [model, rows] = await Promise.all([getModel(asset, weights), rowsOf(asset, false, weights)]), last = rows[rows.length - 1];
  if (!last) throw new Error(`no ${asset} readings`);
  return { t: last.t, spans: Object.fromEntries(SPANS.map((key) => {
    const { model: fitted, slope, tested, said } = model.spans[key], { parts } = predict(fitted, last.x), up = share(fitted, parts, slope), base = sigmoid(fitted.w[0]);
    const past = new Map(said), known = said.at(-1)?.[0] ?? 0;
    for (const r of rows) if (r.t > known) past.set(r.t, share(fitted, predict(fitted, r.x).parts, slope));
    // Near one half, a unit of log-odds is a quarter of the chance.
    const why = READINGS.flatMap((name, i): Why[] => (last.raw[i] === null ? [] : [{ key: name, value: last.raw[i]!, points: parts[i] * slope * 25 }]));
    return [key, { up, base, why, tested, said: past }];
  })) as Direction["spans"] };
});
