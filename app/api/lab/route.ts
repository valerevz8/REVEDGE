import { NextRequest, NextResponse } from "next/server";
import { COINS } from "../../../lib/assets";
import { loadBars, loadDaily } from "../../../lib/forecast/data";
import { buildRows, fit, macroSeries, predict, type Bar } from "../../../lib/forecast/model";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
const cl = (v: number, m = 3) => Math.max(-m, Math.min(m, Number.isFinite(v) ? v : 0));
const roll = (a: number[], n: number) => { const s = [0]; for (const v of a) s.push(s[s.length - 1] + v); return a.map((_, i) => (i + 1 >= n ? s[i + 1] - s[i + 1 - n] : NaN)); };
const zs = (a: number[], n: number) => { const c = a.map((v) => (Number.isFinite(v) ? v : 0)), m = roll(c, n), q = roll(c.map((v) => v * v), n); return a.map((v, i) => { const mu = m[i] / n, sd = Math.sqrt(Math.max(1e-12, q[i] / n - mu * mu)); return cl((v - mu) / sd, 4); }); };
const ema = (a: number[], n: number) => { const k = 2 / (n + 1); let e = a[0]; return a.map((v) => (e = v * k + e * (1 - k))); };
type R = { t: number; g: Record<string, number[]>; y: Record<string, number | null>; big: Record<string, number>; f: Record<string, number>; end: number };
function rows(bars: Bar[], other: Bar[], m: any): R[] {
  const c = bars.map((b) => Math.log(b.c)), r = c.map((v, i) => (i ? v - c[i - 1] : 0)), v = bars.map((b) => b.v), d = bars.map((b) => 2 * b.tb - b.v);
  const yr = roll(r.map((x) => x * x), 2190), V = [6, 18, 42].map((n) => roll(v, n)), D = [1, 6, 18, 42].map((n) => (n === 1 ? d : roll(d, n)));
  const cz = [zs(D[0].map((x, i) => x / v[i]), 180), zs(D[1].map((x, i) => x / V[0][i]), 360), zs(D[2].map((x, i) => x / V[1][i]), 360), zs(D[3].map((x, i) => x / V[2][i]), 720)];
  const v180 = roll(v, 180), e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200);
  const up = ema(r.map((x) => Math.max(0, x)), 27), dn = ema(r.map((x) => Math.max(0, -x)), 27);
  const st = bars.map((b, i) => { if (i < 14) return .5; let h = -1e9, l = 1e9; for (let k = i - 13; k <= i; k++) { h = Math.max(h, bars[k].h); l = Math.min(l, bars[k].l); } return (b.c - l) / (h - l || 1); }), k3 = roll(st, 3).map((x) => x / 3), d3 = roll(k3.map((x) => x || 0), 3).map((x) => x / 3);
  const pk = bars.map((b) => Math.log(b.h / b.l) ** 2 / (4 * Math.LN2)), P = [1, 6, 42, 180].map((n) => roll(pk, n).map((x) => x / n * 6));
  const base = new Map(buildRows({ bars, other, ...m }).map((q) => [q.t, q.x])), out: R[] = [];
  for (let i = 2300; i < bars.length; i++) {
    const s = Math.sqrt(yr[i] / 2190 * 6), t = bars[i].t + 144e5, x = base.get(t); if (!x || !(s > 0)) continue;
    let h = -1e9, l = 1e9; for (let k = i - 18; k < i; k++) { h = Math.max(h, bars[k].h); l = Math.min(l, bars[k].l); }
    const M = (n: number) => cl((c[i] - c[i - n]) / (s * Math.sqrt(n / 6))), bo = bars[i].c > h ? 1 : bars[i].c < l ? -1 : 0, vv = cl(Math.log(V[0][i] / 6 / (v180[i] / 180)));
    const at = new Date(t), H = Math.floor(at.getUTCHours() / 4), wd = at.getUTCDay(), g = { vol: [...P.map((q) => Math.log(Math.max(.02, Math.sqrt(q[i]) / s))), wd % 6 === 0 ? 1 : 0, wd === 5 && H >= 4 ? 1 : 0, ...[0, 1, 2, 3, 4].map((k) => (H === k ? 1 : 0))], cvd: [cz[0][i], cz[1][i], cz[2][i], cz[3][i]], div: [cz[1][i] - M(6), cz[3][i] - M(42)], osc: [st[i] - .5, k3[i] - .5, k3[i] - d3[i], up[i] / (up[i] + dn[i]) - .5], ema: [cl((c[i] - e20[i]) / s), cl((e20[i] - e50[i]) / s), cl((c[i] - e200[i]) / s / 2)], brk: [bo, bo * vv, M(1) * vv], mom: [M(1), M(6), M(18), M(42)], macro: x.slice(6, 9), rel: [x[5]], struct: [x[9]] };
    const y: any = {}, big: any = {};
    for (const [n, K, key] of [[6, 1.5, "d1"], [18, 2.5, "d3"]] as const) { let res: number | null = null; if (i + n < bars.length) for (let k = i + 1; k <= i + n; k++) { const a = Math.log(bars[k].h) - c[i] >= K * s, b = c[i] - Math.log(bars[k].l) >= K * s; if (a || b) { res = a && b ? (bars[k].c > bars[i].c ? 1 : 0) : a ? 1 : 0; break; } } else res = null; y[key] = res; big[key] = res === null ? 0 : 1; }
    out.push({ t, g, y, big, end: i + 6 < bars.length ? (c[i + 6] - c[i]) / s : NaN, f: { c1: cz[0][i], c6: cz[1][i], c18: cz[2][i], c42: cz[3][i], m1: M(1), m6: M(6), m18: M(18), m42: M(42), st: k3[i], vv, bo, hi: bars[i].c > h ? 1 : 0, lo: bars[i].c < l ? 1 : 0, e: Math.sign(e20[i] - e50[i]) } });
  }
  return out;
}
const auc = (p: Array<[number, number]>) => { const s = [...p].sort((a, b) => a[0] - b[0]); let r = 0, n1 = 0; s.forEach(([, y], i) => { if (y) { r += i + 1; n1++; } }); const n0 = s.length - n1; return (r - n1 * (n1 + 1) / 2) / (n1 * n0); };
const N = (v: number) => Number(v.toFixed(3));
export async function GET(q: NextRequest) {
  const n = Number(q.nextUrl.searchParams.get("n")) || 14000, [bars, dxy, ndx, us10y] = await Promise.all([Promise.all(COINS.map((a) => loadBars(`${a}USDT`, n))), loadDaily("DX-Y.NYB", "10y"), loadDaily("^IXIC", "10y"), loadDaily("^TNX", "10y")]);
  const per = bars.map((b, i) => rows(b, bars[i === 0 ? 1 : 0], { dxy, ndx, us10y })), all = per.flat().sort((a, b) => a.t - b.t), out: any = { n: all.length, from: new Date(all[0].t), macro: [dxy.length, ndx.length, us10y.length] };
  const names = Object.keys(all[0].g), sets: Record<string, string[]> = Object.fromEntries([...names.map((k) => [k, [k]]), ["all", names], ["cvd+brk+ema", ["cvd", "brk", "ema"]], ["cvd+div+osc+macro", ["cvd", "div", "osc", "macro"]]]);
  if (q.nextUrl.searchParams.get("k") === "two") {
    const W: Record<string, string[]> = { size: ["vol"], "all": ["vol", ...names.filter((n) => n !== "vol" && n !== "rel" && n !== "struct")], nomacro: ["vol", "cvd", "osc", "ema", "brk", "mom"], core: ["vol", "cvd", "osc", "ema", "brk"], nocvd: ["vol", "osc", "ema", "brk", "mom"] };
    for (const key of [q.nextUrl.searchParams.get("h") ?? "d1"]) { const list = all.filter((r) => Number.isFinite(r.end)), T = list[0].t, E = list[list.length - 1].t, ahead = key === "d1" ? 6 : 18; const isUp = (r: R) => (r.y[key] === 1 ? 1 : 0), isDn = (r: R) => (r.y[key] === 0 ? 1 : 0); out[key] = { up: N(list.filter(isUp).length / list.length), dn: N(list.filter(isDn).length / list.length) };
      for (const [name, gs] of Object.entries(W).filter(([k]) => k === (q.nextUrl.searchParams.get("w") ?? "all"))) { const X = (r: R) => gs.flatMap((k) => r.g[k]), p: Array<[number, number, R]> = [];
        for (let f = 0; f < 5; f++) { const a = T + (E - T) * (.3 + f * .7 / 5), b = T + (E - T) * (.3 + (f + 1) * .7 / 5), tr = list.filter((r, i) => r.t < a - 3 * 864e5 && i % 3 === 0), te = list.filter((r) => r.t >= a && r.t < b), xs = tr.map(X), u = fit(xs, tr.map(isUp), ahead, .25, 5), d = fit(xs, tr.map(isDn), ahead, .25, 5); for (const r of te) p.push([predict(u, X(r)).up, predict(d, X(r)).up, r]); }
        const mid = T + (E - T) * .65, B = out[key], show = (s: typeof p) => { const g = (l: typeof p) => (l.length ? `${N(l.filter((x) => isUp(x[2])).length / l.length)}/${N(l.filter((x) => isDn(x[2])).length / l.length)}` : "-"); let last: Record<string, number> = {}, ep = 0; return `n${s.length} up/dn ${g(s)} [${g(s.filter((x) => x[2].t < mid))} ${g(s.filter((x) => x[2].t >= mid))}]`; };
        out[key][name] = { aucUp: N(auc(p.map((x) => [x[0], isUp(x[2])]))), aucDn: N(auc(p.map((x) => [x[1], isDn(x[2])]))), side: N(auc(p.filter((x) => x[2].y[key] !== null).map((x) => [Math.log(x[0] / x[1]), isUp(x[2])]))), base: show(p),
          up15: show(p.filter((x) => x[0] > 1.5 * B.up && x[0] / B.up > 1.25 * x[1] / B.dn)), up2: show(p.filter((x) => x[0] > 2 * B.up && x[0] / B.up > 1.25 * x[1] / B.dn)), dn15: show(p.filter((x) => x[1] > 1.5 * B.dn && x[1] / B.dn > 1.25 * x[0] / B.up)), dn2: show(p.filter((x) => x[1] > 2 * B.dn && x[1] / B.dn > 1.25 * x[0] / B.up)), dn2s: show(p.filter((x) => x[1] > 2 * B.dn && x[1] / B.dn > 1.6 * x[0] / B.up)), up2s: show(p.filter((x) => x[0] > 1.8 * B.up && x[0] / B.up > 1.6 * x[1] / B.dn)), both: show(p.filter((x) => x[0] + x[1] > 2 * (B.up + B.dn))) }; } }
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  }
  if (q.nextUrl.searchParams.get("k") !== "ev") for (const key of ["d1", "d3"]) {
    const list = all.filter((r) => r.y[key] !== null), T = list[0].t, E = list[list.length - 1].t, ahead = key === "d1" ? 6 : 18; out[key] = { big: list.length, up: N(list.filter((r) => r.y[key]).length / list.length) };
    for (const [name, gs] of Object.entries(sets)) {
      const p: Array<[number, number, number]> = [], X = (r: R) => gs.flatMap((k) => r.g[k]);
      for (let f = 0; f < 6; f++) { const a = T + (E - T) * (.35 + f * .65 / 6), b = T + (E - T) * (.35 + (f + 1) * .65 / 6), tr = list.filter((r) => r.t < a - 3 * 864e5), te = list.filter((r) => r.t >= a && r.t < b); if (tr.length < 200 || !te.length) continue; const m = fit(tr.map(X), tr.map((r) => r.y[key]!), ahead * 2, .15); for (const r of te) p.push([predict(m, X(r)).up, r.y[key]!, r.t]); }
      const mid = T + (E - T) * .675, hit = (w: number) => { const s = p.filter((x) => Math.abs(x[0] - .5) >= w); return [s.length, N(s.filter((x) => (x[0] > .5) === (x[1] === 1)).length / Math.max(1, s.length))]; };
      out[key][name] = { auc: N(auc(p as any)), halves: [N(auc(p.filter((x) => x[2] < mid) as any)), N(auc(p.filter((x) => x[2] >= mid) as any))], h03: hit(.03), h07: hit(.07), h12: hit(.12) };
    }
  }
  const ev: Record<string, [(f: any) => boolean, 1 | -1]> = {
    "cvd surge up (c6>2)": [(f) => f.c6 > 2, 1], "cvd surge down": [(f) => f.c6 < -2, -1], "cvd1>2.5 & price up": [(f) => f.c1 > 2.5 && f.m1 > .3, 1], "cvd1<-2.5 & price dn": [(f) => f.c1 < -2.5 && f.m1 < -.3, -1],
    "cvd up, price flat": [(f) => f.c6 > 1.5 && Math.abs(f.m6) < .3, 1], "cvd down, price flat": [(f) => f.c6 < -1.5 && Math.abs(f.m6) < .3, -1], "absorb: cvd dn, price up": [(f) => f.c18 < -1.5 && f.m18 > .5, 1], "absorb: cvd up, price dn": [(f) => f.c18 > 1.5 && f.m18 < -.5, -1],
    "breakout+cvd+vol": [(f) => f.hi && f.c6 > 1 && f.vv > .3, 1], "breakdown+cvd+vol": [(f) => f.lo && f.c6 < -1 && f.vv > .3, -1], "breakout, cvd weak": [(f) => f.hi && f.c6 < 0, 1], "stoch<.2 & cvd>1": [(f) => f.st < .2 && f.c6 > 1, 1], "stoch>.8 & cvd<-1": [(f) => f.st > .8 && f.c6 < -1, -1],
    "6 up: ema,cvd,mom,vol,brk": [(f) => f.e > 0 && f.c6 > .5 && f.c42 > 0 && f.m6 > .5 && f.vv > 0 && f.st > .6, 1], "6 down": [(f) => f.e < 0 && f.c6 < -.5 && f.c42 < 0 && f.m6 < -.5 && f.vv > 0 && f.st < .4, -1],
  };
  const mid = all[Math.floor(all.length / 2)].t; out.ev = {};
  for (const [name, [test, side]] of Object.entries(ev)) { const a = [0, 0, 0], h = [[0, 0], [0, 0]], z: number[] = []; for (const list of per) { let last = 0; for (const r of list) { if (!Number.isFinite(r.end) || r.t - last < 864e5 || !test(r.f)) continue; last = r.t; const y = r.y.d1; a[0]++; z.push(r.end * side); if (y !== null) { const ok = (y === 1) === (side === 1); a[ok ? 1 : 2]++; h[r.t < mid ? 0 : 1][ok ? 0 : 1]++; } } } out.ev[name] = `n${a[0]} big ${N((a[1] + a[2]) / a[0])} right ${N(a[1] / (a[1] + a[2]))} [${h.map(([x, y]) => N(x / (x + y))).join(" ")}] closed ${N(z.filter((x) => x > 0).length / z.length)}`; }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
