import { NextRequest, NextResponse } from "next/server";
import { getForecast } from "../../../../lib/forecast/forecast";
import { getEvents } from "../../../../lib/halver/events";
import { getFastMarket } from "../../../../lib/halver/fast";
import { getReaction } from "../../../../lib/halver/reaction";
import { getMarket } from "../../../../lib/market/market";
import { cdn } from "../../../../lib/store";
import { evaluateHalver, type CrossAsset, type HalverInput } from "../../../../lib/halver/decision-engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const clamp = (n: number, min = -1, max = 1) => Math.max(min, Math.min(max, n));
const pctSignal = (value: number, scale: number) => clamp(value / scale);

function num(params: URLSearchParams, key: string, fallback = 0) {
  const value = Number(params.get(key));
  return Number.isFinite(value) ? value : fallback;
}

function classifyEvent(title = "", category = "") {
  const t = `${title} ${category}`.toUpperCase();
  if (t.includes("FOMC")) return { type: "FOMC", sensitivity: 1.0 };
  if (t.includes("CPI")) return { type: "CPI", sensitivity: 0.95 };
  if (t.includes("PCE")) return { type: "PCE", sensitivity: 0.95 };
  if (t.includes("PPI")) return { type: "PPI", sensitivity: 0.8 };
  if (t.includes("NFP") || t.includes("EMPLOYMENT SITUATION")) return { type: "NFP", sensitivity: 0.8 };
  if (t.includes("JOLTS")) return { type: "JOLTS", sensitivity: 0.6 };
  return { type: "MACRO", sensitivity: 0.55 };
}

function buildMarketInput(market: any, params: URLSearchParams, fast: any = null, intelSignal = 0): HalverInput["market"] {
  const btc = Number(market?.coins?.find((c: any) => c.symbol === "BTC")?.change ?? 0);
  const eth = Number(market?.coins?.find((c: any) => c.symbol === "ETH")?.change ?? 0);
  const sol = Number(market?.coins?.find((c: any) => c.symbol === "SOL")?.change ?? 0);
  const total3 = Number(market?.total3Change ?? 0);
  const dxy = Number(market?.crossAsset?.dxy?.changePct ?? 0);
  const yields = Number(market?.crossAsset?.yields10y?.changePct ?? 0);
  const nasdaq = Number(market?.crossAsset?.nasdaq?.changePct ?? 0);
  const profile = classifyEvent(params.get("eventType") ?? "", params.get("eventCategory") ?? "");

  const slowRegime = clamp(btc * 0.45 / 2 + eth * 0.2 / 2 + sol * 0.15 / 2 + total3 * 0.2 / 2);
  const fastRegime = clamp(Number(fast?.score ?? 0) / 100);
  const cryptoRegime = clamp(fastRegime * 0.60 + slowRegime * 0.20 + intelSignal * 0.20);
  const fastTransmission = clamp((Number(fast?.btc?.score ?? 0) * 0.55 + Number(fast?.breadth ?? 0) / 100 * 0.25 + intelSignal * 0.20));
  const transmission = clamp(fastTransmission * 0.65 + (nasdaq / 1.5 - dxy / 1.5 - yields / 0.5 + total3 / 2) / 4 * 0.35);
  // Neutral until the release is known. Fixed hawkish values here used to pull every FOMC, CPI, PCE,
  // PPI and NFP towards bearish before any number was out.
  const policyPressure = num(params, "policyPressure", 0);

  return {
    regime: cryptoRegime,
    expectations: num(params, "expectations", clamp(cryptoRegime * profile.sensitivity + intelSignal * 0.25)),
    positioning: num(params, "positioning", clamp(Number(fast?.breadth ?? 0) / 100 * 0.6 + pctSignal(btc, 2) * 0.4)),
    policyPressure: clamp(policyPressure),
    surprise: num(params, "surprise", 0),
    transmission,
    btcStructure: clamp(Number(fast?.btc?.score ?? 0) * 0.75 + pctSignal(btc, 2) * 0.25),
    fastMarketScore: clamp(Number(fast?.score ?? 0) / 100),
    fastBreadth: clamp(Number(fast?.breadth ?? 0) / 100),
    fastStructure: clamp(Number(fast?.btc?.score ?? 0)),
  };
}

/** What would confirm or cancel the forecast before a release, in the forecast's own direction. */
const PLAN = {
  BULLISH: { trigger: "BTC reclaims and holds the catalyst level with cross-asset confirmation.", invalidation: "BTC loses the pre-event structure or macro transmission turns against risk." },
  BEARISH: { trigger: "BTC loses the key structure, then confirms a failed reclaim with breadth weakness.", invalidation: "BTC reclaims the failed level and holds with cross-asset confirmation." },
  NEUTRAL: { trigger: "Wait for price and breadth to align.", invalidation: "No clean directional confirmation." },
};

function buildReactionInput(reaction: any, market: any): HalverInput["reaction"] {
  const expected = Math.max(0.1, Number(reaction.expectedMovePct ?? 0.5));
  const dxy = Number(market?.crossAsset?.dxy?.changePct ?? 0);
  const yields = Number(market?.crossAsset?.yields10y?.changePct ?? 0);
  const nasdaq = Number(market?.crossAsset?.nasdaq?.changePct ?? 0);
  const eth = Number(market?.coins?.find((c: any) => c.symbol === "ETH")?.change ?? 0);
  const sol = Number(market?.coins?.find((c: any) => c.symbol === "SOL")?.change ?? 0);
  const total3 = Number(market?.total3Change ?? 0);
  const initialPct = Number(reaction.reaction?.initialMovePct ?? 0);

  const crossAsset: CrossAsset = {
    dxy: pctSignal(-dxy, 1.5),
    yields: pctSignal(-yields, 0.5),
    nasdaq: pctSignal(nasdaq, 1.5),
    eth: pctSignal(eth, 2),
    sol: pctSignal(sol, 2),
    total3: pctSignal(total3, 2),
  };

  return {
    initialMove: Math.sign(initialPct) * Number(reaction.reaction?.initialMoveMultiple ?? 0),
    retracement: Number(reaction.reaction?.retracementPct ?? 0),
    reactionLevelHeld: Boolean(reaction.reaction?.reactionLevelHeld),
    preEventLevelHeld: Boolean(reaction.reaction?.preEventLevelHeld),
    followThrough: clamp(Number(reaction.reaction?.followThroughPct ?? 0) / expected),
    volume: clamp(Number(reaction.reaction?.volumeRatio ?? 1) / 2, 0, 1),
    oiPositioning: 0,
    crossAsset,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const eventMs = num(searchParams, "eventMs", 0);
    const expectedMovePct = num(searchParams, "expectedMovePct", 0);
    const eventType = searchParams.get("eventType") || classifyEvent(searchParams.get("event") || "", searchParams.get("eventCategory") || "").type;

    // Called directly rather than over HTTP: one visitor request used to start four function invocations.
    const [market, fast, intelligence, forecast] = await Promise.all([
      getMarket(),
      getFastMarket().catch(() => null),
      getEvents().catch(() => null),
      getForecast().catch(() => null),
    ]);
    const lead = intelligence?.events?.[0];
    const intelSignal = lead?.direction === "Risk-off" ? -0.85 : lead?.direction === "Risk-on" ? 0.85 : 0;
    const reaction: any = eventMs > 0 && eventMs <= Date.now()
      ? await getReaction(eventMs, expectedMovePct > 0 ? expectedMovePct : undefined).catch(() => null)
      : null;

    const input: HalverInput = {
      market: buildMarketInput(market, searchParams, fast, intelSignal),
      dataQuality: market?.crossAsset && fast?.ok ? 0.95 : market?.crossAsset ? 0.85 : 0.7,
      ...(reaction?.reaction ? { reaction: buildReactionInput(reaction, market) } : {}),
    };

    const evaluated = evaluateHalver(input);
    const btcForecast = forecast?.assets.find((asset) => asset.asset === "BTC");
    // Before a release the only tested direction is the forecast, so its odds are the ones shown, and
    // nothing is called LONG or SHORT until price has reacted.
    const result = evaluated.phase !== "PRE_EVENT" ? evaluated : {
      ...evaluated,
      decision: "WAIT" as const,
      ...(btcForecast ? {
        bias: btcForecast.lean,
        ...PLAN[btcForecast.lean],
        warnings: evaluated.warnings.filter((line) => !/directional edge/i.test(line)),
        biasScore: Math.round((btcForecast.up - 0.5) * 200),
        bullishProbability: Math.round(btcForecast.up * 100),
        bearishProbability: 100 - Math.round(btcForecast.up * 100),
        rationale: [`Short-term move: ${evaluated.marketState}.`],
      } : {}),
    };
    const profile = classifyEvent(eventType, searchParams.get("eventCategory") || "");

    return NextResponse.json({
      ok: true,
      engine: "HALVER Decision Engine v2",
      eventType: profile.type,
      eventProfile: { directionalSensitivity: profile.sensitivity },
      mode: reaction?.reaction ? "POST_EVENT" : "PRE_EVENT",
      eventMs: eventMs || null,
      preset: searchParams.get("preset") || null,
      fastMarket: fast,
      intelligenceSignal: intelSignal,
      marketState: result.marketState,
      market: {
        btc: market?.coins?.find((c: any) => c.symbol === "BTC") ?? null,
        eth: market?.coins?.find((c: any) => c.symbol === "ETH") ?? null,
        sol: market?.coins?.find((c: any) => c.symbol === "SOL") ?? null,
        total3Change: market?.total3Change ?? 0,
        crossAsset: market?.crossAsset ?? null,
      },
      reaction,
      input,
      result,
      dataQuality: input.dataQuality ?? 0,
      sources: {
        market: market?.source ?? "Live market feed",
        reaction: reaction?.source ?? "Binance spot 1m klines",
        calendar: "HALVER catalyst calendar",
        fastMarket: fast?.source ?? "Intraday market feed",
      },
      observedAt: new Date().toISOString(),
    }, { headers: cdn(15, "eventMs|eventType|eventCategory|event|expectedMovePct|policyPressure|expectations|positioning|surprise") });
  } catch (error) {
    console.error("HALVER live engine error", error);
    return NextResponse.json({ ok: false, error: "HALVER live engine unavailable" }, { status: 503 });
  }
}
