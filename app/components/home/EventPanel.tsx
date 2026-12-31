"use client";

import { useEffect, useMemo, useState } from "react";
import { IMPACT, releaseType } from "../../../lib/calendar/impact";
import type { AssetForecast } from "../../../lib/forecast/forecast";
import type { Recap } from "../../../lib/halver/recap";
import { distanceFor, touchChance } from "../../../lib/risk/math";
import type { AssetRisk } from "../../../lib/risk/risk";
import { day, leanText, leanTone, money, num, say, signed } from "../../lib/copy";
import type { CalendarEvent, Engine, Live, Position, Surprise } from "./types";
import { Choice, Term, Waiting, toneOf } from "./ui";
import { useLive, useNow } from "./use-live";

const HOUR = 3600_000;
export const eventType = (title: string) => { const t = title.toUpperCase(); return t.includes("FOMC") ? "FOMC" : t.includes("CPI") ? "CPI" : t.includes("PPI") ? "PPI" : t.includes("PCE") ? "PCE" : /NFP|EMPLOYMENT SITUATION/.test(t) ? "NFP" : t.includes("JOLTS") ? "JOLTS" : "MACRO"; };

/** The release being reacted to (up to 90 minutes after it), otherwise the next one that matters. */
export function currentEvent(events: CalendarEvent[], now: number): CalendarEvent | null {
  const high = events.filter((e) => e.impact === "HIGH" && e.timed !== false);
  return high.filter((e) => e.utcMs <= now && now - e.utcMs <= 90 * 60_000).at(-1) ?? high.find((e) => e.utcMs > now) ?? null;
}

export function left(ms: number, id: boolean) {
  const m = Math.max(0, Math.floor(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? (id ? `${d} hari ${h} jam` : `${d}d ${h}h`) : h ? (id ? `${h} jam ${m % 60} menit` : `${h}h ${m % 60}m`) : id ? `${m} menit` : `${m} min`;
}

const PHASES = ["PRE_EVENT", "INITIAL_REACTION", "ACCEPTANCE", "TRANSMISSION"] as const;
const PHASE_COPY = {
  en: [["Before", "Mark your levels"], ["0–5 min", "First reaction"], ["5–15 min", "Does it hold?"], ["15–60 min", "Do others follow?"]],
  id: [["Sebelum", "Siapkan level"], ["0–5 menit", "Reaksi awal"], ["5–15 menit", "Bertahan?"], ["15–60 menit", "Aset lain ikut?"]],
};
const ADVICE = {
  en: { flat: "Prepare your levels and wait for the reaction. Do not enter before the number is out.", long: "Reduce size or tighten risk if the position cannot survive a sudden move.", short: "Do not add size into the event. Protect against a sharp reversal." },
  id: { flat: "Siapkan levelmu dan tunggu reaksinya. Jangan masuk sebelum angkanya keluar.", long: "Kecilkan ukuran atau perketat stop loss kalau posisimu tidak siap untuk volatilitas tinggi.", short: "Jangan menambah posisi menjelang event. Bersiap kalau harga berbalik tajam." },
};
const RECAPS = ["NFP", "CPI", "PPI", "FOMC"] as const;

type Snapshot = Pick<Engine, "biasScore" | "bullishProbability" | "decision" | "thesisStatus">;
/** What HALVER said before the release, kept in this tab, so the page can show what changed after it. */
function useBefore(event: CalendarEvent | null, live: Live | null) {
  const [before, setBefore] = useState<Snapshot | null>(null);
  useEffect(() => {
    if (!event || !live) return;
    const key = `halver:thesis:${event.utcMs}`;
    try {
      const saved = window.sessionStorage.getItem(key);
      if (saved) return setBefore(JSON.parse(saved));
      setBefore(null);
      if (live.mode !== "PRE_EVENT") return;
      const { biasScore, bullishProbability, decision, thesisStatus } = live.result;
      window.sessionStorage.setItem(key, JSON.stringify({ biasScore, bullishProbability, decision, thesisStatus }));
    } catch { /* storage can be blocked; the comparison is then simply not shown */ }
  }, [event, live]);
  return before;
}

function Spark({ path }: { path: number[] }) {
  const top = Math.max(0.5, ...path.map(Math.abs));
  const points = path.map((v, i) => `${(i / Math.max(1, 48)) * 100},${14 - (v / top) * 12}`).join(" ");
  return <svg className="hv-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14H100" /><polyline className={toneOf(path.at(-1))} points={points} /></svg>;
}

function Recaps({ start, id }: { start: string; id: boolean }) {
  const [type, setType] = useState<string>((RECAPS as readonly string[]).includes(start) ? start : "NFP");
  const { data, failed } = useLive<Recap>(`/api/halver/recap?type=${type}`, 10 * 60_000);
  const latest = data?.rows[0];
  return (
    <section className="hv-block hv-recap">
      <div className="hv-block-head"><h3>{id ? "Reaksi BTC di rilis sebelumnya" : "How BTC reacted before"}</h3>
        <Choice label={id ? "Jenis rilis" : "Release type"} value={type} onChange={setType} options={RECAPS.map((value) => ({ value, label: value }))} /></div>
      {!data ? <Waiting failed={failed} id={id} /> : <>
        {data.typical.h1 !== null && data.typical.h24 !== null && <p className="hv-say">{id ? "Median" : "Median"}: <b>{num(data.typical.h1, id)}%</b> {id ? "1 jam" : "1 hour"}, <b>{num(data.typical.h24, id)}%</b> {id ? "24 jam" : "24 hours"}</p>}
        <table className="hv-table"><thead><tr><th scope="col">{id ? "Rilis" : "Release"}</th><th scope="col" className="wide">{id ? "24 jam" : "24 hours"}</th><th scope="col">{id ? "15 mnt" : "15 min"}</th><th scope="col">{id ? "1 jam" : "1 hour"}</th><th scope="col">{id ? "4 jam" : "4 hours"}</th><th scope="col">{id ? "24 jam" : "24 hours"}</th></tr></thead>
          <tbody>{data.rows.map((row) => <tr key={row.date} className={row === latest && Date.now() - row.utcMs < 48 * HOUR ? "new" : ""}><th scope="row">{day(row.utcMs, id)}</th><td className="wide"><Spark path={row.path} /></td>{(["m15", "h1", "h4", "h24"] as const).map((k) => <td key={k} className={toneOf(row.moves[k], 0.05)}>{row.moves[k] === null ? "—" : signed(row.moves[k]!, id)}</td>)}</tr>)}</tbody></table>
      </>}
    </section>
  );
}

/** Direction and force before a release: the first is close to even, the second is not. */
function Shock({ event, risk, forecast, id }: { event: CalendarEvent; risk: AssetRisk | null; forecast: AssetForecast | null; id: boolean }) {
  const type = releaseType(event.title);
  if (!type) return null;
  const i = IMPACT[type], h = risk?.horizons.h24;
  const usual = h ? { sigma: h.calm, touch: h.touch } : null, onDay = h ? { sigma: h.calm * i.stretch, touch: h.touch } : null;
  const stop = usual ? Math.round(distanceFor(usual, 0.25, true) * 1000) / 1000 : 0, need = onDay ? distanceFor(onDay, 0.25, true) : 0;
  const bars = [[id ? "15 menit pertama" : "First 15 minutes", i.shock.m15], [id ? "1 jam pertama" : "First hour", i.shock.h1], [id ? "24 jam" : "24 hours", i.shock.h24]] as const;
  return (
    <div className="hv-cols">
      <section className="hv-block">
        <h3>{id ? `Volatilitas BTC saat ${type}` : `BTC volatility on ${type}`}</h3>
        <ul className="hv-shock">{bars.map(([name, x]) => <li key={name}><span>{name}</span><i><i className={x > 1.25 ? "hot" : ""} style={{ width: `${(x / 2.6) * 100}%` }} /></i><b>{num(x, id)}x</b></li>)}</ul>
        <p className="hv-fine">{id ? `Garis tegak: volatilitas normal. ${i.n} rilis sejak Feb 2023` : `Upright line: normal volatility. ${i.n} releases since Feb 2023`}</p>
        {usual && onDay && <dl className="hv-rows">{[[id ? `Stop ${num(stop * 100, id)}%, hari normal` : `${num(stop * 100, id)}% stop, ordinary day`, "25%", ""], [id ? `Stop ${num(stop * 100, id)}%, hari ${type}` : `${num(stop * 100, id)}% stop, ${type} day`, `${num(touchChance(onDay, stop, true) * 100, id, 0)}%`, i.stretch > 1 ? "down" : ""], [id ? "Jarak untuk risiko yang sama" : "Distance for the same risk", `${num(need * 100, id)}%`, "gold"]].map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>}
      </section>
      <section className="hv-block">
        <h3>{id ? `Arah BTC setelah ${type}` : `Where BTC went after ${type}`}</h3>
        <div className="hv-dots" role="img" aria-label={id ? `${i.up} naik, ${i.n - i.up} turun` : `${i.up} up, ${i.n - i.up} down`}>{Array.from({ length: i.n }, (_, k) => <i key={k} className={k < i.up ? "up" : "down"} />)}</div>
        <dl className="hv-rows">
          <div><dt>{id ? "Naik setelah 24 jam" : "Up after 24 hours"}</dt><dd className="up">{i.up}</dd></div>
          <div><dt>{id ? "Turun setelah 24 jam" : "Down after 24 hours"}</dt><dd className="down">{i.n - i.up}</dd></div>
          {forecast && <div><dt>{id ? "Arah BTC sekarang" : "BTC direction now"}</dt><dd className={leanTone(forecast.lean)}>{leanText(forecast.lean, id)}</dd></div>}
          {forecast && <div><dt>{id ? "Range 24 jam" : "24h range"}</dt><dd>{money(forecast.low, id)} – {money(forecast.high, id)}</dd></div>}
        </dl>
      </section>
    </div>
  );
}

export default function EventPanel({ events, live, liveFailed, risk, forecast, id }: { events: CalendarEvent[]; live: Live | null; liveFailed: boolean; risk: AssetRisk | null; forecast: AssetForecast | null; id: boolean }) {
  const now = useNow(1000);
  const event = useMemo(() => currentEvent(events, now || Date.now()), [events, now]);
  const type = event ? eventType(event.title) : "NFP";
  const surprise = useLive<Surprise>(event ? `/api/halver/surprise?title=${encodeURIComponent(event.title)}&eventType=${type}` : null, 60 * 60_000).data;
  const [pick, setPick] = useState(1);
  const [position, setPosition] = useState<Position>("flat");
  const before = useBefore(event, live);
  const recent = events.filter((e) => e.impact === "HIGH" && e.timed !== false && now - e.utcMs > 90 * 60_000 && now - e.utcMs < 48 * HOUR).at(-1);
  if (!event) return <p className="hv-empty">{id ? "Tidak ada event besar dalam 35 hari ke depan. Jadwal lengkapnya ada di " : "No major event in the next 35 days. The full schedule is in the "}<a href="/calendar">{id ? "Kalender Event" : "Event Calendar"}</a>.</p>;

  const wait = event.utcMs - now, started = now > 0 && wait <= 0;
  const r = live?.result, phase = PHASES.indexOf(started ? r?.phase ?? "INITIAL_REACTION" : "PRE_EVENT");
  const s = Math.max(0, Math.floor(wait / 1000));
  const units: Array<[number, string]> = [[Math.floor(s / 86400), id ? "hari" : "days"], [Math.floor(s / 3600) % 24, id ? "jam" : "hours"], [Math.floor(s / 60) % 60, id ? "menit" : "min"], [s % 60, id ? "detik" : "sec"]];
  const scenario = surprise?.scenarios[pick];
  const move = live?.reaction?.reaction;
  const upcoming = events.filter((e) => e.utcMs > now && e.id !== event.id && e.timed !== false).slice(0, 4);
  const lines = (r ? [r.trigger, r.transmissionRead] : []).filter(Boolean), off = (r ? [r.invalidation] : []).filter(Boolean);
  const advice = started && r ? { flat: r.decision === "LONG" || r.decision === "SHORT" ? r.reactionRead : r.trigger, long: r.bias === "BEARISH" ? "Protect the long: tighten SL / reduce size if BTC loses support or breadth contracts." : "Keep risk controlled and move SL only after price confirms continuation.", short: r.bias === "BULLISH" ? "Reduce the short if BTC reclaims and ETH/SOL confirm; a squeeze can accelerate." : "Do not add size until the downside is confirmed by BTC and breadth." }[position] : null;

  return (
    <div className="hv-event">
      <div className="hv-cols">
        <section className="hv-block hv-next">
          <h3 className="hv-title">{say(event.title, id)}</h3>
          <p className="hv-when">{event.wib}<span>{event.et}</span><span>{event.uk}</span></p>
          {started ? <p className="hv-count-live">{id ? `Rilis ${left(-wait, id)} lalu. HALVER sedang membaca reaksinya.` : `Released ${left(-wait, id)} ago. HALVER is reading the reaction.`}</p>
            : <div className="hv-count" role="timer" aria-label={left(wait, id)}>{units.map(([value, unit]) => <span key={unit} aria-hidden="true"><b>{now ? String(value).padStart(2, "0") : "––"}</b>{unit}</span>)}</div>}
          <ol className="hv-phases">{PHASE_COPY[id ? "id" : "en"].map(([when, what], i) => <li key={when} className={i === phase ? "on" : i < phase ? "done" : ""} aria-current={i === phase ? "step" : undefined}><b>{when}</b>{what}</li>)}</ol>
        </section>

        <section className="hv-block hv-if">
          <h3>{id ? "Skenario hasil" : "Outcome scenarios"}</h3>
          {surprise && scenario ? <>
            <Choice label={id ? "Hasil rilis" : "Outcome"} value={String(pick)} onChange={(v) => setPick(Number(v))} options={surprise.scenarios.map((item, i) => ({ value: String(i), label: say(item.label, id), tone: item.pressure === "BULLISH" ? "up" : item.pressure === "BEARISH" ? "down" : "flat" }))} />
            <div className="hv-outcome">
              <b className={scenario.pressure === "BULLISH" ? "up" : scenario.pressure === "BEARISH" ? "down" : "flat"}>{scenario.pressure === "BULLISH" ? (id ? "Biasanya bullish untuk BTC" : "Usually bullish for BTC") : scenario.pressure === "BEARISH" ? (id ? "Biasanya bearish untuk BTC" : "Usually bearish for BTC") : id ? "Arahnya belum jelas" : "No clear side"}</b>
              <p>{say(scenario.consequence, id)}</p><p>{say(scenario.reaction, id)}</p><p>{say(scenario.transmission, id)}</p>
            </div>
          </> : <Waiting failed={false} id={id} />}
        </section>
      </div>

      <Shock event={event} risk={risk} forecast={forecast} id={id} />

      <div className="hv-cols">
        <section className="hv-block">
          <div className="hv-block-head"><h3>{id ? "Posisimu sekarang" : "Your position now"}</h3>
            <Choice<Position> label={id ? "Posisi" : "Position"} value={position} onChange={setPosition} options={[{ value: "flat", label: id ? "Kosong" : "None" }, { value: "long", label: "Long" }, { value: "short", label: "Short" }]} /></div>
          <p className="hv-advice" aria-live="polite">{advice ? say(advice, id) : ADVICE[id ? "id" : "en"][position]}</p>
          {r ? <dl className="hv-facts">
            <div><dt>{id ? "Reaksi condong" : "Reaction leans"}</dt><dd className={r.decision === "LONG" ? "up" : r.decision === "SHORT" ? "down" : "flat"}>{r.decision === "LONG" ? (id ? "Naik" : "Up") : r.decision === "SHORT" ? (id ? "Turun" : "Down") : id ? "Belum jelas" : "Not clear yet"}</dd></div>
            <div><dt><Term k="thesis">{id ? "Tesis" : "Thesis"}</Term></dt><dd>{say(r.thesisStatus, id)}</dd></div>
            <div><dt>{id ? "Risiko reversal" : "Reversal risk"}</dt><dd className={r.reversalRisk === "HIGH" ? "down" : r.reversalRisk === "LOW" ? "up" : "flat"}>{say(r.reversalRisk, id)}</dd></div>
            {started && <div><dt>{id ? "Kualitas reaksi" : "Reaction quality"}</dt><dd>{r.reactionQuality === null ? "—" : `${Math.round(r.reactionQuality)}%`}</dd></div>}
            {started && <div><dt><Term k="tradeability">{id ? "Kualitas setup" : "Setup quality"}</Term></dt><dd>{r.tradeability === null ? "—" : `${Math.round(r.tradeability)}%`}</dd></div>}
            {started && move?.initialMovePct !== undefined && <div><dt>{id ? "Reaksi pertama" : "First move"}</dt><dd className={toneOf(move.initialMovePct)}>{signed(move.initialMovePct, id, 2)}</dd></div>}
            {started && before && <div><dt>{id ? "Peluang bullish" : "Bullish odds"}</dt><dd>{before.bullishProbability}% {id ? "jadi" : "to"} {r.bullishProbability}%</dd></div>}
          </dl> : <Waiting failed={liveFailed} id={id} lines={2} />}
          <p className="hv-fine">{id ? "Bacaan reaksi live, belum di-backtest. Pakai sebagai konteks, bukan sinyal." : "A live read of the reaction, not backtested. Use it as context, not as a signal."}</p>
        </section>
        <section className="hv-block">
          <h3><Term k="reclaim">{id ? "Yang ditunggu HALVER" : "What HALVER waits for"}</Term></h3>
          {r ? <div className="hv-pair"><div><h4 className="up">{id ? "Trigger" : "Trigger"}</h4><ul>{[...new Set(lines)].map((line) => <li key={line}>{say(line, id)}</li>)}</ul></div><div><h4 className="down">{id ? "Invalidasi" : "Invalidation"}</h4><ul>{[...new Set(off)].map((line) => <li key={line}>{say(line, id)}</li>)}</ul></div></div> : <Waiting failed={liveFailed} id={id} />}
          {r && r.warnings.length > 0 && <p className="hv-fine">{r.warnings.map((line) => say(line, id)).join(" ")}</p>}
        </section>
      </div>

      <div className="hv-cols">
        <Recaps key={recent ? eventType(recent.title) : type} start={recent ? eventType(recent.title) : type} id={id} />
        <section className="hv-block">
          <h3>{id ? "Jadwal terdekat lainnya" : "Also coming up"}</h3>
          <ul className="hv-upcoming">{upcoming.map((e) => <li key={e.id}><i className={e.impact === "HIGH" ? "down" : "flat"} aria-hidden="true" /><span><b>{say(e.title, id)}</b>{e.wib}</span><em>{left(e.utcMs - now, id)}</em></li>)}</ul>
          <a className="hv-link" href="/calendar">{id ? "Buka Kalender Event" : "Open the Event Calendar"}</a>
        </section>
      </div>
    </div>
  );
}
