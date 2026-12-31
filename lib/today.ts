import type { Picked } from "./predict/side";

/**
 * Is today a day to trade? HALVER cannot know where price goes, but it can tell a quiet day from a wild one before it
 * starts, and that decides whether an ordinary stop survives. The answer rests on that, the calendar and the reader's own limit.
 */
export type Level = "go" | "care" | "wait";
/** How the days sorted this way turned out. */
export type DayTest = { from: number; levels: Record<Level, { n: number; wild: number }> };
export const levelOf = (rough: number): Level => (rough >= 1.35 ? "wait" : rough >= 1 ? "care" : "go");

export type Release = { name: string; utc: number };
export type Today = {
  asset: string; at: string; /** Size expected of the next day against an ordinary one. */ rough: number; /** Markets that close, and which hours they keep. */ closes: "stock" | "fx" | null;
  /** Big releases from an hour ago to a day ahead that move this asset. */ releases: Release[];
  up: number; picked: Picked | null; /** Move over seven days (five sessions), and how large a usual one is, in percent. */ week: number; usual: number;
  /** Distance a stop needs to survive the day 8 times out of 10, for a long and a short (0.02 = 2%). */ stop: [long: number, short: number];
  test: DayTest | null;
};
export type Verdict = {
  level: Level | "closed" | "done"; /** Trading can be looked at again from here. */ until?: number; /** The release that decides, if one does. */ release?: Release;
  /** Largest size that keeps the usual risk, against an ordinary day. */ size: number;
};

const HOUR = 3600_000, BEFORE = 3 * HOUR, AFTER = HOUR;
const DAY = 24 * HOUR;
// New York Stock Exchange holidays, https://www.nyse.com/markets/hours-calendars. Currencies and gold rest on the first and the last of these kinds only.
const REST = ["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"], EVERYONE = ["2026-12-25", "2027-01-01", "2027-12-25"];
function dayOff(t: number, hours: "stock" | "fx") { const d = new Date(t), date = d.toISOString().slice(0, 10); return d.getUTCDay() % 6 === 0 || (hours === "stock" ? REST : EVERYONE).includes(date); }
/** When a closed market opens again; null while it is open. The evening before a day off counts as closed. */
export function opensAt(now: number, hours: "stock" | "fx"): number | null {
  const start = Math.floor(now / DAY) * DAY, end = (hours === "stock" ? 21 : 22) * HOUR;
  if (!dayOff(now, hours) && !(now - start >= end && dayOff(now + DAY, hours))) return null;
  if (hours === "fx" && now - start >= 23 * HOUR && !dayOff(now + DAY, hours)) return null;
  let next = start + DAY;
  while (dayOff(next, hours)) next += DAY;
  return next + (hours === "stock" ? 14.5 * HOUR : 0);
}
/** `done` is the reader's own daily limit, reached. */
export function judge(t: Pick<Today, "rough" | "closes" | "releases">, now: number, done = false): Verdict {
  const size = Math.min(1, Math.round((1 / t.rough) * 10) / 10), ahead = t.releases.filter((r) => r.utc + AFTER > now).sort((a, b) => a.utc - b.utc), next = ahead[0];
  if (done) return { level: "done", size };
  const opens = t.closes && opensAt(now, t.closes);
  if (opens) return { level: "closed", until: opens, size };
  if (next && next.utc - now < BEFORE) return { level: "wait", release: next, until: next.utc + AFTER, size };
  const level = levelOf(t.rough);
  if (level === "wait") return { level, size, ...(next ? { release: next } : {}) };
  return { level: next && next.utc - now < 24 * HOUR ? "care" : level, size, ...(next ? { release: next } : {}) };
}
