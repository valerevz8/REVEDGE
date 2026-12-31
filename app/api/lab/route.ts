import { NextRequest, NextResponse } from "next/server";
import { ASSET_KEYS, isCoin, type Asset } from "../../../lib/assets";
import { getBias } from "../../../lib/halver/bias";
import { binanceKlines } from "../../../lib/halver/binance";
import { getPlan } from "../../../lib/halver/plan";
import { getPredictions } from "../../../lib/predict/predict";
import { getRadar } from "../../../lib/risk/radar";
import { getDayTest, getRisk } from "../../../lib/risk/risk";
import { getBreakouts } from "../../../lib/risk/breakout";
import { getRecord } from "../../../lib/forecast/log";
import { loadDaily } from "../../../lib/forecast/data";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
const N = (v: number) => Number(v.toFixed(3)), clamp = (n: number, a = 0, b = 100) => Math.max(a, Math.min(b, n)), signed = (n: number, s: number) => clamp(50 + (n / s) * 50);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
async function long(symbol: string, interval: string, ms: number, bars: number) { const end = Math.floor(Date.now() / ms) * ms - 1, pages = Math.ceil(bars / 1000); const all = (await Promise.all(Array.from({ length: pages }, (_, i) => binanceKlines({ symbol, interval, limit: 1000, endTime: end - i * 1000 * ms, startTime: end - (i + 1) * 1000 * ms + 1 })))).flat(); const seen = new Map(all.map((r: any[]) => [Number(r[0]), { t: Number(r[0]), h: +r[2], l: +r[3], c: +r[4], v: +r[5], tb: +r[9], o: +r[1] }])); return [...seen.values()].sort((a, b) => a.t - b.t); }
async function one(a: Asset) {
  const take = async <T,>(f: () => Promise<T>) => { try { return await f(); } catch (e) { return String(e).slice(0, 60) as any; } };
  const [p, r, d, x, b, l] = await Promise.all([take(() => getPredictions(a)), take(() => getRisk(a)), take(() => getDayTest(a)), take(() => getRadar(a)), take(() => getBias(a)), take(() => getPlan(a))]);
  return { a, price: r.price, spans: p.spans && Object.fromEntries(Object.entries(p.spans).map(([k, s]: any) => { const done = s.calls.filter((c: any) => c.end !== undefined); return [k, [s.covered, s.wide.covered, s.tested.hit, s.tested.n, s.tested.rose, s.tested.picked?.n, s.tested.picked?.hit, `${done.filter((c: any) => c.inside).length}/${done.length}`, `live ${done.filter((c: any) => c.recorded).length}`]]; })), touch: r.horizons && Object.fromEntries(Object.entries(r.horizons).map(([k, h]: any) => [k, [N(h.report.error), N(h.report.zones), h.report.turn?.hit]])),
    day: d.levels && Object.values(d.levels).map((v: any) => [v.n, N(v.wild / Math.max(1, v.n))]), radar: x.test && Object.values(x.test.levels).map((v: any) => [v.days, v.real]), bias: b.test, plan: [l.up?.past, l.down?.past], struct: p.structure?.tested };
}
export async function GET(q: NextRequest) {
  const k = q.nextUrl.searchParams.get("k"), send = (o: unknown) => NextResponse.json(o, { headers: { "Cache-Control": "no-store" } });
  if (k === "assets") { const i = Number(q.nextUrl.searchParams.get("i")) || 0; return send(await Promise.all(ASSET_KEYS.slice(i, i + 2).map(one))); }
  if (k === "rest") { const [b, r] = await Promise.all([getBreakouts(), getRecord()]); return send({ breakout: b.report, record: { ...(r as any), entries: undefined, list: undefined } }); }
  if (k === "score") {
    const bars = 12000, [btc, eth, sol, dxy, tnx, ndx] = await Promise.all([long("BTCUSDT", "15m", 9e5, bars), long("ETHUSDT", "15m", 9e5, bars), long("SOLUSDT", "15m", 9e5, bars), loadDaily("DX-Y.NYB", "2y"), loadDaily("^TNX", "2y"), loadDaily("^IXIC", "2y")]);
    const E = new Map(eth.map((b) => [b.t, b.c])), S = new Map(sol.map((b) => [b.t, b.c])), last = (s: any[], t: number) => { let i = s.length - 1; while (i > 0 && s[i].t + 864e5 * .9 > t) i--; return i > 0 ? (s[i].c / s[i - 1].c - 1) * 100 : 0; };
    const rows: any[] = [];
    for (let i = 200; i + 96 < btc.length; i += 4) {
      const c = btc.slice(i - 95, i + 1), t = btc[i].t, close = btc[i].c, ch = (m: Map<number, number>) => { const a = m.get(t), b = m.get(t - 864e5); return a && b ? (a / b - 1) * 100 : 0; }, b24 = (close / btc[i - 96].c - 1) * 100, e = ch(E), s = ch(S), t3 = (e + s) / 2;
      const high = Math.max(...c.slice(0, -1).map((x) => x.h)), low = Math.min(...c.slice(0, -1).map((x) => x.l)), range = Math.max(1, high - low), hc = c.slice(-32).filter((x) => Math.abs(x.h - high) / high < .0015).length, lc = c.slice(-32).filter((x) => Math.abs(x.l - low) / low < .0015).length;
      const buy = clamp(45 + hc * 10 + Math.max(0, 20 - (high - close) / range * 100)), sell = clamp(45 + lc * 10 + Math.max(0, 20 - (close - low) / range * 100)), imb = Math.abs(buy - sell);
      const cl = c.map((x) => x.c), slow = median(cl.slice(-32)), trend = (median(cl.slice(-8)) - slow) / slow * 100, r16 = c.slice(-16), rh = Math.max(...r16.map((x) => x.h)), rl = Math.min(...r16.map((x) => x.l)), pos = rh === rl ? 50 : (close - rl) / (rh - rl) * 100;
      const fl = c.slice(-8).reduce((z, x) => z + 2 * x.tb - x.v, 0), bs = c.slice(-32, -8).reduce((z, x) => z + 2 * x.tb - x.v, 0), flow = signed(fl / Math.max(1, Math.abs(bs) / 3), 1), d = last(dxy, t), y = last(tnx, t), n = last(ndx, t);
      const cross = signed(((n - d - y) / 3 + (e + s + t3) / 3 + b24) / 3, 3), ms = signed(trend, 1.2), br = signed(t3, 2.5), vex = Math.round((78 * 25 + ms * 20 + clamp(100 - imb * .9) * 15 + flow * 15 + cross * 15 + br * 10) / 100), macro = signed((n - d - y) / 3, 1.5), align = signed((e + s + b24) / 3, 2.5), biasScore = Math.round((macro * .25 + ms * .2 + align * .2 + br * .15 + cross * .2 - 50) * 2);
      const checks = [true, imb >= 10, Math.abs(trend) >= .12, flow >= 58, Math.sign(b24) === Math.sign(e) && Math.sign(b24) === Math.sign(s), Math.sign(b24) === Math.sign(t3) && Math.abs(t3) >= .25, Math.sign(b24) === Math.sign(n - d - y), pos > 68 || pos < 32, vex >= 70].filter(Boolean).length;
      const next = btc.slice(i + 1, i + 97), f = (m: number) => (btc[i + m].c / close - 1) * 100; let first = 0; for (const x of next) { const u = x.h > high, w = x.l < low; if (u || w) { first = u && w ? 0 : u ? 1 : -1; break; } }
      const swept = next.some((x) => x.h > high || x.l < low), back = swept && next[95].c <= high && next[95].c >= low, whip = clamp(Math.round(clamp(35 + (100 - vex) * .2 + imb * .25)));
      rows.push({ t, vex, biasScore, checks, imb, buy, sell, risk: imb >= 30 || (Math.abs(trend) < .15 && vex < 65) ? 2 : imb >= 18 ? 1 : 0, f4: f(16), f24: f(96), first, swept, back, whip, trade: Math.round(clamp(vex * .55 + cross * .2 + flow * .15 + br * .1)) });
    }
    const g = (l: any[], side = (_: any) => 1) => ({ n: l.length, days: Math.round(l.length / 24), up4: N(l.filter((r) => r.f4 * side(r) > 0).length / Math.max(1, l.length)), up24: N(l.filter((r) => r.f24 * side(r) > 0).length / Math.max(1, l.length)), abs24: N(l.reduce((s, r) => s + Math.abs(r.f24), 0) / Math.max(1, l.length)), mean24: N(l.reduce((s, r) => s + r.f24 * side(r), 0) / Math.max(1, l.length)), back: N(l.filter((r) => r.back).length / Math.max(1, l.length)) });
    return send({ from: new Date(rows[0].t), all: g(rows), vex75: g(rows.filter((r) => r.vex >= 75)), vex60: g(rows.filter((r) => r.vex >= 60 && r.vex < 75)), vexlow: g(rows.filter((r) => r.vex < 60)), biasUp: g(rows.filter((r) => r.biasScore >= 12)), biasDown: g(rows.filter((r) => r.biasScore <= -12), () => -1), c7: g(rows.filter((r) => r.checks >= 7)), c7dir: g(rows.filter((r) => r.checks >= 7 && Math.abs(r.biasScore) >= 12), (r) => Math.sign(r.biasScore)), c5: g(rows.filter((r) => r.checks < 6)), whip: [[0, 45], [45, 50], [50, 100]].map(([a, b]) => { const l = rows.filter((r) => r.whip >= a && r.whip < b); return [a, l.length, N(l.reduce((s, r) => s + r.whip, 0) / Math.max(1, l.length)), g(l).back]; }), sweep: [0, 1, 2].map((x) => { const l = rows.filter((r) => r.risk === x); return [x, l.length, N(l.filter((r) => r.swept).length / Math.max(1, l.length)), g(l).back]; }), dense: (() => { const l = rows.filter((r) => r.buy !== r.sell && r.first); return [l.length, N(l.filter((r) => (r.buy > r.sell ? 1 : -1) === r.first).length / l.length)]; })(), near: (() => { const l = rows.filter((r) => r.first); return N(l.filter((r) => r.first > 0).length / l.length); })() });
  }
  return send({});
}
