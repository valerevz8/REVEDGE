import type { Asset } from "./assets";

/**
 * Cheap or expensive against its own past. Three measures, each ranked among the days known at that time: price against
 * its 200-day average, against its two-year average, and its distance from the peak. The score is the average rank, 0 to 100.
 */
export const STEPS = [20, 40, 60, 80] as const;
export type Step = 0 | 1 | 2 | 3 | 4;
export const stepOf = (score: number): Step => STEPS.filter((v) => score >= v).length as Step;
/** Share of the usual monthly amount that is bought at each step. */
export const TILT: readonly number[] = [1.5, 1.25, 1, 0.75, 0.5];

export type Year = { /** Days counted, and how many of them lie at least a year apart. */ n: number; apart: number; up: number; q50: number; q10: number };
export type Tilt = { months: number; n: number; apart: number; /** Middle result on the money put in, buying evenly and buying more when cheap. */ even: number; tilted: number; /** Share of starts where the second way did better. */ better: number; /** Middle change of the average buying price. */ cost: number };
export type Value = {
  asset: Asset; at: number; price: number; since: number; score: number;
  /** Percent above or below each average, and from the peak; each with its rank, 0 to 1. */ parts: { half: [number, number]; long: [number, number]; peak: [number, number] };
  /** One point a week: price, time, score. */ history: Array<[price: number, t: number, score: number]>;
  /** What the next year brought after days at each step, and after all days. */ years: Array<Year | null>; all: Year; tilt: Tilt[];
};
