"use client";

import { useEffect, useState } from "react";
import { price as priceText, type Asset } from "../../../lib/assets";
import type { SavedPosition } from "../../../lib/position";
import { named } from "../../../lib/predict/side";
import { judge, type Today } from "../../../lib/today";
import { clock, day, nameOf, num, signed } from "../../lib/copy";
import { dayState } from "../../lib/day";
import { kept } from "../../lib/kept";
import { useLimits } from "../../lib/limits";
import { useResults } from "../../lib/results";
import { verdictName, verdictTone, verdictWhy } from "../../lib/today";
import { PURSE, readNumber } from "./Positions";
import { sideOf } from "./PredictPanel";

type Row = [name: string, value: string, tone?: string];
const Rows = ({ list }: { list: Row[] }) => <dl className="hv-rows">{list.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>;

/** Whether the reader's own daily limit has been reached. */
export function useOver(list: SavedPosition[], /** Rupiah in one dollar. */ rate: number | null, now: number) {
  const results = useResults(), limits = useLimits(), [wealth, setWealth] = useState<number | null>(null);
  // The capital typed into the calculator, counted in dollars; looked at again as the clock ticks.
  useEffect(() => { try { const purse = JSON.parse(kept(PURSE) ?? "null"), sum = purse ? readNumber(String(purse.capital)) : null; setWealth(sum === null ? null : purse.unit === "Rp" ? (rate ? sum / rate : null) : sum); } catch { setWealth(null); } }, [now, rate]);
  return limits.on && dayState(results, list, limits, wealth).over;
}

/** One answer before anything else: is today a day to trade this market, and why. */
export default function TodayStrip({ asset, data: t, failed, now, list, rate, live, onBrake, id }: { asset: Asset; data: Today | null; failed: boolean; now: number; list: SavedPosition[]; /** Rupiah in one dollar. */ rate: number | null; live?: number; onBrake: () => void; id: boolean }) {
  const [open, setOpen] = useState(false), over = useOver(list, rate, now), say = (a: string, b: string) => (id ? a : b);
  if (!t) return failed ? null : <div className="hv-today-bar" aria-busy="true"><h2>{say(`Trade ${nameOf(asset, id)} hari ini?`, `Trade ${nameOf(asset, id)} today?`)}</h2><p>{say("Mengecek kondisi hari ini", "Checking today")}</p></div>;
  const v = judge(t, now, over), pct = (n: number, digits = 0) => `${num(n * 100, id, digits)}%`;
  const lv = t.test?.levels, all = lv && Object.values(lv).reduce((s, l) => ({ n: s.n + l.n, wild: s.wild + l.wild }), { n: 0, wild: 0 }), like = lv && lv[t.rough >= 1.35 ? "wait" : t.rough >= 1 ? "care" : "go"], known = all && like && like.n >= 30;
  const next = t.releases.filter((r) => r.utc > now).sort((a, b) => a.utc - b.utc), clear = named(t.up, t.picked ?? undefined), pace = Math.abs(t.week) / Math.max(t.usual, 1e-9), big = Math.max(...t.stop) < 0.01 ? 2 : 1;
  const level = (away: number) => (live ? ` (${priceText(live * (1 + away), asset, id)})` : "");
  return (
    <section aria-label={say("Trade hari ini?", "Trade today?")}>
      <button type="button" className="hv-today-bar" aria-expanded={open} aria-controls="hv-today-more" onClick={() => setOpen(!open)}>
        <span className="hv-today-ask">{say(`Trade ${nameOf(asset, id)} hari ini?`, `Trade ${nameOf(asset, id)} today?`)}</span>
        <b className={verdictTone(v)}><i aria-hidden="true" />{verdictName(v, id)}</b>
        <span className="hv-today-why">{verdictWhy(v, t, now, id)}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="hv-today-more" id="hv-today-more">
        <div className="hv-cols three">
          <div className="hv-block"><h3>{say("Kenapa", "Why")}</h3><Rows list={[
            [say("Perkiraan gerak hari ini", "Expected size of the day"), `${num(t.rough, id)}x ${say("hari biasa", "usual")}`, t.rough >= 1.35 ? "down" : t.rough >= 1 ? "flat" : "up"],
            [say("Rilis besar 24 jam", "Big release, 24 hours"), next.length ? next.slice(0, 2).map((r) => `${r.name} ${day(r.utc, id) === day(now, id) ? "" : `${day(r.utc, id)} `}${clock(r.utc)}`).join(", ") : say("Tidak ada", "None"), next.length ? "flat" : undefined],
            ...(known ? [[say("Hari seperti ini jadi liar", "Days like this turn wild"), `${pct(like.wild / like.n)}, ${say("rata-rata", "average")} ${pct(all.wild / all.n)}`] as Row] : []),
          ]} /></div>
          <div className="hv-block"><h3>{say("Arah dan kondisi", "Direction and conditions")}</h3><Rows list={[
            [say("Arah 1 hari", "Direction, 1 day"), next.length && next[0].utc - now < 24 * 3600_000 ? say("Tunggu rilisnya", "Wait for the release") : clear ? sideOf(t.up, id) : say("Belum ada yang unggul", "No clear side"), clear && !next.length ? (t.up >= 0.5 ? "up" : "down") : undefined],
            [t.closes ? say("5 hari bursa terakhir", "Last 5 sessions") : say("7 hari terakhir", "Last 7 days"), `${signed(t.week, id, Math.abs(t.week) < 1 ? 2 : 1)}, ${pace < 0.5 ? say("datar", "flat") : pace < 1.3 ? say("gerak biasa", "usual size") : say("kencang", "strong")}`, pace < 0.5 ? undefined : t.week > 0 ? "up" : "down"],
            [say("Market", "Market"), t.rough < 0.8 ? say("Tenang, geraknya kecil", "Quiet, small moves") : t.rough < 1 ? say("Normal, cukup sehat", "Normal, in good shape") : t.rough < 1.35 ? say("Agak liar", "A little wild") : say("Liar", "Wild")],
          ]} /></div>
          <div className="hv-block"><h3>{v.level === "go" ? say("Kalau mau trade", "If you trade") : say("Kalau tetap trade", "If you trade anyway")}</h3><Rows list={[
            [say("Ukuran paling besar", "Largest size"), v.size >= 1 ? say("Seperti biasa", "As usual") : `${num(v.size, id)}x ${say("biasanya", "your usual")}`],
            [say("Stop Long paling dekat", "Closest Long stop"), `−${pct(t.stop[0], big)}${level(-t.stop[0])}`], [say("Stop Short paling dekat", "Closest Short stop"), `+${pct(t.stop[1], big)}${level(t.stop[1])}`],
          ]} /></div>
        </div>
        <p className="hv-fine">{say("Stop sejauh itu bertahan 8 dari 10 kali dalam satu hari.", "A stop that far survives one day 8 times out of 10.")} {known && say(`Liar berarti bergerak lebih dari 1,5x hari biasa, diuji di ${num(all.n, id, 0)} hari sejak ${new Date(t.test!.from).getFullYear()}.`, `Wild means moving over 1.5x a usual day, tested on ${num(all.n, id, 0)} days since ${new Date(t.test!.from).getFullYear()}.`)} {say("Ini menilai seberapa berisiko harinya, bukan janji untung.", "This rates how risky the day is; it does not promise a profit.")}</p>
        {v.level === "done" && <button type="button" className="hv-btn" onClick={onBrake}>{say("Lihat rem harian", "See the daily brake")}</button>}
      </div>}
    </section>
  );
}
