import { NextResponse } from "next/server";

const ids = "bitcoin,ethereum,solana";
const symbols = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "solana", symbol: "SOL", name: "Solana" },
];

function pctChange(now: number, previous: number) {
  if (!previous) return 0;
  return ((now - previous) / previous) * 100;
}

async function yahooChange(symbol: string) {
  try {
    const response = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=2d&interval=1d`,
      { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) },
    );
    if (!response.ok) return { value: null, changePct: 0 };
    const payload = await response.json();
    const result = payload?.chart?.result?.[0];
    const closes = Array.isArray(result?.indicators?.quote?.[0]?.close)
      ? result.indicators.quote[0].close.filter((value: any) => Number.isFinite(Number(value)))
      : [];
    if (!closes.length) return { value: null, changePct: 0 };
    const value = Number(closes[closes.length - 1]);
    const previous = closes.length >= 2 ? Number(closes[closes.length - 2]) : value;
    return { value, changePct: pctChange(value, previous) };
  } catch {
    return { value: null, changePct: 0 };
  }
}

// 24h change of the market excluding given coins, from the caps and price moves of the top 250.
// CoinGecko's own "global" 24h change also moves when coins are listed, delisted or re-counted, and
// has shown TOTAL3 at -6% on a day when BTC, ETH and every tracked sector were up.
async function topCoins(): Promise<any[] | null> {
  try {
    const response = await fetch("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=24h", { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const rows = await response.json();
    return Array.isArray(rows) && rows.length >= 100 ? rows : null;
  } catch {
    return null;
  }
}

function changeExcluding(rows: any[] | null, excluded: string[]): number | null {
  if (!rows) return null;
  let now = 0;
  let before = 0;
  for (const row of rows) {
    const cap = Number(row?.market_cap);
    const move = Number(row?.price_change_percentage_24h);
    if (excluded.includes(row?.id) || row?.price_change_percentage_24h == null || !(cap > 0) || !(move > -100)) continue;
    now += cap;
    before += cap / (1 + move / 100);
  }
  return before > 0 ? pctChange(now, before) : null;
}

export async function GET() {
  try {
    const [marketResponse, globalResponse, dxy, yields10y, nasdaq, gold, top] = await Promise.all([
      fetch(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=3&page=1&sparkline=true&price_change_percentage=24h`,
        { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) },
      ),
      fetch("https://api.coingecko.com/api/v3/global", {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      }),
      yahooChange("DX-Y.NYB"),
      yahooChange("^TNX"),
      yahooChange("^IXIC"),
      yahooChange("GC=F"),
      topCoins(),
    ]);

    if (!marketResponse.ok || !globalResponse.ok) throw new Error("Market data request failed");

    const [data, global] = await Promise.all([marketResponse.json(), globalResponse.json()]);
    const globalData = global.data;
    const btc = data.find((item: any) => item.id === "bitcoin");
    const eth = data.find((item: any) => item.id === "ethereum");
    const totalMarketCap = Number(globalData?.total_market_cap?.usd ?? 0);
    const btcCap = Number(btc?.market_cap ?? 0);
    const ethCap = Number(eth?.market_cap ?? 0);

    const total2 = Math.max(0, totalMarketCap - btcCap);
    const total3 = Math.max(0, totalMarketCap - btcCap - ethCap);

    const coins = symbols.map(({ id, symbol, name }) => {
      const coin = data.find((item: any) => item.id === id);
      return {
        symbol,
        name,
        price: Number(coin?.current_price ?? 0),
        change: Number(coin?.price_change_percentage_24h ?? 0),
        icon: String(coin?.image ?? ""),
        sparkline: Array.isArray(coin?.sparkline_in_7d?.price)
          ? coin.sparkline_in_7d.price.slice(-24)
          : [],
      };
    });

    const observed = symbols
      .map(({ id }) => Date.parse(data.find((item: any) => item.id === id)?.last_updated ?? ""))
      .filter((value) => Number.isFinite(value));

    if (coins.some((coin) => !Number.isFinite(coin.price) || coin.price <= 0) || !totalMarketCap) {
      throw new Error("Incomplete market response");
    }

    return NextResponse.json(
      {
        coins,
        total2,
        total2Change: changeExcluding(top, ["bitcoin"]),
        total3,
        total3Change: changeExcluding(top, ["bitcoin", "ethereum"]),
        goldChange: gold.value === null ? null : gold.changePct,
        crossAsset: {
          dxy: { value: dxy.value, changePct: dxy.changePct },
          yields10y: { value: yields10y.value, changePct: yields10y.changePct },
          nasdaq: { value: nasdaq.value, changePct: nasdaq.changePct },
        },
        source: "CoinGecko + Yahoo Finance",
        // When the prices were actually observed, not when this response was built.
        dataAt: observed.length ? new Date(Math.min(...observed)).toISOString() : null,
        updatedAt: new Date().toISOString(),
      },
      // Short shared cache only. The previous Next data cache handed the first visitor after a quiet
      // period whatever was stored last, which could be hours or months old, under a LIVE label.
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } },
    );
  } catch {
    return NextResponse.json({ error: "Live market data temporarily unavailable" }, { status: 503 });
  }
}
