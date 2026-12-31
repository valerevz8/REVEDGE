import type { Radar, RadarLevel, RadarWhy, Setups } from "../../lib/radar";
import { clock, day, num } from "./copy";

const NAMES: Record<RadarLevel, [string, string]> = { calm: ["Rendah", "Low"], raised: ["Waspada", "Elevated"], high: ["Siaga", "High alert"] };
export const radarName = (level: RadarLevel, id: boolean) => NAMES[level][id ? 0 : 1];
export const RADAR_TONE: Record<RadarLevel, string> = { calm: "muted", raised: "flat", high: "down" };
export const share = (v: number, id: boolean) => `${num(v * 100, id, 0)}%`;
export const sizeOf = (v: number, id: boolean) => `${num(v * 100, id, v < 0.02 ? 1 : v < 0.1 ? 1 : 0)}%`;
const within = (r: Radar, id: boolean) => (r.session ? (id ? "1 hari bursa ke depan" : "the next trading day") : id ? "24 jam ke depan" : "the next 24 hours");

/** The setup that is complete, if one is; the newer one when both were within a day. */
export function setupOn(s: Setups | null): { side: 1 | -1; at: number } | null {
  const up = s?.up.at ?? 0, down = s?.down.at ?? 0;
  return !up && !down ? null : up >= down ? { side: 1, at: up } : { side: -1, at: down };
}
/** What followed a complete setup in the backtest, against any day. */
export function setupPast(r: Radar, side: 1 | -1, id: boolean) {
  const t = r.setups?.test, row = t && (side > 0 ? t.up : t.down), size = sizeOf(r.size, id);
  if (!row || row.n < 40) return null;
  const same = share(row.same / row.n, id), other = share(row.other / row.n, id);
  return id ? `Di backtest ${same} lanjut ${side > 0 ? "naik" : "turun"} ${size} atau lebih dalam 24 jam, ${other} malah ${side > 0 ? "turun" : "naik"} sejauh itu.` : `In the backtest ${same} went on ${side > 0 ? "up" : "down"} ${size} or more within 24 hours, and ${other} went that far the other way.`;
}
/** The line under the verdict: how likely, against how often it usually happens. */
export function radarWhy(r: Radar, id: boolean) {
  const on = setupOn(r.setups), past = on && setupPast(r, on.side, id);
  if (on) return `${id ? `${on.side > 0 ? "Breakout" : "Breakdown"}, CVD ${on.side > 0 ? "naik" : "turun"}, dan volume naik.` : `${on.side > 0 ? "Breakout" : "Breakdown"}, CVD ${on.side > 0 ? "up" : "down"} and volume up.`}${past ? ` ${past}` : ""}`;
  if (r.started) { const up = r.started.side > 0, size = sizeOf(Math.abs(r.started.move), id); return id ? `${up ? "Naik" : "Turun"} ${size} dalam 1 jam, ${clock(r.started.at)}. Peluang gerak ${sizeOf(r.size, id)} atau lebih lagi: ${share(r.chance, id)}.` : `${up ? "Up" : "Down"} ${size} within one hour, ${clock(r.started.at)}. Chance of another ${sizeOf(r.size, id)} or more: ${share(r.chance, id)}.`; }
  return id ? `${share(r.chance, id)} peluang gerak ${sizeOf(r.size, id)} atau lebih dalam ${within(r, id)}, biasanya ${share(r.base, id)}.` : `${share(r.chance, id)} chance of a ${sizeOf(r.size, id)} move or more within ${within(r, id)}, usually ${share(r.base, id)}.`;
}
export function whyRow(w: RadarWhy, r: Radar, id: boolean): [name: string, value: string] {
  const pace = `${num(w.value, id)}x normal`;
  switch (w.key) {
    case "day": return [r.session ? (id ? "Volatilitas 2 sesi terakhir" : "Volatility, last 2 sessions") : id ? "Volatilitas 24 jam terakhir" : "Volatility, last 24 hours", pace];
    case "week": return [r.session ? (id ? "Volatilitas 5 sesi terakhir" : "Volatility, last 5 sessions") : id ? "Volatilitas 7 hari terakhir" : "Volatility, last 7 days", pace];
    case "month": return [id ? "Volatilitas 30 hari terakhir" : "Volatility, last 30 days", pace];
    case "clock": return [id ? "Jam dan hari" : "Hour and weekday", Math.abs(w.points) < 0.5 ? "normal" : w.points > 0 ? (id ? "lebih volatil" : "more volatile") : id ? "lebih tenang" : "quieter"];
    case "news": return [id ? "High impact news" : "High-impact news", `${w.name} ${day(w.value, id)}, ${clock(w.value)}`];
  }
}
