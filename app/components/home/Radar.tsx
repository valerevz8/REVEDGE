"use client";

import { useState } from "react";
import { price as priceText, type Asset } from "../../../lib/assets";
import { AFTER_HOUR, type Radar, type RadarLevel } from "../../../lib/radar";
import { nameOf, num } from "../../lib/copy";
import { openAlerts } from "../../lib/push";
import { RADAR_TONE, radarName, radarWhy, share, sizeOf, whyRow } from "../../lib/radar";

const LEVELS: RadarLevel[] = ["calm", "raised", "high"];

/** Is a big move coming? Says how likely it is and what to have ready, and names a side only once a move has begun. */
export default function RadarStrip({ asset, data: r, failed, live, onPlan, id }: { asset: Asset; data: Radar | null; failed: boolean; live?: number; onPlan: () => void; id: boolean }) {
  const [open, setOpen] = useState(false), t = (a: string, b: string) => (id ? a : b), name = nameOf(asset, id), ask = t(`Radar gerakan besar ${name}`, `${name} big move radar`);
  if (!r) return failed ? null : <div className="hv-today-bar" aria-busy="true"><h2>{ask}</h2><p>{t("Menghitung peluang", "Working out the odds")}</p></div>;
  const began = r.started, money = (away: number) => (live ? priceText(live * (1 + away), asset, id) : "—"), size = sizeOf(r.size, id), most = Math.max(...r.why.map((w) => Math.abs(w.points)), 3);
  const tone = began ? (began.side > 0 ? "up" : "down") : r.test.works ? RADAR_TONE[r.level] : "muted";
  const title = began ? (began.side > 0 ? t("Sudah mulai naik", "Rise under way") : t("Sudah mulai turun", "Drop under way")) : r.test.works ? radarName(r.level, id) : t("Belum terbukti", "Not proven");
  return (
    <section aria-label={ask}>
      <button type="button" className="hv-today-bar" aria-expanded={open} aria-controls="hv-radar-more" onClick={() => setOpen(!open)}>
        <span className="hv-today-ask">{ask}</span>
        <b className={tone}><i aria-hidden="true" />{title}</b>
        <span className="hv-today-why">{radarWhy(r, id)}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="hv-today-more" id="hv-radar-more">
        <div className="hv-cols three">
          <div className="hv-block"><h3>{r.session ? t("1 hari bursa ke depan", "Next trading day") : t("24 jam ke depan", "Next 24 hours")}</h3><dl className="hv-rows">
            <div><dt>{t(`Naik ${size} atau lebih`, `Up ${size} or more`)}</dt><dd>{share(r.up, id)}, {money(r.size)}</dd></div>
            <div><dt>{t(`Turun ${size} atau lebih`, `Down ${size} or more`)}</dt><dd>{share(r.down, id)}, {money(1 / (1 + r.size) - 1)}</dd></div>
            <div><dt>{t("Salah satunya", "Either one")}</dt><dd className={r.test.works ? RADAR_TONE[r.level] : undefined}>{share(r.chance, id)}, {t("biasanya", "usually")} {share(r.base, id)}</dd></div></dl></div>
          <div className="hv-block"><h3>{t("Kenapa", "Why")}</h3><dl className="hv-rows">{r.why.map((w) => { const [label, value] = whyRow(w, r, id), much = Math.abs(w.points) >= most * 0.15; return <div key={w.key}><dt>{label}</dt><dd>{value} <span aria-hidden="true" className="muted">{much ? (w.points > 0 ? "▲" : "▼") : "–"}</span><span className="hv-sr">{much ? (w.points > 0 ? t("menaikkan peluang", "raises the odds") : t("menurunkan peluang", "lowers the odds")) : t("netral", "neutral")}</span></dd></div>; })}</dl></div>
          <div className="hv-block"><h3>{t("Hasil backtest", "Backtest")}</h3><dl className="hv-rows">
            {LEVELS.map((level) => { const l = r.test.levels[level]; return <div key={level}><dt>{t(`Waktu radar ${radarName(level, id)}`, `When the radar said ${radarName(level, id)}`)}</dt><dd>{l.days >= 15 ? <>{share(l.real, id)} {t("dari", "of")} {num(l.days, id, 0)} {t("hari", "days")}</> : "—"}</dd></div>; })}
            <div><dt>{t("Semua hari", "All days")}</dt><dd>{share(r.test.base, id)}</dd></div></dl></div>
        </div>
        {began && <p className="hv-radar-note">{t(`Setelah jam sebesar ini, BTC lanjut searah lebih dulu di ${share(AFTER_HOUR.on / AFTER_HOUR.n, true)} kejadian, berbalik lebih dulu di ${share(AFTER_HOUR.back / AFTER_HOUR.n, true)}, sisanya tidak ke mana-mana dalam 24 jam. Dari ${AFTER_HOUR.n} kejadian sejak ${AFTER_HOUR.from}${asset === "BTC" ? "" : `, belum diuji khusus untuk ${name}`}.`, `After an hour this large, BTC went on first ${share(AFTER_HOUR.on / AFTER_HOUR.n, false)} of the time and turned back first ${share(AFTER_HOUR.back / AFTER_HOUR.n, false)}; the rest went nowhere within 24 hours. From ${AFTER_HOUR.n} cases since ${AFTER_HOUR.from}${asset === "BTC" ? "" : `, not tested for ${name} itself`}.`)}</p>}
        <p className="hv-fine">{t(`Yang kebaca duluan adalah besarnya gerakan, bukan arahnya. Di backtest, peluang naik dan turunnya hampir sama, jadi siapkan dua skenario. Backtest sejak ${new Date(r.test.from).getFullYear()}.`, `What shows in advance is the size of a move, not its direction. In the backtest up and down were about even, so prepare both scenarios. Backtested since ${new Date(r.test.from).getFullYear()}.`)}{!r.test.works && t(` Untuk ${name}, hari yang ditandai belum cukup beda dari hari lain, jadi jangan dijadikan acuan.`, ` For ${name} the marked days did not differ enough from other days, so do not rely on it.`)}</p>
        <div className="hv-share-do"><button type="button" className="hv-btn" onClick={onPlan}>{t("Lihat trading plan", "See the trading plan")}</button><button type="button" className="hv-btn" onClick={() => openAlerts(true)}>{t("Kabari aku", "Alert me")}</button></div>
      </div>}
    </section>
  );
}
