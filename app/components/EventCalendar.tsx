"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { colorStyle, useColors } from "../lib/colors";
import { sharedFetch } from "../lib/shared-fetch";
import { copyID, isUp, keyOf, type Event, type Filter } from "./calendar/copy";
import Detail from "./calendar/Detail";
import Month from "./calendar/Month";
import Next from "./calendar/Next";
import { usePreferences } from "./Preferences";

const CURRENCIES = ["ALL", "USD", "EUR", "GBP", "JPY", "IDR"] as const, DAY = 86_400_000;
const monthOf = (date: string) => new Date(`${date.slice(0, 7)}-01T00:00:00Z`);

export default function EventCalendar() {
  const { language, theme } = usePreferences(), id = language === "id", colors = useColors();
  const [all, setEvents] = useState<Event[]>([]), [state, setState] = useState<"loading" | "ready" | "failed">("loading"), [filter, setFilter] = useState<Filter>("ALL"), [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("ALL");
  const [now, setNow] = useState(() => Date.now()), today = keyOf(new Date(now)), [selected, setSelected] = useState(today), [cursor, setCursor] = useState(() => monthOf(today)), [way, setWay] = useState(0), [picked, setPicked] = useState("");
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state === "ready") return;
    let stop = false;
    const load = () => sharedFetch("/api/calendar?range=all").then((r) => { if (!r.ok) throw new Error("calendar"); return r.json(); }).then((d: { events?: Event[] }) => {
      if (stop) return;
      const list = d.events ?? [];
      setEvents(list); setState("ready");
      // Opens on something worth reading: today, or the next big event when today is empty.
      // A link from elsewhere can name the event.
      const asked = new URLSearchParams(window.location.search).get("event"), wanted = asked ? list.find((e) => e.id === asked) : undefined;
      if (wanted) { setPicked(wanted.id); setSelected(wanted.date); setCursor(monthOf(wanted.date)); return void requestAnimationFrame(() => detail.current?.scrollIntoView({ block: "start" })); }
      const first = list.some((e) => e.date === today) ? undefined : list.find((e) => e.impact === "HIGH" && e.timed !== false && isUp(e, Date.now()));
      if (first) { setSelected(first.date); setCursor(monthOf(first.date)); }
    }).catch(() => { if (!stop) setState("failed"); });
    const timer = window.setTimeout(load, state === "failed" ? 20_000 : 0);
    return () => { stop = true; window.clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const refresh = useCallback(() => setNow(Date.now()), []);

  const mine = useMemo(() => (currency === "ALL" ? all : all.filter((e) => e.currency === currency)), [all, currency]);
  const events = useMemo(() => mine.filter((e) => filter === "ALL" || (filter === "HIGH" ? e.impact === "HIGH" : e.category === filter)), [mine, filter]);
  const next = mine.find((e) => e.impact === "HIGH" && (e.timed !== false || e.category === "BANK") && isUp(e, now));
  const days = useMemo(() => Array.from({ length: 35 }, (_, i) => keyOf(new Date(Date.parse(`${today}T00:00:00Z`) + i * DAY))), [today]);
  const upcoming = events.filter((e) => e.date >= days[0] && e.date <= days[34]).length;
  const sameDay = events.filter((e) => e.date === selected), chosen = sameDay.find((e) => e.id === picked) ?? sameDay.find((e) => e.impact === "HIGH") ?? sameDay[0];
  const at = chosen ? events.indexOf(chosen) : -1, before = at >= 0 ? events[at - 1] : events.findLast((e) => e.date < selected), after = at >= 0 ? events[at + 1] : events.find((e) => e.date > selected);

  /** Shows a day, turning to its month when it lies in another one. */
  const go = (date: string, open: boolean) => {
    const month = monthOf(date);
    if (month.getTime() !== cursor.getTime()) { setWay(month > cursor ? 1 : -1); setCursor(month); }
    setSelected(date);
    if (open) requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" }));
  };
  const open = (e: Event) => { setPicked(e.id); go(e.date, true); };
  const turn = (by: number) => { const month = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + by, 1)), key = keyOf(month).slice(0, 7); go((key === today.slice(0, 7) ? today : events.find((e) => e.date.startsWith(key))?.date) ?? `${key}-01`, false); };

  return (
    <section className="shell section calendar-section" id="calendar" data-no-translate style={colorStyle(colors, theme === "dark")}>
      <div className="sectiontitle"><div><div className="label">{id ? copyID.risk : "Risk map · next 35 days"}</div><h2>{id ? copyID.cal : "Event Calendar"}</h2></div><span className="sub">{state === "loading" ? (id ? copyID.load : "Loading official schedule…") : state === "failed" ? (id ? "Jadwal belum bisa dimuat. HALVER mencoba lagi." : "The schedule could not be loaded. HALVER is trying again.") : `${upcoming} ${id ? copyID.events : "scheduled events"}`}</span></div>
      <Next next={next} days={days} events={events} selected={selected} onPick={(date) => go(date, false)} onOpen={open} onOver={refresh} id={id} />
      <div className="re-filters">
        <div className="calendar-tabs" role="group" aria-label={id ? "Jenis event" : "Kind of event"}>{(["ALL", "HIGH", "FED", "MACRO"] as const).map((tab) => <button key={tab} type="button" className={`calendar-tab ${filter === tab ? "active" : ""}`} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{id ? { ALL: "SEMUA", HIGH: "DAMPAK TINGGI", FED: "THE FED", MACRO: "MAKRO" }[tab] : tab === "HIGH" ? "HIGH IMPACT" : tab}</button>)}</div>
        <div className="calendar-tabs" role="group" aria-label={id ? "Mata uang" : "Currency"}>{CURRENCIES.map((c) => <button key={c} type="button" className={`calendar-tab ${currency === c ? "active" : ""}`} aria-pressed={currency === c} onClick={() => setCurrency(c)}>{c === "ALL" ? (id ? "SEMUA MATA UANG" : "ALL CURRENCIES") : c}</button>)}</div>
      </div>
      <Month cursor={cursor} events={events} last={all.at(-1)?.date ?? ""} selected={selected} today={today} way={way} onMonth={turn} onToday={() => go(today, false)} onSelect={go} id={id} />
      <div className="re-detail" ref={detail}><Detail date={selected} sameDay={sameDay} event={chosen} before={before} after={after} onPick={setPicked} onGo={open} id={id} /></div>
    </section>
  );
}
