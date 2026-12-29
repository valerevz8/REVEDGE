import type { Pair } from "../../../lib/assets";
export type CalendarEvent = { id: string; title: string; category: string; impact: "HIGH" | "MEDIUM"; note: string; wib: string; et: string; uk: string; utcMs: number; timed?: boolean; source: string };
export type Market = {
  coins: Array<{ symbol: string; price: number; change: number }>;
  total2: number; total2Change: number | null; total3: number; total3Change: number | null; goldChange: number | null;
  crossAsset?: Record<"dxy" | "yields10y" | "nasdaq", { value: number | null; changePct: number }>;
  quotes?: Record<"GOLD" | "SPX" | "NASDAQ" | "DXY" | "USDIDR" | Pair, { value: number | null; changePct: number }>;
  dataAt?: string | null;
};
export type Engine = {
  marketState: string; phase: "PRE_EVENT" | "INITIAL_REACTION" | "ACCEPTANCE" | "TRANSMISSION";
  biasScore: number; bias: "BULLISH" | "BEARISH" | "NEUTRAL"; bullishProbability: number; bearishProbability: number;
  reactionQuality: number | null; thesisStatus: string; tradeability: number | null; decision: string; reversalRisk: "LOW" | "MEDIUM" | "HIGH";
  trigger: string; invalidation: string; reactionRead: string; transmissionRead: string; warnings: string[]; rationale: string[];
};
export type Live = {
  ok: boolean; mode: "PRE_EVENT" | "POST_EVENT"; result: Engine; dataQuality?: number; observedAt: string;
  sources?: { market?: string; reaction?: string };
  reaction?: { reaction?: { initialMovePct?: number; retracementPct?: number; followThroughPct?: number; volumeRatio?: number } | null } | null;
};
export type Scenario = { id: string; label: string; consequence: string; reaction: string; transmission: string; pressure: "BULLISH" | "BEARISH" | "NEUTRAL" };
export type Surprise = { ok: boolean; eventType: string; scenarios: Scenario[]; note: string };
export type Story = {
  eventId: string; title: string; source: string; link: string; publishedAt: string; impact: number; tag: string;
  direction: "Risk-on" | "Risk-off" | "Neutral"; window: string; sourceCount?: number; affected: string[]; why: string[];
  regime: string; bias: string; sharpHeadline: string; narrative: string; tradableSetup: string; finalAction: string;
  triggerRows: Array<{ watch: string; trigger: string; invalidation: string }>; bullCase: string; bearCase: string; lifecycle: string;
};
export type News = { events: Story[] };
export type Suite = {
  ok: boolean;
  vex: { score: number; state: string; direction: string; components: Array<{ name: string; score: number; weight: number }> };
  scenarios: Array<{ id: string; label: string; probability: number; note: string }>;
  liquidity: { buyStops: number; sellStops: number; buySideLevel: number; sellSideLevel: number; highClusters: number; lowClusters: number; sweepRisk: "LOW" | "MEDIUM" | "HIGH" };
  market: Record<"btc" | "eth" | "sol" | "total3" | "dxy" | "yields10y" | "nasdaq" | "gold", number | null>;
  checklist: Array<{ label: string; ok: boolean }>;
  decision: { decision: string; tradeability: number; reversalRisk: "LOW" | "MEDIUM" | "HIGH"; trigger: string; transmissionRead: string };
  reaction: { initial: string; note: string };
};
export type Sectors = { sectors: Array<{ name: string; change: number; breadth: number; leaders: Array<{ symbol: string; change: number }> }> };
export type Position = "flat" | "long" | "short";
