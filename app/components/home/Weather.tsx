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

const LEVELS = [["Tenang", "Calm"], ["Normal", "Normal"], ["Berangin", "Windy"], ["Badai", "Stormy"]] as const;
const levelOf = (pace: number, big: boolean) => { const base = pace < 0.85 ? 0 : pace < 1.15 ? 1 : pace < 1.6 ? 2 : 3; return Math.min(3, big ? Math.max(2, base + 1) : base); };
const Sky = ({ level }: { level: number }) => (
  <svg className={`hv-sky l${level}`} viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    {level === 0 ? <><circle cx="16" cy="16" r="6" fill="currentColor" stroke="none" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M16 3.5v3" transform={`rotate(${i * 45} 16 16)`} />)}</>
      : level === 1 ? <path d="M10 24h13a5 5 0 0 0 .6-10A7.5 7.5 0 0 0 9.4 13.6 5.3 5.3 0 0 0 10 24Z" fill="currentColor" stroke="none" />
      : level === 2 ? <path d="M4 12h15a3.6 3.6 0 1 0-3.4-4.8M4 17.5h21a3.6 3.6 0 1 1-3.4 4.8M4 23h9" />
      : <><path d="M10 19h13a4.8 4.8 0 0 0 .6-9.6A7.3 7.3 0 0 0 9.6 9 5 5 0 0 0 10 19Z" fill="currentColor" stroke="none" /><path d="m17 20-3.4 4.6h4.6L15 29" /></>}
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
    [`Crypto hari ini tenang. Gerakannya lebih kecil dari biasanya.`, `Crypto is calm today, with smaller moves than usual.`],
    [`Crypto hari ini normal.`, `Crypto is normal today.`],
    [`Crypto hari ini berangin. Beri stop ruang lebih.`, `Crypto is windy today. Give stops more room.`],
    [`Crypto hari ini badai. Kecilkan ukuran atau tunggu reda.`, `Crypto is stormy today. Size down or wait it out.`],
  ][level][w];
  return (
    <div className="hv-cols hv-weather">
      <section className="hv-block">
        <h3>{id ? "Cuaca market" : "Market weather"}</h3>
        {say && <p className="hv-advice">{say}</p>}
        {slots && <><div className="hv-hours" role="img" aria-label={slots.map((v, i) => `${hours(i)} ${num(v, id)}x`).join(", ")}>{slots.map((v, i) => <div key={i} className={`${i === busy ? "busy" : ""}${i === here ? " here" : ""}`}><b>{num(v, id)}x</b><i style={{ height: `${(v / top) * 84}px` }} /><span>{hours(i)}</span></div>)}</div>
          <p className="hv-fine">{id ? `BTC paling ramai jam ${hours(busy)} WIB${weekend ? " di akhir pekan" : ""}. 1x artinya rata-rata.` : `BTC is liveliest at ${hours(busy)} WIB${weekend ? " on weekends" : ""}. 1x is the average.`}</p></>}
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
      <p className="hv-advice">{id ? <>Hari terakhir yang selesai: <b>{last.filter((d) => d.inside).length} dari {last.length}</b> aset berakhir di dalam rentang HALVER.</> : <>On the last finished day, <b>{last.filter((d) => d.inside).length} of {last.length}</b> assets ended inside HALVER&apos;s range.</>}</p>
      <ul>{list.map((b) => { const d = b.days[b.days.length - 1], wide = Math.max(Math.abs(d.move), d.high / d.close * (1 + d.move) - 1, 1e-6) * 1.15, spot = (v: number) => 50 + (v / wide) * 50, open = d.close / (1 + d.move); return (
        <li key={b.asset}><b>{nameOf(b.asset, id)}</b>
          <div className="hv-d-track" role="img" aria-label={`${move(d.low / open - 1)} ${id ? "sampai" : "to"} ${move(d.high / open - 1)}, ${id ? "hasil" : "result"} ${move(d.move)}`}><i style={{ left: `${spot(d.low / open - 1)}%`, right: `${100 - spot(d.high / open - 1)}%` }} /><b className={d.inside ? "in" : "out"} style={{ left: `${spot(d.move)}%` }} /></div>
          <em className={d.inside ? "" : "down"}>{move(d.move)}</em>
          <span className="hv-dots" role="img" aria-label={id ? `${b.days.filter((x) => x.inside).length} dari ${b.days.length} hari tepat` : `${b.days.filter((x) => x.inside).length} of ${b.days.length} days right`}>{b.days.map((x) => <i key={x.t} className={x.inside ? "in" : "out"} />)}</span></li>); })}</ul>
      <p className="hv-key hv-daily-key"><span><i className="range" />{id ? "Rentang yang diberikan" : "Range given"}</span><span><i className="in" />{id ? "Berakhir di dalam" : "Ended inside"}</span><span><i className="out" />{id ? "Meleset" : "Missed"}</span></p>
      <p className="hv-fine">{id ? `7 hari terakhir: ${right} dari ${all.length} tepat (${num((right / all.length) * 100, id, 0)}%). Targetnya 80%, jadi beberapa memang harus meleset. Dihitung ulang dari volatilitas sebelum hari itu; prediksi yang benar-benar tayang ada di "Tayang asli".` : `Last 7 days: ${right} of ${all.length} right (${num((right / all.length) * 100, id, 0)}%). The target is 80%, so some have to miss. Recalculated from the volatility before each day; forecasts that were really shown are under "Live".`}</p>
    </div>
  );
}
