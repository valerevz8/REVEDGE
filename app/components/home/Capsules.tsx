import type { ReactNode } from "react";
import { capsules } from "../../lib/chart";

export function Capsules({ small, label, ...rest }: Omit<Parameters<typeof capsules>[0], "n" | "widest"> & { small: boolean; /** The two chances, printed at the last capsule. */ label: [string, string] | null }): ReactNode {
  const list = capsules({ ...rest, n: small ? 6 : 8 });
  return list.map(({ x, width: w, top, low, one, tall }, i) => (
    <g key={i}>
      <rect className="far" x={x - w / 2} y={top} width={w} height={low - top} rx={w / 2} />
      <rect className="near" x={x - w / 2} y={one} width={w} height={tall} rx={Math.min(w, tall) / 2} />
      {label && i === list.length - 1 && <><text className="up" x={x + w / 2} y={top - 10} textAnchor="end">{label[0]}</text><text className="down" x={x + w / 2} y={low + 20} textAnchor="end">{label[1]}</text></>}
    </g>
  ));
}
