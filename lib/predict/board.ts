import { ASSET_KEYS, type Asset } from "../assets";
import { memo } from "../store";
import { SPANS, type SpanKey, type Tested } from "./direction";
import { getPredictions } from "./predict";

/** One line per asset: where it leans over each span, and how its latest calls went. */
export type BoardSpan = { up: number; tested: Tested; covered: number; /** Finished calls shown for this asset. */ done: number; hits: number; inside: number };
export type Board = { at: string; rows: Array<{ asset: Asset; spans: Record<SpanKey, BoardSpan> }> };

export const getBoard = () => memo("board", 5 * 60 * 1000, async (): Promise<Board> => {
  const all = await Promise.allSettled(ASSET_KEYS.map(getPredictions));
  const rows = all.flatMap((r) => (r.status === "rejected" ? [] : [{ asset: r.value.asset, spans: Object.fromEntries(SPANS.map((key) => {
    const { up, tested, covered, calls } = r.value.spans[key], done = calls.filter((c) => c.end !== undefined);
    return [key, { up, tested, covered, done: done.length, hits: done.filter((c) => c.hit).length, inside: done.filter((c) => c.inside).length }];
  })) as Record<SpanKey, BoardSpan> }]));
  if (!rows.length) throw new Error("no predictions");
  return { at: new Date().toISOString(), rows };
});
