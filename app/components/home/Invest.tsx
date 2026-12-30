"use client";

import { useEffect, useRef, useState } from "react";
import { ASSETS, isPair, price as priceText, type Asset } from "../../../lib/assets";
import type { Hold, HoldStats } from "../../../lib/risk/hold";
import { nameOf, num, signed } from "../../lib/copy";
import { smooth } from "../../lib/chart";
import { Choice, Waiting } from "./ui";
import { useLive } from "./use-live";
import ChartSettings from "./ChartColors";

const TICKS = [-0.95, -0.9, -0.8, -0.7, -0.5, -0.3, -0.2, -0.1, 0.1, 0.2, 0.5, 1, 2, 4, 9, 19, 49];

/** Buying and holding: what every past starting day would have brought, for months to years instead of hours. */
export default function Invest({ asset, live, id }: { asset: Asset; live?: { price: number; change: number | null }; id: boolean }) {
  const basket = ASSETS[asset].kind === "basket";
  const { data, failed } = useLive<Hold>(basket ? null : `/api/halver/hold?asset=${asset}`, 30 * 60_000);
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 440 });
  const [months, setMonths] = useState(12);
  const [way, setWay] = useState<"once" | "monthly">("once");
  const ready = Boolean(data);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);

  const name = nameOf(asset, id), span = (m: number, short = false) => m < 12 ? `${m} ${id ? (short ? "bln" : "bulan") : short ? "mo" : "months"}` : `${m / 12} ${id ? (short ? "thn" : "tahun") : short ? "yr" : m > 12 ? "years" : "year"}`;
  if (basket) return <section className="shell hv-desk"><div className="hv-hero-wait"><p className="hv-empty">{id ? `${name} belum bisa dihitung untuk investor. Riwayatnya disusun dari koin yang besar sekarang, jadi hasil jangka panjangnya akan terlihat terlalu bagus. Pilih aset lain di atas.` : `${name} has no long-term view. Its history is rebuilt from the coins that are large today, so holding it would look better than it was. Pick another asset above.`}</p></div></section>;
  if (!data) return <section className="shell hv-desk"><div className="hv-hero-wait"><Waiting failed={failed} id={id} lines={8} /></div></section>;

  const picked = data.spans.find((s) => s.months === months) ?? data.spans[data.spans.length - 1], s: HoldStats = picked[way];
  const price = live?.price ?? data.price, money = (v: number) => priceText(v, asset, id), pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const move = (v: number) => signed(v * 100, id, Math.abs(v) < 0.1 ? 1 : 0);
  const { width, height } = box, small = width < 700, right = small ? 62 : 134, top = 30, bottom = 34, nowX = Math.round(width * 0.4), endX = width - right;
  const lo = Math.min(...data.history.map(([c]) => c), ...data.spans.map((x) => price * (1 + x[way].q10))) * 0.94, hi = Math.max(...data.history.map(([c]) => c), ...data.spans.map((x) => price * (1 + x[way].q90))) * 1.06;
  // Equal steps on this axis are equal percentages, so a halving and a doubling look the same size.
  const y = (v: number) => top + (1 - Math.log(v / lo) / Math.log(hi / lo)) * (height - top - bottom);
  const line = smooth([...data.history.map(([c], i): [number, number] => [(nowX * i) / data.history.length, y(c)]), [nowX, y(price)]]);
  const slot = (endX - nowX) / data.spans.length, w = Math.min(34, slot * 0.5);
  const ticks: number[] = [];
  for (const v of [...TICKS].sort((a, b) => Math.abs(a) - Math.abs(b))) { const at = y(price * (1 + v)); if (at > top - 6 && at < height - bottom && [0, ...ticks].every((o) => Math.abs(y(price * (1 + o)) - at) > 24)) ticks.push(v); }
  type Fact = [string, string, string?];
  const rows: Fact[] = [
    [id ? "Hasil tengah" : "Middle result", move(s.q50), s.q50 > 0 ? "up" : "down"],
    [id ? "1 dari 10 terburuk" : "Worst 1 in 10", `${move(s.q10)} ${id ? "atau lebih buruk" : "or worse"}`, s.q10 > 0 ? "up" : "down"],
    [id ? "1 dari 10 terbaik" : "Best 1 in 10", `${move(s.q90)} ${id ? "atau lebih" : "or better"}`, s.q90 > 0 ? "up" : "down"],
    [id ? "Sempat minus di tengah jalan" : "Deepest dip on the way", move(s.dip), "down"],
    [id ? "Hasil terburuk" : "Worst ever", move(s.worst), s.worst < 0 ? "down" : "up"],
  ];
  const from = new Date(data.since).getUTCFullYear();

  return (
    <section className="shell hv-desk" aria-label={`${name}, ${id ? "untuk investor" : "for investors"}`}>
      <div className="hv-chart">
        <div className="hv-chart-bar">
          <div className="hv-price"><b>{money(price)}</b><span>{name} {data.fall < -0.005 && <em>{num(-data.fall * 100, id, 0)}% {id ? "di bawah puncaknya" : "below its peak"}</em>}</span></div>
          <div className="hv-picks"><Choice label={id ? "Berapa lama ditahan" : "How long you hold"} value={String(picked.months)} onChange={(v) => setMonths(Number(v))} options={data.spans.map((x) => ({ value: String(x.months), label: span(x.months, true) }))} /><ChartSettings id={id} /></div>
        </div>
        <div className="hv-stage" ref={frame}>
          {width > 0 && <svg width={width} height={height} role="img" aria-label={data.spans.map((x) => `${span(x.months)}: ${pct(x[way].up)} ${id ? "untung" : "in profit"}, ${id ? "hasil tengah" : "middle result"} ${move(x[way].q50)}`).join("; ")}>
            <defs>
              <linearGradient id="hv-tone" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={height}><stop offset={y(price) / height} style={{ stopColor: "var(--zone-up)" }} /><stop offset={y(price) / height} style={{ stopColor: "var(--zone-down)" }} /></linearGradient>
              <linearGradient id="hv-under" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--text)" stopOpacity=".13" /><stop offset="1" stopColor="var(--text)" stopOpacity="0" /></linearGradient>
            </defs>
            <g className="hv-past"><path className="under" d={`${line}L${nowX} ${height - bottom}L0 ${height - bottom}Z`} /><path className="line" d={line} /></g>
            <path className="hv-cost" d={`M${nowX} ${y(price)}H${endX}`} />
            {ticks.map((v) => <g key={v} className="hv-steps"><text x={endX + 10} y={y(price * (1 + v)) + 4} className={v > 0 ? "up" : "down"}>{move(v)}{!small && <tspan dx="7">{money(price * (1 + v))}</tspan>}</text></g>)}
            <g className="hv-future" key={`${asset}-${way}`}>{data.spans.map((x, i) => {
              const q = x[way], cx = nowX + slot * (i + 0.56), pill = (a: number, b: number, className: string) => { const one = y(price * (1 + b)), tall = Math.max(w * 0.6, y(price * (1 + a)) - one); return <rect className={className} x={cx - w / 2} y={one} width={w} height={tall} rx={Math.min(w, tall) / 2} />; };
              return <g key={x.months} className={x.months === picked.months ? "" : "dim"} onClick={() => setMonths(x.months)} style={{ cursor: "pointer" }}>
                <rect x={cx - slot / 2} y={top} width={slot} height={height - top} fill="transparent" />{pill(q.q10, q.q90, "far")}{pill(q.q25, q.q75, "near")}
                <path className="mid" d={`M${cx - w / 2 + 5} ${y(price * (1 + q.q50))}H${cx + w / 2 - 5}`} /><text x={cx} y={y(price * (1 + q.q90)) - 9} textAnchor="middle">{pct(q.up)}</text>
                <text className="axis" x={cx} y={height - 12} textAnchor="middle">{span(x.months, true)}</text></g>;
            })}</g>
            <path className="now" d={`M${nowX} 22V${height - bottom}`} /><circle className="dot" cx={nowX} cy={y(price)} r="5" />
            <text className="axis" x={small ? 12 : 24} y={height - 12}>{new Date(data.history[0][1]).getUTCFullYear()}</text>
          </svg>}
        </div>
        <p className="hv-legend"><span>{id ? "Pudar: 8 dari 10 hasil. Pekat: 5 dari 10. Garis: hasil tengah. Angka di atas: yang berakhir untung." : "Pale: 8 in 10 results. Solid: 5 in 10. Line: the middle. Number on top: share in profit."}</span></p>
      </div>
      <aside className="hv-side">
        <Choice<"once" | "monthly"> label={id ? "Cara beli" : "How you buy"} value={way} onChange={setWay} options={[{ value: "once", label: id ? "Beli sekali" : "All at once" }, { value: "monthly", label: id ? "Cicil bulanan" : "Monthly" }]} />
        <div className="hv-chance keep"><b className={s.up >= 0.5 ? "up" : "down"}>{pct(s.up)}</b><span>{id ? <>berakhir untung<br />ditahan {span(picked.months)}</> : <>ended in profit<br />held {span(picked.months)}</>}</span></div>
        <dl className="hv-rows">{rows.map(([label, value, tone]) => <div key={label}><dt>{label}</dt><dd className={tone}>{value}</dd></div>)}</dl>
        {picked.alike && <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Kondisi mirip sekarang" : "Starts like today"}</h3></div><p className="hv-say">{id ? <>Saat harganya juga sekitar {num(-data.fall * 100, id, 0)}% di bawah puncak, <b>{pct(picked.alike.up)}</b> berakhir untung setelah {span(picked.months)}. Hasil tengahnya <b>{move(picked.alike.q50)}</b>.</> : <>When price was also about {num(-data.fall * 100, id, 0)}% below its peak, <b>{pct(picked.alike.up)}</b> ended in profit after {span(picked.months)}. The middle result was <b>{move(picked.alike.q50)}</b>.</>}</p></div>}
        <p className="hv-fine">{id ? `${num(s.n, id, 0)} hari mulai sejak ${from}, tapi hanya ${picked.apart} periode ${span(picked.months)} yang benar-benar terpisah. Riwayat, bukan janji.${isPair(asset) ? " Swap dan bunga belum dihitung." : ""}` : `${num(s.n, id, 0)} starting days since ${from}, but only ${picked.apart} separate ${span(picked.months)} periods. History, not a promise.${isPair(asset) ? " Swap and interest are not counted." : ""}`}</p>
      </aside>
    </section>
  );
}
