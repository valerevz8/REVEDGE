// Opens the forecast and every prediction once a day, ten minutes after the 07:00 WIB candle closes, so the public
// record has an entry even on a day without visitors. Any visit records them too, so a missed run costs nothing.
// Scheduled functions run only on the published site, not on previews.
const ASSETS = ["BTC", "ETH", "SOL", "BNB", "TOTAL2", "TOTAL3", "GOLD", "EURUSD", "GBPUSD", "USDJPY", "SPX", "NASDAQ", "DXY", "USDIDR"];

export default async () => {
  const paths = ["forecast", ...ASSETS.map((asset) => `predict?asset=${asset}`)];
  const done = await Promise.allSettled(paths.map((path) => fetch(`${process.env.URL}/api/halver/${path}`, { signal: AbortSignal.timeout(25_000) }).then((r) => r.status)));
  console.log("daily predictions", done.map((d, i) => `${paths[i]} ${d.status === "fulfilled" ? d.value : "no answer"}`).join(", "));
};

export const config = { schedule: "10 0 * * *" };
