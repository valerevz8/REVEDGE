import { ASSET_KEYS, type Asset } from "../assets";
import { memo, readBlob, within, writeBlob } from "../store";
import { SPANS, type SpanKey, type Tested } from "./direction";
import { getPredictions } from "./predict";

/** One line per asset: where it leans over each span, and how its latest calls went. */
export type BoardSpan = { up: number; tested: Tested; covered: number; /** Finished calls shown for this asset. */ done: number; hits: number; inside: number };
export type Board = { at: string; rows: Array<{ asset: Asset; spans: Record<SpanKey, BoardSpan> }> };

const KEY = "board-v2";
export const getBoard = () => memo("board", 60 * 1000, async (): Promise<Board> => {
  const all = await Promise.allSettled(ASSET_KEYS.map((asset) => within(16_000, `${asset} prediction`, getPredictions(asset))));
  const fresh = all.flatMap((r) => (r.status === "rejected" ? [] : [{ asset: r.value.asset, spans: Object.fromEntries(SPANS.map((key) => {
    const { up, tested, covered, calls } = r.value.spans[key], done = calls.filter((c) => c.end !== undefined);
    return [key, { up, tested, covered, done: done.length, hits: done.filter((c) => c.leans && c.hit).length, inside: done.filter((c) => c.inside).length }];
  })) as Record<SpanKey, BoardSpan> }]));
  // One slow or missing asset must not hold up the others: its last line is shown until it answers, for a day at most.
  const missing = fresh.length < ASSET_KEYS.length, saved = missing ? await readBlob<Board>(KEY) : null, old = saved && Date.now() - Date.parse(saved.at) < 24 * 60 * 60 * 1000 ? saved.rows : [];
  const rows = ASSET_KEYS.flatMap((asset) => { const row = fresh.find((r) => r.asset === asset) ?? old.find((r) => r.asset === asset); return row ? [row] : []; });
  if (!missing) await writeBlob(KEY, { at: new Date().toISOString(), rows });
  if (!rows.length) throw new Error("no predictions");
  return { at: new Date().toISOString(), rows };
});
