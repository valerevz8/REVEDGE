"use client";

import { useRef, type KeyboardEvent, type TouchEvent } from "react";
import { copyID, keyOf, monthTitle, shortOf, titleOf, type Event } from "./copy";

const WEEK = { id: ["SEN", "SEL", "RAB", "KAM", "JUM", "SAB", "MIN"], en: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] };

export default function Month({ cursor, events, last, selected, today, way, onMonth, onToday, onSelect, id }: { cursor: Date; events: Event[]; /** Last day in the published schedule. */ last: string; selected: string; today: string; /** Which side a new month comes in from. */ way: number; onMonth: (by: number) => void; onToday: () => void; onSelect: (date: string, open: boolean) => void; id: boolean }) {
  const grid = useRef<HTMLDivElement>(null), touch = useRef<[number, number] | null>(null);
  const first = (cursor.getUTCDay() + 6) % 7, count = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + count) / 7) * 7 }, (_, i) => { const n = i - first; return n < 0 || n >= count ? null : keyOf(new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), n + 1))); });
  const start = selected.slice(0, 7) === keyOf(cursor).slice(0, 7) ? selected : cells.find(Boolean)!;
  const step = (e: KeyboardEvent, date: string) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = keyOf(new Date(Date.parse(`${date}T00:00:00Z`) + by * 86_400_000));
    onSelect(to, false);
    window.setTimeout(() => grid.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus(), 30);
  };
  const end = (e: TouchEvent) => { const from = touch.current, t = e.changedTouches[0]; touch.current = null; if (!from) return; const x = t.clientX - from[0], y = t.clientY - from[1]; if (Math.abs(x) > 55 && Math.abs(y) < 45) onMonth(x < 0 ? 1 : -1); };
  return (
    <div className="re-calendar">
      <div className="re-calhead"><div className="re-month">{monthTitle(cursor, id)}<small>{id ? copyID.inspect : "Click a date to inspect event intelligence"}</small></div>
        <div className="re-calnav"><button type="button" onClick={() => onMonth(-1)} aria-label={id ? copyID.previous : "Previous month"}>‹</button><button type="button" className="current" onClick={onToday} aria-label={id ? copyID.current : "Current month"}>●</button><button type="button" onClick={() => onMonth(1)} aria-label={id ? copyID.nextMonth : "Next month"}>›</button></div></div>
      <div className="re-week" aria-hidden="true">{WEEK[id ? "id" : "en"].map((d) => <div key={d}>{d}</div>)}</div>
      <div className={`re-grid ${way < 0 ? "back" : way > 0 ? "ahead" : ""}`} key={keyOf(cursor)} ref={grid} onTouchStart={(e) => { touch.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }} onTouchEnd={end}>
        {cells.map((date, i) => {
          if (!date) return <div className="re-day out" key={`o-${i}`} />;
          const list = events.filter((e) => e.date === date), high = list.some((e) => e.impact === "HIGH"), column = i % 7;
          return (
            <button key={date} type="button" data-date={date} tabIndex={date === start ? 0 : -1} aria-pressed={date === selected} aria-current={date === today ? "date" : undefined} aria-label={`${Number(date.slice(8))} ${monthTitle(cursor, id)}${list.length ? `, ${list.map((e) => titleOf(e, id)).join(", ")}` : ""}`}
              className={`re-day${date === selected ? " selected" : ""}${date === today ? " today" : ""}${date < today ? " past" : ""}${high ? " high" : list.length ? " medium" : ""}`} onClick={() => onSelect(date, list.length > 0)} onKeyDown={(e) => step(e, date)}>
              <span className="re-num">{Number(date.slice(8))}</span>
              <span className="re-events">{list.length > 0 && <span className={`re-pill ${high ? "high" : "medium"}`} />}{list.length > 0 && <span className="re-tag">{list.slice(0, 2).map((e) => shortOf(e, id)).join(", ")}{list.length > 2 ? ` +${list.length - 2}` : ""}</span>}</span>
              {list.length > 0 && <span className={`re-peek${column < 2 ? " left" : column > 4 ? " right" : ""}`} aria-hidden="true">{list.map((e) => <span key={e.id}><b>{titleOf(e, id)}</b>{e.timed === false ? (id ? "Jam belum ditentukan" : "No fixed hour") : e.wib}</span>)}</span>}
            </button>
          );
        })}
      </div>
      <div className="re-legend"><span><i className="high" /> {id ? copyID.legendHigh : "HIGH IMPACT · RED"}</span><span><i /> {id ? copyID.legendMed : "CAUTION · YELLOW"}</span><span>{last && keyOf(cursor) > last ? (id ? "Jadwal resmi untuk bulan ini belum terbit." : "The official schedule for this month is not out yet.") : id ? copyID.legendHelp : "Click any marked date for decision guidance."}</span></div>
    </div>
  );
}
