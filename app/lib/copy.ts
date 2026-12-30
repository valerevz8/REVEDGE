import type { Reason } from "../../lib/forecast/forecast";
import { ASSETS, type Asset } from "../../lib/assets";
import type { HorizonKey } from "../../lib/risk/math";
import { toIndonesian } from "./indonesian";
import { NEWS_WORDS } from "./indonesian-news";

export const num = (value: number, id: boolean, digits = 1) => value.toLocaleString(id ? "id-ID" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const money = (value: number, id: boolean) => `$${value.toLocaleString(id ? "id-ID" : "en-US", { maximumFractionDigits: value >= 1000 ? 0 : 2 })}`;
export const signed = (value: number, id: boolean, digits = 1) => `${Math.abs(value) < 0.5 / 10 ** digits ? "" : value > 0 ? "+" : "−"}${num(Math.abs(value), id, digits)}%`;
export const big = (value: number, id: boolean) => value >= 1e12 ? `$${num(value / 1e12, id, 2)}T` : `$${num(value / 1e9, id, 0)}B`;
/** What readers call each asset. */
export const nameOf = (asset: Asset, id: boolean) => (ASSETS[asset].kind === "session" ? ASSETS[asset].name : asset);
/** A holding time in words. Markets that close are counted in trading days. */
export function spanOf(asset: Asset, key: HorizonKey, id: boolean, short = false) {
  // Buttons use the names every charting app uses, in both languages.
  if (short) return { h4: "4H", h24: "1D", h72: "3D", d7: "1W" }[key];
  if (key === "h4") return id ? "4 jam" : "4 hours";
  if (ASSETS[asset].kind !== "session") return id ? { h4: "4 jam", h24: "24 jam", h72: "3 hari", d7: "7 hari" }[key] : { h4: "4 hours", h24: "24 hours", h72: "3 days", d7: "7 days" }[key];
  const n = { h4: 1, h24: 1, h72: 3, d7: 5 }[key];
  return id ? `${n} hari bursa` : `${n} trading day${n > 1 ? "s" : ""}`;
}
const JAKARTA = { timeZone: "Asia/Jakarta" } as const;
export const clock = (at: string | number) => `${new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...JAKARTA })} WIB`;
export const day = (at: string | number, id: boolean, year = false) => new Date(at).toLocaleDateString(id ? "id-ID" : "en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), ...JAKARTA });

export function reasonText({ key, value }: { key: Reason["key"] | "vix"; value: number | null }, asset: string, id: boolean): string {
  // Markets that close count in sessions, and are called by the name people know.
  const closes = asset in ASSETS && ASSETS[asset as Asset].kind === "session", v = value ?? 0, size = num(Math.abs(v), id), up = v >= 0, other = asset === "BTC" ? "ETH" : "BTC";
  switch (key) {
    case "trend": return id ? `Harga ${size}% di ${up ? "atas" : "bawah"} rata-rata 20 hari` : `Price is ${size}% ${up ? "above" : "below"} its 20-day average`;
    case "momentum1d": return id ? `${up ? "Naik" : "Turun"} ${size}% ${closes ? "di sesi terakhir" : "dalam 24 jam terakhir"}` : `${up ? "Up" : "Down"} ${size}% ${closes ? "in the last session" : "over the last 24 hours"}`;
    case "momentum7d": return id ? `${up ? "Naik" : "Turun"} ${size}% ${closes ? "dalam 5 sesi" : "dalam 7 hari terakhir"}` : `${up ? "Up" : "Down"} ${size}% over ${closes ? "5 sessions" : "the last 7 days"}`;
    case "range": return id ? `Harga di ${num(v, id, 0)}% dari rentang 30 hari` : `Price sits at ${num(v, id, 0)}% of its 30-day range`;
    case "flow": return id ? `Pembeli agresif ${num(v, id)}% dari volume 24 jam` : `Aggressive buyers are ${num(v, id)}% of 24-hour volume`;
    case "relative": return id ? `${other} ${up ? "lebih kuat" : "lebih lemah"} ${size}% dari ${asset} dalam 7 hari` : `${other} is ${size}% ${up ? "stronger" : "weaker"} than ${asset} over 7 days`;
    case "dollar": return id ? `Dolar AS (DXY) ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `US dollar (DXY) ${up ? "up" : "down"} ${size}% over 5 sessions`;
    case "nasdaq": return id ? `Nasdaq ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `Nasdaq ${up ? "up" : "down"} ${size}% over 5 sessions`;
    case "yields": return id ? `Yield obligasi AS 10 tahun ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `US 10-year yield ${up ? "up" : "down"} ${size}% over 5 sessions`;
    case "vix": return id ? `VIX, ukuran rasa takut market, ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `VIX, the market's fear gauge, ${up ? "up" : "down"} ${size}% over 5 sessions`;
  }
}

export const leanText = (lean: "BULLISH" | "BEARISH" | "NEUTRAL", id: boolean) =>
  lean === "BULLISH" ? (id ? "Condong bullish" : "Leaning bullish") : lean === "BEARISH" ? (id ? "Condong bearish" : "Leaning bearish") : id ? "Netral" : "Neutral";
export const leanTone = (lean: string) => lean === "BULLISH" ? "up" : lean === "BEARISH" ? "down" : "flat";

const KEEP = /^(BTC|ETH|SOL|ALT|TOTAL[23]|DXY|US|AS|USD|SL|CPI|PPI|PCE|NFP|FOMC|ETF|HALVER)$/;
/** Engine text in the reader's language. Labels the engines shout in capitals are set in sentence case. */
export function say(text: string | null | undefined, id: boolean): string {
  if (!text) return "—";
  let out = id ? NEWS_WORDS[text] ?? toIndonesian(text) : text;
  out = out.replace(/_/g, " ");
  if (/[A-Z]{3}/.test(out) && out === out.toUpperCase()) out = out.split(" ").map((word) => (KEEP.test(word.replace(/[^A-Z0-9]/g, "")) ? word : word.toLowerCase())).join(" ").replace(/^[a-z]/, (c) => c.toUpperCase());
  return out;
}
