"use client";

import { useState } from "react";
import type { ForecastRecord } from "../../../lib/forecast/log";
import { ASSETS, type Asset } from "../../../lib/assets";
import type { AssetRisk } from "../../../lib/risk/risk";
import { day, leanText, leanTone, money, nameOf, num, signed, spanOf } from "../../lib/copy";
import { Choice, Waiting, toneOf } from "./ui";
import { useLive } from "./use-live";
import { Daily } from "./Weather";

type Row = [name: string, value: string, tone?: string];
const rows = (list: Row[]) => <dl className="hv-rows">{list.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>;
type Bar = { t: number; low: number; high: number; move: number | null; inside: boolean | null };
const H = 210, MID = H / 2;

/** One bar per day: the range HALVER gave, and a dot where price really ended. */
function RangeStrip({ bars, id }: { bars: Bar[]; id: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(1, ...bars.flatMap((b) => [b.high, -b.low, Math.abs(b.move ?? 0)])) * 1.08;
  const y = (v: number) => MID - (v / top) * (MID - 8);
  const step = 100 / bars.length;
  const b = at === null ? null : bars[at];
  return (
    <div className="hv-strip">
      <p className="hv-strip-read">{b ? <>{day(b.t, id, true)}: {id ? "perkiraan" : "expected"} {signed(b.low, id)} {id ? "sampai" : "to"} {signed(b.high, id)}, {b.move === null ? (id ? "masih berjalan" : "still running") : <>{id ? "hasilnya" : "result"} <b className={b.inside ? "gold" : "down"}>{signed(b.move, id)}</b></>}</> : "\u00a0"}</p>
      <div className="hv-strip-plot" onPointerLeave={() => setAt(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length)))); }} onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length)))); }}
        role="img" aria-label={id ? `${bars.filter((x) => x.inside).length} dari ${bars.filter((x) => x.inside !== null).length} hari berakhir di dalam range` : `${bars.filter((x) => x.inside).length} of ${bars.filter((x) => x.inside !== null).length} days ended inside the range`} style={{ height: H }}>
        <hr style={{ top: MID }} />
        {bars.map((x, i) => <div key={x.t} className={i === at ? "on" : ""} style={{ left: `${i * step}%`, width: `${step}%` }}>
          <i style={{ top: y(x.high), height: y(x.low) - y(x.high) }} />
          {x.move !== null && <b className={x.inside ? "in" : "out"} style={{ top: y(x.move) }} />}
        </div>)}
      </div>
      <p className="hv-strip-days"><span>{day(bars[0].t, id)}</span><span>{day(bars[bars.length - 1].t, id)}</span></p>
      <p className="hv-key"><span><i className="range" />{id ? "Range prediksi" : "Predicted range"}</span><span><i className="in" />{id ? "Berakhir di dalam" : "Ended inside"}</span><span><i className="out" />{id ? "Di luar range" : "Outside"}</span></p>
    </div>
  );
}

/** Said against happened. A perfect forecaster has every pair level. */
function Honesty({ risk, id }: { risk: AssetRisk; id: boolean }) {
  const [pick, setPick] = useState<number | null>(null);
  const { report } = risk.horizons.h24, list = report.buckets, b = pick === null ? null : list[pick], pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const top = Math.max(...list.flatMap((x) => [x.said, x.was])) * 1.12, dp = ASSETS[risk.asset].kind === "session" ? 1 : 0, span = `${num(report.stops[0] * 100, id, dp)}% ${id ? "sampai" : "to"} ${num(report.stops[1] * 100, id, dp)}%`;
  return (
    <div className="hv-cols">
      <section className="hv-block">
        <h3>{id ? "Kalibrasi: prediksi vs aktual" : "Calibration: predicted vs actual"}</h3>
        <p className="hv-strip-read">{b ? (id ? <>Saat HALVER bilang sekitar {pct(b.said)}, kejadiannya <b className="gold">{pct(b.was)}</b>.</> : <>When HALVER said about {pct(b.said)}, it happened <b className="gold">{pct(b.was)}</b> of the time.</>) : "\u00a0"}</p>
        <div className="hv-pairs" onPointerLeave={() => setPick(null)}>{list.map((x, i) => <button key={x.said} type="button" className={i === pick ? "on" : ""} onPointerEnter={() => setPick(i)} onFocus={() => setPick(i)} onClick={() => setPick(i)} aria-label={id ? `Prediksi ${pct(x.said)}, aktual ${pct(x.was)}` : `Predicted ${pct(x.said)}, actual ${pct(x.was)}`}><i className="said" style={{ height: `${(x.said / top) * 100}%` }} /><i className="was" style={{ height: `${(x.was / top) * 100}%` }} /><span>{pct(x.said)}</span></button>)}</div>
        <p className="hv-key"><span><i className="said" />{id ? "Prediksi" : "Predicted"}</span><span><i className="was" />{id ? "Aktual" : "Actual"}</span></p>
      </section>
      <section className="hv-block">
        {rows([[id ? "Rata-rata error" : "Average error", `${num(report.error * 100, id)} ${id ? "poin" : "points"}`, "gold"], [id ? "Hari backtest" : "Days backtested", num(report.days, id, 0)], [id ? "Periode" : "Period", `${day(report.from, id, true)} – ${day(report.to, id, true)}`], [id ? "Level yang diuji" : "Levels tested", span], [id ? "Timeframe" : "Timeframe", spanOf(risk.asset, "h24", id)]])}
      </section>
    </div>
  );
}

export default function RecordPanel({ asset, risk, id }: { asset: Asset; risk: AssetRisk | null; id: boolean }) {
  const { data, failed } = useLive<ForecastRecord>("/api/halver/record", 5 * 60_000);
  const [picked, setMode] = useState<"day" | "risk" | "test" | "live">("day");
  const mine = data?.assets.find((a) => a.asset === asset), mode = mine || picked === "day" ? picked : "risk";
  const only = ASSETS[asset].kind !== "coin", options = [{ value: "day" as const, label: id ? "Harian" : "Daily" }, { value: "risk" as const, label: id ? "Risiko" : "Risk" }, ...(only ? [] : [{ value: "test" as const, label: id ? "Range & arah" : "Range & direction" }, { value: "live" as const, label: id ? "Live" : "Live" }])];
  const head = <div className="hv-block-head"><h3>{mode === "day" ? (id ? "Review harian" : "Daily review") : nameOf(asset, id)}</h3><Choice<"day" | "risk" | "test" | "live"> label={id ? "Sumber track record" : "Record source"} value={mode} onChange={setMode} options={options} /></div>;
  if (mode === "day") return <div className="hv-record">{head}<Daily id={id} /></div>;
  // Only coins have a direction forecast; everything has a risk record.
  if (!mine && risk && (data || failed)) return <div className="hv-record">{head}<Honesty risk={risk} id={id} /></div>;
  if (!data || !mine) return <div className="hv-record">{head}<Waiting failed={failed} id={id} lines={6} /></div>;
  const pct = (e: number) => (Math.exp(e) - 1) * 100;
  const { test, live } = mine;
  const entries = data.entries.filter((e) => e.asset === asset);
  const bars: Bar[] = mode === "test"
    ? mine.recent.map((d) => ({ t: d.t, low: pct(-d.reach), high: pct(d.reach), move: pct(d.move), inside: Math.abs(d.move) <= d.reach }))
    : [...entries].reverse().slice(-60).map((e) => ({ t: e.from, low: (e.low / e.price - 1) * 100, high: (e.high / e.price - 1) * 100, move: e.result?.movePct ?? null, inside: e.result?.inside ?? null }));

  return (
    <div className="hv-record">
      {head}
      {mode === "risk" ? (risk ? <Honesty risk={risk} id={id} /> : <Waiting failed={false} id={id} />) : <div className="hv-cols">
        <section className="hv-block">
          {bars.length > (mode === "live" ? 1 : 0) ? <><h3>{id ? `${bars.length} hari terakhir, ${asset}` : `Last ${bars.length} days, ${asset}`}</h3><RangeStrip key={`${mode}-${asset}`} bars={bars} id={id} /></>
            : <><h3>{id ? "Baru mulai dicatat" : "Recording has just started"}</h3><p className="hv-say">{id ? "Satu prediksi per hari, hasilnya keluar 24 jam kemudian." : "One forecast a day, result after 24 hours."}</p></>}
        </section>
        <section className="hv-block">
          {mode === "test" ? <>
            {rows([[id ? "Akurasi range" : "Range accuracy", `${num(test.range.covered * 100, id)}%`, "gold"], [id ? "Target range" : "Range target", `${num(test.range.target * 100, id, 0)}%`], [id ? "Win rate arah" : "Direction win rate", `${num(test.hitRate * 100, id)}%`], ...(test.leaning.hitRate !== null ? [[id ? `Win rate saat ada bias (${num(test.leaning.independent, id, 0)} hari)` : `Win rate with a bias (${num(test.leaning.independent, id, 0)} days)`, `${num(test.leaning.hitRate * 100, id)}%`] as Row] : []), [id ? "Hari backtest" : "Days backtested", num(test.independent, id, 0)], [id ? "Periode" : "Period", `${day(test.from, id, true)} – ${day(test.to, id, true)}`]])}
          </> : <>
            {rows([[id ? "Dalam range" : "Inside the range", live.scored ? `${live.inside}/${live.scored}` : "—", "gold"], [id ? "Win rate arah" : "Direction win rate", live.calls ? `${live.hits}/${live.calls}` : "—"], [id ? "Dicatat sejak" : "Recorded since", data.since ? day(data.since, id, true) : "—"]])}
          </>}
        </section>
      </div>}
      {mode === "live" && entries.length > 0 && <table className="hv-table"><thead><tr><th scope="col">{id ? "Tanggal" : "Date"}</th><th scope="col">{id ? "Prediksi" : "Forecast"}</th><th scope="col">{id ? "Range" : "Range"}</th><th scope="col">{id ? "Hasil" : "Result"}</th></tr></thead>
        <tbody>{entries.slice(0, 30).map((e) => <tr key={e.from}><th scope="row">{day(e.from, id)}</th><td className={leanTone(e.lean)}>{leanText(e.lean, id)}</td><td>{money(e.low, id)} – {money(e.high, id)}</td><td className={e.result ? toneOf(e.result.movePct) : "flat"}>{e.result ? <>{money(e.result.price, id)} ({signed(e.result.movePct, id)}), {e.result.inside ? (id ? "di dalam" : "inside") : id ? "di luar" : "outside"}</> : id ? "Menunggu" : "Pending"}</td></tr>)}</tbody></table>}
    </div>
  );
}
