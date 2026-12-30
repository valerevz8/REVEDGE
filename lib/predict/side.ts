/** Closer to one half than this and HALVER names no side. */
export const EDGE = 0.02;
/** How the direction did in testing, counting only the times it leaned: over the whole test, and over its last two years. */
export type Picked = { n: number; hit: number; lateN: number; lateHit: number };
export const leans = (up: number) => Math.abs(up - 0.5) >= EDGE;
/** Leaning earned its place: it was right more often than luck explains, and still is. */
export const proven = (p: Picked | undefined) => Boolean(p && p.n >= 30 && p.hit >= 0.52 && (p.lateN < 15 || p.lateHit >= 0.5));
/** A side is named only when the odds lean and leaning has worked. */
export const named = (up: number, p: Picked | undefined) => leans(up) && proven(p);

const YEARS = 2 * 365 * 24 * 60 * 60 * 1000;
export function pickedOf(scored: Array<{ t: number; up: number; right: boolean }>, ahead: number): Picked {
  const all = scored.filter((s) => leans(s.up)), end = scored.at(-1)?.t ?? 0, late = all.filter((s) => s.t > end - YEARS), hit = (l: typeof all) => (l.length ? Number((l.filter((s) => s.right).length / l.length).toFixed(4)) : 0);
  // Neighbouring calls share most of their time, so they count as one.
  return { n: Math.floor(all.length / ahead), hit: hit(all), lateN: Math.floor(late.length / ahead), lateHit: hit(late) };
}
