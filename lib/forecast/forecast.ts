import { COINS, type Coin } from "../assets";
import { memo, readBlob, writeBlob } from "../store";
import { loadBars, loadDaily } from "./data";
import { BAR_MS, FEATURES, LEAN_EDGE, RANGE_TARGET, buildRows, calibrate, fit, lookahead, predict, quantile, walkForward, type Bar, type Evaluation, type Feature, type Fitted } from "./model";

const HORIZON = 6; // six 4h candles = 24 hours
const TRAIN_BARS = 11000; // about five years
// Two stored models, so a problem with SOL or BNB can never take BTC and ETH down.
const GROUPS = { main: { key: "forecast-model-v2", assets: ["BTC", "ETH"] }, alts: { key: "forecast-model-alts-v1", assets: ["SOL", "BNB"] } } as const;
type Group = keyof typeof GROUPS;
const MODEL_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export type Asset = Coin;
/** The coin each one is compared with. */
const otherOf = (asset: Asset): Asset => (asset === "BTC" ? "ETH" : "BTC");

type One = { model: Fitted; width: number } & Evaluation;
type Stored = { trainedAt: number; assets: Partial<Record<Asset, One>> };
export type Reason = { key: Feature; points: number; value: number | null };
export type AssetForecast = {
  asset: Asset; up: number; down: number; lean: "BULLISH" | "BEARISH" | "NEUTRAL";
  price: number; low: number; high: number; reasons: Reason[]; test: Evaluation["report"];
  /** The last 30 days of closed 4h candles, oldest first: [close, high, low]. */
  history: Array<[number, number, number]>;
};
export type Forecast = { ok: true; horizonHours: number; candleClosedAt: string; nextUpdateAt: string; trainedAt: string; assets: AssetForecast[] };

async function macro(range: string) {
  const [dxy, ndx, us10y] = await Promise.all([loadDaily("DX-Y.NYB", range), loadDaily("^IXIC", range), loadDaily("^TNX", range)]);
  return { dxy, ndx, us10y };
}

async function train(group: Group): Promise<Stored | null> {
  const assets = GROUPS[group].assets as readonly Asset[], symbols = [...new Set([...assets, ...assets.map(otherOf)])];
  const [series, m] = await Promise.all([Promise.all(symbols.map(async (s) => [s, await loadBars(`${s}USDT`, TRAIN_BARS)] as const)), macro("10y")]);
  // Training without the macro inputs would silently give them zero weight for a week.
  if (!m.dxy.length || !m.ndx.length || !m.us10y.length) return null;
  const bars = Object.fromEntries(series) as Record<Asset, Bar[]>, out: Stored["assets"] = {};
  for (const asset of assets) {
    const rows = buildRows({ bars: bars[asset], other: bars[otherOf(asset)], ...m }), evaluation = walkForward(rows, HORIZON);
    if (!evaluation) return null;
    const known = lookahead(rows, HORIZON);
    out[asset] = { model: fit(known.map((e) => e.r.x), known.map((e) => e.y), HORIZON), width: quantile(known.map((e) => e.size), RANGE_TARGET), ...evaluation };
  }
  return { trainedAt: Date.now(), assets: out };
}

async function storedModel(group: Group): Promise<Stored> {
  const { key } = GROUPS[group], saved = await readBlob<Stored>(key);
  if (saved && Date.now() - saved.trainedAt < MODEL_MAX_AGE) return saved;
  try {
    const fresh = await train(group);
    if (fresh) { await writeBlob(key, fresh); return fresh; }
  } catch (error) {
    console.error("HALVER forecast training failed", group, error);
  }
  if (!saved) throw new Error(`forecast model ${group} unavailable`);
  return saved;
}

const modelOf = (group: Group) => memo(`forecast-model-${group}`, 60 * 60 * 1000, () => storedModel(group));
/** The stored models with their test results. SOL and BNB are left out while theirs is unavailable. */
export async function getModel(): Promise<Stored> {
  const [main, alts] = await Promise.all([modelOf("main"), modelOf("alts").catch(() => null)]);
  return { trainedAt: main.trainedAt, assets: { ...main.assets, ...alts?.assets } };
}

const HISTORY_BARS = 180;
const short = (value: number) => Number(value.toPrecision(6));
const history = (bars: Bar[]) => bars.slice(-HISTORY_BARS).map((bar): [number, number, number] => [short(bar.c), short(bar.h), short(bar.l)]);

export const getForecast = () => memo("forecast", 5 * 60 * 1000, async (): Promise<Forecast> => {
  const [model, m, ...series] = await Promise.all([getModel(), macro("1y"), loadBars("BTCUSDT", 400), loadBars("ETHUSDT", 400), ...GROUPS.alts.assets.map((s) => loadBars(`${s}USDT`, 400).catch(() => [] as Bar[]))]);
  const bars: Record<Asset, Bar[]> = { BTC: series[0], ETH: series[1], SOL: series[2], BNB: series[3] };
  const last = bars.BTC[bars.BTC.length - 1];
  if (!last || Date.now() - (last.t + BAR_MS) > BAR_MS + 10 * 60 * 1000) throw new Error("latest 4h candle is missing");
  const ready = COINS.filter((asset) => model.assets[asset] && (asset === "BTC" || asset === "ETH" || bars[asset][bars[asset].length - 1]?.t === last.t));
  const assets = ready.map((asset): AssetForecast => {
    const { model: fitted, slope, width, report } = model.assets[asset]!;
    const rows = buildRows({ bars: bars[asset], other: bars[otherOf(asset)], ...m });
    const row = rows[rows.length - 1];
    if (!row) throw new Error(`not enough candles for ${asset}`);
    const raw = predict(fitted, row.x);
    const up = calibrate(raw.up, slope);
    const reach = width * row.vol * Math.sqrt(HORIZON);
    return {
      asset, up, down: 1 - up,
      lean: up >= 0.5 + LEAN_EDGE ? "BULLISH" : up <= 0.5 - LEAN_EDGE ? "BEARISH" : "NEUTRAL",
      price: row.close, low: row.close * Math.exp(-reach), high: row.close * Math.exp(reach),
      // Near 50%, one unit of log-odds moves the probability by a quarter, so parts convert to percentage points.
      reasons: FEATURES.map((key, i) => ({ key, points: raw.parts[i] * slope * 25, value: row.raw[key] }))
        .filter((reason) => reason.value !== null)
        .sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
      test: report,
      history: history(bars[asset]),
    };
  });
  return {
    ok: true, horizonHours: HORIZON * 4,
    candleClosedAt: new Date(last.t + BAR_MS).toISOString(), nextUpdateAt: new Date(last.t + 2 * BAR_MS).toISOString(),
    trainedAt: new Date(model.trainedAt).toISOString(), assets,
  };
});

/**
 * What the 24-hour model said at 00:00 UTC on past days, by time. Days before the last training come from the test, where
 * the model had not seen them; days after it are read with the stored model, which could not have seen them either.
 */
export const getPastUps = (asset: Asset) => memo(`forecast-past-${asset}`, 30 * 60 * 1000, async (): Promise<Map<number, number>> => {
  const [model, m, bars, other] = await Promise.all([getModel(), macro("1y"), loadBars(`${asset}USDT`, 400), loadBars(`${otherOf(asset)}USDT`, 400)]);
  const one = model.assets[asset];
  if (!one) throw new Error(`no ${asset} forecast`);
  const said = new Map(one.recent.map((d) => [d.t, d.up])), known = one.recent.at(-1)?.t ?? 0;
  for (const row of buildRows({ bars, other, ...m })) if (row.t > known && row.t % (24 * 60 * 60 * 1000) === 0) said.set(row.t, calibrate(predict(one.model, row.x).up, one.slope));
  return said;
});
