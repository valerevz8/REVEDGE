import type { ReactNode } from "react";
import { moveAt, type Horizon } from "../../../lib/risk/math";

/** A curve through every point that never overshoots between them. */
export function smooth(points: Array<[number, number]>) {
  if (points.length < 3) return points.map(([a, b], i) => `${i ? "L" : "M"}${a} ${b}`).join("");
  const n = points.length, slope = points.slice(1).map(([a, b], i) => (b - points[i][1]) / (a - points[i][0] || 1));
  const at = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return points.map(([a, b], i) => { if (!i) return `M${a.toFixed(1)} ${b.toFixed(1)}`; const [c, d] = points[i - 1], w = (a - c) / 3; return `C${(c + w).toFixed(1)} ${(d + at[i - 1] * w).toFixed(1)} ${(a - w).toFixed(1)} ${(b - at[i] * w).toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}`; }).join("");
}

/** The lean is drawn eight times as large as it is, or 53% against 47% could not be seen. The page says so and prints both numbers. */
const ZOOM = 8;
export const leanOf = (up: number) => Math.max(0.2, Math.min(1.8, 1 + (up - 0.5) * ZOOM));

/**
 * One capsule per step of the horizon. The pale part is the price range that holds 8 out of 10 outcomes, true to the
 * price axis. The solid part shows the lean: its green end grows and its red end shrinks as a rise becomes likelier.
 */
export function Capsules({ h, up, price, nowX, endX, y, small, label }: { h: Pick<Horizon, "sigma" | "ends">; up: number; price: number; nowX: number; endX: number; y: (price: number) => number; small: boolean; /** The two chances, printed at the last capsule. */ label: [string, string] | null }): ReactNode {
  const n = small ? 6 : 8, slot = (endX - nowX) / n, w = Math.min(28, slot * 0.5), at = (move: number) => y(price * Math.exp(move));
  const half = (moveAt(h, 0.5, 0.75) - moveAt(h, 0.5, 0.25)) / 2, green = leanOf(up), far = [moveAt(h, up, 0.9), moveAt(h, up, 0.1)] as const;
  return Array.from({ length: n }, (_, i) => {
    const t = Math.sqrt((i + 1) / n), x = nowX + slot * (i + 0.6), top = at(far[0] * t), low = at(far[1] * t), one = at(half * green * t), two = at(-half * (2 - green) * t);
    return (
      <g key={i}>
        <rect className="far" x={x - w / 2} y={top} width={w} height={low - top} rx={w / 2} />
        <rect className="near" x={x - w / 2} y={one} width={w} height={Math.max(w * 0.6, two - one)} rx={Math.min(w / 2, Math.max(w * 0.6, two - one) / 2)} />
        {label && i === n - 1 && <><text className="up" x={x + w / 2} y={top - 10} textAnchor="end">{label[0]}</text><text className="down" x={x + w / 2} y={low + 20} textAnchor="end">{label[1]}</text></>}
      </g>
    );
  });
}
