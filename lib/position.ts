import { isAsset, type Asset } from "./assets";

/** What an account keeps: the positions someone watches, so they show up on every device. Nothing else is stored here. */
export type SavedPosition = { key: string; asset: Asset; side: "long" | "short"; entry: number; stop: number; target: number; leverage: number; savedAt: number; /** Chance of the stop within 24 hours when it was saved. */ chance: number; size?: string; /** The same size in US dollars. */ dollars?: number };
export const MOST_POSITIONS = 10;

const good = (v: unknown, most = 1e15): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < most;
/** Keeps only fields HALVER knows, in the shape it expects; anything else sent along is dropped. */
export function cleanPositions(value: unknown): SavedPosition[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((p): SavedPosition[] => {
    if (!p || !isAsset(p.asset) || (p.side !== "long" && p.side !== "short") || ![p.entry, p.stop, p.target].every((v) => good(v)) || !good(p.leverage, 1001) || !good(p.savedAt)) return [];
    const key = String(p.key).slice(0, 40), chance = typeof p.chance === "number" && p.chance >= 0 && p.chance <= 1 ? p.chance : 0;
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ key, asset: p.asset, side: p.side, entry: p.entry, stop: p.stop, target: p.target, leverage: p.leverage, savedAt: p.savedAt, chance, ...(typeof p.size === "string" ? { size: p.size.slice(0, 24) } : {}), ...(good(p.dollars, 1e12) ? { dollars: p.dollars } : {}) }];
  }).slice(0, MOST_POSITIONS);
}
