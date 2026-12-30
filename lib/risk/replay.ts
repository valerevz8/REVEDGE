import { ASSETS, isCoin, type Asset } from "../assets";
import type { Replay } from "../halver/scenario";

/** The rupiah barely trades outside Jakarta hours, and totals cannot be bought or sold. */
export const canReplay = (asset: Asset) => isCoin(asset) || (ASSETS[asset].kind === "session" && asset !== "USDIDR");

export type Ending = { how: "stop" | "target" | "open"; /** Step in which it happened. */ step: number; /** Result in percent of the position, before leverage. */ result: number };
/** Runs one past day against a stop and a target, both in percent from the price now. A step that reaches both counts as the stop. */
export function endingOf({ path }: Replay, long: boolean, stop: number, target: number): Ending {
  const steps = path.length / 3;
  for (let i = 0; i < steps; i += 1) {
    const high = path[i * 3], low = path[i * 3 + 1];
    if (long ? low <= -stop : high >= stop) return { how: "stop", step: i, result: -stop };
    if (long ? high >= target : low <= -target) return { how: "target", step: i, result: target };
  }
  return { how: "open", step: steps - 1, result: path[path.length - 1] * (long ? 1 : -1) };
}
/** The stop distance that would have survived this share of the past days. */
export function survives(rows: Replay[], long: boolean, share: number) {
  const worst = rows.map(({ path }) => { let most = 0; for (let i = 0; i < path.length; i += 3) most = Math.max(most, long ? -path[i + 1] : path[i]); return most; }).sort((a, b) => a - b);
  return worst[Math.min(worst.length - 1, Math.ceil(share * worst.length) - 1)];
}
