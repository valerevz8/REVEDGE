"use client";

import { useState } from "react";
import type { ForecastRecord } from "../../../lib/forecast/log";
import { ASSETS, type Asset } from "../../../lib/assets";
import type { AssetRisk } from "../../../lib/risk/risk";
import { day, leanText, leanTone, money, nameOf, num, signed, spanOf } from "../../lib/copy";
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

const SAY = (id: boolean) => (id ? "Kalau HALVER bilang peluangnya 30%, seharusnya itu terjadi 3 dari 10 kali. Begini hasilnya saat dicocokkan dengan masa lalu." : "If HALVER says 30%, it should happen 3 times out of 10. Here is how that held up against the past.");

/** Said against happened. A perfect forecaster has every pair level. */
function Honesty({ risk, id }: { risk: AssetRisk; id: boolean }) {
  const [pick, setPick] = useState<number | null>(null);
  const { report } = risk.horizons.h24, list = report.buckets, b = pick === null ? null : list[pick], pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const top = Math.max(...list.flatMap((x) => [x.said, x.was])) * 1.12, dp = ASSETS[risk.asset].kind === "session" ? 1 : 0, span = `${num(report.stops[0] * 100, id, dp)}% ${id ? "sampai" : "to"} ${num(report.stops[1] * 100, id, dp)}%`;
  return (
    <div className="hv-cols">
      <section className="hv-block">
        <h3>{id ? "Kata HALVER dan kenyataannya" : "What HALVER said and what happened"}</h3>
        <p className="hv-strip-read">{b ? (id ? <>Saat HALVER bilang sekitar {pct(b.said)}, kejadiannya <b className="gold">{pct(b.was)}</b>.</> : <>When HALVER said about {pct(b.said)}, it happened <b className="gold">{pct(b.was)}</b> of the time.</>) : id ? "Sentuh satu pasang untuk melihat angkanya." : "Touch a pair to see the numbers."}</p>
        <div className="hv-pairs" onPointerLeave={() => setPick(null)}>{list.map((x, i) => <button key={x.said} type="button" className={i === pick ? "on" : ""} onPointerEnter={() => setPick(i)} onFocus={() => setPick(i)} onClick={() => setPick(i)} aria-label={id ? `Dibilang ${pct(x.said)}, terjadi ${pct(x.was)}` : `Said ${pct(x.said)}, happened ${pct(x.was)}`}><i className="said" style={{ height: `${(x.said / top) * 100}%` }} /><i className="was" style={{ height: `${(x.was / top) * 100}%` }} /><span>{pct(x.said)}</span></button>)}</div>
        <p className="hv-key"><span><i className="said" />{id ? "Kata HALVER" : "HALVER said"}</span><span><i className="was" />{id ? "Kenyataan" : "What happened"}</span></p>
      </section>
      <section className="hv-block">
        <ul className="hv-scores">
          <li><b>{num(report.error * 100, id)}</b><span>{id ? "poin persen, selisih rata-rata antara peluang yang disebut dan kenyataannya." : "percentage points, the average gap between the stated chance and reality."}</span></li>
          <li><b>{num(report.days, id, 0)}</b><span>{id ? `hari diuji, ${day(report.from, id, true)} sampai ${day(report.to, id, true)}. Tiap jawaban hanya memakai data sebelum hari itu.` : `days tested, ${day(report.from, id, true)} to ${day(report.to, id, true)}. Each answer used only data from before that day.`}</span></li>
        </ul>
        <p className="hv-fine">{id ? `Yang diuji: peluang ${nameOf(risk.asset, id)} menyentuh jarak ${span} dalam ${spanOf(risk.asset, "h24", id)}, ke atas dan ke bawah. Ini angka yang kamu lihat saat mengecek stop.` : `Tested: the chance of ${nameOf(risk.asset, id)} touching a distance of ${span} within ${spanOf(risk.asset, "h24", id)}, up and down. This is the number you see when you check a stop.`}</p>
      </section>
    </div>
  );
}

export default function RecordPanel({ asset, risk, id }: { asset: Asset; risk: AssetRisk | null; id: boolean }) {
  const { data, failed } = useLive<ForecastRecord>("/api/halver/record", 5 * 60_000);
  const [picked, setMode] = useState<"risk" | "test" | "live">("risk");
  const mine = data?.assets.find((a) => a.asset === asset), mode = mine ? picked : "risk";
  // Only coins have a direction forecast; everything has a risk record.
  if (!mine && risk && (data || failed)) return <div className="hv-record"><div className="hv-block-head"><p className="hv-say">{SAY(id)}</p></div><Honesty risk={risk} id={id} /></div>;
  if (!data || !mine) return <Waiting failed={failed} id={id} lines={6} />;
  const pct = (e: number) => (Math.exp(e) - 1) * 100;
  const { test, live } = mine;
  const entries = data.entries.filter((e) => e.asset === asset);
  const bars: Bar[] = mode === "test"
    ? mine.recent.map((d) => ({ t: d.t, low: pct(-d.reach), high: pct(d.reach), move: pct(d.move), inside: Math.abs(d.move) <= d.reach }))
    : [...entries].reverse().slice(-60).map((e) => ({ t: e.from, low: (e.low / e.price - 1) * 100, high: (e.high / e.price - 1) * 100, move: e.result?.movePct ?? null, inside: e.result?.inside ?? null }));

  return (
    <div className="hv-record">
      <div className="hv-block-head"><p className="hv-say">{mode === "risk" ? SAY(id) : mode === "test"
        ? (id ? <>Simulasi di masa lalu: model hanya diberi data yang sudah ada di hari itu, lalu tebakannya dicocokkan dengan kenyataan.</> : <>A simulation on past data: the model only sees what was known that day, then its answer is compared with what happened.</>)
        : (id ? <>Prediksi asli yang tayang di situs ini. Dicatat sebelum hasilnya diketahui dan tidak pernah diubah.</> : <>Real forecasts shown on this site, saved before the outcome was known and never edited.</>)}</p>
        <Choice<"risk" | "test" | "live"> label={id ? "Sumber rekam jejak" : "Record source"} value={mode} onChange={setMode} options={[{ value: "risk", label: id ? "Risiko" : "Risk" }, { value: "test", label: id ? "Rentang & arah" : "Range & direction" }, { value: "live", label: id ? "Tayang asli" : "Live" }]} /></div>
      {mode === "risk" ? (risk ? <Honesty risk={risk} id={id} /> : <Waiting failed={false} id={id} />) : <div className="hv-cols">
        <section className="hv-block">
          {bars.length > (mode === "live" ? 1 : 0) ? <><h3>{id ? `${bars.length} hari terakhir, ${asset}` : `Last ${bars.length} days, ${asset}`}</h3><RangeStrip key={`${mode}-${asset}`} bars={bars} id={id} /></>
            : <><h3>{id ? "Baru mulai dicatat" : "Recording has just started"}</h3><p className="hv-advice">{id ? "HALVER menyimpan satu prediksi per hari untuk tiap koin. Grafiknya muncul setelah ada beberapa hari, dan hasil tiap prediksi keluar 24 jam setelah dicatat." : "HALVER saves one forecast a day for each coin. The chart appears after a few days, and each result arrives 24 hours after it was saved."}</p></>}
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
      </div>}
      {mode === "live" && entries.length > 0 && <table className="hv-table"><thead><tr><th scope="col">{id ? "Tanggal" : "Date"}</th><th scope="col">{id ? "Prediksi" : "Forecast"}</th><th scope="col">{id ? "Rentang" : "Range"}</th><th scope="col">{id ? "Hasil" : "Result"}</th></tr></thead>
        <tbody>{entries.slice(0, 30).map((e) => <tr key={e.from}><th scope="row">{day(e.from, id)}</th><td className={leanTone(e.lean)}>{leanText(e.lean, id)}</td><td>{money(e.low, id)} – {money(e.high, id)}</td><td className={e.result ? toneOf(e.result.movePct) : "flat"}>{e.result ? <>{money(e.result.price, id)} ({signed(e.result.movePct, id)}), {e.result.inside ? (id ? "di dalam" : "inside") : id ? "meleset" : "missed"}</> : id ? "Menunggu" : "Pending"}</td></tr>)}</tbody></table>}
    </div>
  );
}
