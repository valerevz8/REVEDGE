"use client";

import { ASSET_KEYS, type Asset } from "../../../lib/assets";
import type { Brief } from "../../../lib/risk/risk";
import { nameOf, num } from "../../lib/copy";
import { eventType, left } from "./EventPanel";
import type { CalendarEvent } from "./types";
import { Waiting } from "./ui";
import { useLive, useNow } from "./use-live";

/** One small answer per asset; the list never changes, so the order of hooks is stable. */
export function useBriefs(): { briefs: Partial<Record<Asset, Brief>>; failed: boolean } {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const all = ASSET_KEYS.map((asset) => useLive<Brief>(`/api/halver/brief?asset=${asset}`, 10 * 60_000));
  return { briefs: Object.fromEntries(ASSET_KEYS.flatMap((asset, i) => (all[i].data ? [[asset, all[i].data]] : []))), failed: all.every((a) => a.failed) };
}

const LEVELS = [["Rendah", "Low"], ["Normal", "Normal"], ["Tinggi", "High"], ["Ekstrem", "Extreme"]] as const;
const levelOf = (pace: number, big: boolean) => { const base = pace < 0.85 ? 0 : pace < 1.15 ? 1 : pace < 1.6 ? 2 : 3; return Math.min(3, big ? Math.max(2, base + 1) : base); };
const Sky = ({ level }: { level: number }) => (
  <svg className={`hv-sky l${level}`} viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d={["M3 16h6l2.5-2 3 4 3-4 2.5 2H29", "M3 16h5l3-5 4.5 10 4-9 2.5 4H29", "M3 16h4l3.5-9 5 18 5-16 3 7H29", "M3 16h3l3-12 4.5 24 5-24 4.5 20 2-8h4"][level]} strokeLinejoin="round" />
  </svg>
);

/** The morning look: how wild each market is today, which hours usually move, and what is on the calendar. */
export default function Weather({ briefs, failed, events, id }: { briefs: Partial<Record<Asset, Brief>>; failed: boolean; events: CalendarEvent[]; id: boolean }) {
  const now = useNow(60_000), btc = briefs.BTC, w = id ? 0 : 1;
  if (!Object.keys(briefs).length || !now) return <Waiting failed={failed} id={id} lines={5} />;
  const ahead = events.filter((e) => e.utcMs > now && e.impact === "HIGH"), first = ahead[0], today = ahead.filter((e) => e.utcMs - now < 24 * 3600_000), big = today.some((e) => ["FOMC", "CPI"].includes(eventType(e.title)));
  const date = new Date(now), weekend = date.getUTCDay() % 6 === 0, slots = btc?.clock?.slice(weekend ? 6 : 0, weekend ? 12 : 6), here = Math.floor(date.getUTCHours() / 4);
  // Slots are kept in UTC; people read them in Jakarta time, starting from the morning.
  const hours = (i: number) => { const h = (i * 4 + 7) % 24, p = (v: number) => String(v % 24).padStart(2, "0"); return `${p(h)}–${p(h + 4)}`; };
  const top = slots ? Math.max(...slots) : 1, busy = slots ? slots.indexOf(top) : 0, level = btc ? levelOf(btc.pace, big) : null;
  const say = level === null ? null : [
    [`Volatilitas crypto hari ini rendah. Range-nya lebih sempit dari normal.`, `Crypto volatility is low today, with a tighter range than normal.`],
    [`Volatilitas crypto hari ini normal.`, `Crypto volatility is normal today.`],
    [`Volatilitas crypto hari ini tinggi. Lebarkan stop loss.`, `Crypto volatility is high today. Widen your stop loss.`],
    [`Volatilitas crypto hari ini ekstrem. Kecilkan position size atau wait and see.`, `Crypto volatility is extreme today. Size down or wait and see.`],
  ][level][w];
  return (
    <div className="hv-cols hv-weather">
      <section className="hv-block">
        <h3>{id ? "Volatilitas market" : "Market volatility"}</h3>
        {say && <p className="hv-advice">{say}</p>}
        {slots && <><div className="hv-hours" role="img" aria-label={slots.map((v, i) => `${hours(i)} ${num(v, id)}x`).join(", ")}>{slots.map((v, i) => <div key={i} className={`${i === busy ? "busy" : ""}${i === here ? " here" : ""}`}><b>{num(v, id)}x</b><i style={{ height: `${(v / top) * 84}px` }} /><span>{hours(i)}</span></div>)}</div>
          <p className="hv-fine">{id ? `BTC paling volatil jam ${hours(busy)} WIB${weekend ? " di akhir pekan" : ""}. 1x artinya rata-rata.` : `BTC is most volatile at ${hours(busy)} WIB${weekend ? " on weekends" : ""}. 1x is the average.`}</p></>}
      </section>
      <section className="hv-block">
        <h3>{id ? "Tiap aset" : "By asset"}</h3>
        <ul className="hv-skies">{ASSET_KEYS.map((key) => { const b = briefs[key], l = b ? levelOf(b.pace, big && key !== "USDIDR") : null; return <li key={key}>{l === null ? <span className="hv-sky" /> : <Sky level={l} />}<b>{nameOf(key, id)}</b><span>{l === null ? "—" : `${LEVELS[l][w]}, ${num(b!.pace, id)}x`}</span></li>; })}</ul>
        <p className="hv-fine">{today.length ? (id ? `Rilis dalam 24 jam: ${today.map((e) => eventType(e.title)).join(", ")}.` : `Released within 24 hours: ${today.map((e) => eventType(e.title)).join(", ")}.`) : first ? (id ? `Tidak ada rilis besar dalam 24 jam. Berikutnya ${eventType(first.title)}, ${left(first.utcMs - now, id)} lagi.` : `No big release within 24 hours. Next is ${eventType(first.title)} in ${left(first.utcMs - now, id)}.`) : ""}</p>
      </section>
    </div>
  );
}

/** Yesterday's homework: the range that was given, and where price ended. */
export function Daily({ id }: { id: boolean }) {
  const { briefs, failed } = useBriefs();
  const list = ASSET_KEYS.flatMap((key) => (briefs[key]?.days.length ? [briefs[key]!] : []));
  if (!list.length) return <Waiting failed={failed} id={id} lines={8} />;
  const last = list.map((b) => b.days[b.days.length - 1]), all = list.flatMap((b) => b.days), right = all.filter((d) => d.inside).length, move = (v: number) => `${v >= 0 ? "+" : "−"}${num(Math.abs(v) * 100, id, Math.abs(v) < 0.01 ? 2 : 1)}%`;
  return (
    <div className="hv-daily">
      <p className="hv-advice">{id ? <>Hari terakhir yang selesai: <b>{last.filter((d) => d.inside).length} dari {last.length}</b> aset berakhir di dalam range HALVER.</> : <>On the last finished day, <b>{last.filter((d) => d.inside).length} of {last.length}</b> assets ended inside HALVER&apos;s range.</>}</p>
      <ul>{list.map((b) => { const d = b.days[b.days.length - 1], wide = Math.max(Math.abs(d.move), d.high / d.close * (1 + d.move) - 1, 1e-6) * 1.15, spot = (v: number) => 50 + (v / wide) * 50, open = d.close / (1 + d.move); return (
        <li key={b.asset}><b>{nameOf(b.asset, id)}</b>
          <div className="hv-d-track" role="img" aria-label={`${move(d.low / open - 1)} ${id ? "sampai" : "to"} ${move(d.high / open - 1)}, ${id ? "hasil" : "result"} ${move(d.move)}`}><i style={{ left: `${spot(d.low / open - 1)}%`, right: `${100 - spot(d.high / open - 1)}%` }} /><b className={d.inside ? "in" : "out"} style={{ left: `${spot(d.move)}%` }} /></div>
          <em className={d.inside ? "" : "down"}>{move(d.move)}</em>
          <span className="hv-dots" role="img" aria-label={id ? `${b.days.filter((x) => x.inside).length} dari ${b.days.length} hari tepat` : `${b.days.filter((x) => x.inside).length} of ${b.days.length} days right`}>{b.days.map((x) => <i key={x.t} className={x.inside ? "in" : "out"} />)}</span></li>); })}</ul>
      <p className="hv-key hv-daily-key"><span><i className="range" />{id ? "Range prediksi" : "Predicted range"}</span><span><i className="in" />{id ? "Berakhir di dalam" : "Ended inside"}</span><span><i className="out" />{id ? "Di luar range" : "Outside"}</span></p>
      <p className="hv-fine">{id ? `7 hari terakhir: ${right} dari ${all.length} tepat (${num((right / all.length) * 100, id, 0)}%). Targetnya 80%, jadi sebagian memang di luar range. Ini hasil backtest; prediksi live ada di "Live".` : `Last 7 days: ${right} of ${all.length} right (${num((right / all.length) * 100, id, 0)}%). The target is 80%, so some have to miss. Recalculated from the volatility before each day; forecasts that were really shown are under "Live".`}</p>
    </div>
  );
}
