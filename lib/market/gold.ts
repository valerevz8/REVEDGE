import { memo, readBlob, writeBlob } from "../store";

/**
 * XAU/USD spot. Swissquote publishes its live bid and ask; candles come from the COMEX contract, which moves with
 * spot but sits a little higher or lower. `ratio` is spot divided by that contract, smoothed because Yahoo runs
 * about ten minutes late. Without a spot price the last known ratio stands in.
 */
const KEY = "xau-ratio-v1";
export type Spot = { price: number | null; ratio: number };
async function quote(): Promise<number> {
  const response = await fetch("https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD", { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Swissquote ${response.status}`);
  const mids = ((await response.json()) as any[]).flatMap((server) => (server?.spreadProfilePrices ?? []).map((p: any) => (Number(p?.bid) + Number(p?.ask)) / 2)).filter((v: number) => Number.isFinite(v) && v > 0).sort((a: number, b: number) => a - b);
  if (!mids.length) throw new Error("Swissquote sent no gold price");
  return mids[mids.length >> 1];
}
const contract = async () => {
  const response = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?range=1d&interval=1h", { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Yahoo GC=F ${response.status}`);
  return Number((await response.json())?.chart?.result?.[0]?.meta?.regularMarketPrice);
};
const getRatio = () => memo("xau-ratio", 10 * 60_000, async (): Promise<number> => {
  const saved = await readBlob<{ ratio: number }>(KEY);
  try {
    const [spot, future] = await Promise.all([quote(), contract()]), now = spot / future;
    // The two never part by more than a few percent; anything else is a broken answer.
    if (!(now > 0.96 && now < 1.04)) throw new Error(`gold ratio ${now}`);
    const ratio = saved ? saved.ratio * 0.7 + now * 0.3 : now;
    await writeBlob(KEY, { ratio });
    return ratio;
  } catch (error) {
    console.error("HALVER gold ratio", error instanceof Error ? error.message : error);
    return saved?.ratio ?? 1;
  }
});
export const getSpotGold = () => memo("xau-spot", 5_000, async (): Promise<Spot> => {
  const [price, ratio] = await Promise.all([quote().catch(() => null), getRatio()]);
  return { price, ratio };
});
