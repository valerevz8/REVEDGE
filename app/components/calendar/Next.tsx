"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { copyID, dayName, daysUntil, noteOf, shortOf, titleOf, type Event } from "./copy";

const DAY = 86_400_000;
/** Ticks on its own, so the rest of the page does not redraw every second. */
function Countdown({ to, id, onOver }: { to: number; id: boolean; onOver: () => void }) {
  const [now, setNow] = useState(0);
  useEffect(() => { const tick = () => { setNow(Date.now()); if (Date.now() >= to) onOver(); }; tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer); }, [to, onOver]);
  const left = Math.max(0, now ? to - now : 0), parts: Array<[number, string]> = [[Math.floor(left / DAY), id ? "hari" : "days"], [Math.floor(left / 3_600_000) % 24, id ? "jam" : "hours"], [Math.floor(left / 60_000) % 60, id ? "menit" : "min"], [Math.floor(left / 1000) % 60, id ? "detik" : "sec"]];
  return <div className="re-count" role="timer" aria-label={parts.slice(0, 3).map((p) => p.join(" ")).join(" ")}>{parts.map(([n, name]) => <span key={name} aria-hidden="true"><b>{now ? String(n).padStart(2, "0") : "--"}</b>{name}</span>)}</div>;
}

/** The next five weeks as one ribbon. Drag along it to read what is coming. */
function Ribbon({ days, events, selected, onPick, id }: { days: string[]; events: Event[]; selected: string; onPick: (date: string) => void; id: boolean }) {
  const box = useRef<HTMLDivElement>(null), on = days.indexOf(selected), at = Math.max(0, on), today = events.filter((e) => e.date === days[at]);
  const read = `${dayName(days[at], id, true)}: ${today.length ? today.map((e) => titleOf(e, id)).join(", ") : id ? "tidak ada event" : "no events"}`;
  const pick = (e: PointerEvent<HTMLDivElement>) => { const r = box.current!.getBoundingClientRect(), i = Math.min(days.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * days.length))); if (days[i] !== selected) onPick(days[i]); };
  const move = (e: KeyboardEvent) => { const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: days.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); onPick(days[Math.min(days.length - 1, Math.max(0, to))]); };
  return (
    <div className="re-ribbon">
      <p aria-live="polite">{on < 0 ? (id ? "Geser untuk melihat 35 hari ke depan" : "Drag to see the next 35 days") : <><b>{dayName(days[at], id, true)}</b> {today.length ? today.map((e) => titleOf(e, id)).join(", ") : id ? "Tidak ada event" : "No events"}</>}</p>
      <div className="re-days" ref={box} role="slider" tabIndex={0} aria-label={id ? "35 hari ke depan" : "Next 35 days"} aria-valuemin={0} aria-valuemax={days.length - 1} aria-valuenow={at} aria-valuetext={read} onKeyDown={move}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e); }}>
        {days.map((date, i) => { const list = events.filter((e) => e.date === date), high = list.some((e) => e.impact === "HIGH"), name = list.find((e) => e.impact === "HIGH" && !/Day 1/.test(e.title)) ?? list.find((e) => !/Day 1/.test(e.title)); return <i key={date} className={`${high ? "high" : list.length ? "medium" : ""}${i === on ? " on" : ""}`}><s />{name && <em>{shortOf(name, id)}</em>}</i>; })}
      </div>
      <p className="re-ends"><span>{id ? "Hari ini" : "Today"}</span><span>{dayName(days[Math.floor(days.length / 2)], id)}</span><span>{dayName(days[days.length - 1], id)}</span></p>
    </div>
  );
}

export default function Next({ next, days, events, selected, onPick, onOpen, onOver, id }: { next?: Event; days: string[]; events: Event[]; selected: string; onPick: (date: string) => void; onOpen: (e: Event) => void; onOver: () => void; id: boolean }) {
  return (
    <div className="calendar-next re-next">
      {next && <div className="re-next-top">
        <button type="button" onClick={() => onOpen(next)}><span className="label">{id ? copyID.next : "NEXT HIGH-IMPACT EVENT"}</span><strong>{titleOf(next, id)}</strong><small>{next.timed === false ? dayName(next.date, id) : next.wib} · {daysUntil(next.utcMs, id)}</small><em>{noteOf(next, id)}</em></button>
        {next.timed !== false && <Countdown to={next.utcMs} id={id} onOver={onOver} />}
      </div>}
      <Ribbon days={days} events={events} selected={selected} onPick={onPick} id={id} />
    </div>
  );
}
