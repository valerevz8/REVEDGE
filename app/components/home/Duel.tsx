"use client";

import { useState } from "react";
import { ASSETS, price as priceText, type Asset } from "../../../lib/assets";
import { canGuess, halverSide, readyAt, right, scoreOf, untilOf, type Guess } from "../../../lib/guess";
import { clock, day, nameOf, num, signed } from "../../lib/copy";
import { addGuess, useGuesses } from "../../lib/guesses";
import { openAlerts } from "../../lib/push";
import { oddsOf } from "./PredictPanel";

const WEEK = 7 * 24 * 3600_000;
const word = (side: "up" | "down", id: boolean) => (side === "up" ? (id ? "Naik" : "Up") : id ? "Turun" : "Down");
const sureness = (n: 1 | 2 | 3, id: boolean) => (id ? ["Ragu", "Lumayan", "Yakin"] : ["Unsure", "Leaning", "Sure"])[n - 1];
const move = (v: number, id: boolean) => signed(v, id, Math.abs(v) < 1 ? 2 : 1);

/** The reader names a side and sees how it goes next to HALVER's. One guess per asset at a time. */
export default function Duel({ asset, up, live, now, id }: { asset: Asset; /** HALVER's chance of a rise over one day. */ up: number | null; live?: number; now: number; id: boolean }) {
  const list = useGuesses(), [side, setSide] = useState<"up" | "down" | null>(null), [open, setOpen] = useState(false);
  const t = (a: string, b: string) => (id ? a : b), name = nameOf(asset, id), able = canGuess(asset), session = able && ASSETS[asset].kind === "session";
  const last = list.find((g) => g.asset === asset), running = last && last.until > now ? last : null, fresh = last && !running && now - last.until < 24 * 3600_000 ? last : null, score = scoreOf(list);
  const make = (sure: 1 | 2 | 3) => { if (!side || !live || up === null) return; const at = Date.now(); addGuess({ key: `${asset}-${at}`, asset, side, sure, at, until: untilOf(asset, at), price: live, halver: up }); setSide(null); };
  const so = running && live ? (live / running.price - 1) * 100 : null, ahead = so === null || Math.abs(so) < 0.005 ? null : so > 0 === (running!.side === "up");
  const both = (g: Guess) => <><b className={g.side}>{word(g.side, id)}</b><span className="hv-vs">vs</span><b className={halverSide(g)}>{word(halverSide(g), id)} {oddsOf(g.halver, id)}</b></>;

  return (
    <section className="hv-duel" aria-label={t("Kamu vs HALVER", "You vs HALVER")}>
      <div className="hv-duel-now">
        <div className="hv-duel-say">
          <h3>{t("Kamu vs HALVER", "You vs HALVER")}</h3>
          {!able ? <p>{t(`${name} tidak bisa ditebak. Pilih aset lain di baris harga.`, `${name} cannot be guessed. Pick another asset in the price row.`)}</p>
            : running ? <p>{t("Hasilnya", "Result")} {day(running.until, id)}, {clock(running.until)}. {so !== null && <>{t("Sekarang", "Now")} <span className={ahead === null ? "" : so > 0 ? "up" : "down"}>{move(so, id)}</span>{ahead !== null && (ahead ? t(", tebakanmu sedang tepat.", ", your guess is right so far.") : t(", tebakanmu sedang meleset.", ", your guess is wrong so far."))}</>}</p>
            : side ? <p>{t(`Kamu pilih ${word(side, id)}. Seberapa yakin?`, `You say ${word(side, id)}. How sure are you?`)}</p>
            : fresh ? <p>{fresh.change === undefined ? (now < readyAt(fresh) ? t("Tebakan terakhir sudah selesai, hasilnya sedang dihitung.", "Your last guess is over; the result is on its way.") : t("Hasil tebakan terakhir belum bisa diambil. HALVER mencoba lagi.", "The last result could not be loaded yet. HALVER keeps trying."))
                : !fresh.change ? t("Harga tidak berubah, jadi tebakan terakhir tidak dihitung.", "Price did not move, so the last guess does not count.")
                : <>{t("Terakhir", "Last time")} {name} <span className={fresh.change > 0 ? "up" : "down"}>{move(fresh.change, id)}</span>. {t("Kamu", "You were")} {right(fresh, fresh.side) ? t("tepat", "right") : t("meleset", "wrong")}, HALVER {right(fresh, halverSide(fresh)) ? t("tepat", "right") : t("meleset", "wrong")}. {t("Tebak lagi?", "Go again?")}</>}</p>
            : <p>{t(`${name} ${session ? "satu hari bursa" : "24 jam"} lagi, lebih tinggi atau lebih rendah dari sekarang?`, `Where will ${name} be in ${session ? "one trading day" : "24 hours"}, higher or lower than now?`)}</p>}
        </div>
        {able && (running ? <p className="hv-duel-both">{both(running)}</p>
          : side ? <div className="hv-duel-pick three">{([1, 2, 3] as const).map((n) => <button key={n} type="button" onClick={() => make(n)}>{sureness(n, id)}</button>)}<button type="button" className="hv-link" onClick={() => setSide(null)}>{t("Batal", "Cancel")}</button></div>
          : <div className="hv-duel-pick"><button type="button" className="up" disabled={!live || up === null} onClick={() => setSide("up")}>▲ {word("up", id)}</button><button type="button" className="down" disabled={!live || up === null} onClick={() => setSide("down")}>▼ {word("down", id)}</button></div>)}
      </div>
      {list.length > 0 && <div className="hv-duel-foot">
        <p>{score.n ? <>{t("Kamu", "You")} <b>{score.you}</b>, HALVER <b>{score.halver}</b>, {t(`dari ${score.n} tebakan`, `out of ${score.n}`)}</> : t(`${list.length} tebakan berjalan`, `${list.length} running`)}</p>
        <button type="button" className="hv-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t("Tutup skor", "Hide the score") : t("Lihat skor", "See the score")}</button>
      </div>}
      {open && list.length > 0 && <Details list={list} now={now} id={id} />}
    </section>
  );
}

function Details({ list, now, id }: { list: Guess[]; now: number; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), [all, setAll] = useState(false);
  const score = scoreOf(list), week = scoreOf(list.filter((g) => g.until > now - WEEK)), apart = scoreOf(list.filter((g) => g.side !== halverSide(g))), levels = ([1, 2, 3] as const).map((n) => ({ level: n, ...scoreOf(list.filter((g) => g.sure === n)) }));
  const pct = (a: number, n: number) => (n ? `${Math.round((a / n) * 100)}%` : "—"), doubt = levels[0], sure = levels[2], told = doubt.n >= 10 && sure.n >= 10;
  const row = (label: string, s: { n: number; you: number; halver: number }) => <tr key={label}><th scope="row">{label}</th><td>{s.n ? `${s.you}/${s.n}` : "—"}</td><td>{s.n ? `${s.halver}/${s.n}` : "—"}</td></tr>;
  return (
    <div className="hv-duel-more">
      <div className="hv-cols">
        <div className="hv-block">
          <div className="hv-split"><div><p>{t("Kamu tepat", "You were right")}</p><b>{pct(score.you, score.n)}</b></div><div><p>{t("HALVER tepat", "HALVER was right")}</p><b className="gold">{pct(score.halver, score.n)}</b></div></div>
          <table className="hv-table"><thead><tr><th scope="col">{t("Tebakan", "Guesses")}</th><th scope="col">{t("Kamu", "You")}</th><th scope="col">HALVER</th></tr></thead><tbody>{row(t("7 hari terakhir", "Last 7 days"), week)}{row(t("Semua", "All"), score)}{row(t("Waktu beda pendapat", "When you disagreed"), apart)}</tbody></table>
          <p className="hv-fine">{score.n < 100 ? t(`Baru ${score.n} tebakan selesai. Di bawah 100, selisihnya masih bisa kebetulan.`, `Only ${score.n} finished. Below 100, the gap can still be luck.`) : t(`${num(score.n, id, 0)} tebakan selesai. Menebak acak rata-rata tepat 50%.`, `${num(score.n, id, 0)} finished. Random guessing is right 50% on average.`)}</p>
        </div>
        <div className="hv-block">
          <h3>{t("Rasa yakinmu, dan hasilnya", "How sure you were, and the result")}</h3>
          <dl className="hv-sure-bars">{levels.map((l) => <div key={l.level}><dt>{sureness(l.level, id)}</dt><dd><span><i style={{ width: `${(l.you / Math.max(1, l.n)) * 100}%` }} /></span><b>{l.n ? `${l.you}/${l.n}` : "—"}</b></dd></div>)}</dl>
          <p className="hv-fine">{!told ? t("Kesimpulannya muncul setelah ada 10 hasil untuk Ragu dan 10 untuk Yakin.", "The conclusion appears after 10 results each for Unsure and Sure.") : sure.you / sure.n - doubt.you / doubt.n >= 0.1 ? t("Waktu kamu yakin, hasilnya memang lebih sering tepat. Terus dicatat supaya makin pasti.", "When you felt sure, you were right more often. Keep recording to be certain.") : t("Waktu kamu yakin, hasilnya tidak lebih baik dari waktu ragu. Jangan besarkan posisi hanya karena merasa yakin.", "Feeling sure did not make you more right than feeling unsure. Do not size up on that feeling alone.")}</p>
        </div>
      </div>
      <table className="hv-table hv-duel-list"><thead><tr><th scope="col">{t("Tebakan", "Guess")}</th><th scope="col">{t("Kamu", "You")}</th><th scope="col">HALVER</th><th scope="col">{t("Hasil", "Result")}</th></tr></thead>
        <tbody>{list.slice(0, all ? undefined : 8).map((g) => { const halver = halverSide(g), mark = (side: "up" | "down") => { const r = right(g, side); return <>{word(side, id)}{r === null ? "" : r ? " ✓" : " ✗"}</>; }, tone = (side: "up" | "down") => { const r = right(g, side); return r === null ? "" : r ? "up" : "down"; };
          return <tr key={g.key}><th scope="row">{nameOf(g.asset, id)}<small>{day(g.at, id)}<span>, {priceText(g.price, g.asset, id)}</span></small></th><td className={tone(g.side)}>{mark(g.side)}<small>{sureness(g.sure, id)}</small></td><td className={tone(halver)}>{mark(halver)}<small>{oddsOf(g.halver, id)}</small></td><td>{g.change === undefined ? (g.until > now ? t("Berjalan", "Running") : t("Dihitung", "Pending")) : g.change === 0 ? t("Tidak dihitung", "Not counted") : move(g.change, id)}</td></tr>; })}</tbody></table>
      <p className="hv-duel-end">{list.length > 8 && <button type="button" className="hv-link" onClick={() => setAll(!all)}>{all ? t("Tampilkan lebih sedikit", "Show fewer") : t(`Lihat semua ${list.length}`, `Show all ${list.length}`)}</button>}<button type="button" className="hv-link" onClick={() => openAlerts(true)}>{t("Kabari aku saat hasilnya keluar", "Tell me when results are in")}</button></p>
    </div>
  );
}
