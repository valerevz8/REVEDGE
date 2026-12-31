"use client";

import { useMemo, useState } from "react";
import type { Asset } from "../../../lib/assets";
import type { Days } from "../../../lib/risk/days";
import { inRupiah, readFolio, type Part } from "../../../lib/risk/folio";
import { day, nameOf, num } from "../../lib/copy";
import { MOST_PIECES, about, cashText, holdings, type Money } from "../../lib/dca";
import { readNumber } from "./Positions";
import { Choice, Waiting } from "./ui";
import { useLive } from "./use-live";

const HELD: Array<Part["asset"]> = ["BTC", "ETH", "SOL", "BNB", "GOLD", "SPX", "NASDAQ", "USDIDR", "CASH"];

/** What someone holds, checked as a whole: how hard it can fall, and whether it is really spread. */
export default function FolioPanel({ asset, id }: { asset: Asset; id: boolean }) {
  const { data: days, failed } = useLive<Days>("/api/halver/days", 60 * 60_000), { unit, list } = holdings.use(), t = (a: string, b: string) => (id ? a : b);
  const options = HELD.filter((a) => a !== "USDIDR" || unit === "Rp"), called = (a: Part["asset"]) => (a === "CASH" ? (unit === "Rp" ? t("Cash rupiah", "Rupiah cash") : t("Cash atau stablecoin", "Cash or stablecoins")) : a === "USDIDR" ? t("USD atau stablecoin", "USD or stablecoins") : a === "GOLD" ? t("Gold", "Gold") : nameOf(a, id));
  const [kind, setKind] = useState<Part["asset"]>(options.includes(asset) ? asset : "BTC"), [text, setText] = useState(""), amount = readNumber(text), money = (v: number) => cashText(v, unit, id), pct = (v: number, digits = 0) => `${num(v * 100, id, digits)}%`;
  const parts = unit === "Rp" ? list : list.filter((p) => p.asset !== "USDIDR"), result = useMemo(() => (days ? readFolio(parts, unit === "Rp" ? inRupiah(days) : days) : null), [days, unit, JSON.stringify(parts)]), total = parts.reduce((s, p) => s + p.amount, 0); // eslint-disable-line react-hooks/exhaustive-deps
  const add = () => { if (!amount) return; const known = list.some((p) => p.asset === kind); holdings.set({ unit, list: known ? list.map((p) => (p.asset === kind ? { ...p, amount } : p)) : [...list, { asset: kind, amount }].slice(0, MOST_PIECES) }); setText(""); };
  const sorted = [...parts].sort((a, b) => b.amount - a.amount), level = !result ? 0 : result.swing >= 2 ? 3 : result.swing >= 1.2 ? 2 : 1, risky = parts.filter((p) => p.asset !== "CASH").length, spread = result ? result.bets / Math.max(1, risky) : 1;
  const verdict = ["", t("Volatilitas rendah", "Low volatility"), t("Volatilitas sedang", "Medium volatility"), t("Volatilitas tinggi", "High volatility")][level], lost = (v: number) => (v > 0 ? `−${pct(v, 1)} (${money(about(v * total))})` : t("Tidak ada loss", "No loss"));
  return (
    <div className="hv-folio">
      <div className="hv-cols">
        <section className="hv-block">
          <div className="hv-block-head"><h3>{t("Portofolio kamu", "Your portfolio")}</h3><Choice<Money> label={t("Mata uang", "Currency")} value={unit} onChange={(next) => { holdings.set({ unit: next, list }); if (next === "$" && kind === "USDIDR") setKind("CASH"); }} options={[{ value: "Rp", label: "Rp" }, { value: "$", label: "$" }]} /></div>
          <form className="hv-folio-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <label className="hv-field"><span>{t("Aset", "Asset")}</span><select value={kind} onChange={(e) => setKind(e.target.value as Part["asset"])}>{options.map((a) => <option key={a} value={a}>{called(a)}</option>)}</select></label>
            <label className="hv-field"><span>{t("Nilai sekarang", "Current value")}</span><input inputMode="decimal" value={text} placeholder={unit === "Rp" ? (id ? "10.000.000" : "10,000,000") : "1000"} onChange={(e) => setText(e.target.value.slice(0, 20))} /></label>
            <button type="submit" className="hv-btn" disabled={!amount}>{list.some((p) => p.asset === kind) ? t("Ubah", "Change") : t("Tambah", "Add")}</button>
          </form>
          {parts.length > 0 ? <><ul className="hv-folio-list">{sorted.map((p) => <li key={p.asset}><span>{called(p.asset)}</span><span><i style={{ width: `${(p.amount / sorted[0].amount) * 100}%` }} /></span><b>{pct(p.amount / total)}</b><em>{money(p.amount)}</em><button type="button" aria-label={t(`Hapus ${called(p.asset)}`, `Remove ${called(p.asset)}`)} onClick={() => holdings.set({ unit, list: list.filter((x) => x.asset !== p.asset) })}>×</button></li>)}</ul><p className="hv-folio-total"><span>{t("Total", "Total")}</span><b>{money(total)}</b></p></>
            : <p className="hv-say">{t("Isi nilai tiap aset yang kamu pegang, termasuk cash. Hasilnya langsung muncul di sini.", "Enter what each thing you hold is worth, cash included. The result shows up right away.")}</p>}
        </section>
        <section className="hv-block">
          {!parts.length ? <><h3>{t("Yang akan kamu lihat", "What you will see")}</h3><ul className="hv-list"><li>{t("Potensi loss harian dan bulanan portofoliomu.", "The potential daily and monthly loss of your portfolio.")}</li><li>{t("Diversifikasi dan korelasi antar aset.", "Diversification and correlation between assets.")}</li><li>{t("Kontribusi risiko tiap aset.", "The risk contribution of each asset.")}</li></ul></>
            : !days ? <Waiting failed={failed} id={id} lines={6} /> : !result ? <><h3>{t("100% cash", "100% cash")}</h3><p className="hv-say">{t("Tidak terpengaruh volatilitas market, tapi bisa tergerus inflasi.", "Not affected by market volatility, but inflation can eat into it.")}</p></> : <>
              <p className="hv-lead">{t(`${num(result.swing, id)}x volatilitas S&P 500`, `${num(result.swing, id)}x the volatility of the S&P 500`)}</p>
              <p className="hv-call even"><b className={level === 3 ? "down" : level === 2 ? "flat" : "up"}>{verdict}</b></p>
              <dl className="hv-rows"><div><dt>{t("Rata-rata loss di 10% hari terburuk", "Average loss on the worst 10% of days")}</dt><dd className="down">{lost(result.bad)}</dd></div><div><dt>{t(`Loss harian terbesar, ${day(`${result.day.date}T00:00:00Z`, id, true)}`, `Largest daily loss, ${day(`${result.day.date}T00:00:00Z`, id, true)}`)}</dt><dd className="down">{lost(result.day.loss)}</dd></div><div><dt>{t(`Loss bulanan terbesar, sampai ${day(`${result.month.to}T00:00:00Z`, id, true)}`, `Largest monthly loss, to ${day(`${result.month.to}T00:00:00Z`, id, true)}`)}</dt><dd className="down">{lost(result.month.loss)}</dd></div></dl></>}
        </section>
      </div>
      {result && <div className="hv-cols">
        <section className="hv-block"><h3>{t("Diversifikasi", "Diversification")}</h3>
          <p className="hv-bets"><b className={risky > 1 && spread < 0.6 ? "down" : ""}>{num(result.bets, id, 1)}</b><span>{risky < 2 ? t("Belum terdiversifikasi. Semua risiko ada di satu aset.", "Not diversified. All the risk sits in one asset.") : t(`aset efektif dari ${risky} yang kamu hold. ${spread < 0.6 ? "Korelasinya tinggi, diversifikasinya lemah." : spread < 0.85 ? "Sebagian masih berkorelasi." : "Diversifikasinya cukup baik."}`, `effective assets out of the ${risky} you hold. ${spread < 0.6 ? "Correlation is high, diversification is weak." : spread < 0.85 ? "Some are still correlated." : "Fairly well diversified."}`)}</span></p>
          {result.pair && result.pair.together >= 0.6 && <p className="hv-say">{t(`${called(result.pair.a)} dan ${called(result.pair.b)} bergerak searah di ${pct(result.pair.together)} hari.`, `${called(result.pair.a)} and ${called(result.pair.b)} move in the same direction on ${pct(result.pair.together)} of days.`)}</p>}</section>
        <section className="hv-block"><h3>{t("Kontribusi risiko", "Risk contribution")}</h3>
          <ul className="hv-shares">{result.causes.map((c) => <li key={c.asset}><span>{called(c.asset)}</span><span><i className={c.share >= 0 ? "down" : "up"} style={{ width: `${Math.min(100, Math.abs(c.share) * 100)}%` }} /></span><b>{c.share < 0 ? "−" : ""}{pct(Math.abs(c.share))}</b></li>)}</ul>
          {result.shifted && result.bad > 0 && <p className="hv-final"><b>{t(`Simulasi rebalancing: 10% dari ${called(result.shifted.from)} ke cash`, `Rebalancing simulation: 10% from ${called(result.shifted.from)} to cash`)}</b><span>{t(`Rata-rata loss di 10% hari terburuk turun dari −${pct(result.bad, 1)} ke −${pct(result.shifted.bad, 1)}. Potensi profit juga ikut turun.`, `The average loss on the worst 10% of days falls from −${pct(result.bad, 1)} to −${pct(result.shifted.bad, 1)}. The upside shrinks too.`)}</span></p>}</section>
      </div>}
      <p className="hv-fine">{result ? t(`Backtest di ${result.days} hari bursa terakhir${unit === "Rp" ? ", termasuk pergerakan USD/IDR" : ""}. Setahun terakhir bisa beda dari tahun depan. `, `Backtested on the last ${result.days} trading days${unit === "Rp" ? ", including USD/IDR moves" : ""}. The past year can differ from the next. `) : ""}{t("Hitungannya di browser kamu. Isinya tidak dikirim ke mana pun.", "This is worked out in your browser and sent nowhere.")}</p>
    </div>
  );
}
