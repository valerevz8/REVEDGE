import { bullOf, inLens, sideOfBull, type Bias, type Lens, type Part, type Sign } from "../../lib/bias";
import { num, signed } from "./copy";

/** "Bearish 64%": the side most signs are on, and how much of them. */
export const biasName = (bull: number, id: boolean) => { const side = sideOfBull(bull); return side === "even" ? (id ? "Netral" : "Neutral") : `${side === "bull" ? "Bullish" : "Bearish"} ${num(Math.max(bull, 1 - bull) * 100, id, 0)}%`; };
export const biasTone = (bull: number) => ({ bull: "up", bear: "down", even: "flat" })[sideOfBull(bull)];
export function biasWhy(b: Bias, lens: Lens, id: boolean) {
  const signs = inLens(b.signs, lens), n = (v: number) => signs.filter((s) => s.vote === v).length, flat = n(0), before = b.past[lens].at(-2)?.[1], now = bullOf(signs);
  const last = before === undefined ? "" : biasName(before, id) === biasName(now, id) ? (id ? " Sama seperti kemarin." : " Same as the day before.") : id ? ` Kemarin ${biasName(before, id)}.` : ` The day before: ${biasName(before, id)}.`;
  const lead = sideOfBull(now) === "even" ? `${num(now * 100, id, 0)}% bullish. ` : "";
  return `${lead}${id ? `${n(1)} indikator bullish, ${n(-1)} bearish` : `${n(1)} indicators bullish, ${n(-1)} bearish`}${flat ? `, ${flat} ${id ? "netral" : "neutral"}` : ""}.${last}`;
}
export const partName = (part: Part, id: boolean) => ({ short: id ? "Jangka pendek" : "Short term", middle: id ? "Jangka menengah" : "Medium term", long: id ? "Jangka panjang" : "Long term", macro: id ? "Makro" : "Macro" })[part];

export function signRow({ key, value: v }: Sign, session: boolean, id: boolean): [name: string, value: string] {
  const t = (a: string, b: string) => (id ? a : b), move = signed(v, id, Math.abs(v) < 1 ? 2 : 1), side = `${num(Math.abs(v), id, Math.abs(v) < 1 ? 2 : 1)}% ${v >= 0 ? t("di atas", "above") : t("di bawah", "below")}`;
  switch (key) {
    case "day": return [session ? t("Sesi terakhir", "Last session") : t("24 jam terakhir", "Last 24 hours"), move];
    case "week": return [session ? t("5 sesi terakhir", "Last 5 sessions") : t("7 hari terakhir", "Last 7 days"), move];
    case "avg20": return [t("Harga vs EMA 20", "Price vs EMA 20"), side];
    case "flow": return [t("Taker buy", "Taker buys"), `${num(v, id)}%`];
    case "month": return [t("30 hari terakhir", "Last 30 days"), move];
    case "avg50": return [t("Harga vs MA 50", "Price vs MA 50"), side];
    case "swings": return [t("Struktur harga", "Price structure"), v > 0 ? t("Higher high, higher low", "Higher high, higher low") : v < 0 ? t("Lower high, lower low", "Lower high, lower low") : t("Sideways", "Sideways")];
    case "avg200": return [t("Harga vs MA 200", "Price vs MA 200"), side];
    case "cross": return [t("MA 50 vs MA 200", "MA 50 vs MA 200"), side];
    case "quarter": return [t("3 bulan terakhir", "Last 3 months"), move];
    case "year": return [t("Posisi di range 52 minggu", "Place in the 52-week range"), `${num(v, id, 0)}%`];
    case "dollar": return [t("DXY, 5 hari", "DXY, 5 days"), move];
    case "yields": return [t("US 10Y yield, 5 hari", "US 10Y yield, 5 days"), move];
    case "nasdaq": return [t("Nasdaq, 5 hari", "Nasdaq, 5 days"), move];
    case "vix": return [t("VIX, 5 hari", "VIX, 5 days"), move];
  }
}
