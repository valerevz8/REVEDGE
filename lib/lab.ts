import { asOf, clamp, fit, macroSeries, mean, sd, sigmoid, type Daily } from "./forecast/model";
import { loadDaily } from "./forecast/data";
import { binanceKlines } from "./halver/binance";
import { yahooChart } from "./market/yahoo";
import { RELEASES } from "./calendar/releases";
import { memo } from "./store";

const DAY = 86_400_000;
type B = { t: number; o: number; h: number; l: number; c: number; v: number; tb: number };
const HOLD = Date.parse("2025-01-01T00:00:00Z");
export const COINS = ["BTC", "ETH", "SOL", "BNB"], POOL = ["BTC", "ETH", "SOL", "BNB", "XRP", "ADA", "DOGE", "LTC", "LINK", "TRX", "AVAX", "BCH"];
const Y: Record<string, string> = { GOLD: "GC=F", EURUSD: "EURUSD=X", GBPUSD: "GBPUSD=X", USDJPY: "JPY=X", SPX: "^GSPC", NASDAQ: "^IXIC", DXY: "DX-Y.NYB", USDIDR: "IDR=X" };

const coin = (s: string) => memo(`lab-${s}`, 3600_000, async (): Promise<B[]> => {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const pages = await Promise.all([0, 1, 2, 3].map((i) => { const endTime = today - 1 - i * 1000 * DAY; return binanceKlines({ symbol: `${s}USDT`, interval: "1d", limit: 1000, startTime: endTime - 1000 * DAY + 1, endTime }).catch(() => []); }));
  const seen = new Map<number, B>();
  for (const r of pages.flat()) seen.set(+r[0], { t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5], tb: +r[9] });
  return [...seen.values()].filter((b) => b.c > 0).sort((a, b) => a.t - b.t);
});
const other = (a: string) => memo(`lab-${a}`, 3600_000, async (): Promise<B[]> => { const { bars, running, offset } = await yahooChart(Y[a], "20y", "1d"); return bars.filter((b) => new Date(b.t + offset).toISOString().slice(0, 10) !== running && ![0, 6].includes(new Date(b.t + offset + 7200_000).getUTCDay())).map((b) => ({ t: b.t, o: b.c, h: b.h, l: b.l, c: b.c, v: b.v, tb: 0 })); });
const macro = () => memo("lab-macro", 3600_000, async () => {
  const [dxy, ndx, us10y, vix] = await Promise.all(["DX-Y.NYB", "^IXIC", "^TNX", "^VIX"].map((s) => loadDaily(s, "20y")));
  const fng: Daily[] = await fetch("https://api.alternative.me/fng/?limit=0&format=json", { signal: AbortSignal.timeout(9000) }).then((r) => r.json()).then((j) => j.data.map((d: any) => ({ t: +d.timestamp * 1000, c: +d.value })).sort((a: Daily, b: Daily) => a.t - b.t)).catch(() => []);
  const stable: Daily[] = await fetch("https://stablecoins.llama.fi/stablecoincharts/all", { signal: AbortSignal.timeout(9000) }).then((r) => r.json()).then((j) => j.map((d: any) => ({ t: +d.date * 1000, c: +d.totalCirculatingUSD?.peggedUSD }))).catch(() => []);
  return { dxy, ndx, us10y, vix, fng, stable };
});

const NAMES = ["ma20", "m1", "m7", "range30", "flow", "rel", "dxy5", "ndx5", "y5", "vix5", "m3", "m28", "m90", "ma200", "yearhigh", "volratio", "volume", "fng", "fng7", "stable7", "stable30", "ndx1", "vixlevel", "weekend", "btc1", "mon"] as const;
const SETS: Record<string, string[]> = {
  now: ["ma20", "m1", "m7", "range30", "flow", "rel", "dxy5", "ndx5", "y5", "vix5"],
  slow: ["m28", "m90", "ma200", "yearhigh"], fast: ["m1", "m3", "m7"], mood: ["fng", "fng7"], money: ["stable7", "stable30"], macro: ["dxy5", "ndx5", "y5", "vix5", "ndx1", "vixlevel"], vol: ["volratio", "volume", "m1"],
  all: [...NAMES],
};
type R = { a: string; t: number; c: number; x: Record<string, number>; y: number[] };
async function rows(a: string, ahead: number[]): Promise<R[]> {
  const isCoin = POOL.includes(a), bars = isCoin ? await coin(a) : await other(a), m = await macro(), ref = isCoin ? await coin(a === "BTC" ? "ETH" : "BTC") : [], refAt = new Map(ref.map((b, i) => [b.t, i]));
  const s = { dxy: macroSeries(m.dxy, 5), ndx: macroSeries(m.ndx, 5), y: macroSeries(m.us10y, 5), vix: macroSeries(m.vix, 5), n1: macroSeries(m.ndx, 1) };
  const level = (list: Daily[], wait = DAY) => list.map((d, i) => ({ readyAt: d.t + wait, c: d.c, i })), vixL = level(m.vix), fng = level(m.fng, 3600_000), st = level(m.stable);
  const lr = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) : 0)), out: R[] = [];
  let e20 = bars[0].c;
  bars.forEach((b, i) => {
    e20 += (b.c - e20) * (2 / 21); if (i < 210) return;
    const at = b.t + DAY, v = sd(lr.slice(i - 59, i + 1)); if (!(v > 0)) return;
    const back = (n: number) => clamp(Math.log(b.c / bars[i - n].c) / (v * Math.sqrt(n)), -3, 3), w = bars.slice(i - 29, i + 1), hi = Math.max(...w.map((x) => x.h)), lo = Math.min(...w.map((x) => x.l)), yr = Math.max(...bars.slice(Math.max(0, i - 364), i + 1).map((x) => x.h));
    const sh = (n: number) => { const l = bars.slice(i - n + 1, i + 1), V = l.reduce((q, x) => q + x.v, 0); return V > 0 ? l.reduce((q, x) => q + x.tb, 0) / V : 0.5; }, fl = isCoin ? bars.slice(i - 29, i + 1).map((x) => (x.v ? x.tb / x.v : 0.5)) : [], vols = bars.slice(i - 29, i + 1).map((x) => Math.log(x.v || 1));
    const j = refAt.get(b.t), rel = j !== undefined && j > 7 ? Math.log(ref[j].c / ref[j - 7].c) - Math.log(b.c / bars[i - 7].c) : 0, r1 = j ? Math.log(ref[j].c / ref[j - 1].c) : 0;
    const f = asOf(fng, at), f7 = f && fng[f.i - 7], q = asOf(st, at), d = new Date(at).getUTCDay();
    const ndx = asOf(s.ndx, at), ma200 = mean(bars.slice(i - 199, i + 1).map((x) => x.c));
    const x: Record<string, number> = {
      ma20: clamp(Math.log(b.c / e20) / (v * Math.sqrt(20)), -3, 3), m1: back(1), m3: back(3), m7: back(isCoin ? 7 : 5), m28: back(isCoin ? 28 : 21), m90: back(isCoin ? 90 : 63), ma200: clamp(Math.log(b.c / ma200) / (v * Math.sqrt(200)), -3, 3), yearhigh: clamp(Math.log(b.c / yr) / (v * Math.sqrt(200)), -4, 0),
      range30: hi > lo ? ((b.c - lo) / (hi - lo)) * 2 - 1 : 0, flow: isCoin ? clamp((sh(1) - mean(fl)) / (sd(fl) || 1), -3, 3) : 0, rel: clamp(rel / (v * Math.sqrt(7)), -3, 3), btc1: clamp(r1 / v, -3, 3),
      dxy5: asOf(s.dxy, at)?.z ?? 0, ndx5: ndx?.z ?? 0, y5: asOf(s.y, at)?.z ?? 0, vix5: asOf(s.vix, at)?.z ?? 0, ndx1: asOf(s.n1, at)?.z ?? 0, vixlevel: clamp(((asOf(vixL, at)?.c ?? 18) - 18) / 8, -2, 4),
      volratio: Math.log(sd(lr.slice(i - 9, i + 1)) / v + 1e-6), volume: clamp((Math.log(b.v || 1) - mean(vols)) / (sd(vols) || 1), -3, 3),
      fng: f ? (f.c - 50) / 25 : 0, fng7: f && f7 ? (f.c - f7.c) / 15 : 0, stable7: q && st[q.i - 7] ? clamp((q.c / st[q.i - 7].c - 1) * 100, -3, 3) : 0, stable30: q && st[q.i - 30] ? clamp((q.c / st[q.i - 30].c - 1) * 30, -3, 3) : 0,
      weekend: d === 0 || d === 6 ? 1 : 0, mon: d === 1 ? 1 : 0,
    };
    out.push({ a, t: at, c: b.c, x, y: ahead.map((n) => (bars[i + n] ? (bars[i + n].c > b.c ? 1 : 0) : NaN)) });
  });
  return out;
}

type S = { t: number; p: number; b: number; y: number };
function report(list: S[], n: number) {
  if (!list.length) return "-";
  const ll = (p: number, y: number) => -Math.log(Math.max(1e-6, y ? p : 1 - p)), gain = list.map((s) => ll(s.b, s.y) - ll(s.p, s.y)), g = mean(gain), se = (sd(gain) / Math.sqrt(list.length)) * Math.sqrt(n), rose = mean(list.map((s) => s.y));
  const hit = (l: S[]) => (l.length ? (mean(l.map((s) => (s.p >= 0.5 === (s.y === 1) ? 1 : 0))) * 100).toFixed(1) : "-"), lean = (e: number) => { const l = list.filter((s) => Math.abs(s.p - 0.5) >= e); return `${hit(l)}/${l.length}`; };
  return `${hit(list)} n${list.length} up${(rose * 100).toFixed(1)} g${(g * 1000).toFixed(1)} t${(g / (se || 1)).toFixed(1)} |3 ${lean(0.03)} |6 ${lean(0.06)} |10 ${lean(0.1)}`;
}
/** Quarterly walk-forward; targets not yet known at the refit are left out. */
function walk(all: R[], a: string, k: number, n: number, set: string[], o: { win?: number; prior?: number; blend?: boolean }) {
  const own = all.filter((r) => r.a === a && !Number.isNaN(r.y[k])), out: S[] = [], start = own[Math.min(500, Math.floor(own.length * 0.25))]?.t ?? 0, vec = (r: R, s = set) => s.map((q) => r.x[q]);
  for (let from = start; from < Date.now(); from += 91 * DAY) {
    const cut = from - (n * 1.5 + 1) * DAY, train = all.filter((r) => r.t <= cut && (!o.win || r.t > cut - o.win * DAY) && !Number.isNaN(r.y[k])), test = own.filter((r) => r.t >= from && r.t < from + 91 * DAY);
    if (train.length < 200 || !test.length) continue;
    const pool = new Set(train.map((r) => r.a)).size, w = n * (1 + (pool - 1) * 0.6), mine = train.filter((r) => r.a === a), base = (mean(mine.map((r) => r.y[k])) * mine.length + 0.5 * 100 * n) / (mine.length + 100 * n);
    const score = (m: ReturnType<typeof fit>, x: number[]) => m.w[0] + x.reduce((s, v, j) => s + (m.w[j + 1] * (v - m.mean[j])) / m.sd[j], 0);
    const models = o.blend ? set.map((q) => ({ s: [q], m: fit(train.map((r) => vec(r, [q])), train.map((r) => r.y[k]), w, o.prior) })) : [{ s: set, m: fit(train.map((r) => vec(r)), train.map((r) => r.y[k]), w, o.prior) }];
    for (const r of test) out.push({ t: r.t, b: base, y: r.y[k], p: sigmoid(mean(models.map(({ s, m }) => score(m, vec(r, s))))) });
  }
  return out;
}
const split = (l: S[], n: number) => ({ dev: report(l.filter((s) => s.t < HOLD), n), hold: report(l.filter((s) => s.t >= HOLD), n) });

export async function directions(a: string, span: number, pooled: boolean) {
  const isCoin = POOL.includes(a), ahead = isCoin ? [1, 3, 7] : [1, 3, 5], own = await rows(a, ahead), n = ahead[span];
  const many = pooled ? (await Promise.all((isCoin ? POOL : Object.keys(Y)).map((s) => (s === a ? own : rows(s, ahead))))).flat() : own;
  const res: Record<string, unknown> = { from: new Date(own[0].t).toISOString().slice(0, 10), rows: many.length };
  const run = (name: string, set: string[], o = {}) => { res[name] = split(walk(many, a, span, n, set, o), n); };
  for (const s of Object.keys(SETS)) run(s, SETS[s]);
  run("now-2y", SETS.now, { win: 730 }); run("all-2y", SETS.all, { win: 730 }); run("all-tight", SETS.all, { prior: 0.05 }); run("blend", SETS.all, { blend: true }); run("slow+money", [...SETS.slow, ...SETS.money]);
  const rule = (name: string, f: (r: R) => boolean) => { res[name] = split(own.filter((r) => !Number.isNaN(r.y[span])).slice(300).map((r) => ({ t: r.t, y: r.y[span], b: 0.5, p: f(r) ? 0.55 : 0.45 })), n); };
  rule("rule-ma200", (r) => r.x.ma200 > 0); rule("rule-m28", (r) => r.x.m28 > 0); rule("rule-reverse1", (r) => r.x.m1 < 0); rule("rule-up", () => true);
  return res;
}

/** What can be known at the start of a day about how rough it will be. */
export async function gate(a: string) {
  const isCoin = POOL.includes(a), bars = isCoin ? await coin(a) : await other(a), lr = bars.map((b, i) => (i ? Math.log(b.c / bars[i - 1].c) : 0)), day = (t: number) => new Date(t).toISOString().slice(0, 10);
  const on = new Map<string, string>(); for (const [k, l] of Object.entries(RELEASES)) for (const d of l) on.set(d, (on.get(d) ?? "") + k + " ");
  const med = (l: number[]) => [...l].sort((x, y) => x - y)[l.length >> 1], out: Array<{ t: number; pace: number; ev: string; shock: number; wk: boolean; size: number; both: boolean; out1: boolean; close: number }> = [];
  for (let i = 260; i + 1 < bars.length; i += 1) {
    let ew = 0, ws = 0; for (let j = 0; j < 30; j += 1) { const w = 0.85 ** j; ew += w * lr[i - j] ** 2; ws += w; }
    const now = Math.sqrt(ew / ws), year = sd(lr.slice(i - 251, i + 1)), month = sd(lr.slice(i - 20, i + 1)), s = Math.sqrt(0.6 * now ** 2 + 0.2 * month ** 2 + 0.2 * year ** 2), nx = bars[i + 1], c = bars[i].c, tr = (b: B, p: number) => Math.log(Math.max(b.h, p) / Math.min(b.l, p)), usual = med(bars.slice(i - 251, i + 1).map((b, k, l) => (k ? tr(b, l[k - 1].c) : tr(b, b.c))));
    const st = year; // a fixed "ordinary" stop: one usual day of this year
    out.push({ t: nx.t, pace: s / year, ev: on.get(day(nx.t + (isCoin ? 0 : 7200_000))) ?? "", shock: Math.abs(lr[i]) / s, wk: isCoin && [0, 6].includes(new Date(nx.t).getUTCDay()), size: tr(nx, c) / usual, both: Math.log(nx.h / c) > st * 0.6 && Math.log(c / nx.l) > st * 0.6, out1: Math.max(Math.log(nx.h / c), Math.log(c / nx.l)) > 2 * st, close: Math.abs(Math.log(nx.c / c)) / year });
  }
  const show = (l: typeof out) => (l.length < 15 ? `n${l.length}` : `n${l.length} size${med(l.map((r) => r.size)).toFixed(2)} >1.5x${(mean(l.map((r) => +(r.size > 1.5))) * 100).toFixed(0)}% >2x${(mean(l.map((r) => +(r.size > 2))) * 100).toFixed(0)}% <0.6x${(mean(l.map((r) => +(r.size < 0.6))) * 100).toFixed(0)}% both${(mean(l.map((r) => +r.both)) * 100).toFixed(0)}% 2sd${(mean(l.map((r) => +r.out1)) * 100).toFixed(0)}%`);
  const cuts = [0, 0.7, 0.85, 1, 1.15, 1.35, 1.6, 9], from23 = out.filter((r) => r.t > Date.parse("2023-02-01")), part = (l: typeof out) => ({ all: show(l), ...Object.fromEntries(cuts.slice(1).map((hi, i) => [`pace<${hi}`, show(l.filter((r) => r.pace >= cuts[i] && r.pace < hi))])) });
  return { dev: part(out.filter((r) => r.t < HOLD)), hold: part(out.filter((r) => r.t >= HOLD)), events: Object.fromEntries(["CPI", "FOMC", "NFP", "PPI"].map((k) => [k, show(from23.filter((r) => r.ev.includes(k)))])), none: show(from23.filter((r) => !r.ev)), weekend: show(from23.filter((r) => r.wk)), weekday: show(from23.filter((r) => !r.wk && !r.ev)), shock2: show(from23.filter((r) => r.shock > 2)), shock3: show(from23.filter((r) => r.shock > 3)) };
}
