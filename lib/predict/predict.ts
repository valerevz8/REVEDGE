import { ASSETS, isCoin, type Asset } from "../assets";
import { EVENTS, etToUtcMs } from "../calendar/events";
import { releaseType, type ImpactType } from "../calendar/impact";
import { RELEASES } from "../calendar/releases";
import { getForecast, getPastUps } from "../forecast/forecast";
import { getSpotGold } from "../market/gold";
import { usualMoves } from "../risk/math";
import { getModel, getRisk, pastSigma, type RiskEvent } from "../risk/risk";
import { candles, type Candle } from "../risk/series";
import { memo, within } from "../store";
import { SPANS, aheadOf, getDirection, type SpanKey, type Tested, type Why } from "./direction";
import { getStructure, type Structure } from "./structure";
import { leans } from "./side";
import { logPredictions, readLog, type Logged } from "./log";

const DAY = 24 * 60 * 60 * 1000;
/** How many finished predictions the chart shows. */
const SHOWN: Record<SpanKey, number> = { h24: 30, h72: 24, d7: 18 };

/** One prediction from the past. `at` and `to` are places in `line`; `end` is missing while it still runs. */
export type Call = { from: number; until: number; at: number; to: number; up: number; price: number; low: number; high: number; end?: number; /** The odds leaned to one side. */ leans: boolean; /** The side it leaned to was right. */ hit?: boolean; inside?: boolean; /** Written down at the time, not worked out afterwards. */ recorded: boolean };
export type Prediction = {
  up: number; low: number; high: number; /** Ends inside this one 9 times out of 10, and how often it did in testing. */ wide: { low: number; high: number; covered: number }; /** The middle finish among past moves to the named side. */ target: number; until: number;
  why: Why[]; events: RiskEvent[]; tested: Tested; /** Share of tested stretches that ended inside the range. */ covered: number;
  calls: Call[]; line: Array<[price: number, t: number]>;
};
export type Predictions = { asset: Asset; price: number; at: string; spans: Record<SpanKey, Prediction>; /** Missing while past patterns are not ready. */ structure: Structure | null };

/** Every prediction starts at a fixed point of the calendar, so the list does not shift from day to day. */
function starts(asset: Asset, bars: Candle[], key: SpanKey) {
  if (ASSETS[asset].kind !== "session") return bars.map((b) => { const d = b.end / DAY; return Number.isInteger(d) && (key === "h24" || (key === "h72" ? d % 3 === 0 : (d + 3) % 7 === 0)); });
  // Weekdays counted from a Monday; a new block of three or five begins a new prediction, holidays or not.
  const block = (date: string) => { const d = Math.floor(Date.parse(date) / DAY) + 3, size = key === "h72" ? 3 : 5; return Math.floor((Math.floor(d / 7) * 5 + Math.min(4, d % 7)) / size); };
  return bars.map((b, i) => key === "h24" || (i > 0 && block(b.date) !== block(bars[i - 1].date)));
}
const RELEASED = (Object.keys(RELEASES) as ImpactType[]).flatMap((type) => [...new Set([...RELEASES[type], ...EVENTS.filter((e) => releaseType(e.title) === type).map((e) => e.date)])].map((date) => ({ type, t: etToUtcMs(date, type === "FOMC" ? "14:00" : "08:30")! })));

export const getPredictions = (asset: Asset) => memo(`predictions-${asset}`, 5 * 60 * 1000, async (): Promise<Predictions> => {
  const [risk, model] = await Promise.all([getRisk(asset), getModel(asset)]);
  const [bars, direction, forecast, coinPast, log, scale] = await Promise.all([
    candles(asset, false, model.weights), getDirection(asset, model.weights),
    isCoin(asset) ? getForecast().then((f) => f.assets.find((a) => a.asset === asset)).catch(() => undefined) : undefined, isCoin(asset) ? getPastUps(asset).catch(() => null) : null,
    readLog(asset), asset === "GOLD" ? getSpotGold().then((g) => g.ratio) : 1,
  ]);
  const sigmas = pastSigma(asset, bars), ahead = aheadOf(asset), session = ASSETS[asset].kind === "session", show = (v: number) => Number((v * scale).toPrecision(7)), open: Array<Omit<Logged, "loggedAt">> = [];
  const spans = Object.fromEntries(SPANS.map((key): [SpanKey, Prediction] => {
    const h = risk.horizons[key], own = direction.spans[key], coin = key === "h24" ? forecast : undefined, n = ahead[key], begins = starts(asset, bars, key);
    const said = (key === "h24" && coinPast) || own.said, up = coin?.up ?? h.lean?.up ?? own.up, usual = usualMoves(h);
    const picked = begins.flatMap((yes, i) => (yes && sigmas[key][i] && said.has(bars[i].end) ? [i] : []));
    const done = picked.filter((i) => i + n < bars.length).slice(-SHOWN[key]), shown = [...done, ...picked.filter((i) => i + n >= bars.length)], first = shown[0] ?? bars.length - 1;
    const calls = shown.map((i): Call => {
      const b = bars[i], later = bars[i + n] as Candle | undefined, days = session ? n : n / 6, until = later?.end ?? b.end + (session ? Math.ceil(n * 1.4) : days) * DAY;
      const kept = log.find((e) => e.key === key && e.from === b.end), extra = RELEASED.filter((e) => e.t >= b.end && e.t < until).reduce((s, e) => s + (model.stretch[e.type] ** 2 - 1) / days, 0);
      const reach = model.horizons[key].q80 * sigmas[key][i]! * Math.sqrt(1 + extra), call = kept ?? { key, from: b.end, up: said.get(b.end)!, price: b.c, low: b.c * Math.exp(-reach), high: b.c * Math.exp(reach) };
      if (!later) open.push({ key, from: call.from, up: call.up, price: call.price, low: call.low, high: call.high });
      return { from: b.end, until, at: i - first, to: i - first + n, up: call.up, leans: leans(call.up), price: show(call.price), low: show(call.low), high: show(call.high), recorded: Boolean(kept),
        ...(later ? { end: show(later.c), hit: later.c > call.price === call.up >= 0.5, inside: later.c >= call.low && later.c <= call.high } : {}) };
    });
    return [key, {
      up, low: risk.price * Math.exp(-h.range), high: risk.price * Math.exp(h.range), wide: { low: risk.price * Math.exp(-h.wide), high: risk.price * Math.exp(h.wide), covered: h.report.covered90 }, target: risk.price * (1 + (up >= 0.5 ? usual.up : usual.down)), until: h.until,
      why: coin ? coin.reasons.map((r) => ({ key: r.key, points: r.points, value: r.value! })) : own.why, events: h.events,
      tested: coin ? { from: coin.test.from, to: coin.test.to, n: coin.test.independent, hit: coin.test.hitRate, rose: coin.test.upRate, picked: coin.test.picked } : own.tested, covered: h.report.covered,
      calls, line: bars.slice(first).map((b) => [show(b.c), b.end]),
    }];
  })) as Predictions["spans"];
  const [structure] = await Promise.all([
    within(18_000, `${asset} structure`, getStructure(asset, bars, show)).catch((error) => { console.error("HALVER structure missing", asset, error instanceof Error ? error.message : error); return null; }),
    logPredictions(asset, open),
  ]);
  return { asset, price: risk.price, at: new Date().toISOString(), spans, structure };
});
