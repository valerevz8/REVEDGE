"use client";

import { useEffect, useState } from "react";
import { ASSETS, isCoin, type Asset } from "../../../lib/assets";
import type { Hold } from "../../../lib/risk/hold";
import { TILT, stepOf, type Step, type Value } from "../../../lib/value";
import { nameOf, num, signed } from "../../lib/copy";
import { about, cashText, saving, type Money } from "../../lib/dca";
import { STEP_NAMES, stepName } from "../../lib/value";
import { readNumber } from "./Positions";
import { Choice, Waiting } from "./ui";
import { useLive } from "./use-live";

const two = (v: number) => String(v).padStart(2, "0");
/** The coming buying days, today included. */
function datesFrom(now: number, day: number, count: number) { const d = new Date(now), first = d.getDate() <= day ? 0 : 1; return Array.from({ length: count }, (_, i) => new Date(d.getFullYear(), d.getMonth() + first + i, day, 9)); }
/** A calendar file any phone can open: one reminder a month. */
function calendarFile(name: string, dates: Date[], months: number, id: boolean) {
  const at = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T090000`, title = `DCA ${name}`, text = id ? "Cek dulu valuasinya di HALVER, lalu beli sesuai rencana DCA." : "Check the valuation on HALVER, then buy according to your DCA plan.";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HALVER//ID", "BEGIN:VEVENT", `UID:halver-${name.replace(/\W/g, "")}-${at(dates[0])}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART:${at(dates[0])}`, "DURATION:PT15M", `RRULE:FREQ=MONTHLY;COUNT=${months}`, `SUMMARY:${title}`, `DESCRIPTION:${text.replace(/,/g, "\\,")}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

/** A monthly buying plan: how much, when, and what the same plan did in the past. */
export default function DcaPanel({ asset, value, failed, live, rate, now, id }: { asset: Asset; value: Value | null; failed: boolean; live?: number; /** Rupiah in one dollar. */ rate: number | null; now: number; id: boolean }) {
  const basket = ASSETS[asset].kind === "basket", { data: hold } = useLive<Hold>(basket ? null : `/api/halver/hold?asset=${asset}`, 30 * 60_000), plan = saving.use(), t = (a: string, b: string) => (id ? a : b), name = nameOf(asset, id), [file, setFile] = useState("");
  const set = (next: Partial<typeof plan>) => saving.set({ ...plan, ...next }), monthly = readNumber(plan.amount), dates = now ? datesFrom(now, plan.day, 6) : [], first = dates[0]?.getTime();
  useEffect(() => { if (!first) return; const url = URL.createObjectURL(new Blob([calendarFile(name, datesFrom(Date.now(), plan.day, 1), plan.months, id)], { type: "text/calendar" })); setFile(url); return () => URL.revokeObjectURL(url); }, [first, name, plan.day, plan.months, id]);
  if (basket) return <p className="hv-empty">{t(`${name} tidak bisa dibeli langsung. Pilih aset lain di atas.`, `${name} cannot be bought directly. Pick another asset above.`)}</p>;
  if (!value || !now) return <Waiting failed={failed} id={id} lines={8} />;
  const step = stepOf(value.score), money = (v: number) => cashText(v, plan.unit, id), factor = plan.tilt ? TILT[step] : 1, amount = monthly ? monthly * factor : null, price = live ?? value.price, units = amount && isCoin(asset) ? (plan.unit === "$" ? amount : rate ? amount / rate : 0) / price : 0;
  const span = hold?.spans.find((s) => s.months === plan.months), s = span?.monthly, tilt = value.tilt.find((x) => x.months === plan.months), total = (monthly ?? 0) * plan.months, pct = (v: number) => `${num(v * 100, id, 0)}%`, move = (v: number) => signed(v * 100, id, Math.abs(v) < 0.1 ? 1 : 0), end = (v: number) => (monthly ? `${money(about(total * (1 + v)))} (${move(v)})` : move(v));
  const when = (d: Date) => d.toLocaleDateString(id ? "id-ID" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="hv-dca">
      <div className="hv-cols">
        <section className="hv-block">
          <h3>{t(`DCA ${name}`, `DCA ${name}`)}</h3>
          <div className="hv-dca-form">
            <label className="hv-field wide"><span>{t("Budget per bulan", "Budget per month")}</span><span className="hv-dca-money"><Choice<Money> label={t("Mata uang", "Currency")} value={plan.unit} onChange={(unit) => set({ unit })} options={[{ value: "Rp", label: "Rp" }, { value: "$", label: "$" }]} /><input inputMode="decimal" value={plan.amount} placeholder={plan.unit === "Rp" ? (id ? "1.000.000" : "1,000,000") : "100"} onChange={(e) => set({ amount: e.target.value.slice(0, 20) })} /></span></label>
            <div className="hv-field"><span>{t("Durasi DCA", "DCA duration")}</span><Choice label={t("Berapa lama", "For how long")} value={String(plan.months)} onChange={(v) => set({ months: Number(v) })} options={[12, 24, 36].map((m) => ({ value: String(m), label: `${m / 12} ${t("tahun", m > 12 ? "years" : "year")}` }))} /></div>
            <label className="hv-field"><span>{t("Tanggal beli", "Buy date")}</span><select value={plan.day} onChange={(e) => set({ day: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
            <label className="hv-switch wide"><span><b>{t("DCA dinamis", "Dynamic DCA")}</b><small>{t("Beli lebih banyak saat undervalued, lebih sedikit saat overvalued.", "Buy more when undervalued, less when overvalued.")}</small></span><input type="checkbox" role="switch" checked={plan.tilt} onChange={(e) => set({ tilt: e.target.checked })} /></label>
          </div>
        </section>
        <section className="hv-block">
          <p className="hv-lead">{dates[0] && when(dates[0])}</p>
          <p className="hv-call even"><b>{amount ? money(amount) : `${num(factor, id, 2)}x`}</b><span>{plan.tilt ? `${stepName(step, id)}, ${num(factor, id, 2)}x ${t("dari budget", "the budget")}` : t("Nominal tetap", "Fixed amount")}{units > 0 ? `, ± ${num(units, id, units < 0.01 ? 5 : 3)} ${asset}` : ""}</span></p>
          {!monthly && <p className="hv-say">{t("Isi budget untuk melihat angkanya.", "Fill in a budget to see the amounts.")}</p>}
          {plan.tilt && <dl className="hv-rows">{STEP_NAMES.map((_, i) => <div key={i} aria-current={i === step ? "true" : undefined}><dt>{stepName(i as Step, id)}</dt><dd>{monthly ? money(monthly * TILT[i]) : `${num(TILT[i], id, 2)}x`}</dd></div>)}</dl>}
          <p className="hv-dca-dates">{t("Jadwal berikutnya", "Next buys")}: {dates.slice(1, 4).map(when).join(", ")}</p>
          {file && <a className="hv-btn" href={file} download="halver-dca.ics">{t("Tambah reminder ke kalender", "Add reminders to the calendar")}</a>}
        </section>
      </div>
      <div className="hv-cols">
        <section className="hv-block"><h3>{t(`Backtest DCA ${plan.months / 12} tahun`, `${plan.months / 12}-year DCA backtest`)}</h3>
          {s && span ? <dl className="hv-rows">{monthly && <div><dt>{t("Total modal", "Total invested")}</dt><dd>{money(total)}</dd></div>}<div><dt>{t("Win rate", "Win rate")}</dt><dd>{pct(s.up)}</dd></div><div><dt>{t("Median return", "Median return")}</dt><dd className={s.q50 >= 0 ? "up" : "down"}>{end(s.q50)}</dd></div><div><dt>{t("10% terburuk", "Worst 10%")}</dt><dd className={s.q10 >= 0 ? "up" : "down"}>{end(s.q10)}</dd></div><div><dt>{t("10% terbaik", "Best 10%")}</dt><dd className={s.q90 >= 0 ? "up" : "down"}>{end(s.q90)}</dd></div></dl>
            : hold ? <p className="hv-say">{t(`Data historis ${name} belum cukup untuk durasi ini.`, `The history of ${name} is too short for this plan.`)}</p> : <Waiting failed={false} id={id} lines={4} />}
          {s && span && <p className="hv-fine">{t(`${num(s.n, id, 0)} tanggal mulai, tapi hanya ${span.apart} periode yang tidak overlap. Nominal tiap bulan tetap.`, `${num(s.n, id, 0)} starting dates, but only ${span.apart} periods that do not overlap. Same amount every month.`)}</p>}</section>
        <section className="hv-block"><h3>{t("DCA dinamis vs DCA biasa", "Dynamic DCA vs regular DCA")}</h3>
          {tilt ? <><dl className="hv-rows"><div><dt>{t("Average price DCA dinamis", "Dynamic DCA average price")}</dt><dd>{pct(Math.abs(tilt.cost)) === "0%" ? `${num(Math.abs(tilt.cost) * 100, id)}%` : `${num(Math.abs(tilt.cost) * 100, id)}%`} {tilt.cost < 0 ? t("lebih rendah", "lower") : t("lebih tinggi", "higher")}</dd></div><div><dt>{t("Median return DCA biasa", "Regular DCA median return")}</dt><dd>{move(tilt.even)}</dd></div><div><dt>{t("Median return DCA dinamis", "Dynamic DCA median return")}</dt><dd>{move(tilt.tilted)}</dd></div><div><dt>{t("DCA dinamis menang di", "Dynamic DCA won in")}</dt><dd>{pct(tilt.better)} {t("backtest", "of backtests")}</dd></div></dl>
            <p className="hv-say">{Math.abs(tilt.tilted - tilt.even) < 0.015 ? t("Selisihnya kecil. Yang paling penting tetap konsisten DCA.", "The difference is small. Staying consistent matters most.") : tilt.tilted > tilt.even ? t("Return-nya lebih tinggi, tapi tidak menghindarkan kamu dari bear market.", "Returns were higher, but it does not protect you from a bear market.") : t("Median return-nya tidak lebih tinggi. DCA biasa sudah cukup.", "The median return was no higher. Regular DCA is enough.")}</p><p className="hv-fine">{t(`${num(tilt.n, id, 0)} tanggal mulai, ${tilt.apart} periode yang tidak overlap. Return dihitung terhadap total modal.`, `${num(tilt.n, id, 0)} starting dates, ${tilt.apart} periods that do not overlap. Return on total invested.`)}</p></>
            : <p className="hv-say">{t(`Data historis ${name} belum cukup untuk backtest.`, `The history of ${name} is too short to test this.`)}</p>}</section>
      </div>
      <p className="hv-fine">{t("Past performance bukan jaminan hasil ke depan. Fee, pajak, dan perubahan kurs rupiah belum dihitung. Rencanamu hanya disimpan di browser ini.", "Past performance does not guarantee future results. Fees, tax and changes in the rupiah rate are not counted. Your plan is kept in this browser only.")}</p>
    </div>
  );
}
