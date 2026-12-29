import { binanceKlines, usdtTickers } from "../halver/binance";
import { getSpotGold } from "./gold";
import { memo, readBlob, writeBlob } from "../store";

const COINS = [{ symbol: "BTC", name: "Bitcoin" }, { symbol: "ETH", name: "Ethereum" }, { symbol: "SOL", name: "Solana" }, { symbol: "BNB", name: "BNB" }];
const TOTALS_FRESH = 5 * 60 * 1000;
const TOTALS_USABLE = 60 * 60 * 1000;
const NO_TOTALS = { total2: 0, total2Change: null, total3: 0, total3Change: null, totalsAt: null };

type Totals = { total2: number; total2Change: number | null; total3: number; total3Change: number | null; at: number;
  /** Market value per CoinGecko id, and of everything pegged to a dollar. Used to rebuild TOTAL2 and TOTAL3 candles. */
  caps?: Record<string, number>; stable: number };

async function coingecko(path: string) {
  const response = await fetch(`https://api.coingecko.com/api/v3/${path}`, { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`CoinGecko ${response.status}`);
  return response.json();
}

// 24h change of the market excluding given coins, from the caps and price moves of the top 250.
// CoinGecko's own "global" 24h change also moves when coins are listed, delisted or re-counted, and
// has shown TOTAL3 at -6% on a day when BTC, ETH and every tracked sector were up.
function changeExcluding(rows: any[], excluded: string[]): number | null {
  let now = 0, before = 0;
  for (const row of rows) {
    const cap = Number(row?.market_cap), move = Number(row?.price_change_percentage_24h);
    if (excluded.includes(row?.id) || row?.price_change_percentage_24h == null || !(cap > 0) || !(move > -100)) continue;
    now += cap;
    before += cap / (1 + move / 100);
  }
  return before > 0 ? (now / before - 1) * 100 : null;
}

/** CoinGecko refuses anonymous callers quickly, so it is asked at most every five minutes and its last answer is kept. */
export const getTotals = () => memo("market-totals", 60_000, async (): Promise<Totals | null> => {
  const saved = await readBlob<Totals>("market-totals-v3");
  if (saved && Date.now() - saved.at < TOTALS_FRESH) return saved;
  try {
    const [global, top] = await Promise.all([coingecko("global"), coingecko("coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=24h")]);
    const total = Number(global?.data?.total_market_cap?.usd);
    const cap = (id: string) => Number(top.find((row: any) => row.id === id)?.market_cap);
    if (!(total > 0) || !(cap("bitcoin") > 0) || !(cap("ethereum") > 0) || top.length < 100) throw new Error("CoinGecko totals incomplete");
    const fresh: Totals = {
      total2: Math.max(0, total - cap("bitcoin")), total2Change: changeExcluding(top, ["bitcoin"]),
      total3: Math.max(0, total - cap("bitcoin") - cap("ethereum")), total3Change: changeExcluding(top, ["bitcoin", "ethereum"]),
      at: Date.now(),
      caps: Object.fromEntries(top.slice(0, 120).map((row: any) => [String(row.id), Number(row.market_cap) || 0])),
      stable: top.filter((row: any) => Math.abs(Number(row.current_price) - 1) < 0.02 && Math.abs(Number(row.price_change_percentage_24h)) < 0.6).reduce((sum: number, row: any) => sum + (Number(row.market_cap) || 0), 0),
    };
    await writeBlob("market-totals-v3", fresh);
    return fresh;
  } catch {
    return saved && Date.now() - saved.at < TOTALS_USABLE ? saved : null;
  }
});

async function yahoo(symbol: string): Promise<{ value: number | null; changePct: number }> {
  try {
    const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`, { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) return { value: null, changePct: 0 };
    const result = (await response.json())?.chart?.result?.[0], quote = result?.indicators?.quote?.[0], valid = (list: unknown[] = []) => list.map(Number).filter((value) => Number.isFinite(value) && value > 0);
    const closes = valid(quote?.close);
    if (closes.length < 2) return { value: null, changePct: 0 };
    const value = closes[closes.length - 1];
    // Currencies run on without a break, so yesterday ended where today opened; their daily "close" holds the opening price instead.
    const previous = (result.meta?.instrumentType === "CURRENCY" ? valid(quote?.open).at(-1) : undefined) ?? closes[closes.length - 2];
    return { value, changePct: (value / previous - 1) * 100 };
  } catch {
    return { value: null, changePct: 0 };
  }
}

const getMacro = () => memo("market-macro", 60_000, async () => {
  const [spot, dxy, yields10y, nasdaq, contract, spx, usdidr, eurusd, gbpusd, usdjpy] = await Promise.all([getSpotGold(), yahoo("DX-Y.NYB"), yahoo("^TNX"), yahoo("^IXIC"), yahoo("GC=F"), yahoo("^GSPC"), yahoo("IDR=X"), yahoo("EURUSD=X"), yahoo("GBPUSD=X"), yahoo("JPY=X")]);
  // The day's change is the contract's, the price is spot.
  const gold = { value: spot.price ?? (contract.value === null ? null : contract.value * spot.ratio), changePct: contract.changePct };
  return { dxy, yields10y, nasdaq, quotes: { GOLD: gold, EURUSD: eurusd, GBPUSD: gbpusd, USDJPY: usdjpy, SPX: spx, NASDAQ: nasdaq, DXY: dxy, USDIDR: usdidr } };
});

const getSparklines = () => memo("market-sparklines", 5 * 60_000, () => Promise.all(COINS.map(({ symbol }) =>
  binanceKlines({ symbol: `${symbol}USDT`, interval: "1h", limit: 24 }).then((rows) => rows.map((row) => Number(row[4]))).catch(() => [] as number[]))));

export const getMarket = () => memo("market", 5_000, async () => {
  const [tickers, sparklines, totals, macro] = await Promise.all([usdtTickers(), getSparklines(), getTotals(), getMacro()]);
  const coins = COINS.map(({ symbol, name }, i) => {
    const ticker = tickers.get(symbol);
    if (!ticker) throw new Error(`${symbol} price unavailable`);
    return { symbol, name, price: ticker.price, change: ticker.change, sparkline: [...sparklines[i].slice(0, -1), ticker.price], at: ticker.at };
  });
  const { quotes, ...crossAsset } = macro, gold = quotes.GOLD;
  return {
    coins: coins.map(({ at, ...coin }) => coin),
    ...(totals ? { total2: totals.total2, total2Change: totals.total2Change, total3: totals.total3, total3Change: totals.total3Change, totalsAt: new Date(totals.at).toISOString() } : NO_TOTALS),
    goldChange: gold.value === null ? null : gold.changePct,
    crossAsset,
    quotes,
    source: "Binance + CoinGecko + Yahoo Finance + Swissquote",
    // When the prices were actually observed, not when this response was built.
    dataAt: new Date(Math.min(...coins.map((coin) => coin.at))).toISOString(),
    updatedAt: new Date().toISOString(),
  };
});
export type Market = Awaited<ReturnType<typeof getMarket>>;
