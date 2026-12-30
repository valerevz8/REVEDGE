"use client";

import { useState } from "react";
import { price } from "../../../lib/assets";
import { releaseType } from "../../../lib/calendar/impact";
import { TOUCHES } from "../../../lib/calendar/touches";
import { nameOf } from "../../lib/copy";
import { usePositions } from "../home/Positions";
import { copyID, dayName, daysUntil, intel, noteOf, shortOf, titleOf, type Event } from "./copy";
import Replay from "./Replay";
import Scenario from "./Scenario";

type Stance = "none" | "long" | "short";

export default function Detail({ date, sameDay, event, before, after, onPick, onGo, id }: { date: string; sameDay: Event[]; event?: Event; /** Neighbours in the schedule. */ before?: Event; after?: Event; onPick: (id: string) => void; onGo: (e: Event) => void; id: boolean }) {
  const { list: positions } = usePositions(), [chosen, setStance] = useState<Stance | null>(null);
  const mine = event ? positions.filter((p) => event.currency === "USD" || TOUCHES[event.currency]?.includes(p.asset)) : [], stance = chosen ?? mine[0]?.side ?? "none";
  const plan = event && intel(event, id), type = event && releaseType(event.title), hour = (text: string) => (event!.timed === false ? (id ? "Jam belum ditentukan" : "No fixed hour") : text.replace(/^.*?, /, ""));
  const stances: Array<[Stance, string]> = [["none", id ? "Tanpa posisi" : "No position"], ["long", "Long"], ["short", "Short"]];
  return (
    <>
      {sameDay.length > 1 && <div className="calendar-tabs re-same" role="group" aria-label={id ? "Event di tanggal ini" : "Events on this date"}>{sameDay.map((e) => <button key={e.id} type="button" className={`calendar-tab ${e === event ? "active" : ""}`} aria-pressed={e === event} onClick={() => onPick(e.id)}><i className={`re-dot ${e.impact === "HIGH" ? "high" : ""}`} />{titleOf(e, id)}</button>)}</div>}
      <div className="re-in" key={event?.id ?? date}>
        <div className="re-detailtop"><div><div className="label">{id ? copyID.intel : "Event intelligence"} · {dayName(date, id, true)}</div><h3>{event ? titleOf(event, id) : id ? copyID.none : "No scheduled event"}</h3><p>{event ? noteOf(event, id) : id ? copyID.normal : "No verified catalyst is scheduled on this date. Normal market monitoring applies."}</p></div>{event && <span className={`re-badge ${event.impact === "HIGH" ? "high" : ""}`}>{event.impact === "HIGH" ? (id ? copyID.high : "HIGH IMPACT") : id ? copyID.medium : "MEDIUM IMPACT"}</span>}</div>
        {event && plan && <>
          <div className="re-times">{([["WIB", event.wib], ["U.S. · ET", event.et], ["UK", event.uk]] as const).map(([zone, text]) => <div className="re-time" key={zone}><span>{zone}</span><b>{hour(text)}</b></div>)}<div className="re-time"><span>{id ? "Hitung mundur" : "Countdown"}</span><b>{event.utcMs < Date.now() - 86_400_000 ? (id ? "Sudah lewat" : "Over") : daysUntil(event.utcMs, id).toLowerCase().replace(/^./, (c) => c.toUpperCase())}</b></div></div>
          {type && <Replay key={type} type={type} id={id} />}
          <div className="re-box re-mine">
            <div><label>{id ? "Posisi kamu yang kena" : "Your positions affected"}</label>{mine.length ? mine.map((p) => <strong key={p.key}>{nameOf(p.asset, id)} {p.side === "long" ? "Long" : "Short"}, stop {price(p.stop, p.asset, id)}</strong>) : <span className="re-small">{positions.length ? (id ? "Tidak ada posisi yang terkait event ini." : "None of your positions is tied to this event.") : id ? "Belum ada posisi yang dipantau." : "No positions watched yet."}</span>}</div>
            <a className="re-save" href={`/api/calendar/ics?id=${encodeURIComponent(event.id)}`}>{id ? "Simpan ke kalender HP" : "Add to phone calendar"}</a>
          </div>
          <div className="re-box re-stance"><label>{id ? "Posisi kamu sekarang" : "Your position now"}</label><div className="re-switch" role="group" aria-label={id ? "Posisi kamu sekarang" : "Your position now"}>{stances.map(([key, name]) => <button key={key} type="button" className={key} aria-pressed={stance === key} onClick={() => setStance(key)}>{name}</button>)}</div><p key={stance} className={stance} aria-live="polite">{stance === "long" ? plan.long : stance === "short" ? plan.short : plan.prep}</p>
            {type && (stance === "none" ? <p className="re-small">{id ? `Pilih Long atau Short untuk menguji posisinya di semua rilis ${type} sebelumnya.` : `Choose Long or Short to run the position through every past ${type} release.`}</p> : <Scenario key={`${type}-${stance}`} type={type} side={stance} positions={mine} id={id} />)}</div>
          <div className="re-intel"><div className="re-box"><label>{id ? copyID.watch : "What to watch"}</label><ol className="re-chain">{plan.watch.split(" → ").map((step) => <li key={step}>{step}</li>)}</ol></div>
            <div className="re-box re-action"><label>{id ? copyID.final : "Final action"}</label><strong className="re-do">{plan.action}</strong><span className="re-small">{event.category === "BANK" ? (id ? "Jangan menebak arah dari headline. Tunggu reaksi harga di pasangan mata uangnya, lalu ikuti konfirmasinya." : "Do not guess direction from the headline. Wait for the currency pair to react, then follow the confirmation.") : id ? copyID.finalText : "Do not guess direction from the headline. Wait for price reaction, then follow BTC and breadth confirmation."}</span></div></div>
        </>}
      </div>
      {(before || after) && <nav className="re-steps" aria-label={id ? "Event lain" : "Other events"}>{before ? <button type="button" onClick={() => onGo(before)}><small>{id ? "Sebelumnya" : "Previous"}</small><b>{shortOf(before, id)}</b> {dayName(before.date, id)}</button> : <span />}{after && <button type="button" onClick={() => onGo(after)}><small>{id ? "Berikutnya" : "Next"}</small><b>{shortOf(after, id)}</b> {dayName(after.date, id)}</button>}</nav>}
    </>
  );
}
