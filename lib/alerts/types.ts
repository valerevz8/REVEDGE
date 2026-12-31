import { isAsset, type Asset } from "../assets";
import { cleanGuesses, type Guess } from "../guess";
import { cleanPositions, type SavedPosition } from "../position";

/** What one browser asked to be told about. */
export type Choices = { positions: boolean; events: boolean; /** Followed assets: their pattern breaks and, if asked, their turns are reported. */ patterns: Asset[]; /** Results of guesses. */ guesses: boolean; /** A short summary at seven in the morning, Jakarta time. */ brief: boolean; /** Sunday evening: what the coming week holds. */ weekly: boolean; /** Followed assets that change between bullish, neutral and bearish. */ turns: boolean; /** Followed assets for which a big move becomes likely, or has begun. */ radar: boolean };
export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Device = { subscription: Subscription; choices: Choices; positions: SavedPosition[]; /** Those still running. */ guesses: Guess[]; lang: "id" | "en"; at: number };

// Browsers name their own push service. Any other address is refused, so this can never be made to call a stranger's server.
const SERVICES = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
export function goodEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try { const url = new URL(value); return url.protocol === "https:" && !url.port && !url.username && SERVICES.some((s) => s.test(url.hostname)); } catch { return false; }
}
const code = (v: unknown, most: number): v is string => typeof v === "string" && v.length > 10 && v.length <= most && /^[A-Za-z0-9_-]+=*$/.test(v);

/** Keeps only what HALVER knows, in the shape it expects; null when it cannot be a real subscription. */
export function cleanDevice(value: any): Device | null {
  const s = value?.subscription;
  if (!goodEndpoint(s?.endpoint) || !code(s?.keys?.p256dh, 200) || !code(s?.keys?.auth, 60)) return null;
  const c = value.choices ?? {}, patterns: Asset[] = Array.isArray(c.patterns) ? [...new Set<Asset>(c.patterns.filter(isAsset))] : [], positions = c.positions === true;
  return {
    subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
    choices: { positions, events: c.events === true, patterns, guesses: c.guesses === true, brief: c.brief === true, weekly: c.weekly === true, turns: c.turns === true, radar: c.radar === true }, // positions leave the browser only when they are asked to be watched
    positions: positions ? cleanPositions(value.positions) : [], guesses: c.guesses === true ? cleanGuesses(value.guesses).filter((g) => g.change === undefined).slice(0, 20) : [], lang: value.lang === "en" ? "en" : "id", at: Date.now(),
  };
}
