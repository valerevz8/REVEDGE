/** Stop-risk arithmetic shared by the page and the assistant, so both always give the same number. */
export type HorizonKey = "h4" | "h24" | "h72" | "d7";
export const HORIZON_HOURS: Record<HorizonKey, number> = { h4: 4, h24: 24, h72: 72, d7: 168 };
export const Z_STEP = 0.1;

export type Horizon = {
  /** Typical size of a move over the horizon (log scale) right now, already widened for releases inside it. */
  sigma: number;
  /** Chance that price touches a level this many sigmas away, for 0, 0.1, 0.2 … */
  touch: number[];
  /** Share of past stretches that ended below −5, −4.9 … 5 sigmas. */
  ends: number[];
};
type Moves = Pick<Horizon, "sigma" | "ends">;
export const END_MAX = 5, END_STEP = 0.1;

/** Chance that price ends below a log move from here. */
export function endBelow({ sigma, ends }: Moves, move: number) {
  const at = (move / sigma + END_MAX) / END_STEP, i = Math.floor(at);
  return at <= 0 ? 0 : i >= ends.length - 1 ? 1 : ends[i] + (ends[i + 1] - ends[i]) * (at - i);
}

const NICE = [0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40].map((v) => v / 100);
/** Three round distances that suit the size of the current move: small, usual and large. */
export function cutsFor(sigma: number) {
  const out: number[] = [];
  for (const m of [0.36, 0.75, 1.5]) { const near = NICE.filter((v) => v > (out.at(-1) ?? 0)).sort((a, b) => Math.abs(Math.log(a / (m * sigma))) - Math.abs(Math.log(b / (m * sigma))))[0]; if (near) out.push(near); }
  return out;
}

/** Chance of ending below a log move, with the up and down halves weighed by the direction reading. */
export function chanceBelow(h: Moves, up: number, move: number) {
  const flat = endBelow(h, 0), at = endBelow(h, move);
  return move < 0 ? (at / flat) * (1 - up) : 1 - up + ((at - flat) / (1 - flat)) * up;
}
/** The log move that a share of the outcomes stays below. */
export function moveAt(h: Moves, up: number, share: number) {
  let lo = -END_MAX * h.sigma, hi = END_MAX * h.sigma;
  for (let i = 0; i < 30; i += 1) { const mid = (lo + hi) / 2; if (chanceBelow(h, up, mid) < share) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Where price can end, from the highest zone to the lowest. `from` and `to` are moves (0.02 = +2%), null when open-ended. */
export type Zone = { from: number | null; to: number | null; chance: number; up: boolean };
export function zonesFor(h: Moves, up: number): Zone[] {
  const edges = cutsFor(h.sigma), flat = endBelow(h, 0);
  const rise = edges.map((from, i): Zone => ({ from, to: edges[i + 1] ?? null, up: true, chance: 0 })), all = [{ from: 0, to: edges[0], up: true, chance: 0 }, ...rise];
  const below = (v: number | null, open: number) => (v === null ? open : endBelow(h, Math.log(1 + v)));
  // The shape comes from past moves; the split between up and down from the direction reading.
  const higher = all.map((z) => ({ ...z, chance: ((below(z.to, 1) - below(z.from, 1)) / (1 - flat)) * up }));
  const lower = all.map((z): Zone => { const from = -(z.from ?? 0), to = z.to === null ? null : -z.to; return { from: to, to: from, up: false, chance: ((below(from, 1) - below(to, 0)) / flat) * (1 - up) }; });
  return [...higher.reverse(), ...lower];
}

/** The middle move among stretches that ended up, and among those that ended down. */
export function usualMoves(h: Moves) {
  const flat = endBelow(h, 0), find = (share: number) => { let lo = -END_MAX * h.sigma, hi = END_MAX * h.sigma; for (let i = 0; i < 40; i += 1) { const mid = (lo + hi) / 2; if (endBelow(h, mid) < share) lo = mid; else hi = mid; } return Math.exp((lo + hi) / 2) - 1; };
  return { up: find(flat + (1 - flat) / 2), down: find(flat / 2) };
}

/** Chance that price touches a level `distance` away (0.02 = 2%) at any moment within the horizon. */
export function touchChance({ sigma, touch }: Pick<Horizon, "sigma" | "touch">, distance: number, below: boolean) {
  const d = Math.max(0, Math.min(0.95, distance));
  const at = (below ? -Math.log(1 - d) : Math.log(1 + d)) / sigma / Z_STEP;
  const i = Math.floor(at);
  if (i >= touch.length - 1) return touch[touch.length - 1];
  return touch[i] + (touch[i + 1] - touch[i]) * (at - i);
}

/** The distance at which that chance falls to `chance`. */
export function distanceFor({ sigma, touch }: Pick<Horizon, "sigma" | "touch">, chance: number, below: boolean) {
  let i = touch.findIndex((p) => p <= chance);
  if (i < 0) i = touch.length - 1;
  const from = Math.max(0, i - 1), gap = touch[from] - touch[i];
  const z = (from + (gap > 0 ? (touch[from] - chance) / gap : 0)) * Z_STEP;
  return below ? 1 - Math.exp(-z * sigma) : Math.exp(z * sigma) - 1;
}

/** Distance to liquidation on isolated margin, with the 0.5% maintenance margin most exchanges use for small BTC and ETH positions. */
export const liquidationDistance = (leverage: number) => Math.max(0.001, 1 / leverage - 0.005);

const DAY = 24 * 60 * 60 * 1000;
/** Trading time only: weekends do not count for markets that close. */
export const weekend = (t: number) => { const d = new Date(t).getUTCDay(); return d === 0 || d === 6; };
export function tradingMs(from: number, to: number) { let sum = 0; for (let t = from; t < to;) { const next = Math.min(to, (Math.floor(t / DAY) + 1) * DAY); if (!weekend(t)) sum += next - t; t = next; } return sum; }
export function addTrading(from: number, days: number) { let t = from; for (let left = days * DAY; left > 0;) { const next = (Math.floor(t / DAY) + 1) * DAY; if (weekend(t)) { t = next; continue; } const step = Math.min(left, next - t); left -= step; t += step; } return t; }
