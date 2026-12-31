"use client";

import { useState, type CSSProperties } from "react";
import type { Asset } from "../../../lib/assets";
import { LENS, PART, WAIT, sideOfBull, type Bias, type Lens, type Sign } from "../../../lib/bias";
import { biasName, biasTone, biasWhy, partName, signRow } from "../../lib/bias";
import { day, nameOf, num } from "../../lib/copy";

const MARK = { "1": "▲", "0": "–", "-1": "▼" } as const, TONE = { "1": "up", "0": "muted", "-1": "down" } as const;

/** Bullish or bearish right now, as one line that opens into every sign it counted. */
export default function BiasStrip({ asset, data: b, failed, lens, ahead, id }: { asset: Asset; data: Bias | null; failed: boolean; lens: Lens; /** What HALVER says about the day to come, so that the state now is not read as a forecast. */ ahead: string | null; id: boolean }) {
  const [open, setOpen] = useState(false), t = (a: string, c: string) => (id ? a : c), name = nameOf(asset, id), ask = lens === "trade" ? t(`Bias ${name} sekarang`, `${name} bias right now`) : t(`Bias ${name} jangka panjang`, `${name} long-term bias`);
  if (!b) return failed ? null : <div className="hv-today-bar" aria-busy="true"><h2>{ask}</h2><p>{t("Menghitung bias", "Working out the bias")}</p></div>;
  const bull = b.bull[lens], side = sideOfBull(bull), after = b.test?.after[lens], like = after?.[side], known = after && like && like.n >= 60, pct = (a: number, n: number) => `${num((a / n) * 100, id, 0)}%`, wait = WAIT[lens], past = b.past[lens].slice(-30);
  const rows = (list: Sign[]) => <dl className="hv-rows">{list.map((s) => { const [label, value] = signRow(s, b.session, id), v = String(s.vote) as keyof typeof MARK; return <div key={s.key}><dt>{label}</dt><dd className={TONE[v]}>{value} <span aria-hidden="true">{MARK[v]}</span><span className="hv-sr">{{ "1": "bullish", "0": t("netral", "neutral"), "-1": "bearish" }[v]}</span></dd></div>; })}</dl>;
  const later = (n: number) => (n === 1 ? t("Besoknya lebih tinggi", "Higher the next day") : t(`${n} hari kemudian lebih tinggi`, `Higher ${n} days later`));
  return (
    <section aria-label={ask}>
      <button type="button" className="hv-today-bar hv-bias-bar" aria-expanded={open} aria-controls="hv-bias-more" onClick={() => setOpen(!open)}>
        <span className="hv-today-ask">{ask}</span>
        <b className={biasTone(bull)}><i aria-hidden="true" />{biasName(bull, id)}</b>
        <span className="hv-today-why">{biasWhy(b, lens, id)}{lens === "trade" && ahead && <> {b.session ? t("Prediksi 1 hari bursa ke depan:", "Prediction for the next trading day:") : t("Prediksi 24 jam ke depan:", "Prediction for the next 24 hours:")} <strong>{ahead}</strong>.</>}</span>
        <span className="hv-bias-share" aria-hidden="true" style={{ "--bull": `${bull * 100}%` } as CSSProperties} />
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="hv-today-more" id="hv-bias-more">
        <div className={`hv-cols${LENS[lens].length > 2 ? " three" : ""}`}>{LENS[lens].map((part) => { const list = b.signs.filter((s) => PART[s.key] === part); return list.length > 0 && <div key={part} className="hv-block"><h3>{partName(part, id)}</h3>{rows(list)}</div>; })}</div>
        <div className="hv-cols">
          <div className="hv-block"><h3>{b.session ? t("30 hari bursa terakhir", "Last 30 trading days") : t("30 hari terakhir", "Last 30 days")}</h3>
            <div className="hv-bias-days" role="img" aria-label={t(`${past.filter((p) => sideOfBull(p[1]) === "bull").length} hari bullish, ${past.filter((p) => sideOfBull(p[1]) === "bear").length} hari bearish`, `${past.filter((p) => sideOfBull(p[1]) === "bull").length} bullish days, ${past.filter((p) => sideOfBull(p[1]) === "bear").length} bearish days`)}>{past.map(([at, p]) => <i key={at} className={biasTone(p)} title={`${day(at, id)}: ${biasName(p, id)}`} style={{ "--size": `${Math.max(4, Math.abs(p - 0.5) * 100)}%` } as CSSProperties} data-up={p >= 0.5} />)}</div>
            <p className="hv-strip-days"><span>{day(past[0][0], id)}</span><span>{day(past[past.length - 1][0], id)}</span></p></div>
          {known && <div className="hv-block"><h3>{t(`Setelah hari ${side === "even" ? "netral" : side === "bull" ? "bullish" : "bearish"}`, `After ${side === "even" ? "neutral" : side === "bull" ? "bullish" : "bearish"} days`)}</h3>
            <dl className="hv-rows">{(["soon", "later"] as const).map((k) => <div key={k}><dt>{later(wait[k])}</dt><dd>{pct(like[k], like.n)}, {t("biasanya", "usually")} {pct(after.all[k], after.all.n)}</dd></div>)}<div><dt>{t("Dihitung dari", "Counted over")}</dt><dd>{num(like.n, id, 0)} {t("hari", "days")}, {t("sejak", "since")} {new Date(b.test!.from).getFullYear()}</dd></div></dl></div>}
        </div>
        <p className="hv-fine">{t("Bias membaca kondisi market sekarang. Prediksi menghitung apa yang biasanya terjadi setelah kondisi seperti ini, jadi keduanya bisa beda. Contohnya setelah naik tajam: bias-nya bullish, tapi harga sering koreksi dulu.", "The bias reads the market as it is now. The prediction counts what usually followed conditions like these, so the two can differ. After a sharp rise, for example, the bias is bullish while price often pulls back first.")}</p>
      </div>}
    </section>
  );
}
