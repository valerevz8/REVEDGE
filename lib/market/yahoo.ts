/** Yahoo Finance candles. `running` is the local date of the session still being traded, if there is one. */
export async function yahooChart(symbol: string, range: string, interval: "1d" | "1h" | "5m") {
  const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, { cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Yahoo ${symbol} ${response.status}`);
  const result = (await response.json())?.chart?.result?.[0], quote = result?.indicators?.quote?.[0];
  if (!result?.timestamp || !quote) throw new Error(`Yahoo ${symbol} has no candles`);
  const offset = Number(result.meta?.gmtoffset ?? 0) * 1000, regular = result.meta?.currentTradingPeriod?.regular;
  const raw = (result.timestamp as number[]).flatMap((t, i) => {
    const c = Number(quote.close?.[i]), h = Number(quote.high?.[i]), l = Number(quote.low?.[i]);
    return c > 0 && h > 0 && l > 0 ? [{ t: t * 1000, o: Number(quote.open?.[i]), h: Math.max(h, c), l: Math.min(l, c), c, v: Number(quote.volume?.[i]) || 0 }] : [];
  });
  // Yahoo's daily "close" of a currency is really that day's opening price. The day ended where the next one opened.
  const shifted = interval === "1d" && result.meta?.instrumentType === "CURRENCY", latest = Number(result.meta?.regularMarketPrice);
  const bars = raw.map(({ o, ...b }, i) => {
    if (!shifted) return b;
    const next = i + 1 < raw.length ? raw[i + 1].o : latest, c = next > 0 ? next : b.c;
    return { ...b, c, h: Math.max(o || c, b.h, c), l: Math.min(o || c, b.l, c) };
  });
  const now = Date.now(), open = regular && now >= regular.start * 1000 && now < regular.end * 1000;
  return { bars, offset, running: open ? new Date(now + offset).toISOString().slice(0, 10) : null };
}
