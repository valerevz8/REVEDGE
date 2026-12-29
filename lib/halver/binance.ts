// api.binance.com blocks US-hosted servers (HTTP 451), which is where Netlify runs this site.
// data-api.binance.vision is Binance's public market-data-only host and serves the same klines.
const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

export async function binanceKlines(params: Record<string, string | number>): Promise<any[]> {
  const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]));
  let lastError: unknown;
  for (const host of HOSTS) {
    try {
      const response = await fetch(`${host}/api/v3/klines?${query}`, {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error(`${host} ${response.status}`);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error(`${host} unexpected payload`);
      return rows;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Binance klines unavailable");
}
