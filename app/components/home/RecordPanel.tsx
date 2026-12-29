"use client";

import { useState } from "react";
import type { ForecastRecord } from "../../../lib/forecast/log";
import { day, leanText, leanTone, money, num, signed } from "../../lib/copy";
import { Choice, Term, Waiting, toneOf } from "./ui";
import { useLive } from "./use-live";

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
      <p className="hv-strip-read">{b ? <>{day(b.t, id, true)}: {id ? "perkiraan" : "expected"} {signed(b.low, id)} {id ? "sampai" : "to"} {signed(b.high, id)}, {b.move === null ? (id ? "masih berjalan" : "still running") : <>{id ? "hasilnya" : "result"} <b className={b.inside ? "gold" : "down"}>{signed(b.move, id)}</b></>}</> : id ? "Sentuh satu hari untuk melihat detailnya." : "Touch a day to see its details."}</p>
      <div className="hv-strip-plot" onPointerLeave={() => setAt(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length)))); }} onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length)))); }}
        role="img" aria-label={id ? `${bars.filter((x) => x.inside).length} dari ${bars.filter((x) => x.inside !== null).length} hari berakhir di dalam rentang` : `${bars.filter((x) => x.inside).length} of ${bars.filter((x) => x.inside !== null).length} days ended inside the range`} style={{ height: H }}>
        <hr style={{ top: MID }} />
        {bars.map((x, i) => <div key={x.t} className={i === at ? "on" : ""} style={{ left: `${i * step}%`, width: `${step}%` }}>
          <i style={{ top: y(x.high), height: y(x.low) - y(x.high) }} />
          {x.move !== null && <b className={x.inside ? "in" : "out"} style={{ top: y(x.move) }} />}
        </div>)}
      </div>
      <p className="hv-strip-days"><span>{day(bars[0].t, id)}</span><span>{day(bars[bars.length - 1].t, id)}</span></p>
      <p className="hv-key"><span><i className="range" />{id ? "Rentang perkiraan" : "Expected range"}</span><span><i className="in" />{id ? "Berakhir di dalam" : "Ended inside"}</span><span><i className="out" />{id ? "Meleset" : "Missed"}</span></p>
    </div>
  );
}

export default function RecordPanel({ asset, id }: { asset: "BTC" | "ETH"; id: boolean }) {
  const { data, failed } = useLive<ForecastRecord>("/api/halver/record", 5 * 60_000);
  const [mode, setMode] = useState<"test" | "live">("test");
  const mine = data?.assets.find((a) => a.asset === asset);
  if (!data || !mine) return <Waiting failed={failed} id={id} lines={6} />;
  const pct = (e: number) => (Math.exp(e) - 1) * 100;
  const { test, live } = mine;
  const entries = data.entries.filter((e) => e.asset === asset);
  const bars: Bar[] = mode === "test"
    ? mine.recent.map((d) => ({ t: d.t, low: pct(-d.reach), high: pct(d.reach), move: pct(d.move), inside: Math.abs(d.move) <= d.reach }))
    : [...entries].reverse().slice(-60).map((e) => ({ t: e.from, low: (e.low / e.price - 1) * 100, high: (e.high / e.price - 1) * 100, move: e.result?.movePct ?? null, inside: e.result?.inside ?? null }));

  return (
    <div className="hv-record">
      <div className="hv-block-head"><p className="hv-say">{mode === "test"
        ? (id ? <>Simulasi di masa lalu: model hanya diberi data yang sudah ada di hari itu, lalu tebakannya dicocokkan dengan kenyataan.</> : <>A simulation on past data: the model only sees what was known that day, then its answer is compared with what happened.</>)
        : (id ? <>Prediksi asli yang tayang di situs ini. Dicatat sebelum hasilnya diketahui dan tidak pernah diubah.</> : <>Real forecasts shown on this site, saved before the outcome was known and never edited.</>)}</p>
        <Choice<"test" | "live"> label={id ? "Sumber rekam jejak" : "Record source"} value={mode} onChange={setMode} options={[{ value: "test", label: id ? "Uji historis" : "Past test" }, { value: "live", label: id ? "Tayang asli" : "Live" }]} /></div>
      <div className="hv-cols">
        <section className="hv-block">
          {bars.length > (mode === "live" ? 1 : 0) ? <><h3>{id ? `${bars.length} hari terakhir, ${asset}` : `Last ${bars.length} days, ${asset}`}</h3><RangeStrip key={`${mode}-${asset}`} bars={bars} id={id} /></>
            : <><h3>{id ? "Baru mulai dicatat" : "Recording has just started"}</h3><p className="hv-advice">{id ? "HALVER menyimpan satu prediksi per hari untuk BTC dan ETH. Grafiknya muncul setelah ada beberapa hari, dan hasil tiap prediksi keluar 24 jam setelah dicatat." : "HALVER saves one forecast a day for BTC and ETH. The chart appears after a few days, and each result arrives 24 hours after it was saved."}</p></>}
        </section>
        <section className="hv-block">
          {mode === "test" ? <>
            <ul className="hv-scores">
              <li><b>{num(test.range.covered * 100, id)}%</b><span>{id ? <>harga berakhir di dalam <Term k="range">rentang</Term>. Targetnya {num(test.range.target * 100, id, 0)}%.</> : <>price ended inside the <Term k="range">range</Term>. The target is {num(test.range.target * 100, id, 0)}%.</>}</span></li>
              <li><b>{num(test.hitRate * 100, id)}%</b><span>{id ? "arah naik atau turunnya benar. Lempar koin itu 50%." : "direction was right. A coin flip is 50%."}</span></li>
              {test.leaning.hitRate !== null && <li><b>{num(test.leaning.hitRate * 100, id)}%</b><span>{id ? `arahnya benar di ${num(test.leaning.independent, id, 0)} hari saat HALVER condong ke satu sisi.` : `direction was right on the ${num(test.leaning.independent, id, 0)} days HALVER leaned to one side.`}</span></li>}
            </ul>
            <p className="hv-fine">{id ? `Diuji di ${num(test.independent, id, 0)} hari yang belum pernah dilihat model, ${day(test.from, id, true)} sampai ${day(test.to, id, true)}. Rentangnya bisa diandalkan, arahnya hanya konteks, bukan sinyal entry.` : `Tested on ${num(test.independent, id, 0)} days the model had not seen, ${day(test.from, id, true)} to ${day(test.to, id, true)}. The range is dependable. The direction is context, not an entry signal.`}</p>
          </> : <>
            <ul className="hv-scores">
              <li><b>{live.scored ? `${live.inside}/${live.scored}` : "—"}</b><span>{id ? "hari berakhir di dalam rentang." : "days ended inside the range."}</span></li>
              <li><b>{live.calls ? `${live.hits}/${live.calls}` : "—"}</b><span>{id ? "arah benar saat HALVER condong ke satu sisi. Hari netral tidak dihitung." : "directions right when HALVER leaned to one side. Neutral days are not counted."}</span></li>
            </ul>
            {data.since && <p className="hv-fine">{id ? `Dicatat sejak ${day(data.since, id, true)}.` : `Recorded since ${day(data.since, id, true)}.`}</p>}
          </>}
        </section>
      </div>
      {mode === "live" && entries.length > 0 && <table className="hv-table"><thead><tr><th scope="col">{id ? "Tanggal" : "Date"}</th><th scope="col">{id ? "Prediksi" : "Forecast"}</th><th scope="col">{id ? "Rentang" : "Range"}</th><th scope="col">{id ? "Hasil" : "Result"}</th></tr></thead>
        <tbody>{entries.slice(0, 30).map((e) => <tr key={e.from}><th scope="row">{day(e.from, id)}</th><td className={leanTone(e.lean)}>{leanText(e.lean, id)}</td><td>{money(e.low, id)} – {money(e.high, id)}</td><td className={e.result ? toneOf(e.result.movePct) : "flat"}>{e.result ? <>{money(e.result.price, id)} ({signed(e.result.movePct, id)}), {e.result.inside ? (id ? "di dalam" : "inside") : id ? "meleset" : "missed"}</> : id ? "Menunggu" : "Pending"}</td></tr>)}</tbody></table>}
    </div>
  );
}
