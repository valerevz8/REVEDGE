import type { Forecast } from "../../lib/forecast/forecast";
import { ASSETS, type Asset } from "../../lib/assets";
import { moveAt, type Horizon, type HorizonKey } from "../../lib/risk/math";
import type { AssetRisk, Point } from "../../lib/risk/risk";
import type { Market } from "../components/home/types";

/** What the page and the shared image have in common, so that a posted picture always says what the screen said. */
export type Span = "1" | "3" | "7" | "30";
export type Quote = { price: number; change: number | null };

/** Live price of any asset, wherever the market answer keeps it. */
export function quoteOf(market: Market | null, asset: Asset): Quote | undefined {
  if (!market) return undefined;
  if (asset === "TOTAL2" || asset === "TOTAL3") { const [value, change] = asset === "TOTAL2" ? [market.total2, market.total2Change] : [market.total3, market.total3Change]; return value > 0 ? { price: value, change } : undefined; }
  if (ASSETS[asset].kind === "session") { const q = market.quotes?.[asset as keyof NonNullable<Market["quotes"]>]; return q?.value ? { price: q.value, change: q.changePct } : undefined; }
  const coin = market.coins.find((c) => c.symbol === asset);
  return coin && { price: coin.price, change: coin.change };
}

/** The candles for a stretch of history. Markets that close have fewer trading days in it. */
export function pastOf(risk: Pick<AssetRisk, "asset" | "hours" | "history" | "perDay">, span: Span): Point[] {
  if (span === "1") return risk.hours?.slice(-24) ?? risk.history.slice(-6);
  return risk.history.slice(-risk.perDay * (ASSETS[risk.asset].kind === "session" ? { "3": 3, "7": 5, "30": 22 }[span] : Number(span)));
}

/** Chance of a rise: the coin forecast for 24 hours, the lean of the asset otherwise, and how often it rose in the past when neither is ready. */
export const upOf = (data: Forecast["assets"][number] | null | undefined, risk: AssetRisk | null, key: HorizonKey) => (data && key === "h24" ? data.up : (key === "h4" ? risk?.horizons.h4?.turn?.up : risk?.horizons[key]?.lean?.up) ?? risk?.horizons[key]?.report.rose ?? 0.5);

/** A curve through every point that never overshoots between them. */
export function smooth(points: Array<[number, number]>) {
  if (points.length < 3) return points.map(([a, b], i) => `${i ? "L" : "M"}${a} ${b}`).join("");
  const n = points.length, slope = points.slice(1).map(([a, b], i) => (b - points[i][1]) / (a - points[i][0] || 1));
  const at = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return points.map(([a, b], i) => { if (!i) return `M${a.toFixed(1)} ${b.toFixed(1)}`; const [c, d] = points[i - 1], w = (a - c) / 3; return `C${(c + w).toFixed(1)} ${(d + at[i - 1] * w).toFixed(1)} ${(a - w).toFixed(1)} ${(b - at[i] * w).toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}`; }).join("");
}

/** The lean is drawn eight times as large as it is, or 53% against 47% could not be seen. The page and the image say so and print both numbers. */
const ZOOM = 8;
const leanOf = (up: number) => Math.max(0.2, Math.min(1.8, 1 + (up - 0.5) * ZOOM));

/**
 * One capsule per step of the horizon. The pale part is the price range that holds 8 out of 10 outcomes, true to the
 * price axis. The solid part shows the lean: its green end grows and its red end shrinks as a rise becomes likelier.
 */
export function capsules({ h, up, price, nowX, endX, y, n, widest = 28 }: { h: Pick<Horizon, "sigma" | "ends">; up: number; price: number; nowX: number; endX: number; y: (price: number) => number; n: number; widest?: number }) {
  const slot = (endX - nowX) / n, width = Math.min(widest, slot * 0.5), at = (move: number) => y(price * Math.exp(move));
  const half = (moveAt(h, 0.5, 0.75) - moveAt(h, 0.5, 0.25)) / 2, green = leanOf(up), far = [moveAt(h, up, 0.9), moveAt(h, up, 0.1)] as const;
  return Array.from({ length: n }, (_, i) => {
    const t = Math.sqrt((i + 1) / n), one = at(half * green * t), two = at(-half * (2 - green) * t);
    return { x: nowX + slot * (i + 0.6), width, top: at(far[0] * t), low: at(far[1] * t), one, tall: Math.max(width * 0.6, two - one) };
  });
}

/** Round price levels for the axis. */
export function ticks([lo, hi]: readonly [number, number], count = 4) {
  const raw = (hi - lo) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}
