import { usdtTickers } from "../halver/binance";

// Binance tickers. A coin that is not listed there (any more) is skipped, never shown as 0%.
const SECTORS = [
  { name: "Memecoins", coins: ["DOGE", "SHIB", "PEPE", "BONK", "WIF", "FLOKI"] },
  { name: "AI / Compute", coins: ["FET", "TAO", "RENDER", "NEAR", "AKT", "AR"] },
  { name: "DeFi", coins: ["AAVE", "UNI", "SKY", "LDO", "CRV", "JUP"] },
  { name: "Layer 1", coins: ["SOL", "AVAX", "SUI", "APT", "NEAR", "INJ"] },
  { name: "Layer 2", coins: ["ARB", "OP", "STRK", "ZK", "MANTA", "IMX"] },
];
const MIN_COINS = 3;

export async function getSectors() {
  const tickers = await usdtTickers();
  const ranked = SECTORS.flatMap(({ name, coins }) => {
    const rows = coins.flatMap((symbol) => { const ticker = tickers.get(symbol); return ticker ? [{ symbol, change: ticker.change }] : []; });
    if (rows.length < MIN_COINS) return [];
    return [{
      name,
      change: Number((rows.reduce((sum, row) => sum + row.change, 0) / rows.length).toFixed(2)),
      breadth: Math.round((rows.filter((row) => row.change > 0).length / rows.length) * 100),
      leaders: [...rows].sort((a, b) => b.change - a.change).slice(0, 3),
    }];
  }).sort((a, b) => b.change - a.change);
  if (!ranked.length) throw new Error("sector data unavailable");
  return { sectors: ranked.slice(0, 3), updatedAt: new Date().toISOString(), source: "Binance" };
}
