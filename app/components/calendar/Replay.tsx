"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { IMPACT, type ImpactType } from "../../../lib/calendar/impact";
import type { Recap } from "../../../lib/halver/recap";
import { day, num, signed } from "../../lib/copy";
import { sharedFetch } from "../../lib/shared-fetch";

/** Half hours in the day after a release. */
const END = 48;
const valueAt = (path: number[], t: number) => { const i = Math.min(Math.floor(t), path.length - 1), next = path[Math.min(i + 1, path.length - 1)]; return path[i] + (next - path[i]) * Math.min(1, t - i); };

/** How BTC moved in the 24 hours after earlier releases: play it, or drag through it. */
export default function Replay({ type, id }: { type: ImpactType; id: boolean }) {
  const usual = IMPACT[type], [recap, setRecap] = useState<Recap["rows"] | null>(null), [picked, setPicked] = useState(0), [t, setT] = useState(END), [playing, setPlaying] = useState(false), [width, setWidth] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let stop = false; sharedFetch(`/api/halver/recap?type=${type}`).then((r) => r.json()).then((d) => { if (!stop) setRecap(Array.isArray(d.rows) ? d.rows : []); }).catch(() => { if (!stop) setRecap([]); }); return () => { stop = true; }; }, [type]);
  const rows = (recap ?? []).filter((r) => r.moves.h24 != null && r.path.length > END).slice(0, 5), ready = rows.length > 0;
  useEffect(() => { const node = box.current; if (!node) return; const seen = new ResizeObserver(([e]) => { if (e.contentRect.width > 80) setWidth(Math.round(e.contentRect.width)); }); seen.observe(node); return () => seen.disconnect(); }, [ready]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = 0;
    const run = (now: number) => { const by = last ? (now - last) / 110 : 0; last = now; setT((old) => Math.min(END, old + by)); frame = requestAnimationFrame(run); };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => { if (playing && t >= END) setPlaying(false); }, [playing, t]);

  const head = <div className="re-play-head"><div><label>{id ? "Biasanya BTC gerak" : "BTC usually moves"}</label><strong className="re-usual">{num(usual.shock.m15, id, 1)}x</strong></div><p>{id ? `dibanding hari biasa, 15 menit pertama. Setelah 24 jam, BTC naik ${usual.up} dari ${usual.n} kali.` : `an ordinary day, in the first 15 minutes. After 24 hours BTC was higher ${usual.up} of ${usual.n} times.`}</p></div>;
  if (!ready) return <div className="re-box re-replay">{head}<span className="re-small">{recap === null ? (id ? "Memuat hasil sebelumnya…" : "Loading earlier results…") : id ? "Hasil sebelumnya belum bisa dimuat." : "Earlier results could not be loaded."}</span></div>;

  const height = 210, right = 52, top = 14, bottom = 24, plot = Math.max(1, width - right), x = (i: number) => (i / END) * plot, mine = rows[Math.min(picked, rows.length - 1)];
  // Scaled to the chosen release: next to one crash day, every other release would look like a flat line.
  const reach = Math.max(0.6, Math.max(...mine.path, 0) - Math.min(...mine.path, 0)), hi = Math.max(...mine.path, reach * 0.3) * 1.1, lo = Math.min(...mine.path, -reach * 0.3) * 1.1, y = (v: number) => top + ((hi - v) / (hi - lo)) * (height - top - bottom);
  // The largest one fills its bar; the scale comes from the one after it, for the same reason.
  const most = Math.max(0.5, rows.map((r) => Math.max(...r.path.map(Math.abs))).sort((a, b) => b - a)[Math.min(1, rows.length - 1)]);
  const now = valueAt(mine.path, t), minutes = Math.round((t * 30) / 5) * 5, h = Math.floor(minutes / 60), m = minutes % 60, tone = (v: number) => (v >= 0 ? "up" : "down");
  const after = minutes === 0 ? (id ? "Saat rilis" : "At the release") : `${[h ? `${h} ${id ? "jam" : h > 1 ? "hours" : "hour"}` : "", m ? `${m} ${id ? "menit" : "min"}` : ""].filter(Boolean).join(" ")} ${id ? "setelah rilis" : "after"}`;
  const go = (to: number) => { setPlaying(false); setT(Math.min(END, Math.max(0, to))); };
  const drag = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); go(((e.clientX - r.left) / plot) * END); };
  const keys = (e: KeyboardEvent) => { const to = { ArrowLeft: t - 1, ArrowRight: t + 1, Home: 0, End: END }[e.key]; if (to === undefined) return; e.preventDefault(); go(to); };
  const line = (path: number[]) => path.slice(0, END + 1).map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(""), step = [0.5, 1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 4.5) ?? 40, guides = Array.from({ length: 11 }, (_, i) => (i - 5) * step).filter((v) => v !== 0 && y(v) > top + 4 && y(v) < height - bottom - 4);

  return (
    <div className="re-box re-replay">
      {head}
      <div className="re-play">
        <div>
          <div className="re-play-bar"><button type="button" className="re-go" onClick={() => { if (!playing && t >= END) setT(0); setPlaying(!playing); }}><svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" /> : <path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.7-6.800a.6.6 0 0 0 0-1L8.900 4.700a.6.6 0 0 0-.9.5Z" />}</svg>{playing ? (id ? "Jeda" : "Pause") : id ? "Putar reaksinya" : "Play the reaction"}</button><p>{after}<b className={tone(now)}>{signed(now, id, 1)}</b></p></div>
          <div className="re-stage" ref={box} style={{ height }}>
            {width > 0 && <svg width={width} height={height} role="slider" tabIndex={0} aria-label={id ? "Waktu setelah rilis" : "Time after the release"} aria-valuemin={0} aria-valuemax={24} aria-valuenow={Number((t / 2).toFixed(1))} aria-valuetext={`${after}, BTC ${signed(now, id, 1)}`} onKeyDown={keys} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}>
              <defs><clipPath id="re-until"><rect x="0" y={top - 6} width={x(t) + 0.5} height={height - top - bottom + 12} /></clipPath></defs>
              {guides.map((v) => <g key={v} className="re-guide"><path d={`M0 ${y(v)}H${plot}`} /><text x={plot + 8} y={y(v) + 4}>{signed(v, id, step < 1 ? 1 : 0)}</text></g>)}
              <path className="re-zero" d={`M0 ${y(0)}H${plot}`} />
              {rows.map((r) => r !== mine && <path key={r.date} className="re-line" d={line(r.path)} clipPath="url(#re-until)" />)}
              <path className="re-line rest" d={line(mine.path)} />
              <path className={`re-line on ${tone(now)}`} d={line(mine.path)} clipPath="url(#re-until)" />
              <path className="re-now" d={`M${x(t)} ${top}V${height - bottom}`} /><circle className={tone(now)} cx={x(t)} cy={y(now)} r="5" />
              {[0, 12, 24].map((v) => <text key={v} x={x(v * 2)} y={height - 6} textAnchor={v === 0 ? "start" : v === 24 ? "end" : "middle"}>{v === 0 ? (id ? "rilis" : "release") : `${v} ${id ? "jam" : "h"}`}</text>)}
            </svg>}
          </div>
        </div>
        <ul className="re-past" aria-label={id ? "Rilis sebelumnya" : "Earlier releases"}>{rows.map((r, i) => { const v = valueAt(r.path, t); return <li key={r.date}><button type="button" aria-pressed={r === mine} onClick={() => setPicked(i)}><span>{day(r.utcMs, id)}</span><span className="re-bar"><i className={tone(v)} style={{ width: `${Math.min(50, Math.max(1, (Math.abs(v) / most) * 50))}%` }} /></span><b className={tone(v)}>{signed(v, id, 1)}</b></button></li>; })}</ul>
      </div>
    </div>
  );
}
