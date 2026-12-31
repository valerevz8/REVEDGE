import type { Asset } from "../assets";
import { readBook, type Held } from "./book";
import type { Days } from "./days";

/** What someone holds, run through the past year of trading days. */
export type Part = { asset: Asset | "CASH"; amount: number };
export type Folio = {
  total: number; /** Average loss on the worst tenth of days, and the worst day and month, as a share of the total. */ bad: number; day: { date: string; loss: number }; month: { from: string; to: string; loss: number };
  /** Daily swings against those of the S&P 500. */ swing: number; bets: number; /** Share of the bad-day loss that each part causes. */ causes: Array<{ asset: Asset; share: number }>;
  pair: { a: Asset; b: Asset; together: number } | null; /** The bad day after moving a tenth of everything from the largest cause to cash. */ shifted: { from: Asset; bad: number } | null; days: number;
};
const spread = (l: number[]) => { const m = l.reduce((s, v) => s + v, 0) / l.length; return Math.sqrt(l.reduce((s, v) => s + (v - m) ** 2, 0) / l.length); };

/** Seen from rupiah, everything priced in dollars also moves with the dollar. */
export function inRupiah({ ok, dates, moves }: Days): Days {
  const fx = moves.USDIDR;
  return fx ? { ok, dates, moves: Object.fromEntries(Object.entries(moves).map(([a, list]) => [a, a === "USDIDR" ? list : list!.map((m, i) => (1 + m) * (1 + fx[i]) - 1)])) } : { ok, dates, moves };
}

export function readFolio(parts: Part[], days: Days): Folio | null {
  const total = parts.reduce((s, p) => s + p.amount, 0), list = parts.flatMap((p) => (p.asset !== "CASH" && days.moves[p.asset] ? [{ ...p, asset: p.asset }] : []));
  if (!list.length || !(total > 0)) return null;
  const held = (l: typeof list): Held[] => l.map((p) => ({ key: p.asset, asset: p.asset, long: true, dollars: p.amount, room: 1 })), book = readBook(held(list), days)!;
  const sums = days.dates.map((_, d) => list.reduce((s, p) => s + p.amount * days.moves[p.asset]![d], 0) / total), span = Math.min(21, sums.length);
  let month = { from: days.dates[0], to: days.dates[span - 1], loss: 0 };
  for (let i = 0; i + span <= sums.length; i += 1) { const loss = 1 - sums.slice(i, i + span).reduce((v, m) => v * (1 + m), 1); if (loss > month.loss) month = { from: days.dates[i], to: days.dates[i + span - 1], loss }; }
  const causes = list.map((p) => ({ asset: p.asset, share: book.bad > 0 ? book.parts[p.asset] / book.bad : 0 })).sort((a, b) => b.share - a.share), top = causes[0], most = list.find((p) => p.asset === top.asset)!, move = total * 0.1, base = days.moves.SPX;
  const after = most.amount > move ? readBook(held(list.map((p) => (p === most ? { ...p, amount: p.amount - move } : p))), days) : null, pair = book.pairs[0];
  return { total, bad: book.bad / total, day: { date: book.worst.date, loss: book.worst.loss / total }, month, swing: base ? spread(sums) / spread(base) : 0, bets: book.bets, causes, pair: pair ? { a: pair.a as Asset, b: pair.b as Asset, together: pair.together } : null, shifted: after ? { from: most.asset, bad: after.bad / total } : null, days: book.days };
}
