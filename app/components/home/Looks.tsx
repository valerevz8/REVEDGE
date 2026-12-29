import type { CSSProperties, ReactNode } from "react";
import { chanceBelow, moveAt, type Horizon } from "../../../lib/risk/math";

/** Four ways to draw the same chances. The page keeps one of them once it is chosen. */
export const LOOKS = ["kabut", "kapsul", "bukit", "batang"] as const;
export type Look = (typeof LOOKS)[number];

type Props = {
  look: Look; h: Pick<Horizon, "sigma" | "ends">; up: number; price: number; nowX: number; endX: number; /** Vertical limits of the plot. */ top: number; floor: number;
  y: (price: number) => number; /** Shown next to a bar. */ pct: (share: number) => string; small: boolean;
};

const STEPS = [0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10, 15].map((v) => v / 100);
/** A curve through every point that never overshoots between them. */
export function smooth(points: Array<[number, number]>) {
  if (points.length < 3) return points.map(([a, b], i) => `${i ? "L" : "M"}${a} ${b}`).join("");
  const n = points.length, slope = points.slice(1).map(([a, b], i) => (b - points[i][1]) / (a - points[i][0] || 1));
  const at = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return points.map(([a, b], i) => { if (!i) return `M${a.toFixed(1)} ${b.toFixed(1)}`; const [c, d] = points[i - 1], w = (a - c) / 3; return `C${(c + w).toFixed(1)} ${(d + at[i - 1] * w).toFixed(1)} ${(a - w).toFixed(1)} ${(b - at[i] * w).toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}`; }).join("");
}

export function Future({ look, h, up, price, nowX, endX, top, floor, y, pct, small }: Props): ReactNode {
  const wide = endX - nowX, at = (move: number) => y(price * Math.exp(move));
  if (look === "kabut") {
    // Many thin layers on top of each other: dense where price often ends, nothing where it rarely does.
    const layers = 40, steps = 22;
    return <g filter="url(#hv-soft)" mask="url(#hv-melt)">{Array.from({ length: layers }, (_, i) => {
      const q = 0.5 * ((i + 0.5) / layers) ** 1.35, hi = moveAt(h, up, 1 - q), lo = moveAt(h, up, q);
      const edge = (m: number) => Array.from({ length: steps + 1 }, (_, k): [number, number] => { const t = k / steps; return [nowX + wide * t, at(m * Math.sqrt(t))]; });
      const upper = edge(hi), lower = edge(lo).reverse();
      return <path key={i} d={`M${upper.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L")}L${lower.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L")}Z`} fillOpacity={0.05} />;
    })}</g>;
  }
  if (look === "kapsul") {
    const n = small ? 6 : 8, slot = wide / n, w = Math.min(26, slot * 0.46);
    const pill = (i: number, a: number, b: number, className: string) => { const t = (i + 1) / n, one = at(moveAt(h, up, b) * Math.sqrt(t)), two = at(moveAt(h, up, a) * Math.sqrt(t)), tall = Math.max(w, two - one); return <rect className={className} x={nowX + slot * (i + 0.62) - w / 2} y={(one + two) / 2 - tall / 2} width={w} height={tall} rx={w / 2} />; };
    return Array.from({ length: n }, (_, i) => <g key={i}>{pill(i, 0.1, 0.9, "far")}{pill(i, 0.25, 0.75, "near")}</g>);
  }
  if (look === "bukit") {
    // The curve is averaged over a third of a usual move, so it shows the shape and not the noise of the sample.
    const width = h.sigma * 0.42, dense = (m: number) => { let s = 0; for (let k = -4; k <= 4; k += 1) { const c = m + (k * width) / 4; s += (chanceBelow(h, up, c + width / 2) - chanceBelow(h, up, c - width / 2)) * (5 - Math.abs(k)); } return s; };
    const rows = 90, list = Array.from({ length: rows + 1 }, (_, i) => { const py = top + ((floor - top) * i) / rows, m = -h.sigma * 3.1 + (h.sigma * 6.2 * (rows - i)) / rows; return { py: at(m), v: dense(m), m, raw: py }; }).filter((r) => r.py >= top - 1 && r.py <= floor + 1);
    const most = Math.max(...list.map((r) => r.v)), reach = wide * 0.74, line = list.map((r) => `${(endX - (r.v / most) * reach).toFixed(1)} ${r.py.toFixed(1)}`).join("L");
    return <><path d={`M${endX} ${list[0].py.toFixed(1)}L${line}L${endX} ${list[list.length - 1].py.toFixed(1)}Z`} className="hill" mask="url(#hv-melt)" /><path d={`M${line}`} className="ridge" /></>;
  }
  // Rows of equal height, like a volume profile, but for where price may end instead of where it traded.
  const rows = small ? 5 : 6, step = STEPS.reduce((best, s) => (Math.abs(s - (h.sigma * 2.1) / rows) < Math.abs(best - (h.sigma * 2.1) / rows) ? s : best));
  const bars = Array.from({ length: rows * 2 }, (_, i) => { const from = (rows - 1 - i) * step, to = from + step, low = i === rows * 2 - 1 ? 0 : chanceBelow(h, up, Math.log(1 + from)), high = i === 0 ? 1 : chanceBelow(h, up, Math.log(1 + to)); return { from, to, chance: high - low }; });
  const most = Math.max(...bars.map((b) => b.chance)), room = wide - (small ? 44 : 58);
  return bars.map((b) => { const one = at(Math.log(1 + b.to)), two = at(Math.log(1 + b.from)), tall = two - one - 3; return <g key={b.from}><rect x={nowX + 14} y={one + 1.5} width={Math.max(4, (b.chance / most) * room)} height={tall} rx={Math.min(8, tall / 2)} style={{ "--o": 0.42 + 0.58 * (b.chance / most) } as CSSProperties} /><text x={nowX + 14 + Math.max(4, (b.chance / most) * room) + 7} y={(one + two) / 2 + 4.5}>{pct(b.chance)}</text></g>; });
}
