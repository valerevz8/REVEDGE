"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { AssetForecast } from "../../../lib/forecast/forecast";
import { coneChart, ticks } from "../../lib/cone";
import { clock, day, money, signed } from "../../lib/copy";
import { Choice, Term } from "./ui";

const BAR = 4 * 60 * 60 * 1000;
const SPANS = { "18": 18, "42": 42, "180": 180 } as const;
type Span = keyof typeof SPANS;

/** Price so far and the tested range for the next 24 hours, on one time scale. */
export default function PriceChart({ data, closedAt, live, event, id }: { data: AssetForecast; closedAt: string; live?: { price: number; change: number }; event?: { title: string; utcMs: number } | null; id: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [span, setSpan] = useState<Span>("42");
  const [step, setStep] = useState<number | null>(null); // candles from now: below 0 is the past
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const small = width < 560;
  const height = small ? 290 : 440;
  const right = small ? 58 : 74;
  const start = Date.parse(closedAt);
  const g = width ? coneChart(data.history, SPANS[span], data.price, data.low, data.high, { width, height, right, top: 18, bottom: 30 }) : null;

  const point = (e: PointerEvent<SVGSVGElement>) => {
    if (!g) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const raw = (x - g.now) / g.slot;
    setStep(raw < 0 ? Math.max(-g.bars.length, Math.floor(raw)) : Math.min(6, Math.max(0.5, Math.round(raw * 4) / 4)));
  };

  const past = g && step !== null && step < 0 ? g.bars[g.bars.length + step] : null;
  const ahead = g && step !== null && step > 0 ? step : null;
  const stamp = (t: number) => `${day(t, id)}, ${clock(t)}`;
  const eventStep = event ? (event.utcMs - start) / BAR : null;
  const days = g ? g.bars.map((_, i) => start - (g.bars.length - 1 - i) * BAR).flatMap((t, i) => (new Date(t + 7 * 3600_000).getUTCHours() < 4 ? [{ t, i }] : [])) : [];
  const skip = span === "180" ? (small ? 10 : 5) : span === "42" && small ? 2 : 1;

  return (
    <div className="hv-chart">
      <div className="hv-chart-top">
        <div className="hv-price" aria-live="off">
          {past ? <><b>{money(past[0], id)}</b><span>{stamp(start + (step! + 1) * BAR)}<em>{id ? "tinggi" : "high"} {money(past[1], id)}</em><em>{id ? "rendah" : "low"} {money(past[2], id)}</em></span></>
            : ahead ? <><b className="gold">{money(g!.edge(ahead, -1), id)} – {money(g!.edge(ahead, 1), id)}</b><span>{id ? "Perkiraan" : "Expected by"} {stamp(start + ahead * BAR)}</span></>
            : <><b>{money(live?.price ?? data.price, id)}</b><span>{live ? <em className={live.change >= 0 ? "up" : "down"}>{signed(live.change, id)} {id ? "dalam 24 jam" : "in 24 hours"}</em> : null}</span></>}
        </div>
        <Choice<Span> label={id ? "Panjang grafik" : "Chart length"} value={span} onChange={(v) => { setSpan(v); setStep(null); }} options={[{ value: "18", label: id ? "3 hari" : "3 days" }, { value: "42", label: id ? "7 hari" : "7 days" }, { value: "180", label: id ? "30 hari" : "30 days" }]} />
      </div>
      <div ref={frame} className="hv-frame" style={{ height }}>
        {g && (
          <svg width={width} height={height} role="img" aria-label={id ? `Grafik ${data.asset}. Harga ${money(data.price, id)}, perkiraan rentang 24 jam ${money(data.low, id)} sampai ${money(data.high, id)}.` : `${data.asset} chart. Price ${money(data.price, id)}, expected 24-hour range ${money(data.low, id)} to ${money(data.high, id)}.`}
            onPointerMove={point} onPointerDown={point} onPointerLeave={() => setStep(null)}>
            {ticks(g.domain).filter((v) => [data.low, data.high].every((edge) => Math.abs(g.y(v) - g.y(edge)) > 15)).map((v) => <g key={v}><path className="grid" d={`M0 ${g.y(v)}H${g.end}`} /><text className="axis" x={g.end + 8} y={g.y(v) + 4}>{money(v, id)}</text></g>)}
            {days.filter((_, i) => i % skip === 0).map(({ t, i }) => <text key={t} className="axis" x={Math.max(18, g.x(i))} y={height - 8} textAnchor="middle">{day(t, id)}</text>)}
            <g key={`${data.asset}-${span}`} className="cone">
              <path className="cone-fill" d={g.cone} />
              <path className="cone-edge" d={g.upper} /><path className="cone-edge" d={g.lower} />
            </g>
            {span === "180" ? <path className="line" d={g.line} /> : g.bars.map((bar, i) => {
              const open = i ? g.bars[i - 1][0] : bar[0], rise = bar[0] >= open;
              const top = g.y(Math.max(open, bar[0])), bottom = g.y(Math.min(open, bar[0])), body = Math.max(2, g.slot * 0.58);
              return <g key={i} className={rise ? "up" : "down"}><path d={`M${g.x(i)} ${g.y(bar[1])}V${g.y(bar[2])}`} /><rect x={g.x(i) - body / 2} y={top} width={body} height={Math.max(1.5, bottom - top)} rx={Math.min(1.5, body / 4)} /></g>;
            })}
            <path className="now" d={`M${g.now} 12V${height - 30}`} />
            {eventStep !== null && eventStep > 0 && eventStep <= 6 && <g className="mark"><path d={`M${g.at(eventStep)} 12V${height - 30}`} /><circle cx={g.at(eventStep)} cy={12} r="4" /></g>}
            <circle className="dot" cx={g.now} cy={g.y(data.price)} r="4.5" />
            <text className="edge" x={g.end + 8} y={g.y(data.high) + 4}>{money(data.high, id)}</text>
            <text className="edge" x={g.end + 8} y={g.y(data.low) + 4}>{money(data.low, id)}</text>
            {step !== null && <g className="cursor">
              <path d={`M${past ? g.x(g.bars.length + step) : g.at(step)} 12V${height - 30}`} />
              {past ? <circle cx={g.x(g.bars.length + step)} cy={g.y(past[0])} r="4" /> : ahead ? [1, -1].map((side) => <circle key={side} cx={g.at(ahead)} cy={g.y(g.edge(ahead, side as 1 | -1))} r="4" />) : null}
            </g>}
          </svg>
        )}
      </div>
      <p className="hv-chart-note">
        {id ? <>Area emas: <Term k="range">perkiraan rentang harga</Term> 24 jam ke depan. Geser di grafik untuk melihat angkanya.</> : <>Gold area: <Term k="range">expected price range</Term> for the next 24 hours. Move across the chart for exact numbers.</>}
        {event && eventStep !== null && eventStep > 0 && eventStep <= 6 ? ` ${id ? "Garis tegak menandai" : "The upright line marks"} ${event.title}.` : ""}
      </p>
    </div>
  );
}
