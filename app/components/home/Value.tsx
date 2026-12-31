"use client";

import { useEffect, useRef, useState } from "react";
import { ASSETS, price as priceText, type Asset } from "../../../lib/assets";
import { stepOf, type Step, type Value } from "../../../lib/value";
import { smooth } from "../../lib/chart";
import { nameOf, num, signed } from "../../lib/copy";
import { STEP_NAMES, scoreName, stepName } from "../../lib/value";
import { Waiting } from "./ui";

const NOTE = (id: boolean, name: string) => (id ? `Valuasi ${name} belum tersedia. Data historisnya disusun dari koin besar saat ini, jadi hasilnya bias (survivorship bias). Pilih aset lain di atas.` : `No valuation for ${name}. Its history is rebuilt from the coins that are large today, so it would carry survivorship bias. Pick another asset above.`);
/** 0 to 100 as a line with five parts. */
const Scale = ({ score, id }: { score: number; id: boolean }) => (
  <div className="hv-scale" role="img" aria-label={`${score} ${id ? "dari 100" : "of 100"}, ${scoreName(score, id)}`}><div>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={stepOf(score) === i ? "on" : ""} />)}<b style={{ left: `${Math.min(99, Math.max(1, score))}%` }} /></div><p><span>Undervalued</span><span>Overvalued</span></p></div>
);

/** One line above the investor's chart. Opens the full view. */
export function ValueStrip({ asset, data: v, failed, onOpen, id }: { asset: Asset; data: Value | null; failed: boolean; onOpen: () => void; id: boolean }) {
  const ask = id ? `Valuasi ${nameOf(asset, id)}` : `${nameOf(asset, id)} valuation`;
  if (ASSETS[asset].kind === "basket" || (!v && failed)) return null;
  if (!v) return <div className="hv-today-bar" aria-busy="true"><h2>{ask}</h2><p>{id ? "Menghitung valuasi" : "Working out the valuation"}</p></div>;
  const [move] = v.parts.long;
  return (
    <section aria-label={ask}><button type="button" className="hv-today-bar" onClick={onOpen}>
      <span className="hv-today-ask">{ask}</span><b className="gold"><i aria-hidden="true" />{scoreName(v.score, id)}</b>
      <span className="hv-today-why">{id ? `${v.score} dari 100. Harga ${num(Math.abs(move) * 100, id, 0)}% di ${move < 0 ? "bawah" : "atas"} MA 2 tahun.` : `${v.score} of 100. Price is ${num(Math.abs(move) * 100, id, 0)}% ${move < 0 ? "below" : "above"} its 2-year MA.`}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button></section>
  );
}

function Past({ v, id }: { v: Value; id: boolean }) {
  const frame = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  useEffect(() => { const node = frame.current; if (!node) return; const o = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width))); o.observe(node); return () => o.disconnect(); }, []);
  const h = v.history, tall = 330, split = 212, lo = Math.min(...h.map((p) => p[0])), hi = Math.max(...h.map((p) => p[0])), x = (i: number) => (i / (h.length - 1)) * (width - 1), y = (p: number) => 14 + (1 - Math.log(p / lo) / Math.log(hi / lo)) * (split - 34), z = (s: number) => split + 22 + (1 - s / 100) * (tall - split - 48);
  const score = smooth(h.map(([, , s], i): [number, number] => [x(i), z(s)])), years = [...new Set(h.map(([, t]) => new Date(t).getUTCFullYear()))].flatMap((year) => { const i = h.findIndex(([, t]) => new Date(t).getUTCFullYear() === year); return i > 2 && x(i) < width - 40 ? [[year, x(i)] as const] : []; });
  return (
    <div className="hv-value-past" ref={frame} style={{ height: tall }}>{width > 40 && <svg width={width} height={tall} role="img" aria-label={id ? `Harga dan skor valuasi, ${years[0]?.[0]} sampai sekarang` : `Price and valuation score, ${years[0]?.[0]} until now`}>
      <defs><linearGradient id="hv-value-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--gold-soft)" stopOpacity=".42" /><stop offset="1" stopColor="var(--gold-soft)" stopOpacity="0" /></linearGradient></defs>
      {[20, 80].map((s) => <path key={s} className="grid" d={`M0 ${z(s)}H${width}`} />)}
      <path className="price" d={smooth(h.map(([p], i): [number, number] => [x(i), y(p)]))} /><path d={`${score}L${width} ${z(0)}L0 ${z(0)}Z`} fill="url(#hv-value-fill)" /><path className="score" d={score} />
      <circle className="dot" cx={width - 5} cy={y(h[h.length - 1][0])} r="4" /><circle className="spot" cx={width - 5} cy={z(v.score)} r="4" />
      {years.map(([year, at]) => <text key={year} x={at} y={tall - 6}>{year}</text>)}
    </svg>}</div>
  );
}

/** Cheap or expensive against its own past, and what the year after such days brought. */
export default function ValuePanel({ asset, data: v, failed, live, id }: { asset: Asset; data: Value | null; failed: boolean; live?: number; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), name = nameOf(asset, id);
  if (ASSETS[asset].kind === "basket") return <p className="hv-empty">{NOTE(id, name)}</p>;
  if (!v) return <Waiting failed={failed} id={id} lines={8} />;
  const step = stepOf(v.score), from = new Date(v.since).getUTCFullYear(), pct = (x: number) => `${num(x * 100, id, 0)}%`, move = (x: number) => signed(x * 100, id, Math.abs(x) < 0.1 ? 1 : 0);
  const part = (label: string, [m, rank]: [number, number], peak = false): [string, string, string] => [label, peak ? (m > -0.005 ? t("di ATH", "at ATH") : `${pct(-m)} ${t("di bawah", "below")}`) : `${pct(Math.abs(m))} ${m < 0 ? t("di bawah", "below") : t("di atas", "above")}`, t(`lebih rendah dari ${pct(1 - rank)} data historis`, `lower than ${pct(1 - rank)} of history`)];
  const parts = [part(t("Harga vs MA 200", "Price vs MA 200"), v.parts.half), part(t("Harga vs MA 2 tahun", "Price vs 2-year MA"), v.parts.long), part(t("Drawdown dari ATH", "Drawdown from ATH"), v.parts.peak, true)];
  // Does the label mean anything for this asset? Compared on the middle result, the two cheap steps against the two expensive ones.
  const mean = (list: Array<Value["years"][number]>) => { const l = list.filter((y) => y !== null), n = l.reduce((s, y) => s + y.n, 0); return n ? { q: l.reduce((s, y) => s + y.q50 * y.n, 0) / n, apart: l.reduce((s, y) => s + y.apart, 0) } : null; };
  const cheap = mean(v.years.slice(0, 2)), dear = mean(v.years.slice(3)), here = v.years[step];
  const lesson = !cheap || !dear || Math.min(cheap.apart, dear.apart) < 3 ? t(`Data historis ${name} belum cukup untuk menyimpulkan beli saat undervalued lebih profit.`, `${name} does not have enough history to say that buying undervalued paid better.`)
    : cheap.q > dear.q + 0.03 ? t(`Secara historis, beli ${name} saat undervalued memberi median return 1 tahun yang lebih tinggi.`, `Historically, buying ${name} when undervalued gave a higher median 1-year return.`)
    : t(`Secara historis, beli ${name} saat undervalued tidak lebih profit dalam 1 tahun. Trend sering berlanjut: yang undervalued masih turun, yang overvalued masih naik.`, `Historically, buying ${name} when undervalued did not pay better over 1 year. Trends often continued: undervalued kept falling, overvalued kept rising.`);
  return (
    <div className="hv-value">
      <div className="hv-cols">
        <section className="hv-block">
          <p className="hv-lead">{t(`Valuasi ${name} terhadap data historis sejak ${from}`, `${name} valuation against its history since ${from}`)}</p>
          <p className="hv-call even"><b>{stepName(step, id)}</b><span>{v.score} {t("dari 100", "of 100")}, {priceText(live ?? v.price, asset, id)}</span></p>
          <Scale score={v.score} id={id} />
          <dl className="hv-rows">{parts.map(([label, value, rank]) => <div key={label}><dt>{label}<small>{rank}</small></dt><dd>{value}</dd></div>)}</dl>
        </section>
        <section className="hv-block"><h3>{t("Harga dan skor valuasi", "Price and valuation score")}</h3><Past v={v} id={id} /><p className="hv-key"><span><i className="line" />{t("Harga", "Price")}</span><span><i className="gold" />{t("Skor valuasi, makin tinggi makin overvalued", "Valuation score, higher is more overvalued")}</span></p></section>
      </div>
      <section className="hv-block hv-value-years">
        <h3>{t("Return 1 tahun berdasarkan valuasi saat beli", "1-year return by valuation at purchase")}</h3>
        <table className="hv-table"><thead><tr><th scope="col">{t("Valuasi saat beli", "Valuation at purchase")}</th><th scope="col">{t("Win rate", "Win rate")}</th><th scope="col">{t("Median return", "Median return")}</th><th scope="col" className="wide">{t("10% terburuk", "Worst 10%")}</th><th scope="col">{t("Sampel tahun", "Year samples")}</th></tr></thead>
          <tbody>{STEP_NAMES.map((_, i) => { const y = v.years[i]; return <tr key={i} aria-current={i === step ? "true" : undefined}><th scope="row">{stepName(i as Step, id)}{i === step && <small>{t("sekarang", "now")}</small>}</th>{y ? <><td>{pct(y.up)}</td><td className={y.q50 >= 0 ? "up" : "down"}>{move(y.q50)}</td><td className={`wide ${y.q10 >= 0 ? "up" : "down"}`}>{move(y.q10)}</td><td>{y.apart}</td></> : <td colSpan={4} className="muted">{t("Belum cukup data", "Not enough data")}</td>}</tr>; })}
            <tr className="total"><th scope="row">{t("Semua hari", "All days")}</th><td>{pct(v.all.up)}</td><td className={v.all.q50 >= 0 ? "up" : "down"}>{move(v.all.q50)}</td><td className={`wide ${v.all.q10 >= 0 ? "up" : "down"}`}>{move(v.all.q10)}</td><td>{v.all.apart}</td></tr></tbody></table>
        <p className="hv-final"><b>{lesson}</b>{here && here.apart < 4 && <span>{t(`Kondisi seperti sekarang baru punya ${here.apart} sampel tahun, jadi belum cukup kuat dijadikan acuan.`, `Conditions like today's only have ${here.apart} year sample${here.apart > 1 ? "s" : ""}, too few to rely on.`)}</span>}</p>
        <p className="hv-fine">{t("Skor valuasi adalah rata-rata persentil dari tiga metrik di atas, dihitung tanpa data masa depan. Undervalued artinya rendah dibanding harga historisnya sendiri, bukan berarti tidak bisa turun lagi.", "The valuation score is the average percentile of the three metrics above, with no look-ahead. Undervalued means low against its own price history. It can still fall further.")}</p>
      </section>
    </div>
  );
}
