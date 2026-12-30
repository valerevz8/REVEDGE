import type { Asset } from "../assets";

/** Markets that react to news about one currency. News from the US reaches all of them. */
export const TOUCHES: Record<string, Asset[]> = { EUR: ["EURUSD", "DXY"], GBP: ["GBPUSD", "DXY"], JPY: ["USDJPY", "NASDAQ"], IDR: ["USDIDR"] };
