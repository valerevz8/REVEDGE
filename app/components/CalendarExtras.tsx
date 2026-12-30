"use client";

import { useEffect, useState } from "react";
import { price, type Asset } from "../../lib/assets";
import { IMPACT, releaseType } from "../../lib/calendar/impact";
import type { Recap } from "../../lib/halver/recap";
import { day, nameOf, num, signed } from "../lib/copy";
import { sharedFetch } from "../lib/shared-fetch";
import { usePositions } from "./home/Positions";

/** Markets that react to news about one currency. News from the US reaches all of them. */
const MOVES: Record<string, Asset[]> = { EUR: ["EURUSD", "DXY"], GBP: ["GBPUSD", "DXY"], JPY: ["USDJPY", "NASDAQ"], IDR: ["USDIDR"] };

export default function CalendarExtras({ event, id }: { event: { id: string; title: string; currency: string }; id: boolean }) {
  const type = releaseType(event.title), usual = type ? IMPACT[type] : null;
  const [recap, setRecap] = useState<{ type: string; rows: Recap["rows"] } | null>(null);
  const { list: positions } = usePositions();
  useEffect(() => {
    if (!type) return;
    let stop = false;
    sharedFetch(`/api/halver/recap?type=${type}`).then((r) => r.json()).then((d) => { if (!stop) setRecap({ type, rows: Array.isArray(d.rows) ? d.rows : [] }); }).catch(() => { if (!stop) setRecap({ type, rows: [] }); });
    return () => { stop = true; };
  }, [type]);
  const rows = (recap?.type === type ? recap?.rows ?? [] : []).filter((r) => r.moves.h24 != null).slice(0, 5);
  const widest = Math.max(...rows.map((r) => Math.abs(r.moves.h24!)), 1);
  const mine = positions.filter((p) => event.currency === "USD" || MOVES[event.currency]?.includes(p.asset));

  return (
    <>
      {usual ? <div className="re-intel">
        <div className="re-box"><label>{id ? "Biasanya BTC gerak" : "BTC usually moves"}</label><strong className="re-usual">{num(usual.shock.m15, id, 1)}x</strong><span className="re-small">{id ? `dibanding hari biasa, 15 menit pertama. Setelah 24 jam, BTC naik ${usual.up} dari ${usual.n} kali.` : `an ordinary day, in the first 15 minutes. After 24 hours BTC was higher ${usual.up} of ${usual.n} times.`}</span></div>
        <div className="re-box"><label>{id ? "BTC 24 jam setelah rilis" : "BTC 24 hours after"}</label>{rows.length ? <ul className="re-past">{rows.map((r) => <li key={r.date}><span>{day(r.utcMs, id)}</span><span className="re-bar"><i className={r.moves.h24! >= 0 ? "up" : "down"} style={{ width: `${Math.max(2, (Math.abs(r.moves.h24!) / widest) * 50)}%` }} /></span><b className={r.moves.h24! >= 0 ? "up" : "down"}>{signed(r.moves.h24!, id, 1)}</b></li>)}</ul> : <span className="re-small">{recap?.type === type ? (id ? "Hasil sebelumnya belum bisa dimuat." : "Earlier results could not be loaded.") : (id ? "Memuat hasil sebelumnya…" : "Loading earlier results…")}</span>}</div>
      </div> : null}
      <div className="re-box re-mine">
        <div><label>{id ? "Posisi kamu yang kena" : "Your positions affected"}</label>{mine.length ? mine.map((p) => <strong key={p.key}>{nameOf(p.asset, id)} {p.side === "long" ? "Long" : "Short"}, stop {price(p.stop, p.asset, id)}</strong>) : <span className="re-small" style={{ marginTop: 0 }}>{positions.length ? (id ? "Tidak ada posisi yang terkait event ini." : "None of your positions is tied to this event.") : (id ? "Belum ada posisi yang dipantau." : "No positions watched yet.")}</span>}</div>
        <a className="re-save" href={`/api/calendar/ics?id=${encodeURIComponent(event.id)}`}>{id ? "Simpan ke kalender HP" : "Add to phone calendar"}</a>
      </div>
    </>
  );
}
