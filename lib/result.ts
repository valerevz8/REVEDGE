import { isAsset, type Asset } from "./assets";
import { EVENTS, etToUtcMs } from "./calendar/events";
import { releaseType, type ImpactType } from "./calendar/impact";
import { RELEASES } from "./calendar/releases";

/** A position that is over, written down by the person who held it. */
export type Result = {
  key: string; asset: Asset; side: "long" | "short"; entry: number; exit: number; stop: number; target: number; leverage: number; dollars?: number; openedAt: number; closedAt: number; how: "stop" | "target" | "manual";
  /** Taken back. Kept as a mark, or another device would bring it back. */ gone?: true;
};
export const MOST_RESULTS = 500;
const DAY = 86_400_000;

const good = (v: unknown, most = 1e15): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < most;
export function cleanResults(value: unknown): Result[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((r): Result[] => {
    if (!r || !isAsset(r.asset) || (r.side !== "long" && r.side !== "short") || ![r.entry, r.exit, r.stop, r.target, r.openedAt, r.closedAt].every((v) => good(v)) || !good(r.leverage, 1001) || !["stop", "target", "manual"].includes(r.how)) return [];
    const key = String(r.key).slice(0, 40);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ key, asset: r.asset, side: r.side, entry: r.entry, exit: r.exit, stop: r.stop, target: r.target, leverage: r.leverage, ...(good(r.dollars, 1e12) ? { dollars: r.dollars } : {}), openedAt: r.openedAt, closedAt: r.closedAt, how: r.how, ...(r.gone === true ? { gone: true as const } : {}) }];
  }).sort((a, b) => b.closedAt - a.closedAt).slice(0, MOST_RESULTS);
}
export const mergeResults = (a: Result[], b: Result[]) => cleanResults([...a, ...b].sort((x, y) => Number(Boolean(y.gone)) - Number(Boolean(x.gone))));

/** Move in the holder's favour, as a fraction of the position. */
export const moveOf = (r: Pick<Result, "entry" | "exit" | "side">) => (r.exit / r.entry - 1) * (r.side === "long" ? 1 : -1);
/** Result measured in planned losses: −1 is a stop hit where it was set. */
export const timesRisk = (r: Result) => moveOf(r) / Math.abs(r.stop / r.entry - 1);

const releases = (() => { let list: Array<[number, ImpactType]> | null = null; return () => (list ??= [...(Object.entries(RELEASES) as Array<[ImpactType, string[]]>).flatMap(([type, dates]) => dates.map((d): [number, ImpactType] => [etToUtcMs(d, type === "FOMC" ? "14:00" : "08:30")!, type])), ...EVENTS.flatMap((e): Array<[number, ImpactType]> => { const type = releaseType(e.title), at = etToUtcMs(e.date, e.timeET); return type && at ? [[at, type]] : []; })]); })();
/** The big release that came out within a day after opening, while the position was open. */
export const releaseIn = (r: Pick<Result, "openedAt" | "closedAt">) => releases().find(([at]) => at > r.openedAt && at <= r.closedAt && at - r.openedAt <= DAY)?.[1] ?? null;

export type Tally = { n: number; won: number; /** Average, in planned losses. */ average: number; dollars: number };
export function tally(list: Result[]): Tally {
  return { n: list.length, won: list.filter((r) => moveOf(r) > 0).length, average: list.length ? list.reduce((s, r) => s + timesRisk(r), 0) / list.length : 0, dollars: list.reduce((s, r) => s + (r.dollars ?? 0) * moveOf(r), 0) };
}
export type Habit = { key: "release" | "leverage" | "side" | "early"; a: Tally; b: Tally };
export const LEAST = 5;
/** Splits the results in two ways at a time and keeps the splits with enough results on both sides, widest gap first. */
export function habits(list: Result[]): Habit[] {
  const by = (key: Habit["key"], test: (r: Result) => boolean): Habit => ({ key, a: tally(list.filter(test)), b: tally(list.filter((r) => !test(r))) });
  return [by("release", (r) => releaseIn(r) !== null), by("leverage", (r) => r.leverage > 10), by("side", (r) => r.side === "long"), by("early", (r) => r.how === "manual")].filter((h) => h.a.n >= LEAST && h.b.n >= LEAST).sort((x, y) => Math.abs(y.a.average - y.b.average) - Math.abs(x.a.average - x.b.average));
}
