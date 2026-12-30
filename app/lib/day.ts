"use client";

import type { SavedPosition } from "../../lib/position";
import { tally, type Result } from "../../lib/result";
import { isToday, type Limits } from "./limits";

export type DayState = { net: number; trades: number; /** Percent of the capital lost today. */ used: number; over: boolean };
/** What today has done so far against the reader's own limits. `wealth` is the capital in dollars. */
export function dayState(results: Result[], list: SavedPosition[], limits: Limits, wealth: number | null): DayState {
  const today = tally(results.filter((r) => isToday(r.closedAt))), trades = list.filter((p) => isToday(p.savedAt)).length + results.filter((r) => isToday(r.openedAt)).length;
  const used = wealth ? (Math.max(0, -today.dollars) / wealth) * 100 : 0;
  return { net: today.dollars, trades, used, over: used >= limits.loss || trades >= limits.trades };
}
