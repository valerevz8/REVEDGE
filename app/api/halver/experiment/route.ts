import { NextResponse } from "next/server";
import { loadBars, loadDaily } from "../../../../lib/forecast/data";
import { buildRows, walkForward, fit, predict, FEATURES } from "../../../../lib/forecast/model";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const bars = Number(new URL(request.url).searchParams.get("bars") ?? 11000);
  const t0 = Date.now();
  const [btc, eth, dxy, ndx, us10y] = await Promise.all([loadBars("BTCUSDT", bars), loadBars("ETHUSDT", bars), loadDaily("DX-Y.NYB", "10y"), loadDaily("^IXIC", "10y"), loadDaily("^TNX", "10y")]);
  const t1 = Date.now();
  const out: any = { n: [btc.length, eth.length, dxy.length, ndx.length, us10y.length], load: t1 - t0 };
  for (const [name, a, b] of [["BTC", btc, eth], ["ETH", eth, btc]] as const) {
    const rows = buildRows({ bars: a, other: b, dxy, ndx, us10y });
    for (const h of [6, 18, 42]) {
      const byT = new Map(rows.map((r) => [r.t, r.close]));
      const u = rows.map((r) => ({ r, l: byT.get(r.t + h * 14400000) })).filter((e) => e.l !== undefined);
      const m = fit(u.map((e) => e.r.x), u.map((e) => (e.l! > e.r.close ? 1 : 0)), h);
      const last = rows[rows.length - 1];
      const r = walkForward(rows, h);
      out[`${name}_${h * 4}h`] = r && { days: Math.round((r.to - r.from) / 864e5), ind: r.independent, hit: +r.hitRate.toFixed(4), up: +r.upRate.toFixed(4), brier: +r.brier.toFixed(5), strong: r.strong, buckets: r.buckets.map((b) => [b.from, b.n, +b.predicted.toFixed(3), +b.actual.toFixed(3)]), w: Object.fromEntries(["base", ...FEATURES].map((f, i) => [f, +m.w[i].toFixed(3)])), now: +predict(m, last.x).up.toFixed(4) };
    }
  }
  out.ms = Date.now() - t1;
  return NextResponse.json(out);
}
