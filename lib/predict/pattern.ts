/**
 * Chart patterns, found the same way every time. Swing highs and lows are joined by two lines; how those lines run
 * decides the name. Nothing here looks ahead: a swing counts only once three candles on its right have confirmed it.
 */
export const SHAPES = ["ascending", "descending", "symmetric", "risingWedge", "fallingWedge", "range", "channelUp", "channelDown", "doubleTop", "doubleBottom", "headShoulders", "inverseHead", "bullFlag", "bearFlag"] as const;
export type Shape = (typeof SHAPES)[number];
/** The side the textbook expects. What really happened is measured separately. */
export const BOOK: Record<Shape, -1 | 0 | 1> = { ascending: 1, descending: -1, symmetric: 0, risingWedge: -1, fallingWedge: 1, range: 0, channelUp: -1, channelDown: 1, doubleTop: -1, doubleBottom: 1, headShoulders: -1, inverseHead: 1, bullFlag: 1, bearFlag: -1 };

export type Candle3 = { h: number; l: number; c: number };
/** From candle, price, to candle, price. */
export type Line = [number, number, number, number];
export type Found = { shape: Shape; from: number; at: number; upper: Line; lower: Line; /** A close beyond one of these ends the pattern. */ up: number; down: number; /** Candles where price turned at a line. */ highs: number[]; lows: number[] };
type Point = [i: number, v: number];

const SIDE = 3, LOOK = 90, FRESH = 20;
/** Confirmed swing points, each with the candle at which it became known. */
export function swings(bars: Candle3[]) {
  const highs: Point[] = [], lows: Point[] = [];
  for (let i = SIDE; i < bars.length - SIDE; i += 1) {
    let top = true, low = true;
    for (let k = 1; k <= SIDE; k += 1) { if (bars[i - k].h > bars[i].h || bars[i + k].h >= bars[i].h) top = false; if (bars[i - k].l < bars[i].l || bars[i + k].l <= bars[i].l) low = false; }
    if (top) highs.push([i, Math.log(bars[i].h)]);
    if (low) lows.push([i, Math.log(bars[i].l)]);
  }
  return { highs, lows };
}
function through(points: Point[]) {
  const n = points.length, mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const slope = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / points.reduce((s, p) => s + (p[0] - mx) ** 2, 0), at = (i: number) => my + slope * (i - mx);
  return { slope, at, off: Math.max(...points.map((p) => Math.abs(p[1] - at(p[0])))) };
}

class Reader {
  private highs: Point[]; private lows: Point[]; private lc: number[]; private lh: number[]; private ll: number[]; private wide: number[] = [0];
  constructor(private bars: Candle3[]) {
    ({ highs: this.highs, lows: this.lows } = swings(bars));
    this.lc = bars.map((b) => Math.log(b.c)); this.lh = bars.map((b) => Math.log(b.h)); this.ll = bars.map((b) => Math.log(b.l));
    bars.forEach((_, i) => this.wide.push(this.wide[i] + this.lh[i] - this.ll[i]));
  }
  /** The latest swings known at candle i. */
  known(i: number) {
    const cut = (list: Point[]) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m][0] <= i - SIDE) lo = m + 1; else hi = m; } return list.slice(Math.max(0, lo - 6), lo).filter((p) => p[0] >= i - LOOK); };
    return { highs: cut(this.highs), lows: cut(this.lows) };
  }
  at(i: number): Found | null {
    if (i < 40) return null;
    const a = (this.wide[i + 1] - this.wide[i - 29]) / 30, { highs, lows } = this.known(i), { lc } = this;
    if (!(a > 0)) return null;
    return this.heads(i, a, highs, lows, 1) ?? this.heads(i, a, highs, lows, -1) ?? this.twice(i, a, highs, 1) ?? this.twice(i, a, lows, -1) ?? this.lines(i, a, highs, lows, lc);
  }
  private low(from: number, to: number, s: 1 | -1): Point { const list = s > 0 ? this.ll : this.lh; let best = from; for (let k = from; k <= to; k += 1) if (s * list[k] < s * list[best]) best = k; return [best, list[best]]; }
  private stays(from: number, to: number, cap: number, s: 1 | -1) { for (let k = from; k <= to; k += 1) if (s * this.lc[k] > s * cap) return false; return true; }
  private made(shape: Shape, i: number, upper: Line, lower: Line, highs: number[], lows: number[]): Found | null {
    const e = Math.exp, line = (l: Line): Line => [l[0], e(l[1]), l[2], e(l[3])];
    // Price has to be inside: a pattern that is already broken is not forming.
    if (!(this.lc[i] < upper[3] && this.lc[i] > lower[3])) return null;
    return { shape, from: Math.min(upper[0], lower[0]), at: i, upper: line(upper), lower: line(lower), up: e(upper[3]), down: e(lower[3]), highs, lows };
  }
  /** Two tops at the same height (s = 1), or two bottoms (s = -1). */
  private twice(i: number, a: number, tops: Point[], s: 1 | -1): Found | null {
    if (tops.length < 2) return null;
    const [p, q] = tops.slice(-2), gap = q[0] - p[0];
    if (gap < 8 || gap > 60 || q[0] < i - 15 || Math.abs(p[1] - q[1]) > 0.6 * a) return null;
    const mid = this.low(p[0], q[0], s), cap = s * Math.max(s * p[1], s * q[1]), before = this.low(Math.max(0, p[0] - 40), p[0], s);
    if (s * (cap - mid[1]) < 3 * a || s * (p[1] - before[1]) < 3 * a || !this.stays(p[0], i, cap, s)) return null;
    const top: Line = [p[0], cap, i, cap], neck: Line = [mid[0], mid[1], i, mid[1]];
    return s > 0 ? this.made("doubleTop", i, top, neck, [p[0], q[0]], [mid[0]]) : this.made("doubleBottom", i, neck, top, [mid[0]], [p[0], q[0]]);
  }
  /** Head and shoulders (s = 1) or its mirror (s = -1). */
  private heads(i: number, a: number, highs: Point[], lows: Point[], s: 1 | -1): Found | null {
    const tops = s > 0 ? highs : lows;
    if (tops.length < 3) return null;
    const [l, h, r] = tops.slice(-3), even = (r[0] - h[0]) / (h[0] - l[0]);
    if (even < 0.4 || even > 2.5 || r[0] < i - 15 || h[0] - l[0] < 5 || r[0] - h[0] < 5 || s * (h[1] - l[1]) < 0.8 * a || s * (h[1] - r[1]) < 0.8 * a || Math.abs(l[1] - r[1]) > 1.2 * a) return null;
    const one = this.low(l[0], h[0], s), two = this.low(h[0], r[0], s);
    if (Math.abs(one[1] - two[1]) > 1.5 * a || s * (h[1] - (one[1] + two[1]) / 2) < 3 * a || !this.stays(r[0], i, r[1], s)) return null;
    const neck = through([one, two]), low: Line = [one[0], one[1], i, neck.at(i)], cap: Line = [r[0], r[1], i, r[1]];
    if (Math.abs(neck.at(i) - (one[1] + two[1]) / 2) > 1.5 * a) return null;
    return s > 0 ? this.made("headShoulders", i, cap, low, [l[0], h[0], r[0]], [one[0], two[0]]) : this.made("inverseHead", i, low, cap, [one[0], two[0]], [l[0], h[0], r[0]]);
  }
  /** Two lines with at least five turns between them. */
  private lines(i: number, a: number, highs: Point[], lows: Point[], lc: number[]): Found | null {
    let best: { score: number; found: Found } | null = null;
    for (const nh of [4, 3, 2]) for (const nl of [4, 3, 2]) {
      if (nh + nl < 5 || highs.length < nh || lows.length < nl) continue;
      const hp = highs.slice(-nh), lp = lows.slice(-nl), from = Math.min(hp[0][0], lp[0][0]), span = i - from, score = nh + nl + span / 100;
      // Both lines have to start around the same time, or one of them hangs in empty space.
      if (span < 14 || Math.abs(hp[0][0] - lp[0][0]) > 0.35 * span || (best && score <= best.score) || Math.min(hp[nh - 1][0], lp[nl - 1][0]) < i - FRESH - 10 || Math.max(hp[nh - 1][0], lp[nl - 1][0]) < i - FRESH) continue;
      const u = through(hp), d = through(lp), h0 = u.at(from) - d.at(from), h1 = u.at(i) - d.at(i);
      if (u.off > 0.5 * a || d.off > 0.5 * a || h1 < 0.6 * a || h0 < 2 * a) continue;
      let inside = true;
      for (let k = from; k < i && inside; k += 1) inside = lc[k] <= u.at(k) + 0.35 * a && lc[k] >= d.at(k) - 0.35 * a;
      if (!inside) continue;
      const tall = (h0 + h1) / 2, su = u.slope * span, sd = d.slope * span, flat = (s: number) => Math.abs(s) < 0.3 * tall, ratio = h1 / h0;
      let shape: Shape | null = ratio < 0.65 ? (flat(su) && sd > 0 ? "ascending" : flat(sd) && su < 0 ? "descending" : su < 0 && sd > 0 ? "symmetric" : su > 0 && sd > 0 ? "risingWedge" : su < 0 && sd < 0 ? "fallingWedge" : null)
        : ratio < 1.5 ? (flat(su) && flat(sd) ? "range" : su > 0 && sd > 0 ? "channelUp" : su < 0 && sd < 0 ? "channelDown" : null) : null;
      if (!shape) continue;
      // A short pause right after a sharp run is a flag.
      if (span <= 30) {
        const start = Math.max(0, from - 20);
        if ((shape === "channelDown" || shape === "range" || shape === "fallingWedge") && u.at(from) - this.low(start, from, 1)[1] > 3 * tall) shape = "bullFlag";
        else if ((shape === "channelUp" || shape === "range" || shape === "risingWedge") && this.low(start, from, -1)[1] - d.at(from) > 3 * tall) shape = "bearFlag";
      }
      const found = this.made(shape, i, [hp[0][0], u.at(hp[0][0]), i, u.at(i)], [lp[0][0], d.at(lp[0][0]), i, d.at(i)], hp.map((p) => p[0]), lp.map((p) => p[0]));
      if (found) best = { score, found };
    }
    return best && best.found;
  }
}

/** What the chart shows at one candle: a pattern still forming, or one that broke within the last six candles. */
export type State = { found: Found; broke: -1 | 0 | 1; /** Candle it broke at. */ when: number };
export function track(bars: Candle3[], from = 40): Array<State | null> {
  const reader = new Reader(bars), out: Array<State | null> = new Array(bars.length).fill(null);
  let now = null as State | null;
  for (let i = from; i < bars.length; i += 1) {
    const held: State | null = now, c = bars[i].c;
    if (held && !held.broke && (c > held.found.up || c < held.found.down)) now = { found: held.found, broke: c > held.found.up ? 1 : -1, when: i };
    if (now?.broke && i - now.when < 6) { out[i] = now; continue; }
    const found = reader.at(i);
    now = found && { found, broke: 0, when: i };
    out[i] = now;
  }
  return out;
}
/** For the direction test: the side that is in play, and a number that names the pattern. */
export const leanOf = (s: State | null) => (s ? s.broke || BOOK[s.found.shape] : 0);
export const codeOf = (s: State | null) => (s ? SHAPES.indexOf(s.found.shape) + 1 + (s.broke > 0 ? 100 : s.broke < 0 ? 200 : 0) : null);
export const decode = (code: number): { shape: Shape; broke: -1 | 0 | 1 } => ({ shape: SHAPES[(code % 100) - 1], broke: code > 200 ? -1 : code > 100 ? 1 : 0 });

/** One past pattern: what it was, when, how close price stood to the upper level (0 to 1), which side broke first, and whether price was higher later. */
export type Past = [shape: number, t: number, place: number, up: 0 | 1, later: Array<0 | 1 | null>];
export function history(bars: Array<Candle3 & { end: number }>, states: Array<State | null>, wait: number, ahead: number[]): Past[] {
  const out: Past[] = [];
  let shape = "", seen = -99;
  states.forEach((s, i) => {
    if (!s || s.broke) return;
    const fresh = s.found.shape !== shape || i - seen > 12;
    seen = i; if (!fresh) return;
    shape = s.found.shape;
    const { up, down } = s.found, c = bars[i].c;
    for (let k = i + 1; k <= Math.min(bars.length - 1, i + wait); k += 1) if (bars[k].c > up || bars[k].c < down) { out.push([SHAPES.indexOf(s.found.shape), bars[i].end, Number((Math.log(c / down) / Math.log(up / down)).toFixed(3)), bars[k].c > up ? 1 : 0, ahead.map((n) => (bars[i + n] ? (bars[i + n].c > c ? 1 : 0) : null))]); break; }
  });
  return out;
}

/** Higher highs and higher lows make an uptrend, lower ones a downtrend. The levels are the nearest swings around price. */
export function outline(bars: Candle3[]) {
  const recent = bars.slice(-120), { highs, lows } = swings(recent), c = recent[recent.length - 1].c, [h1, h2] = highs.slice(-2).map((p) => p[1]), [l1, l2] = lows.slice(-2).map((p) => p[1]);
  const above = highs.map((p) => Math.exp(p[1])).filter((v) => v > c), below = lows.map((p) => Math.exp(p[1])).filter((v) => v < c);
  return { trend: h2 > h1 && l2 > l1 ? 1 as const : h2 < h1 && l2 < l1 ? -1 as const : 0 as const, resistance: above.length ? Math.min(...above) : null, support: below.length ? Math.max(...below) : null };
}

const PULL = 60;
export type Lesson = { /** How far the nearer level is really favoured: 1 as pure chance would have it, 0 not at all. */ near: number; shapes: Array<{ edge: number; n: number; up: number | null }> };
const base = (place: number, near: number) => 0.5 + near * (place - 0.5);
/**
 * Price that wanders without a pattern reaches the nearer level first. How strongly is measured, and so is how much each
 * pattern shifts that, pulled to zero while examples are few.
 */
export function learn(past: Past[]): Lesson {
  let xy = 0, xx = 0;
  for (const [, , place, y] of past) { xy += (place - 0.5) * (y - 0.5); xx += (place - 0.5) ** 2; }
  const near = Math.max(0, Math.min(1, (xy + 0.7) / (xx + 1))), sum = new Array(SHAPES.length).fill(0), n = [...sum], up = [...sum];
  for (const [k, , place, y] of past) { sum[k] += y - base(place, near); n[k] += 1; up[k] += y; }
  return { near, shapes: SHAPES.map((_, k) => ({ edge: sum[k] / (n[k] + PULL), n: n[k], up: n[k] ? up[k] / n[k] : null })) };
}
export const chanceUp = (lesson: Lesson, shape: number, place: number) => Math.max(0.05, Math.min(0.95, base(place, lesson.near) + lesson.shapes[shape].edge));

export type Judged = { /** Patterns tested. */ n: number; /** The likelier side broke first. */ hit: number; /** Average gap between the stated and the real share. */ gap: number };
/** Tested in order of time, each stretch judged with what earlier patterns taught. */
export function judge(past: Past[]): Judged {
  const list = [...past].sort((a, b) => a[1] - b[1]), first = Math.floor(list.length * 0.35), tally = Array.from({ length: 10 }, () => ({ said: 0, was: 0 }));
  let hit = 0, lesson = learn(list.slice(0, first));
  for (let i = first; i < list.length; i += 1) {
    if ((i - first) % 25 === 0) lesson = learn(list.slice(0, i));
    const [k, , place, y] = list[i], p = chanceUp(lesson, k, place), b = tally[Math.min(9, Math.floor(p * 10))];
    if (p >= 0.5 === (y === 1)) hit += 1;
    b.said += p; b.was += y;
  }
  const n = Math.max(1, list.length - first);
  return { n, hit: hit / n, gap: tally.reduce((s, b) => s + Math.abs(b.said - b.was), 0) / n };
}
