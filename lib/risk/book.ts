import type { Asset } from "../assets";
import type { Days } from "./days";

/** One open position in dollars. `room` is how far price may still go against it before the stop closes it, as a fraction. */
export type Held = { key: string; asset: Asset; long: boolean; dollars: number; room: number };
export type Book = {
  /** Average loss over the worst tenth of the past days, and what each position adds to it. */ bad: number; parts: Record<string, number>;
  worst: { date: string; loss: number }; /** How many separate bets this really is. */ bets: number; /** Pairs that win and lose together, most alike first. */ pairs: Array<{ a: string; b: string; together: number }>; days: number;
};

const spread = (list: number[]) => { const m = list.reduce((s, v) => s + v, 0) / list.length; return Math.sqrt(list.reduce((s, v) => s + (v - m) ** 2, 0) / list.length); };
/** What the positions of today would have made on each past day, a stop limiting every one of them. */
const resultsOf = (p: Held, moves: number[]) => moves.map((m) => p.dollars * Math.max(-p.room, m * (p.long ? 1 : -1)));

export function readBook(held: Held[], { dates, moves }: Days): Book | null {
  const list = held.filter((p) => moves[p.asset]);
  if (!list.length) return null;
  const each = list.map((p) => resultsOf(p, moves[p.asset]!)), sums = dates.map((_, d) => each.reduce((s, r) => s + r[d], 0)), order = dates.map((_, d) => d).sort((a, b) => sums[a] - sums[b]), tenth = order.slice(0, Math.max(1, Math.round(dates.length / 10)));
  const mean = (row: number[]) => tenth.reduce((s, d) => s + row[d], 0) / tenth.length, whole = spread(sums), alone = each.reduce((s, r) => s + spread(r), 0);
  const pairs = list.flatMap((a, i) => list.slice(i + 1).map((b, j) => ({ a: a.key, b: b.key, together: togetherness(a, b, moves) }))).sort((x, y) => y.together - x.together);
  return { bad: -mean(sums), parts: Object.fromEntries(list.map((p, i) => [p.key, -mean(each[i])])), worst: { date: dates[order[0]], loss: -sums[order[0]] }, bets: whole > 0 ? Math.min(list.length, (alone / whole) ** 2) : list.length, pairs, days: dates.length };
}
/** Share of past days on which both positions won or both lost. */
export function togetherness(a: Pick<Held, "asset" | "long">, b: Pick<Held, "asset" | "long">, moves: Days["moves"]) {
  const x = moves[a.asset], y = moves[b.asset];
  if (!x || !y) return 0;
  const days = x.map((v, i) => [v * (a.long ? 1 : -1), y[i] * (b.long ? 1 : -1)]).filter(([v, w]) => v && w);
  return days.filter(([v, w]) => v > 0 === w > 0).length / Math.max(1, days.length);
}
