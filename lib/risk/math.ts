/** Stop-risk arithmetic shared by the page and the assistant, so both always give the same number. */
export type HorizonKey = "h24" | "h72" | "d7";
export const HORIZON_HOURS: Record<HorizonKey, number> = { h24: 24, h72: 72, d7: 168 };
export const Z_STEP = 0.1;

export type Horizon = {
  /** Typical size of a move over the horizon (log scale) right now, already widened for releases inside it. */
  sigma: number;
  /** Chance that price touches a level this many sigmas away, for 0, 0.1, 0.2 … */
  touch: number[];
};

/** Chance that price touches a level `distance` away (0.02 = 2%) at any moment within the horizon. */
export function touchChance({ sigma, touch }: Horizon, distance: number, below: boolean) {
  const d = Math.max(0, Math.min(0.95, distance));
  const at = (below ? -Math.log(1 - d) : Math.log(1 + d)) / sigma / Z_STEP;
  const i = Math.floor(at);
  if (i >= touch.length - 1) return touch[touch.length - 1];
  return touch[i] + (touch[i + 1] - touch[i]) * (at - i);
}

/** The distance at which that chance falls to `chance`. */
export function distanceFor({ sigma, touch }: Horizon, chance: number, below: boolean) {
  let i = touch.findIndex((p) => p <= chance);
  if (i < 0) i = touch.length - 1;
  const from = Math.max(0, i - 1), gap = touch[from] - touch[i];
  const z = (from + (gap > 0 ? (touch[from] - chance) / gap : 0)) * Z_STEP;
  return below ? 1 - Math.exp(-z * sigma) : Math.exp(z * sigma) - 1;
}

/** Distance to liquidation on isolated margin, with the 0.5% maintenance margin most exchanges use for small BTC and ETH positions. */
export const liquidationDistance = (leverage: number) => Math.max(0.001, 1 / leverage - 0.005);
