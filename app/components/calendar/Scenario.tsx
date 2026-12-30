"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ASSETS, ASSET_KEYS, isCoin, isPair, price as priceText, type Asset } from "../../../lib/assets";
import type { ImpactType } from "../../../lib/calendar/impact";
import type { Scenario as Past } from "../../../lib/halver/scenario";
import type { SavedPosition } from "../../../lib/position";
import { canReplay, endingOf, survives } from "../../../lib/risk/replay";
import { quoteOf } from "../../lib/chart";
import { day, nameOf, num, signed } from "../../lib/copy";
import type { Market } from "../home/types";
import { useLive } from "../home/use-live";

const LIST = ASSET_KEYS.filter(canReplay);
/** Usual distances and the widest one on the slider, in percent. */
const scaleOf = (asset: Asset) => (isCoin(asset) ? { stop: 3, target: 6, most: 15, step: 0.1 } : isPair(asset) || asset === "DXY" ? { stop: 0.5, target: 1, most: 3, step: 0.05 } : { stop: 1, target: 2, most: 6, step: 0.05 });

/** Runs a position through the day after every past release of this kind. */
export default function Scenario({ type, side, positions, id }: { type: ImpactType; side: "long" | "short"; positions: SavedPosition[]; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), long = side === "long", own = positions.filter((p) => p.side === side && canReplay(p.asset));
  const [asset, setAsset] = useState<Asset>(own[0]?.asset ?? "BTC"), [typed, setTyped] = useState<{ stop: number; target: number } | null>(null), [at, setAt] = useState<number | null>(null), [width, setWidth] = useState(0), box = useRef<HTMLDivElement>(null);
  const market = useLive<Market>("/api/market", 30_000).data, { data: past, failed } = useLive<Past>(`/api/halver/scenario?asset=${asset}&type=${type}`, 30 * 60_000);
  const now = quoteOf(market, asset)?.price, scale = scaleOf(asset), held = own.find((p) => p.asset === asset), clamp = (v: number) => Math.min(scale.most, Math.max(scale.step, Math.round(v / scale.step) * scale.step));
  // Levels of a watched position count from the price now, as long as it has not passed them.
  const from = held && now && (long ? now > held.stop && now < held.target : now < held.stop && now > held.target) ? { stop: clamp(Math.abs(held.stop / now - 1) * 100), target: clamp(Math.abs(held.target / now - 1) * 100) } : null;
  const { stop, target } = typed ?? from ?? scale, digits = scale.step < 0.1 ? 2 : 1;
  useEffect(() => { const node = box.current; if (!node) return; const seen = new ResizeObserver(([e]) => { if (e.contentRect.width > 80) setWidth(Math.round(e.contentRect.width)); }); seen.observe(node); return () => seen.disconnect(); }, [past]);

  const runs = useMemo(() => (past?.rows ?? []).map((row) => ({ row, end: endingOf(row, long, stop, target) })), [past, long, stop, target]), safe = useMemo(() => (past ? survives(past.rows, long, 0.8) : 0), [past, long]);
  const count = (how: string) => runs.filter((r) => r.end.how === how).length, average = runs.length ? runs.reduce((s, r) => s + r.end.result, 0) / runs.length : 0, picked = at === null ? null : runs[at];
  const level = (away: number, up: boolean) => (now ? priceText(now * (1 + (up ? away : -away) / 100), asset, id) : ""), tone = { stop: "down", target: "up", open: "" } as const;
  const height = 220, right = 58, plot = Math.max(1, width - right), reach = Math.max(stop, target) * 1.3, hi = (long ? target : stop) + reach * 0.22, lo = -(long ? stop : target) - reach * 0.22, y = (v: number) => 10 + ((hi - Math.min(hi, Math.max(lo, v))) / (hi - lo)) * (height - 34);
  const slide = (key: "stop" | "target", name: string, value: number, up: boolean) => <label className={`re-slide ${key}`}><span><span>{name}</span><b>{num(value, id, digits)}%{now ? <small>{level(value, up)}</small> : null}</b></span><input type="range" min={scale.step} max={scale.most} step={scale.step} value={value} style={{ "--at": `${((value - scale.step) / (scale.most - scale.step)) * 100}%` } as React.CSSProperties} onChange={(e) => { setTyped({ stop, target, [key]: Number(e.target.value) }); }} /></label>;
  const when = (step: number) => { const m = (step + 1) * (past?.every ?? 60), h = Math.floor(m / 60); return [h ? `${h} ${t("jam", "h")}` : "", m % 60 ? `${m % 60} ${t("menit", "min")}` : ""].filter(Boolean).join(" "); };

  return (
    <div className="re-scenario">
      <div className="re-chosen" role="group" aria-label={t("Aset", "Asset")}>{LIST.map((a) => <button key={a} type="button" className={`calendar-tab ${a === asset ? "active" : ""}`} aria-pressed={a === asset} onClick={() => { setAsset(a); setTyped(null); setAt(null); }}>{nameOf(a, id)}{own.some((p) => p.asset === a) && <i title={t("Kamu pantau", "You watch this")} />}</button>)}</div>
      <div className="re-slides">{slide("stop", t("Jarak stop", "Stop distance"), stop, !long)}{slide("target", t("Jarak target", "Target distance"), target, long)}</div>
      {!past ? <p className="re-small">{failed ? t(`Data ${type} untuk ${nameOf(asset, id)} belum bisa dimuat. HALVER mencoba lagi.`, `${type} data for ${nameOf(asset, id)} could not be loaded. HALVER is trying again.`) : t("Mengumpulkan rilis sebelumnya…", "Collecting past releases…")}</p> : <>
        <dl className="re-ends-in"><div><dt>{t("Kena stop", "Stop hit")}</dt><dd className="down">{count("stop")}</dd></div><div><dt>{t("Kena target", "Target hit")}</dt><dd className="up">{count("target")}</dd></div><div><dt>{t("Tidak keduanya", "Neither")}</dt><dd>{count("open")}</dd></div></dl>
        <p className="re-small">{picked ? <><b>{day(picked.row.at, id, true)}</b>: {picked.end.how === "open" ? t(`tidak kena keduanya, berakhir ${signed(picked.end.result, id)} setelah 24 jam.`, `neither was hit, ${signed(picked.end.result, id)} after 24 hours.`) : `${picked.end.how === "stop" ? t("stop kena", "stop hit") : t("target kena", "target hit")} ${t(`dalam ${when(picked.end.step)}.`, `within ${when(picked.end.step)}.`)}`}</> : t(`Dari ${runs.length} rilis ${type} sejak ${day(past.since, id, true)}, dalam 24 jam setelah rilis.`, `Out of ${runs.length} ${type} releases since ${day(past.since, id, true)}, within 24 hours.`)}</p>
        <div className="re-stage" ref={box} style={{ height }}>{width > 0 && <svg width={width} height={height} role="img" aria-label={t(`${count("stop")} kena stop, ${count("target")} kena target, ${count("open")} tidak keduanya`, `${count("stop")} hit the stop, ${count("target")} the target, ${count("open")} neither`)} style={{ cursor: "default" }}>
          <path className="re-zero" d={`M0 ${y(0)}H${plot}`} />
          {[...runs.keys()].sort((a, b) => Number(a === at) - Number(b === at)).map((i) => { const { row, end } = runs[i], steps = row.path.length / 3, x = (k: number) => (k / steps) * plot, cut = end.how === "stop" ? (long ? -stop : stop) : end.how === "target" ? (long ? target : -target) : null;
            const d = `M0 ${y(0)}${Array.from({ length: end.step + 1 }, (_, k) => `L${x(k + 1).toFixed(1)} ${y(k === end.step && cut !== null ? cut : row.path[k * 3 + 2]).toFixed(1)}`).join("")}`; return <path key={row.at} className={`re-run ${end.how}${at === null ? "" : i === at ? " on" : " off"}`} d={d} />; })}
          {([["stop", long ? -stop : stop], ["target", long ? target : -target]] as const).map(([key, v]) => <g key={key} className={`re-level ${key}`}><path d={`M0 ${y(v)}H${plot}`} /><text x={plot + 8} y={y(v) + 4}>{signed(v, id, digits)}</text></g>)}
          {[0, 12, 24].map((v) => <text key={v} x={(v / 24) * plot} y={height - 4} textAnchor={v === 0 ? "start" : v === 24 ? "end" : "middle"}>{v === 0 ? t("rilis", "release") : `${v} ${t("jam", "h")}`}</text>)}
        </svg>}</div>
        <div className="re-runs" role="group" aria-label={t("Tiap rilis, dari yang paling lama", "Every release, oldest first")}>{runs.map(({ row, end }, i) => <button key={row.at} type="button" className={end.how} aria-pressed={i === at} aria-label={`${day(row.at, id, true)}, ${{ stop: t("kena stop", "stop hit"), target: t("kena target", "target hit"), open: t("tidak keduanya", "neither") }[end.how]}`} onClick={() => setAt(i === at ? null : i)} />)}</div>
        <div className="re-safe"><p>{safe <= stop ? t(`Stop ini bertahan di minimal 8 dari 10 rilis. Jarak terdekat yang masih bisa begitu ${num(safe, id, digits)}%.`, `This stop survived at least 8 of 10 releases. The closest one that does is ${num(safe, id, digits)}%.`) : t(`Supaya bertahan di 8 dari 10 rilis, stop perlu berjarak ${num(safe, id, digits)}%${now ? `, di ${level(safe, !long)}` : ""}. Makin jauh stopnya, makin kecil ukuran posisinya.`, `To survive 8 of 10 releases the stop has to be ${num(safe, id, digits)}% away${now ? `, at ${level(safe, !long)}` : ""}. The wider the stop, the smaller the position should be.`)}</p>{safe > stop && safe <= scale.most && <button type="button" className="re-save" onClick={() => setTyped({ stop: Math.ceil(safe / scale.step) * scale.step, target })}>{t("Coba jarak itu", "Try that distance")}</button>}</div>
        <p className="re-small">{t(`Rata-rata hasilnya <v> dari besar posisi, sebelum fee. Kalau stop dan target kena di ${past.every === 60 ? "jam" : "15 menit"} yang sama, dihitung kena stop.`, `The average result was <v> of the position, before fees. When both were reached in the same ${past.every === 60 ? "hour" : "15 minutes"}, it counts as the stop.`).replace("<v>", signed(average, id, 2))}{ASSETS[asset].kind === "session" ? t(" Yahoo hanya menyimpan data per jam dua tahun terakhir.", " Yahoo keeps hourly data for the last two years only.") : ""}</p>
      </>}
    </div>
  );
}
