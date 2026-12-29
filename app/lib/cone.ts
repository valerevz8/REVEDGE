/** Geometry of the price chart with its 24-hour range, shared by the page and the shareable image. */
export type Candle = [close: number, high: number, low: number];
export type Shape = { width: number; height: number; right: number; top: number; bottom: number };

const HORIZON = 6; // candles in 24 hours

export function coneChart(history: Candle[], shown: number, price: number, low: number, high: number, box: Shape) {
  const bars = history.slice(-shown);
  const reach = Math.log(high / price);
  const lo = Math.min(low, ...bars.map((b) => b[2])), hi = Math.max(high, ...bars.map((b) => b[1]));
  const pad = (hi - lo) * 0.06;
  const inner = box.width - box.right;
  const slot = inner / (bars.length + HORIZON);
  const y = (value: number) => box.top + (1 - (value - (lo - pad)) / (hi - lo + pad * 2)) * (box.height - box.top - box.bottom);
  /** Right edge of candle i; the forecast starts at the right edge of the last one. */
  const x = (i: number) => slot * (i + 0.5);
  const now = slot * bars.length;
  const edge = (step: number, side: 1 | -1) => price * Math.exp(side * reach * Math.sqrt(step / HORIZON));
  const steps = Array.from({ length: 25 }, (_, i) => (i / 24) * HORIZON);
  const at = (step: number) => now + slot * step;
  const point = (px: number, py: number) => `${px.toFixed(1)} ${py.toFixed(1)}`;
  const upper = steps.map((s) => point(at(s), y(edge(s, 1))));
  const lower = steps.map((s) => point(at(s), y(edge(s, -1))));
  return {
    bars, slot, inner, now, x, y, at, edge,
    end: at(HORIZON),
    line: bars.map((b, i) => `${i ? "L" : "M"}${point(x(i), y(b[0]))}`).join("") + `L${point(now, y(price))}`,
    cone: `M${upper.join("L")}L${[...lower].reverse().join("L")}Z`,
    upper: `M${upper.join("L")}`, lower: `M${lower.join("L")}`,
    domain: [lo - pad, hi + pad] as const,
  };
}

/** Round price levels for the axis. */
export function ticks([lo, hi]: readonly [number, number], count = 4) {
  const raw = (hi - lo) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}
