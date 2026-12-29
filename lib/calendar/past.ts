import { EVENTS, etToUtcMs } from "./events";

// Releases that are already out, used to show how BTC reacted before. They are kept out of EVENTS so the
// calendar page shows exactly what it did. Official dates, checked on 2026-12-29:
//   https://www.bls.gov/schedule/2026/home.htm and https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
// PCE has no 2026 dates here because the BEA page lists upcoming releases only.
const PAST: Record<string, { timeET: string; dates: string[] }> = {
  NFP: { timeET: "08:30", dates: ["2026-07-02", "2026-08-07", "2026-09-04", "2026-10-02", "2026-11-06", "2026-12-04"] },
  CPI: { timeET: "08:30", dates: ["2026-07-14", "2026-08-12", "2026-09-11", "2026-10-14", "2026-11-10", "2026-12-10"] },
  PPI: { timeET: "08:30", dates: ["2026-07-15", "2026-08-13", "2026-09-10", "2026-10-15", "2026-11-13", "2026-12-15"] },
  FOMC: { timeET: "14:00", dates: ["2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09"] },
  PCE: { timeET: "08:30", dates: [] },
};
export type RecapType = keyof typeof PAST;
export const RECAP_TYPES = Object.keys(PAST);

/** The latest releases of one kind whose first hour is over, newest first. Scheduled dates join on their own as they pass. */
export function pastReleases(type: string, now: number, limit = 6): Array<{ date: string; utcMs: number }> {
  const known = PAST[type];
  if (!known) return [];
  const later = EVENTS.filter((e) => e.id.startsWith(`${type.toLowerCase()}-`) && e.timeET === known.timeET).map((e) => e.date);
  return [...known.dates, ...later]
    .map((date) => ({ date, utcMs: etToUtcMs(date, known.timeET)! }))
    .filter((e) => e.utcMs + 60 * 60 * 1000 <= now)
    .sort((a, b) => b.utcMs - a.utcMs)
    .slice(0, limit);
}
