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
  EURUSD: { kind: "session", name: "EUR/USD" },
  GBPUSD: { kind: "session", name: "GBP/USD" },
  USDJPY: { kind: "session", name: "USD/JPY" },
  SPX: { kind: "session", name: "S&P 500" },
  NASDAQ: { kind: "session", name: "Nasdaq" },
  DXY: { kind: "session", name: "DXY" },
  USDIDR: { kind: "session", name: "USD/IDR" },
} as const;
export type Asset = keyof typeof ASSETS;
export type Coin = "BTC" | "ETH" | "SOL" | "BNB";
export type Kind = (typeof ASSETS)[Asset]["kind"];
export const ASSET_KEYS = Object.keys(ASSETS) as Asset[];
export const COINS: Coin[] = ["BTC", "ETH", "SOL", "BNB"];
export const isAsset = (value: unknown): value is Asset => typeof value === "string" && value in ASSETS;
export const isCoin = (asset: Asset): asset is Coin => ASSETS[asset].kind === "coin";

/** The price row shows one group at a time. */
export const GROUPS = {
  crypto: ["BTC", "ETH", "SOL", "BNB", "TOTAL2", "TOTAL3"],
  forex: ["GOLD", "EURUSD", "GBPUSD", "USDJPY", "USDIDR"],
  index: ["SPX", "NASDAQ", "DXY"],
} as const satisfies Record<string, Asset[]>;
export type Group = keyof typeof GROUPS;
export const groupOf = (asset: Asset) => (Object.keys(GROUPS) as Group[]).find((key) => (GROUPS[key] as readonly Asset[]).includes(asset))!;

/** Currency pairs people trade through a broker: priced in pips, sized in lots, and closed on the balance of the whole account. */
export type Pair = "EURUSD" | "GBPUSD" | "USDJPY";
export const PAIRS: Pair[] = ["EURUSD", "GBPUSD", "USDJPY"];
export const isPair = (asset: Asset): asset is Pair => (PAIRS as Asset[]).includes(asset);
const pipOf = (pair: Pair) => (pair === "USDJPY" ? 0.01 : 0.0001);
export const pipsIn = (pair: Pair, distance: number) => distance / pipOf(pair);
/** Units in one standard lot, where the market has one. */
export const LOT: Partial<Record<Asset, number>> = { EURUSD: 100_000, GBPUSD: 100_000, USDJPY: 100_000, GOLD: 100 };
/** Stock indices trade for six and a half hours a day; everything else here runs day and night. */
export const isStock = (asset: Asset) => asset === "SPX" || asset === "NASDAQ";
/** Digits after the point when a price is typed or shown. */
export const digitsOf = (asset: Asset, value: number) => (asset === "EURUSD" || asset === "GBPUSD" ? 4 : asset === "USDIDR" || isStock(asset) || (value >= 1000 && asset !== "GOLD") ? 0 : 2);

/** One price in the unit people quote it in: rupiah, yen, index points, or dollars. */
export function price(value: number, asset: Asset, id: boolean) {
  const n = (v: number, digits: number, min = digits) => v.toLocaleString(id ? "id-ID" : "en-US", { minimumFractionDigits: min, maximumFractionDigits: digits });
  if (asset === "USDIDR") return `Rp${n(value, 0)}`;
  if (isPair(asset) || groupOf(asset) === "index") return n(value, digitsOf(asset, value));
  if (asset === "TOTAL2" || asset === "TOTAL3") return value >= 1e12 ? `$${n(value / 1e12, 3)}T` : `$${n(value / 1e9, 1)}B`;
  return `$${n(value, digitsOf(asset, value))}`;
}
