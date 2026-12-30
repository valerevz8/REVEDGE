import type { Asset } from "../assets";
import { appendBlob, memo, readBlob } from "../store";
import type { SpanKey } from "./direction";

/** Written while the outcome is still open and never edited afterwards. Prices are those of the candles the result is read from. */
export type Logged = { key: SpanKey; /** Close the prediction starts from. */ from: number; loggedAt: number; up: number; price: number; low: number; high: number };
type Log = { entries: Logged[] };
const keyFor = (asset: Asset) => `prediction-log-v1-${asset}`, HOUR = 60 * 60 * 1000;
/** A prediction written down later than this has already seen too much of its own outcome to count as one. */
const LATEST: Record<SpanKey, number> = { h24: 6 * HOUR, h72: 18 * HOUR, d7: 36 * HOUR };

export const readLog = (asset: Asset) => memo(`prediction-log-${asset}`, 5 * 60 * 1000, async () => (await readBlob<Log>(keyFor(asset)))?.entries ?? []);

export async function logPredictions(asset: Asset, open: Array<Omit<Logged, "loggedAt">>) {
  const now = Date.now(), due = open.filter((e) => now - e.from <= LATEST[e.key]);
  if (!due.length) return;
  await memo(`prediction-logged-${asset}-${due.map((e) => e.key + e.from).join()}`, 6 * HOUR, async () => {
    const saved = await appendBlob<Log>(keyFor(asset), (log) => {
      const entries = log?.entries ?? [], fresh = due.filter((e) => !entries.some((x) => x.key === e.key && x.from === e.from)).map((e): Logged => ({ ...e, loggedAt: now }));
      return fresh.length ? { entries: [...entries, ...fresh] } : null;
    });
    if (!saved) throw new Error("not saved"); // forgotten by memo, so the next request tries again
  }).catch(() => undefined);
}
