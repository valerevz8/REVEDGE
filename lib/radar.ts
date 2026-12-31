/**
 * Is a big move likely within a day? Its size can be seen coming, its direction cannot: on eight years of BTC the odds of a
 * big move ran from 1 in 10 to more than 6 in 10, while up and down stayed even at every level. So the page says how likely
 * a big move is, and names no side until one has begun.
 */
export type RadarLevel = "calm" | "raised" | "high";
export const BIG = 1.5;
/** Against how often it happens on any day. */
export const radarOf = (chance: number, base: number): RadarLevel => (chance >= Math.min(0.6, 2 * base) ? "high" : chance >= 1.4 * base ? "raised" : "calm");

export type RadarWhy = { key: "day" | "week" | "month" | "clock" | "news"; /** Volatility against a year, or a release name for news. */ value: number; name?: string; points: number };
export type RadarTest = { from: number; days: number; base: number; levels: Record<RadarLevel, { days: number; real: number }>; /** The marked days were clearly wilder than the rest. */ works: boolean };
/** A large hour that has already happened. */
export type Started = { side: 1 | -1; at: number; /** Size of that hour, 0.02 = 2%. */ move: number; from: number };
export type Radar = {
  asset: string; at: string; session: boolean;
  /** What counts as big here, 0.04 = 4%, and the chance that price gets that far either way within a day. */ size: number; chance: number; base: number; level: RadarLevel;
  /** Chance of reaching it above and below; both can happen in one day. */ up: number; down: number;
  why: RadarWhy[]; test: RadarTest; started: Started | null; /** Coins only: they are the ones with buyer and seller data. */ setups: Setups | null;
};

/** An hour is large from three quarters of a usual day. */
export const LARGE_HOUR = 0.75;
/** What followed such hours on BTC, one a day at most: another usual day's distance the same way first, back the other way first, or neither within 24 hours. Bitstamp, May 2019 to December 2026. */
export const AFTER_HOUR = { n: 385, on: 162, back: 116, from: 2019 };

/** How far CVD over a day must stand from its last sixty days, in standard deviations, and volume from its last thirty. */
export const CVD_PUSH = 1, VOLUME_PUSH = 1.35;
type SetupSide = { /** Edge of the last three days. */ level: number; /** Close beyond it, CVD the same way, volume up. */ met: [boolean, boolean, boolean]; /** When all three last held together, within a day. */ at: number | null };
export type SetupTest = { from: number; /** How often price first went a big move the same way within a day, or the other way. */ up: { n: number; same: number; other: number }; down: { n: number; same: number; other: number }; any: { n: number; up: number; down: number } };
export type Setups = { cvd: number; /** Bought minus sold at market over 24 hours, in dollars. */ net: number; volume: number; up: SetupSide; down: SetupSide; /** Seven days: time, price, running CVD in dollars. */ week: Array<[t: number, price: number, cvd: number]>; test: SetupTest | null };
