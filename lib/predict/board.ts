import { ASSET_KEYS, type Asset } from "../assets";
import { memo, within } from "../store";
import { SPANS, type SpanKey, type Tested } from "./direction";
import { getPredictions } from "./predict";

/** One line per asset: where it leans over each span, and how its latest calls went. */
export type BoardSpan = { up: number; tested: Tested; covered: number; /** Finished calls shown for this asset. */ done: number; hits: number; inside: number };
export type Board = { at: string; rows: Array<{ asset: Asset; spans: Record<SpanKey, BoardSpan> }> };

export const getBoard = () => memo("board", 60 * 1000, async (): Promise<Board> => {
  const all = await Promise.allSettled(ASSET_KEYS.map((asset) => within(16_000, `${asset} prediction`, getPredictions(asset))));
  const rows = all.flatMap((r) => (r.status === "rejected" ? [] : [{ asset: r.value.asset, spans: Object.fromEntries(SPANS.map((key) => {
    const { up, tested, covered, calls } = r.value.spans[key], done = calls.filter((c) => c.end !== undefined);
    return [key, { up, tested, covered, done: done.length, hits: done.filter((c) => c.hit).length, inside: done.filter((c) => c.inside).length }];
  })) as Record<SpanKey, BoardSpan> }]));
  // One slow or missing asset must not hold up the others; it joins on the next look.
  if (!rows.length) throw new Error("no predictions");
  return { at: new Date().toISOString(), rows };
});
