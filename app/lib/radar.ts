import type { Radar, RadarLevel, RadarWhy } from "../../lib/radar";
import { clock, day, num } from "./copy";

const NAMES: Record<RadarLevel, [string, string]> = { calm: ["Rendah", "Low"], raised: ["Waspada", "Elevated"], high: ["Siaga", "High alert"] };
export const radarName = (level: RadarLevel, id: boolean) => NAMES[level][id ? 0 : 1];
export const RADAR_TONE: Record<RadarLevel, string> = { calm: "muted", raised: "flat", high: "down" };
export const share = (v: number, id: boolean) => `${num(v * 100, id, 0)}%`;
export const sizeOf = (v: number, id: boolean) => `${num(v * 100, id, v < 0.02 ? 1 : v < 0.1 ? 1 : 0)}%`;
const within = (r: Radar, id: boolean) => (r.session ? (id ? "1 hari bursa ke depan" : "the next trading day") : id ? "24 jam ke depan" : "the next 24 hours");

/** The line under the verdict: how likely, against how often it usually happens. */
export function radarWhy(r: Radar, id: boolean) {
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
