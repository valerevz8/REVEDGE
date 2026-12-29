import { memo, readBlob, writeBlob } from "../store";
import { loadBars, loadDaily } from "./data";
import { BAR_MS, FEATURES, LEAN_EDGE, RANGE_TARGET, buildRows, calibrate, fit, lookahead, predict, quantile, walkForward, type Bar, type Evaluation, type Feature, type Fitted } from "./model";

const HORIZON = 6; // six 4h candles = 24 hours
const TRAIN_BARS = 11000; // about five years
const MODEL_KEY = "forecast-model-v2";
const MODEL_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const ASSETS = { BTC: ["BTCUSDT", "ETHUSDT"], ETH: ["ETHUSDT", "BTCUSDT"] } as const;
export type Asset = keyof typeof ASSETS;

type Stored = { trainedAt: number; assets: Record<Asset, { model: Fitted; width: number } & Evaluation> };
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

async function train(): Promise<Stored | null> {
  const [btc, eth, m] = await Promise.all([loadBars("BTCUSDT", TRAIN_BARS), loadBars("ETHUSDT", TRAIN_BARS), macro("10y")]);
  // Training without the macro inputs would silently give them zero weight for a week.
  if (!m.dxy.length || !m.ndx.length || !m.us10y.length) return null;
  const one = (bars: typeof btc, other: typeof btc) => {
    const rows = buildRows({ bars, other, ...m });
    const evaluation = walkForward(rows, HORIZON);
    if (!evaluation) return null;
    const known = lookahead(rows, HORIZON);
    return { model: fit(known.map((e) => e.r.x), known.map((e) => e.y), HORIZON), width: quantile(known.map((e) => e.size), RANGE_TARGET), ...evaluation };
  };
  const BTC = one(btc, eth), ETH = one(eth, btc);
  return BTC && ETH ? { trainedAt: Date.now(), assets: { BTC, ETH } } : null;
}

async function storedModel(): Promise<Stored> {
  const saved = await readBlob<Stored>(MODEL_KEY);
  if (saved && Date.now() - saved.trainedAt < MODEL_MAX_AGE) return saved;
  try {
    const fresh = await train();
    if (fresh) { await writeBlob(MODEL_KEY, fresh); return fresh; }
  } catch (error) {
    console.error("HALVER forecast training failed", error);
  }
  if (!saved) throw new Error("forecast model unavailable");
  return saved;
}

/** The stored model with its test results. */
export const getModel = () => memo("forecast-model", 60 * 60 * 1000, storedModel);

const HISTORY_BARS = 180;
const short = (value: number) => Number(value.toPrecision(6));
const history = (bars: Bar[]) => bars.slice(-HISTORY_BARS).map((bar): [number, number, number] => [short(bar.c), short(bar.h), short(bar.l)]);

export const getForecast = () => memo("forecast", 5 * 60 * 1000, async (): Promise<Forecast> => {
  const [model, btc, eth, m] = await Promise.all([getModel(), loadBars("BTCUSDT", 400), loadBars("ETHUSDT", 400), macro("1y")]);
  const bars = { BTC: btc, ETH: eth };
  const last = btc[btc.length - 1];
  if (!last || Date.now() - (last.t + BAR_MS) > BAR_MS + 10 * 60 * 1000) throw new Error("latest 4h candle is missing");
  const assets = (Object.keys(ASSETS) as Asset[]).map((asset): AssetForecast => {
    const { model: fitted, slope, width, report } = model.assets[asset];
    const rows = buildRows({ bars: bars[asset], other: bars[asset === "BTC" ? "ETH" : "BTC"], ...m });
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
