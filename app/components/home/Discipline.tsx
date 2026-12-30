"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { price as priceText } from "../../../lib/assets";
import { EVENTS, etToUtcMs } from "../../../lib/calendar/events";
import { releaseType } from "../../../lib/calendar/impact";
import { scoreOf } from "../../../lib/guess";
import { LEAST, habits, moveOf, tally, timesRisk, type Habit, type Result } from "../../../lib/result";
import type { Days } from "../../../lib/risk/days";
import { readBook, type Held } from "../../../lib/risk/book";
import { day, nameOf, num, signed } from "../../lib/copy";
import { useGuesses } from "../../lib/guesses";
import { setLimits, type Limits } from "../../lib/limits";
import { dropResult } from "../../lib/results";
import type { SavedPosition } from "../../../lib/position";

const WEEK = 7 * 86_400_000;
export type Cash = (dollars: number) => string;

export type DayState = { net: number; trades: number; /** Percent of the capital lost today. */ used: number; over: boolean };

/** A brake people set themselves: the most they allow to lose, and to trade, in one day. */
export function Brake({ limits, state, capital, cash, id }: { limits: Limits; state: DayState; capital: number | null; cash: Cash; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), [edit, setEdit] = useState<{ loss: string; trades: string } | null>(null);
  const ready = edit && Number(edit.loss.replace(",", ".")) > 0 && Number(edit.trades) >= 1;
  const meter = (name: string, value: string, share: number) => <div className="hv-meter"><p><span>{name}</span><b>{value}</b></p><i style={{ "--at": `${Math.min(100, Math.max(0, share * 100))}%` } as CSSProperties} className={share >= 1 ? "full" : share >= 0.7 ? "near" : ""} /></div>;
  return (
    <section className={`hv-brake${limits.on && state.over ? " over" : ""}`} aria-label={t("Rem harian", "Daily brake")}>
      <div className="hv-brake-head"><div><h3>{t("Rem harian", "Daily brake")}</h3><p>{!limits.on ? t("Tentukan batas rugi dan jumlah trade sehari. HALVER menahan kamu saat batasnya tercapai.", "Set the most you allow to lose and to trade in one day. HALVER holds you back once it is reached.") : state.over ? t("Batas hari ini sudah tercapai. Berhenti dulu, lanjut besok.", "Today's limit has been reached. Stop here and carry on tomorrow.") : t("Masih di dalam batas hari ini.", "Still within today's limits.")}</p></div>
        {!edit && <button type="button" className="hv-btn" onClick={() => setEdit({ loss: String(limits.loss).replace(".", id ? "," : "."), trades: String(limits.trades) })}>{limits.on ? t("Ubah", "Change") : t("Atur batas", "Set limits")}</button>}</div>
      {edit ? <form onSubmit={(e) => { e.preventDefault(); if (!ready) return; setLimits({ on: true, loss: Number(edit.loss.replace(",", ".")), trades: Math.round(Number(edit.trades)) }); setEdit(null); }}>
        <label className="hv-field"><span>{t("Rugi paling banyak sehari (%)", "Most to lose in a day (%)")}</span><span><input inputMode="decimal" autoComplete="off" value={edit.loss} onChange={(e) => setEdit({ ...edit, loss: e.target.value })} /></span></label>
        <label className="hv-field"><span>{t("Trade paling banyak sehari", "Most trades in a day")}</span><span><input inputMode="numeric" autoComplete="off" value={edit.trades} onChange={(e) => setEdit({ ...edit, trades: e.target.value })} /></span></label>
        <div className="hv-share-do"><button type="submit" className="hv-btn solid" disabled={!ready}>{t("Simpan", "Save")}</button>{limits.on && <button type="button" className="hv-btn" onClick={() => { setLimits({ ...limits, on: false }); setEdit(null); }}>{t("Matikan", "Switch off")}</button>}<button type="button" className="hv-btn" onClick={() => setEdit(null)}>{t("Batal", "Cancel")}</button></div>
      </form> : limits.on && <div className="hv-meters">{meter(t("Rugi hari ini", "Lost today"), `${cash(Math.max(0, -state.net))} ${t("dari", "of")} ${capital ? cash((capital * limits.loss) / 100) : `${num(limits.loss, id, 1)}%`}`, state.used / limits.loss)}{meter(t("Trade hari ini", "Trades today"), `${state.trades} ${t("dari", "of")} ${limits.trades}`, state.trades / limits.trades)}</div>}
    </section>
  );
}

/** What the watched positions are together: several bets, or one bet several times. */
export function BookPanel({ held, list, planned, capital, days, failed, cash, id }: { held: Held[]; list: SavedPosition[]; /** Loss when every stop is hit where it was set. */ planned: number; capital: number | null; days: Days | null; failed: boolean; cash: Cash; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), book = days && held.length > 1 ? readBook(held, days) : null, share = (v: number) => (capital ? `, ${num((v / capital) * 100, id, 1)}% ${t("modal", "of capital")}` : "");
  const name = (key: string) => { const p = list.find((x) => x.key === key)!; return `${nameOf(p.asset, id)} ${p.side === "long" ? "Long" : "Short"}`; }, parts = book ? held.map((h) => [h.key, book.parts[h.key] ?? 0] as const).sort((a, b) => b[1] - a[1]) : [], widest = Math.max(...parts.map((p) => Math.abs(p[1])), 1e-9), top = book?.pairs[0];
  const heavy = capital !== null && planned / capital > 0.05, alike = book ? book.bets / held.length : 1;
  return (
    <section className="hv-block hv-together">
      <h3>{t("Risiko gabungan", "Combined risk")}</h3>
      {held.length < 2 ? <p className="hv-say">{list.length < 2 ? t("Muncul setelah kamu memantau dua posisi atau lebih.", "Appears once you watch two or more positions.") : t("Perlu dua posisi yang punya ukuran dan stop yang belum lewat. Isi modal dan batas rugi waktu menyimpan.", "Needs two positions with a size and a stop that has not been passed. Fill in capital and max loss when you save.")}</p>
        : !book ? <p className="hv-say">{failed ? t("Data hariannya belum bisa dimuat. HALVER mencoba lagi.", "The daily data could not be loaded. HALVER is trying again.") : t("Menghitung", "Working it out")}</p> : <>
        <p className="hv-bets"><b className={alike < 0.6 ? "down" : ""}>{num(book.bets, id, 1)}</b><span>{t(`posisi sebenarnya, dari ${held.length} yang kamu pegang. ${alike < 0.6 ? "Hampir semuanya bertaruh hal yang sama." : alike < 0.85 ? "Sebagian bergerak bareng." : "Risikonya cukup tersebar."}`, `separate bets, out of the ${held.length} you hold. ${alike < 0.6 ? "They nearly all bet on the same thing." : alike < 0.85 ? "Some of them move together." : "The risk is fairly well spread."}`)}</span></p>
        <dl className="hv-rows"><div><dt>{t("Kalau semua stop kena", "If every stop is hit")}</dt><dd className="down">−{cash(planned)}{share(planned)}</dd></div><div><dt>{t("Rata-rata di 1 dari 10 hari terburuk", "Average of the worst 1 in 10 days")}</dt><dd className="down">{book.bad > 0 ? "−" : "+"}{cash(Math.abs(book.bad))}{share(book.bad)}</dd></div><div><dt>{t(`Hari terburuk, ${day(`${book.worst.date}T00:00:00Z`, id, true)}`, `Worst day, ${day(`${book.worst.date}T00:00:00Z`, id, true)}`)}</dt><dd className="down">{book.worst.loss > 0 ? "−" : "+"}{cash(Math.abs(book.worst.loss))}</dd></div></dl>
        <h4>{t("Yang paling menyumbang di hari buruk", "What adds most on a bad day")}</h4>
        <ul className="hv-shares">{parts.map(([key, v]) => <li key={key}><span>{name(key)}</span><span><i className={v >= 0 ? "down" : "up"} style={{ width: `${(Math.abs(v) / widest) * 100}%` }} /></span><b>{v >= 0 ? "−" : "+"}{cash(Math.abs(v))}</b></li>)}</ul>
        {top && top.together >= 0.65 && <p className="hv-final"><b>{t(`${name(top.a)} dan ${name(top.b)} untung dan rugi bareng di ${num(top.together * 100, id, 0)}% hari.`, `${name(top.a)} and ${name(top.b)} win and lose together on ${num(top.together * 100, id, 0)}% of days.`)}</b><span>{t("Anggap keduanya satu posisi waktu menentukan ukuran.", "Treat them as one position when you decide the size.")}</span></p>}
        {heavy && <p className="hv-final"><b>{t("Total risikonya besar.", "The total risk is large.")}</b><span>{t(`Kalau semua stop kena, ${num((planned / capital!) * 100, id, 1)}% modal hilang. Banyak trader menahannya di bawah 5%.`, `If every stop is hit, ${num((planned / capital!) * 100, id, 1)}% of the capital is gone. Many traders keep this below 5%.`)}</span></p>}
        <p className="hv-fine">{t(`Posisi hari ini diuji di ${book.days} hari bursa terakhir, dari harga penutupan. Rugi tiap posisi berhenti di stopnya. Hitungannya di browser kamu, tidak dikirim ke mana pun.`, `Today's positions run through the last ${book.days} trading days, on closing prices. Each loss ends at its stop. This is worked out in your browser and sent nowhere.`)}</p>
      </>}
    </section>
  );
}

const HABIT: Record<Habit["key"], [id: [string, string], en: [string, string]]> = {
  release: [["Dibuka kurang dari sehari sebelum rilis besar", "Jauh dari rilis besar"], ["Opened within a day before a big release", "Away from big releases"]],
  leverage: [["Leverage di atas 10x", "Leverage 10x atau kurang"], ["Leverage above 10x", "Leverage 10x or less"]],
  side: [["Long", "Short"], ["Long", "Short"]],
  early: [["Ditutup sendiri", "Dibiarkan sampai stop atau target"], ["Closed by hand", "Left until stop or target"]],
};

/** The last seven days, what the results say about someone's habits, and what comes next. */
export function Week({ results, cash, onShare, now, id }: { results: Result[]; cash: Cash; onShare: (numbers: { won: number; closed: number; you: number; halver: number; guesses: number }) => void; now: number; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), guesses = useGuesses(), [all, setAll] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const week = tally(results.filter((r) => r.closedAt > now - WEEK)), score = scoreOf(guesses.filter((g) => g.until > now - WEEK)), found = habits(results), best = found[0], times = (v: number) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${num(Math.abs(v), id, 1)}x`;
  const coming = ready ? EVENTS.flatMap((e) => { const type = releaseType(e.title), at = etToUtcMs(e.date, e.timeET); return type && at && at > now && at < now + 14 * 86_400_000 ? [{ id: e.id, type, at }] : []; }).sort((a, b) => a.at - b.at) : [];
  return (
    <div className="hv-cols">
      <section className="hv-block">
        <div className="hv-block-head"><h3>{t("7 hari terakhir", "Last 7 days")}</h3>{(week.n > 0 || score.n > 0) && <button type="button" className="hv-btn" onClick={() => onShare({ won: week.won, closed: week.n, you: score.you, halver: score.halver, guesses: score.n })}>{t("Bagikan", "Share")}</button>}</div>
        <dl className="hv-facts lead"><div><dt>{t("Hasil", "Result")}</dt><dd className={!week.n ? "" : week.dollars >= 0 ? "up" : "down"}>{week.n ? `${week.dollars >= 0 ? "+" : "−"}${cash(Math.abs(week.dollars))}` : "—"}</dd></div><div><dt>{t("Untung", "Won")}</dt><dd>{week.n ? `${week.won}/${week.n}` : "—"}</dd></div><div><dt>{t("Tebakan kamu", "Your guesses")}</dt><dd>{score.n ? `${score.you}/${score.n}` : "—"}</dd></div><div><dt>HALVER</dt><dd className="gold">{score.n ? `${score.halver}/${score.n}` : "—"}</dd></div></dl>
        {coming.length > 0 && <><h4 className="hv-gap">{t("Dua minggu ke depan", "Next two weeks")}</h4><ul className="hv-coming">{coming.map((e) => <li key={e.id}><a href={`/calendar?event=${encodeURIComponent(e.id)}`}><b>{e.type}</b><span>{day(e.at, id)}</span><em>{t("Uji posisimu", "Test your position")}</em></a></li>)}</ul></>}
      </section>
      <section className="hv-block">
        <h3>{t("Kebiasaanmu", "Your habits")}{results.length > 0 && <em>{results.length}</em>}</h3>
        {!results.length ? <p className="hv-say">{t("Tutup posisi lewat daftar yang dipantau, dan hasilnya tercatat di sini. Setelah cukup, HALVER menunjukkan kebiasaan yang bikin rugi.", "Close a position from the watched list and the result is written down here. Once there are enough, HALVER shows which habits cost you.")}</p> : <>
          {!best ? <p className="hv-say">{t(`Baru ${results.length} posisi tercatat. Kebiasaannya mulai terbaca setelah ada ${LEAST} hasil di dua kelompok, misalnya ${LEAST} Long dan ${LEAST} Short.`, `Only ${results.length} on record. Habits start to show with ${LEAST} results in two groups, such as ${LEAST} Long and ${LEAST} Short.`)}</p>
            : <table className="hv-table"><thead><tr><th scope="col">{t("Kelompok", "Group")}</th><th scope="col">{t("Untung", "Won")}</th><th scope="col">{t("Rata-rata", "Average")}</th></tr></thead><tbody>{found.slice(0, 3).flatMap((h) => ([[h.a, 0], [h.b, 1]] as const).map(([v, i]) => <tr key={`${h.key}${i}`}><th scope="row">{HABIT[h.key][id ? 0 : 1][i]}</th><td>{v.won}/{v.n}</td><td className={v.average >= 0 ? "up" : "down"}>{times(v.average)}</td></tr>))}</tbody></table>}
          {best && <p className="hv-fine">{t(`Rata-rata dihitung terhadap rugi yang direncanakan: −1x berarti kena stop. ${results.length < 30 ? "Datanya masih sedikit, jadi bisa kebetulan." : ""}`, `Averages are measured in planned losses: −1x means the stop was hit. ${results.length < 30 ? "There is little data so far, so it can be luck." : ""}`)}</p>}
          <ul className="hv-done">{results.slice(0, all ? undefined : 4).map((r) => <li key={r.key}><b>{nameOf(r.asset, id)} {r.side === "long" ? "Long" : "Short"}</b><span>{day(r.closedAt, id)}, {priceText(r.entry, r.asset, id)} → {priceText(r.exit, r.asset, id)}</span><em className={moveOf(r) >= 0 ? "up" : "down"}>{r.dollars ? `${moveOf(r) >= 0 ? "+" : "−"}${cash(Math.abs(r.dollars * moveOf(r)))}` : signed(moveOf(r) * 100, id)}<small>{times(timesRisk(r))}</small></em><button type="button" onClick={() => dropResult(r)} aria-label={`${t("Hapus dari catatan", "Remove from the record")}: ${r.asset}, ${day(r.closedAt, id)}`}>×</button></li>)}</ul>
          {results.length > 4 && <button type="button" className="hv-link" onClick={() => setAll(!all)}>{all ? t("Tampilkan lebih sedikit", "Show fewer") : t(`Lihat semua ${results.length}`, `Show all ${results.length}`)}</button>}
        </>}
      </section>
    </div>
  );
}
