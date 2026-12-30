import { bullOf, inLens, sideOfBull, type Bias, type Lens, type Part, type Sign } from "../../lib/bias";
import { num, signed } from "./copy";

/** "Bearish 64%": the side most signs are on, and how much of them. */
export const biasName = (bull: number, id: boolean) => { const side = sideOfBull(bull); return side === "even" ? (id ? "Netral" : "Neutral") : `${side === "bull" ? "Bullish" : "Bearish"} ${num(Math.max(bull, 1 - bull) * 100, id, 0)}%`; };
export const biasTone = (bull: number) => ({ bull: "up", bear: "down", even: "flat" })[sideOfBull(bull)];
export function biasWhy(b: Bias, lens: Lens, id: boolean) {
  const signs = inLens(b.signs, lens), n = (v: number) => signs.filter((s) => s.vote === v).length, flat = n(0), before = b.past[lens].at(-2)?.[1], now = bullOf(signs);
  const last = before === undefined ? "" : biasName(before, id) === biasName(now, id) ? (id ? " Sama seperti kemarin." : " Same as the day before.") : id ? ` Kemarin ${biasName(before, id)}.` : ` The day before: ${biasName(before, id)}.`;
  const lead = sideOfBull(now) === "even" ? `${num(now * 100, id, 0)}% bullish. ` : "";
  return `${lead}${id ? `${n(1)} tanda bullish, ${n(-1)} bearish` : `${n(1)} signs bullish, ${n(-1)} bearish`}${flat ? `, ${flat} ${id ? "netral" : "neutral"}` : ""}.${last}`;
}
export const partName = (part: Part, id: boolean) => ({ short: id ? "Jangka pendek" : "Short term", middle: id ? "Jangka menengah" : "Medium term", long: id ? "Jangka panjang" : "Long term", macro: id ? "Makro" : "Macro" })[part];

export function signRow({ key, value: v }: Sign, session: boolean, id: boolean): [name: string, value: string] {
  const t = (a: string, b: string) => (id ? a : b), move = signed(v, id, Math.abs(v) < 1 ? 2 : 1), side = `${num(Math.abs(v), id, Math.abs(v) < 1 ? 2 : 1)}% ${v >= 0 ? t("di atas", "above") : t("di bawah", "below")}`;
  switch (key) {
    case "day": return [session ? t("Sesi terakhir", "Last session") : t("24 jam terakhir", "Last 24 hours"), move];
    case "week": return [session ? t("5 sesi terakhir", "Last 5 sessions") : t("7 hari terakhir", "Last 7 days"), move];
    case "avg20": return [t("Rata-rata 20 hari", "20-day average"), side];
    case "flow": return [t("Pembeli agresif", "Aggressive buyers"), `${num(v, id)}%`];
    case "month": return [t("Sebulan terakhir", "Last month"), move];
    case "avg50": return [t("Rata-rata 50 hari", "50-day average"), side];
    case "swings": return [t("Puncak dan dasar", "Highs and lows"), v > 0 ? t("Makin tinggi", "Rising") : v < 0 ? t("Makin rendah", "Falling") : t("Campur", "Mixed")];
    case "avg200": return [t("Rata-rata 200 hari", "200-day average"), side];
    case "cross": return [t("Rata-rata 50 lawan 200", "50 against 200-day"), side];
    case "quarter": return [t("3 bulan terakhir", "Last 3 months"), move];
    case "year": return [t("Posisi di rentang setahun", "Place in the year's range"), `${num(v, id, 0)}%`];
    case "dollar": return [t("Dolar AS, 5 sesi", "US dollar, 5 sessions"), move];
    case "yields": return [t("Yield AS 10 tahun", "US 10-year yield"), move];
    case "nasdaq": return [t("Nasdaq, 5 sesi", "Nasdaq, 5 sessions"), move];
    case "vix": return [t("VIX, rasa takut", "VIX, fear gauge"), move];
  }
}
