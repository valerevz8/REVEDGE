"use client";

import { useState } from "react";
import { price as priceText, type Asset } from "../../../lib/assets";
import { AFTER_HOUR, CVD_PUSH, VOLUME_PUSH, type Radar, type RadarLevel, type Setups } from "../../../lib/radar";
import { smooth } from "../../lib/chart";
import { day, nameOf, num } from "../../lib/copy";
import { openAlerts } from "../../lib/push";
import { RADAR_TONE, radarName, radarWhy, setupOn, setupPast, share, sizeOf, whyRow } from "../../lib/radar";

const LEVELS: RadarLevel[] = ["calm", "raised", "high"];

const cash = (v: number, id: boolean) => { const a = Math.abs(v), [n, unit] = a >= 1e9 ? [a / 1e9, id ? " miliar" : "B"] : a >= 1e6 ? [a / 1e6, id ? " juta" : "M"] : [a / 1e3, id ? " ribu" : "K"]; return `${v < 0 ? "−" : "+"}$${num(n, id, n < 10 ? 1 : 0)}${unit}`; };

/** Price and CVD over the same week, each on its own scale: what matters is whether they go the same way. */
function Flow({ week, id }: { week: Setups["week"]; id: boolean }) {
  const W = 420, H = 150, line = (k: 1 | 2) => { const list = week.map((w) => w[k]), lo = Math.min(...list), hi = Math.max(...list); return smooth(list.map((v, i): [number, number] => [(i / (list.length - 1)) * W, H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16)])); };
  const price = (week[week.length - 1][1] / week[0][1] - 1) * 100, flow = week[week.length - 1][2] - week[0][2], word = (v: number) => (v >= 0 ? (id ? "naik" : "up") : id ? "turun" : "down");
  return <><svg className="hv-flow" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={id ? `7 hari: harga ${word(price)} ${num(Math.abs(price), id)}%, CVD ${word(flow)} ${cash(flow, id)}` : `7 days: price ${word(price)} ${num(Math.abs(price), id)}%, CVD ${word(flow)} ${cash(flow, id)}`}><path className="price" d={line(1)} /><path className="cvd" d={line(2)} /></svg>
    <p className="hv-strip-days"><span>{day(week[0][0], id)}</span><span>{day(week[week.length - 1][0], id)}</span></p>
    <p className="hv-key hv-flow-key"><span><i className="price" />{id ? "Harga" : "Price"}</span><span><i className="cvd" />CVD {cash(flow, id)}</span></p></>;
}
const Mark = ({ on }: { on: boolean }) => <svg viewBox="0 0 20 20" className={`hv-met${on ? " on" : ""}`} aria-hidden="true"><circle cx="10" cy="10" r="8" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />{on && <path d="m6.4 10.2 2.5 2.5 4.8-5.2" fill="none" stroke="var(--soft)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}</svg>;

/** Is a big move coming? Says how likely it is and what to have ready, and names a side only once a move has begun. */
export default function RadarStrip({ asset, data: r, failed, live, onPlan, id }: { asset: Asset; data: Radar | null; failed: boolean; live?: number; onPlan: () => void; id: boolean }) {
  const [open, setOpen] = useState(false), t = (a: string, b: string) => (id ? a : b), name = nameOf(asset, id), ask = t(`Radar gerakan besar ${name}`, `${name} big move radar`);
  if (!r) return failed ? null : <div className="hv-today-bar" aria-busy="true"><h2>{ask}</h2><p>{t("Menghitung peluang", "Working out the odds")}</p></div>;
  const began = r.started, money = (away: number) => (live ? priceText(live * (1 + away), asset, id) : "—"), size = sizeOf(r.size, id), most = Math.max(...r.why.map((w) => Math.abs(w.points)), 3);
  const s = r.setups, on = setupOn(s), done = (list: boolean[]) => list.filter(Boolean).length;
  const side = (dir: 1 | -1) => {
    const x = dir > 0 ? s!.up : s!.down, up = dir > 0, past = setupPast(r, dir, id), level = priceText(x.level, asset, id);
    return <div className="hv-block"><h3 className={up ? "up" : "down"}>{up ? t("Setup naik", "Setup for a rise") : t("Setup turun", "Setup for a drop")}<em>{done(x.met)}/3</em></h3>
      <ul className="hv-setup">
        <li><Mark on={x.met[0]} /><span>{t(`Candle 4H close di ${up ? "atas" : "bawah"} ${level}`, `4H candle closes ${up ? "above" : "below"} ${level}`)}<small>{t(`${up ? "High" : "Low"} 3 hari terakhir`, `3-day ${up ? "high" : "low"}`)}</small></span></li>
        <li><Mark on={x.met[1]} /><span>{t(`CVD ${up ? "naik" : "turun"} kuat`, `CVD strongly ${up ? "up" : "down"}`)}<small>{t(`24 jam ${cash(s!.net, id)} (${s!.cvd >= 0 ? "+" : "−"}${num(Math.abs(s!.cvd), id, 2)} SD), perlu ${up ? "+" : "−"}${num(CVD_PUSH, id, 0)} SD`, `24h ${cash(s!.net, id)} (${s!.cvd >= 0 ? "+" : "−"}${num(Math.abs(s!.cvd), id, 2)} SD), needs ${up ? "+" : "−"}${num(CVD_PUSH, id, 0)} SD`)}</small></span></li>
        <li><Mark on={x.met[2]} /><span>{t("Volume di atas normal", "Volume above normal")}<small>{t(`${num(s!.volume, id, 2)}x, perlu ${num(VOLUME_PUSH, id, 2)}x`, `${num(s!.volume, id, 2)}x, needs ${num(VOLUME_PUSH, id, 2)}x`)}</small></span></li>
      </ul>{past && <p className="hv-fine">{past} {t(`${dir > 0 ? r.setups!.test!.up.n : r.setups!.test!.down.n} kejadian, 4 koin.`, `${dir > 0 ? r.setups!.test!.up.n : r.setups!.test!.down.n} cases, 4 coins.`)}</p>}</div>;
  };
  const tone = on ? (on.side > 0 ? "up" : "down") : began ? (began.side > 0 ? "up" : "down") : r.test.works ? RADAR_TONE[r.level] : "muted";
  const title = on ? (on.side > 0 ? t("Setup naik lengkap", "Setup for a rise complete") : t("Setup turun lengkap", "Setup for a drop complete")) : began ? (began.side > 0 ? t("Sudah mulai naik", "Rise under way") : t("Sudah mulai turun", "Drop under way")) : r.test.works ? radarName(r.level, id) : t("Belum terbukti", "Not proven");
  return (
    <section aria-label={ask}>
      <button type="button" className="hv-today-bar" aria-expanded={open} aria-controls="hv-radar-more" onClick={() => setOpen(!open)}>
        <span className="hv-today-ask">{ask}</span>
        <b className={tone}><i aria-hidden="true" />{title}</b>
        <span className="hv-today-why">{radarWhy(r, id)}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="hv-today-more" id="hv-radar-more">
        {s && <div className="hv-cols three hv-setups">{side(1)}{side(-1)}<div className="hv-block"><h3>{t("Harga dan CVD, 7 hari", "Price and CVD, 7 days")}</h3><Flow week={s.week} id={id} /></div></div>}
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
        <p className="hv-fine">{t(`Yang kebaca duluan adalah besarnya gerakan, bukan arahnya${s ? ". CVD, stochastic, EMA, dan makro sudah diuji, dan arahnya baru sedikit lebih jelas saat satu setup lengkap" : ""}. Siapkan dua skenario. Backtest sejak ${new Date(r.test.from).getFullYear()}.`, `What shows in advance is the size of a move, not its direction${s ? ". CVD, stochastic, EMA and macro were tested too, and the side only gets somewhat clearer once a setup is complete" : ""}. Prepare both scenarios. Backtested since ${new Date(r.test.from).getFullYear()}.`)}{!r.test.works && t(` Untuk ${name}, hari yang ditandai belum cukup beda dari hari lain, jadi jangan dijadikan acuan.`, ` For ${name} the marked days did not differ enough from other days, so do not rely on it.`)}</p>
        <div className="hv-share-do"><button type="button" className="hv-btn" onClick={onPlan}>{t("Lihat trading plan", "See the trading plan")}</button><button type="button" className="hv-btn" onClick={() => openAlerts(true)}>{t("Kabari aku", "Alert me")}</button></div>
      </div>}
    </section>
  );
}
