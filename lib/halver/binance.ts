import { memo } from "../store";

// api.binance.com blocks US-hosted servers (HTTP 451), which is where Netlify runs this site.
// data-api.binance.vision is Binance's public market-data-only host and serves the same klines.
const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

async function binance(path: string): Promise<any[]> {
  let lastError: unknown;
  for (const host of HOSTS) {
    try {
      const response = await fetch(`${host}/api/v3/${path}`, { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error(`${host} ${response.status}`);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error(`${host} unexpected payload`);
      return rows;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Binance unavailable");
}

export const binanceKlines = (params: Record<string, string | number>) =>
  binance(`klines?${new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))}`);

export type Ticker = { price: number; change: number; at: number };

/** Rolling 24h price and change for every USDT pair, without delisted ones. One call covers coins and sectors. */
export const usdtTickers = () => memo("binance-tickers", 10_000, async () => {
  const rows = await binance("ticker/24hr?type=MINI");
  const map = new Map<string, Ticker>();
  for (const row of rows) {
    const symbol = String(row?.symbol ?? "");
    const price = Number(row?.lastPrice), open = Number(row?.openPrice), at = Number(row?.closeTime);
    if (!symbol.endsWith("USDT") || !(price > 0) || !(open > 0) || Date.now() - at > 60 * 60 * 1000) continue;
    map.set(symbol.slice(0, -4), { price, change: (price / open - 1) * 100, at });
  }
  return map;
});
