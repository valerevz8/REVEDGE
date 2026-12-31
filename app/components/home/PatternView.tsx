"use client";

import { useEffect, useRef, useState } from "react";
import { price as priceText, type Asset } from "../../../lib/assets";
import type { Structure } from "../../../lib/predict/structure";
import { day, num, shapeName, shapeText } from "../../lib/copy";

const big = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The candles with the pattern drawn on them, the way a trader would mark it by hand. */
function Chart({ s, resistance, support, asset, id }: { s: Structure; resistance: number | null; support: number | null; asset: Asset; id: boolean }) {
  const holder = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  useEffect(() => {
    if (!holder.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  const small = width < 600, bars = small ? s.bars.slice(-70) : s.bars, cut = s.bars.length - bars.length, f = s.found, height = small ? 240 : 320, right = 74, n = bars.length;
  const levels = f ? [f.up, f.down] : [resistance, support].filter((v): v is number => v !== null), near = levels.filter((v) => Math.abs(v / bars[n - 1][0] - 1) < 0.25);
  const lo = Math.min(...bars.map((b) => b[2]), ...near), hi = Math.max(...bars.map((b) => b[1]), ...near), slot = (width - right) / n;
  const x = (i: number) => slot * (i - cut + 0.5), y = (v: number) => 12 + (1 - (v - lo) / (hi - lo)) * (height - 24), body = Math.max(1.5, slot * 0.6);
  const line = (l: [number, number, number, number]) => { const from = Math.max(l[0], cut), v = l[1] + ((l[3] - l[1]) * (from - l[0])) / Math.max(1, l[2] - l[0]); return <path d={`M${x(from)} ${y(v)}L${x(l[2])} ${y(l[3])}`} />; };
  // Two labels that would touch are pushed apart.
  const tags = near.map((v) => ({ v, top: y(v), up: f ? v === f.up : v === resistance }));
  if (tags.length === 2 && Math.abs(tags[0].top - tags[1].top) < 16) { const mid = (tags[0].top + tags[1].top) / 2; tags[0].top = mid - 8; tags[1].top = mid + 8; }
  return (
    <div className="hv-shape" ref={holder} style={{ height }}>
      {width > 0 && <svg width={width} height={height} role="img" aria-label={f ? shapeName(f.shape, id) : id ? "Belum ada pola jelas" : "No clear pattern"}>
        {bars.map((b, i) => { const open = i ? bars[i - 1][0] : b[0], up = b[0] >= open; return <g key={b[3]} className={up ? "up" : "down"}><path d={`M${x(i + cut)} ${y(b[1])}V${y(b[2])}`} /><rect x={x(i + cut) - body / 2} y={y(Math.max(open, b[0]))} width={body} height={Math.max(1, Math.abs(y(open) - y(b[0])))} /></g>; })}
        {f && <g className="lines">{line(f.upper)}{line(f.lower)}</g>}
        {f && [...f.highs.map((i) => [i, 1] as const), ...f.lows.map((i) => [i, 2] as const)].filter(([i]) => i >= cut).map(([i, side]) => <circle key={`${i}-${side}`} cx={x(i)} cy={y(s.bars[i][side])} r="4" />)}
        {near.map((v) => <path key={v} className="level" d={`M${x(s.bars.length - (f ? 1 : small ? 24 : 34))} ${y(v)}H${width - right + 6}`} />)}
        {tags.map((t) => <text key={t.v} x={width - right + 10} y={t.top + 4} className={t.up ? "up" : "down"}>{priceText(t.v, asset, id)}</text>)}
      </svg>}
    </div>
  );
}

export default function PatternView({ s, live, asset, id }: { s: Structure; /** Price right now. */ live?: number; asset: Asset; id: boolean }) {
  const now = live ?? s.bars[s.bars.length - 1][0], sizes = s.bars.slice(-40).map((b) => (b[1] - b[2]) / b[0]).sort((a, b) => a - b),
    // A level closer than one ordinary candle says nothing: price is already there.
    least = sizes[sizes.length >> 1] ?? 0, above = s.turns.highs.filter((v) => v > now * (1 + least)), below = s.turns.lows.filter((v) => v < now * (1 - least)), resistance = above.length ? Math.min(...above) : null, support = below.length ? Math.max(...below) : null;
  const f = s.found, money = (v: number) => priceText(v, asset, id), pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const trend = s.trend > 0 ? (id ? "Uptrend, higher high dan higher low" : "Uptrend, higher highs and higher lows") : s.trend < 0 ? (id ? "Downtrend, lower high dan lower low" : "Downtrend, lower highs and lower lows") : id ? "Sideways" : "Sideways";
  const rows: Array<[string, string, string?]> = [];
  if (f) {
    if (f.chance === null) rows.push([id ? `${f.broke > 0 ? "Breakout" : "Breakdown"} di` : `Broke ${f.broke > 0 ? "up" : "down"} at`, money(f.broke > 0 ? f.up : f.down), f.broke > 0 ? "up" : "down"]);
    rows.push([id ? "Pola ini sebelumnya" : "This pattern before", f.n >= 20 && f.rose !== null ? (id ? `${num(f.n, id, 0)} kali, ${pct(f.rose)} breakout ke atas` : `${num(f.n, id, 0)} times, ${pct(f.rose)} broke up`) : id ? `Baru ${f.n} contoh` : `Only ${f.n} examples`]);
    if (f.chance !== null) rows.push([id ? "Backtest breakout" : "Breakout backtest", id ? `win rate ${pct(s.tested.hit)} dari ${num(s.tested.n, id, 0)} pola` : `${pct(s.tested.hit)} win rate, ${num(s.tested.n, id, 0)} patterns`, "gold"]);
  }
  rows.push([id ? "Struktur" : "Structure", trend, s.trend > 0 ? "up" : s.trend < 0 ? "down" : undefined]);
  if (!f) { if (resistance !== null) rows.push(["Resistance", money(resistance)]); if (support !== null) rows.push(["Support", money(support)]); }
  return (
    <div className="hv-cols hv-pattern">
      <section className="hv-block">
        <div className="hv-block-head"><h3>{id ? "Pola di chart" : "Chart pattern"}</h3><span className="hv-tf">{s.daily ? "1D" : "4H"}, {id ? "sejak" : "since"} {day(s.bars[0][3], id)}</span></div>
        <Chart s={s} resistance={resistance} support={support} asset={asset} id={id} />
      </section>
      <section className="hv-block">
        <h4>{f ? big(shapeName(f.shape, id)) : id ? "Belum ada pola jelas" : "No clear pattern"}</h4>
        <p className="hv-say">{f ? `${shapeText(f.shape, id)} ${f.chance === null ? (id ? "Polanya sudah selesai." : "The pattern is complete.") : ""}` : id ? "Trendline-nya belum valid. Pakai support dan resistance terdekat dulu." : "The trendlines are not valid yet. Use the nearest support and resistance."}</p>
        {f && f.chance !== null && <div className="hv-split">
          <div><p>{id ? "Peluang breakout ke atas" : "Breakout odds"}</p><b className="up">{pct(f.chance)}</b><span>{id ? "di atas" : "above"} {money(f.up)}</span></div>
          <div><p>{id ? "Peluang breakdown" : "Breakdown odds"}</p><b className="down">{pct(1 - f.chance)}</b><span>{id ? "di bawah" : "below"} {money(f.down)}</span></div>
          <div className="hv-odds-bar" aria-hidden="true"><i style={{ width: `${f.chance * 100}%` }} /></div>
        </div>}
        <dl className="hv-rows">{rows.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>
      </section>
    </div>
  );
}
