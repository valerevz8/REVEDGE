import { decode } from "../predict/pattern";
import { EVENTS, etToUtcMs } from "../calendar/events";
import { IMPACT, releaseType } from "../calendar/impact";
import { getForecast } from "../forecast/forecast";
import { getEvents } from "../halver/events";
import { getMarket } from "../market/market";
import { getBreakouts } from "../risk/breakout";
import { distanceFor, liquidationDistance, touchChance, type HorizonKey } from "../risk/math";
import { ASSETS, isAsset, isPair, price as priceText, type Asset } from "../assets";
import { getRisk, type AssetRisk } from "../risk/risk";

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
const usd = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: v > 1000 ? 0 : 2 })}`;
const wib = (ms: number) => new Date(ms).toLocaleString("en-GB", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB";

const WORDS: Array<[Asset, RegExp]> = [["ETH", /\b(eth|ethereum)\b/i], ["SOL", /\b(sol|solana)\b/i], ["BNB", /\bbnb\b/i], ["TOTAL2", /\btotal ?2\b/i], ["TOTAL3", /\b(total ?3|alts?|altcoins?)\b/i], ["GOLD", /\b(gold|emas|xau(usd)?)\b/i], ["SPX", /\b(spx|sp500|s&p(\s?500)?|us500)\b/i], ["NASDAQ", /\b(nasdaq|ixic|ndx|nas100)\b/i], ["DXY", /\b(dxy|dollar index|indeks dol+ar)\b/i], ["EURUSD", /\b(eur(o|usd)?|eur\/usd|fiber)\b/i], ["GBPUSD", /\b(gbp(usd)?|pound|cable)\b/i], ["USDJPY", /\b((usd\/?)?jpy|yen)\b/i], ["USDIDR", /\b(idr|rupiah|usd\/?idr)\b/i], ["BTC", /\b(btc|bitcoin)\b/i]];
/** A chart pattern is stored as a number; everything else is a figure. */
const readingOf = (key: string, value: number | null) => { if (key !== "structure") return `${key} reading ${value?.toFixed(1)}`; const { shape, broke } = decode(value ?? 1); return `chart pattern ${shape}${broke ? `, just broke ${broke > 0 ? "up" : "down"}` : ""}`; };
/** The assets a question is about, at most four, so that the data sent along stays short. */
export function assetsIn(question: string, screen: string): Asset[] {
  const named = WORDS.filter(([, word]) => word.test(question)).map(([asset]) => asset), shown = screen.split(/[ ,]/)[0];
  return [...new Set<Asset>([...named, ...(isAsset(shown) ? [shown] : []), "BTC"])].slice(0, 4);
}
/**
 * The page's own answers are already waiting in the CDN, so they are read from there first; computing them
 * again would use up most of the time Netlify gives one request. Whatever is not ready in time is left out.
 */
const FACTS_MS = 3500;
async function ready<T>(origin: string | null, path: string, direct: () => Promise<T>): Promise<T | null> {
  const near = async () => {
    if (!origin) return direct();
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(FACTS_MS) });
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    return (await response.json()) as T;
  };
  return Promise.race([near().catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), FACTS_MS))]);
}
/** This site's own address, never one taken from an unknown host header. */
export const ownOrigin = (host: string | null) => (host && (/^([a-z0-9-]+--)?halver\.netlify\.app$/.test(host) || (process.env.URL && host === new URL(process.env.URL).host)) ? `https://${host}` : null);
export const riskOf = (origin: string | null, asset: Asset) => ready<AssetRisk>(origin, `/api/halver/risk?asset=${asset}`, () => getRisk(asset));

export async function gatherFacts(assets: Asset[], origin: string | null) {
  const [forecast, risks, breakouts, market, news] = await Promise.all([
    ready(origin, "/api/halver/forecast", getForecast), Promise.all(assets.map((asset) => riskOf(origin, asset))),
    ready(origin, "/api/halver/breakout", getBreakouts), ready(origin, "/api/market", getMarket), ready(origin, "/api/intelligence", getEvents),
  ]);
  const now = Date.now();
  const events = EVENTS.flatMap((e) => { const type = releaseType(e.title), ms = etToUtcMs(e.date, e.timeET); return type && ms && ms > now ? [{ type, title: e.title, ms }] : []; }).sort((a, b) => a.ms - b.ms).slice(0, 5);
  return { now, assets, forecast, risks: risks.filter((r): r is AssetRisk => r !== null), breakouts, market, news, events };
}
export type Facts = Awaited<ReturnType<typeof gatherFacts>>;

/** Everything the assistant may use, written out in plain lines. It has no other source of numbers. */
export function describeFacts(f: Facts): string {
  const out: string[] = [`Time now: ${wib(f.now)}`];
  if (f.market) out.push(`Live prices, 24h change: ${f.market.coins.map((c) => `${c.symbol} ${usd(c.price)} (${c.change.toFixed(1)}%)`).join(", ")}. TOTAL2 ${priceText(f.market.total2, "TOTAL2", false)} (${f.market.total2Change?.toFixed(1) ?? "n/a"}%), TOTAL3 ${priceText(f.market.total3, "TOTAL3", false)} (${f.market.total3Change?.toFixed(1) ?? "n/a"}%), ${(["GOLD", "EURUSD", "GBPUSD", "USDJPY", "SPX", "NASDAQ", "DXY", "USDIDR"] as const).map((k) => { const q = f.market!.quotes[k]; return q.value === null ? `${k} n/a` : `${k} ${priceText(q.value, k, false)} (${q.changePct.toFixed(2)}%)`; }).join(", ")}, DXY ${f.market.crossAsset.dxy.changePct.toFixed(2)}%, US10Y ${f.market.crossAsset.yields10y.changePct.toFixed(2)}%, Nasdaq ${f.market.crossAsset.nasdaq.changePct.toFixed(2)}%.`);
  for (const a of (f.forecast?.assets ?? []).filter((x) => f.assets.includes(x.asset))) out.push(`${a.asset} direction, next 24h: ${pct(a.up, 0)} up, ${pct(a.down, 0)} down, reading "${a.lean.toLowerCase()}". Expected range ${usd(a.low)} to ${usd(a.high)} (price ended inside such a range ${pct(a.test.range.covered, 0)} of the time in testing). Direction alone was right ${pct(a.test.hitRate)} of the time over ${a.test.independent} tested days, so it is close to a coin flip. What pushes it, in percentage points: ${a.reasons.slice(0, 5).map((r) => `${readingOf(r.key, r.value)} pushes ${r.points >= 0 ? "+" : ""}${r.points.toFixed(1)}`).join("; ")}.`);
  for (const a of f.risks) {
    const h = a.horizons.h24, session = ASSETS[a.asset].kind === "session", spans: Record<HorizonKey, string> = session ? { h4: "4h", h24: "1 trading day", h72: "3 trading days", d7: "5 trading days" } : { h4: "4h", h24: "24h", h72: "3 days", d7: "7 days" };
    const steps = [0.5, 1, 1.5, 2.5].map((m) => Number((m * h.sigma).toPrecision(2)));
    out.push(`${a.asset} volatility is ${a.pace.toFixed(2)}x its one-year normal. Chance that price touches a level at any moment: ${(["h4", "h24", "h72", "d7"] as HorizonKey[]).flatMap((k) => { const now = a.horizons[k]; return now ? [`${spans[k]}: ${steps.map((d) => `${pct(d)} away ${pct(touchChance(now, d, true), 0)}`).join(", ")}`] : []; }).join(" | ")}. A stop with about a 20% chance of being hit within ${spans.h24} sits ${pct(distanceFor(h, 0.2, true), 2)} away. 8 times out of 10 price ends ${spans.h24} within ${pct(Math.exp(h.range) - 1, 2)} of now. Tested over ${h.report.days} days: stated chance and real frequency differed by ${pct(h.report.error)} on average.${(["h24", "h72", "d7"] as const).flatMap((k) => { const l = a.horizons[k].lean; return l ? [` Prediction ${spans[k]}: ${pct(l.up, 0)} up, ${pct(1 - l.up, 0)} down, direction right ${pct(l.tested.hit)} of ${l.tested.n} tests (it rose ${pct(l.tested.rose)} of the time anyway); 8 in 10 outcomes end within ${pct(Math.exp(a.horizons[k].range) - 1, 2)}; readings and their push in points: ${l.why.map((w) => `${readingOf(w.key, w.value)} (${w.points >= 0 ? "+" : ""}${w.points.toFixed(2)})`).join(", ")}.`] : []; }).join("")}`);
  }
  if (f.breakouts) {
    const r = f.breakouts.report;
    out.push(`Breakout check (4h close beyond the 3-day high or low): over ${r.tested} tested breakouts, those HALVER rated strong were still beyond the level 24h later ${pct(r.strong.held, 0)} of the time, middle ${pct(r.middle.held, 0)}, weak ${pct(r.weak.held, 0)}.`);
    for (const a of f.breakouts.assets.filter((x) => f.assets.includes(x.asset))) out.push(`${a.asset} 3-day range ${usd(a.low)} to ${usd(a.high)}. Last 24h: ${a.now.change.toFixed(1)}%, volume ${a.now.volume.toFixed(2)}x normal, aggressive buyers ${a.now.takers.toFixed(1)}% of volume. ${a.active ? `Active ${a.active.side === "up" ? "upward" : "downward"} break of ${usd(a.active.level)}: chance it holds 24h ${pct(a.active.chance, 0)}, price is ${a.active.stillBeyond ? "still beyond" : "back inside"} the level. Drivers: ${a.active.reasons.map((x) => `${x.key} ${x.value.toFixed(1)} (${x.points >= 0 ? "+" : ""}${x.points.toFixed(0)})`).join(", ")}.` : "No breakout in the last 24h: price is inside its 3-day range."}`);
  }
  for (const e of f.events) { const i = IMPACT[e.type]; out.push(`${e.title}: ${wib(e.ms)}. Over ${i.n} past ${e.type} releases, the first 15 minutes moved ${i.shock.m15}x an ordinary quarter hour, the first hour ${i.shock.h1}x, the full day ${i.shock.h24}x. BTC was higher 24h later after ${i.up} of ${i.n}. The direction before the release did not predict the direction after it.`); }
  for (const s of (f.news?.events ?? []).slice(0, 3)) out.push(`News (${s.source}, impact ${s.impact}/10, ${s.direction}): ${String(s.title).slice(0, 180)}`);
  return out.join("\n");
}

export type PositionInput = { asset?: string; side?: string; entry?: number; stop?: number; stop_percent?: number; target?: number; target_percent?: number; leverage?: number; horizon?: string };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** The position checker, in numbers. Used as the assistant's tool so that it never does this arithmetic itself. */
export function checkPosition(input: PositionInput, risk: AssetRisk | null, live: number | null) {
  const a = risk, long = input.side !== "short";
  if (!a) return { error: "Risk data is not available right now." };
  const { asset } = a, session = ASSETS[asset].kind === "session", usd = (v: number) => priceText(v, asset, false);
  const key: HorizonKey = input.horizon === "4h" && a.horizons.h4 ? "h4" : input.horizon === "3d" ? "h72" : input.horizon === "7d" ? "d7" : "h24";
  const h = a.horizons[key]!, entry = num(input.entry) ?? live ?? a.price, now = live ?? a.price;
  const at = (level: number) => { const away = level / now - 1; return { level: usd(level), away: pct(away, 2), chance_of_touching: pct(touchChance(h, Math.abs(away), away < 0), 0) }; };
  const leverage = Math.min(200, num(input.leverage) ?? 1), far = (v: unknown, sign: number) => { const p = num(v); return p === null ? null : entry * (1 + (sign * p) / 100); };
  const stop = num(input.stop) ?? far(input.stop_percent, long ? -1 : 1), target = num(input.target) ?? far(input.target_percent, long ? 1 : -1);
  const wrong = stop !== null && (long ? stop >= entry : stop <= entry);
  const liq = entry * (long ? 1 - liquidationDistance(leverage) : 1 + liquidationDistance(leverage));
  // Ready-made reasons, so the assistant repeats measured facts instead of joining figures itself.
  const span = key === "h4" ? "4 hours" : key === "h24" ? (session ? "1 trading day" : "24 hours") : key === "h72" ? (session ? "3 trading days" : "3 days") : session ? "5 trading days" : "7 days";
  const usual = Math.exp(h.range) - 1, wide = distanceFor(h, 0.2, long), away = stop !== null && !wrong ? Math.abs(stop / now - 1) : null, liqAway = Math.abs(liq / now - 1);
  const reasons = [
    `Within ${span}, ${asset} ends within ${pct(usual)} of the current price 8 times out of 10${away !== null && away < usual * 0.6 ? `, so a stop ${pct(away)} away sits inside its ordinary movement` : ""}.`,
    `${asset} volatility is ${a.pace.toFixed(2)}x its one-year normal.`,
    ...(away !== null && away < wide ? [`For a 20% chance of being hit, the stop would sit at ${usd(now * (long ? 1 - wide : 1 + wide))}, ${pct(wide)} away.`] : []),
    ...(leverage > 1 && !isPair(asset) ? [`${leverage}x leverage puts liquidation ${pct(liqAway)} away${away !== null && liqAway <= away ? ", before the stop" : ""}.`] : []),
    ...(h.events.length ? [`Releases inside this window: ${h.events.map((e) => e.title).join(", ")}.`] : []),
  ];
  return {
    asset, side: long ? "long" : "short", horizon: span, price_now: usd(now), entry: usd(entry),
    stop: stop === null ? "not given" : wrong ? "the stop is on the wrong side of the entry" : at(stop),
    target: target === null ? "not given" : at(target),
    liquidation: isPair(asset) ? "brokers close currency positions on the balance of the whole account, so there is no single price" : leverage > 1 ? { ...at(liq), note: "isolated margin, 0.5% maintenance margin; the exchange or broker can use another figure" } : "no leverage given",
    reasons,
  };
}
