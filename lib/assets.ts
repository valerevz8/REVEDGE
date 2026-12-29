/**
 * Everything HALVER can measure risk for. The kind decides where candles come from and what a "day" is:
 *   coin     traded on Binance around the clock, 4h candles with volume and aggressive buyers
 *   basket   TOTAL2 and TOTAL3, which nobody publishes as free history; rebuilt from the largest coins
 *   session  markets that close, daily candles from Yahoo Finance; the horizons count trading days
 */
export const ASSETS = {
  BTC: { kind: "coin", name: "Bitcoin" },
  ETH: { kind: "coin", name: "Ethereum" },
  SOL: { kind: "coin", name: "Solana" },
  BNB: { kind: "coin", name: "BNB" },
  TOTAL2: { kind: "basket", name: "TOTAL2" },
  TOTAL3: { kind: "basket", name: "TOTAL3" },
  GOLD: { kind: "session", name: "XAU/USD" },
  SPX: { kind: "session", name: "S&P 500" },
  USDIDR: { kind: "session", name: "USD/IDR" },
} as const;
export type Asset = keyof typeof ASSETS;
export type Coin = "BTC" | "ETH" | "SOL" | "BNB";
export type Kind = (typeof ASSETS)[Asset]["kind"];
export const ASSET_KEYS = Object.keys(ASSETS) as Asset[];
export const COINS: Coin[] = ["BTC", "ETH", "SOL", "BNB"];
export const isAsset = (value: unknown): value is Asset => typeof value === "string" && value in ASSETS;
export const isCoin = (asset: Asset): asset is Coin => ASSETS[asset].kind === "coin";

/** One price in the unit people quote it in: rupiah, index points, or dollars. */
export function price(value: number, asset: Asset, id: boolean) {
  const n = (v: number, digits: number, min = digits) => v.toLocaleString(id ? "id-ID" : "en-US", { minimumFractionDigits: min, maximumFractionDigits: digits });
  if (asset === "USDIDR") return `Rp${n(value, 0)}`;
  if (asset === "SPX") return n(value, 0);
  if (asset === "TOTAL2" || asset === "TOTAL3") return value >= 1e12 ? `$${n(value / 1e12, 3)}T` : `$${n(value / 1e9, 1)}B`;
  return `$${n(value, value >= 1000 && asset !== "GOLD" ? 0 : 2)}`;
}
