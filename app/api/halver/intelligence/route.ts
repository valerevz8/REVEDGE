import { NextResponse } from "next/server";
import { binanceKlines } from "../../../../lib/halver/binance";
import { getMarket } from "../../../../lib/market/market";
import { cdn } from "../../../../lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Candle = [number, string, string, string, string, string, number, string, number, string, string, string];
type Market = {
  coins: Array<{ symbol: string; price: number; change: number }>;
  total3Change: number | null;
  goldChange?: number | null;
  crossAsset?: {
    dxy?: { value: number | null; changePct: number };
    yields10y?: { value: number | null; changePct: number };
    nasdaq?: { value: number | null; changePct: number };
  };
};

// Unavailable readings stay null so the page can say so instead of printing +0.00%.
const observed = (reading?: { value: number | null; changePct: number }) => reading && reading.value !== null ? reading.changePct : null;

function clamp(n: number, min = 0, max = 100) { return Math.max(min, Math.min(max, n)); }
function scoreSigned(n: number, scale: number) { return clamp(50 + (n / scale) * 50, 0, 100); }
function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
async function candles(symbol: string, interval = "15m", limit = 96): Promise<Candle[]> {
  return binanceKlines({ symbol, interval, limit }) as Promise<Candle[]>;
}
function levels(c: Candle[]) {
  const past = c.slice(0, -1);
  return { high: Math.max(...past.map((x) => Number(x[2]))), low: Math.min(...past.map((x) => Number(x[3]))) };
}
function structure(c: Candle[]) {
  const closes = c.map((x) => Number(x[4]));
  const fast = median(closes.slice(-8));
  const slow = median(closes.slice(-32));
  const trend = slow ? ((fast - slow) / slow) * 100 : 0;
  const recentHigh = Math.max(...c.slice(-16).map((x) => Number(x[2])));
  const recentLow = Math.min(...c.slice(-16).map((x) => Number(x[3])));
  const last = closes.at(-1) ?? 0;
  const position = recentHigh === recentLow ? 50 : ((last - recentLow) / (recentHigh - recentLow)) * 100;
  return { trend, position, recentHigh, recentLow };
}
function flowScore(c: Candle[]) {
  const recent = c.slice(-8).reduce((sum, x) => sum + (2 * Number(x[9]) - Number(x[5])), 0);
  const baseline = c.slice(-32, -8).reduce((sum, x) => sum + (2 * Number(x[9]) - Number(x[5])), 0);
  if (!Number.isFinite(recent) || !Number.isFinite(baseline)) return 50;
  const scale = Math.max(1, Math.abs(baseline) / 3);
  return scoreSigned(recent / scale, 1);
}
function crossAssetScore(m: Market) {
  const btc = m.coins.find((x) => x.symbol === "BTC")?.change ?? 0;
  const eth = m.coins.find((x) => x.symbol === "ETH")?.change ?? 0;
  const sol = m.coins.find((x) => x.symbol === "SOL")?.change ?? 0;
  const total3 = m.total3Change ?? 0;
  const dxy = m.crossAsset?.dxy?.changePct ?? 0;
  const yields = m.crossAsset?.yields10y?.changePct ?? 0;
  const nasdaq = m.crossAsset?.nasdaq?.changePct ?? 0;
  const macro = (nasdaq - dxy - yields) / 3;
  const crypto = (eth + sol + total3) / 3;
  return { score: scoreSigned((macro + crypto + btc) / 3, 3), btc, eth, sol, total3, dxy, yields, nasdaq };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const eventMs = Number(url.searchParams.get("eventMs") ?? 0);
    const [market, btc] = await Promise.all([getMarket(), candles("BTCUSDT")]);
    const lq = levels(btc), st = structure(btc), flow = flowScore(btc), cross = crossAssetScore(market);
    const btc24 = cross.btc, breadth = cross.total3;

    // A snapshot, 50 is neutral. These used to add up to a score that called BTC "tradeable" at 75 and above. Tested over
    // 122 days (to 31 December 2026) such hours were followed by a rise 37% of the time against 46% otherwise, so it is gone.
    const components = [
      { name: "Market Structure", score: scoreSigned(st.trend, 1.2) },
      { name: "Volume / Flow", score: flow },
      { name: "Cross Asset Confirmation", score: cross.score },
      { name: "Market Breadth", score: scoreSigned(breadth, 2.5) },
    ];
    const checklist = [
      { label: "Macro catalyst defined", ok: eventMs > 0 },
      { label: "Structure aligned", ok: Math.abs(st.trend) >= 0.12 },
      { label: "Volume / flow expansion", ok: flow >= 58 },
      { label: "BTC + ETH/SOL aligned", ok: Math.sign(btc24) === Math.sign(cross.eth) && Math.sign(btc24) === Math.sign(cross.sol) },
      { label: "TOTAL3 breadth confirms", ok: Math.sign(btc24) === Math.sign(breadth) && Math.abs(breadth) >= 0.25 },
      { label: "Macro + price aligned", ok: Math.sign(btc24) === Math.sign(cross.nasdaq - cross.dxy - cross.yields) },
      { label: "Breakout acceptance", ok: st.position > 68 || st.position < 32 },
    ];
    const transmission = `${cross.dxy >= 0 ? "DXY firm" : "DXY soft"} · ${cross.yields >= 0 ? "yields firm" : "yields ease"} · ${cross.nasdaq >= 0 ? "Nasdaq supportive" : "Nasdaq weak"} · ETH ${cross.eth >= 0 ? "up" : "down"} · SOL ${cross.sol >= 0 ? "up" : "down"}`;

    return NextResponse.json({
      ok: true,
      observedAt: new Date().toISOString(),
      components,
      liquidity: { buySideLevel: lq.high, sellSideLevel: lq.low },
      market: { btc: btc24, eth: cross.eth, sol: cross.sol, total3: market.total3Change, dxy: observed(market.crossAsset?.dxy), yields10y: observed(market.crossAsset?.yields10y), nasdaq: observed(market.crossAsset?.nasdaq), gold: market.goldChange ?? null },
      checklist,
      transmissionRead: transmission,
    }, { headers: cdn(15, "eventMs") });
  } catch (error) {
    console.error("HALVER suite error", error);
    return NextResponse.json({ ok: false, error: "HALVER intelligence temporarily unavailable" }, { status: 503 });
  }
}
