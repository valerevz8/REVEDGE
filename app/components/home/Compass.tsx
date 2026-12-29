"use client";

import { useEffect, useRef, useState } from "react";
import { ASSETS, isPair, price as priceText, type Asset } from "../../../lib/assets";
import type { AssetForecast } from "../../../lib/forecast/forecast";
import type { AssetBreakout } from "../../../lib/risk/breakout";
import { distanceFor, liquidationDistance, touchChance, type HorizonKey } from "../../../lib/risk/math";
import type { AssetRisk } from "../../../lib/risk/risk";
import { nameOf, num, spanOf } from "../../lib/copy";
import type { Side } from "./Hero";
import { Waiting } from "./ui";

type Plan = "look" | "long" | "short" | "hold";
type Reason = { weight: number; text: string };

/** Three questions, then one reading of the conditions with its reasons. It rates risk and never picks a side. */
export default function Compass({ asset, risk, forecast, breakout, price, id, onClose, onOpen }: { asset: Asset; risk: AssetRisk | null; forecast: AssetForecast | null; breakout: AssetBreakout | null; price?: number; id: boolean; onClose: () => void; onOpen: (side: Side, horizon: HorizonKey) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<Plan>("look");
  const [horizon, setHorizon] = useState<HorizonKey>("h24");
  const [lever, setLever] = useState(1);
  useEffect(() => { const node = dialog.current; node?.showModal(); node?.focus(); return () => node?.close(); }, []);

  const name = nameOf(asset, id), plain = ASSETS[asset].kind === "basket" || isPair(asset), pct = (v: number) => (v > 0 && v < 0.005 ? "<1%" : `${num(v * 100, id, 0)}%`), far = (v: number) => `${num(v * 100, id, v < 0.1 ? 1 : 0)}%`;
  const next = <T,>(set: (value: T) => void) => (value: T) => { set(value); setStep((s) => s + 1); };
  const ask = <T extends string | number>(title: string, options: Array<[T, string, string?]>, set: (value: T) => void) => (
    <div className="hv-ask-one"><h2>{title}</h2><div>{options.map(([value, label, more]) => <button key={value} type="button" onClick={() => next(set)(value)}><b>{label}</b>{more && <span>{more}</span>}</button>)}</div></div>
  );
  const horizons = (["h4", "h24", "h72", "d7"] as HorizonKey[]).filter((key) => key !== "h4" || risk?.horizons.h4);
  const steps = [
    () => ask<Plan>(id ? `Kamu lagi gimana sama ${name}?` : `Where are you with ${name}?`, [["look", id ? "Belum masuk, belum tahu arahnya" : "Not in yet, no direction"], ["long", id ? "Mau Long" : "Thinking of a Long"], ["short", id ? "Mau Short" : "Thinking of a Short"], ["hold", id ? "Sudah pegang posisi" : "Already in a position"]], setPlan),
    () => ask<HorizonKey>(id ? "Mau ditahan berapa lama?" : "How long will you hold?", horizons.map((key) => [key, spanOf(asset, key, id, true), spanOf(asset, key, id)]), setHorizon),
    ...(plain ? [] : [() => ask<number>(id ? "Pakai leverage berapa?" : "How much leverage?", [[1, id ? "Tanpa leverage" : "None"], [5, "2x – 5x"], [10, "6x – 10x"], [20, "11x – 20x"], [50, id ? "Di atas 20x" : "Above 20x"]], setLever)]),
  ];

  const h = risk?.horizons[horizon], result = () => {
    if (!risk || !h) return <Waiting failed={false} id={id} lines={6} />;
    const reasons: Reason[] = [], side = plan === "short" ? "short" : "long", now = price ?? risk.price;
    const liquid = lever > 1 ? Math.max(touchChance(h, liquidationDistance(lever), true), touchChance(h, liquidationDistance(lever), false)) : 0;
    const types = [...new Set(h.events.map((e) => e.type))], big = types.filter((t) => t === "FOMC" || t === "CPI");
    if (types.length) reasons.push({ weight: big.length ? 3 : 1, text: id ? `${types.join(" dan ")} rilis di dalam waktu itu. Harga biasanya bergerak lebih keras, dan arahnya tidak bisa ditebak dari grafik.` : `${types.join(" and ")} comes out within that time. Moves are usually harder, and the chart cannot tell which way.` });
    if (risk.pace > 1.15) reasons.push({ weight: risk.pace > 1.5 ? 2 : 1, text: id ? `${name} sedang ${num(risk.pace, id)}x lebih liar dari biasanya.` : `${name} is ${num(risk.pace, id)}x wilder than usual.` });
    if (liquid >= 0.03) reasons.push({ weight: liquid >= 0.08 ? 3 : 1, text: id ? `Dengan leverage ${lever}x, peluang likuidasi sampai ${pct(liquid)}.` : `At ${lever}x leverage the chance of liquidation is up to ${pct(liquid)}.` });
    if (h.clock && h.clock > 1.2) reasons.push({ weight: 1, text: id ? `Jam-jam ini biasanya ${num(h.clock, id)}x lebih ramai dari rata-rata.` : `These hours are usually ${num(h.clock, id)}x as lively as average.` });
    if (breakout?.active && breakout.active.chance < 0.5) reasons.push({ weight: 1, text: id ? `Tembusan di ${priceText(breakout.active.level, asset, id)} rawan jebakan. Peluang bertahannya ${pct(breakout.active.chance)}.` : `The break of ${priceText(breakout.active.level, asset, id)} looks like a trap, with a ${pct(breakout.active.chance)} chance to hold.` });
    const up = horizon === "h4" && h.turn ? h.turn.up : horizon === "h24" && forecast ? forecast.up : h.report.rose, against = plan === "long" ? 0.5 - up : plan === "short" ? up - 0.5 : 0;
    if (against >= 0.02) reasons.push({ weight: 1, text: id ? `Peluang arahnya sedikit melawan rencanamu, ${pct(0.5 - against)} lawan ${pct(0.5 + against)}.` : `The odds lean slightly against your plan, ${pct(0.5 - against)} to ${pct(0.5 + against)}.` });
    const score = reasons.reduce((s, r) => s + r.weight, 0), level = score >= 3 ? 2 : score >= 1 ? 1 : 0;
    const title = [id ? "Kondisinya tenang" : "Conditions are calm", id ? "Boleh, tapi kecilkan ukurannya" : "Fine, but keep it small", plan === "hold" ? (id ? "Kurangi risikonya dulu" : "Cut the risk first") : id ? "Mending tunggu dulu" : "Better to wait"][level];
    if (!reasons.length) reasons.push({ weight: 0, text: id ? `Volatilitas ${num(risk.pace, id)}x normal, dan tidak ada rilis besar dalam ${spanOf(asset, horizon, id)}.` : `Volatility is ${num(risk.pace, id)}x normal, with no big release within ${spanOf(asset, horizon, id)}.` });
    const stop = distanceFor(h, 0.2, side === "long"), rose = Math.round(up * 100);
    const rows: Array<[string, string]> = [
      [id ? "Peluang naik dan turun" : "Chance up and down", `${rose}% / ${100 - rose}%`],
      [id ? "8 dari 10 kali berakhir di" : "Ends here 8 times in 10", `${priceText(now * Math.exp(-h.range), asset, id)} – ${priceText(now * Math.exp(h.range), asset, id)}`],
      [id ? "Jarak stop untuk risiko 20%" : "Stop distance for 20% risk", far(stop)],
    ];
    return (
      <div className={`hv-verdict-card l${level}`}>
        <Dial level={level} /><h2>{title}</h2>
        <ul>{[...reasons].sort((a, b) => b.weight - a.weight).slice(0, 4).map((r) => <li key={r.text}>{r.text}</li>)}</ul>
        <dl className="hv-rows">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="hv-share-do"><button type="button" className="hv-btn" onClick={() => setStep(0)}>{id ? "Ulangi" : "Start over"}</button><button type="button" className="hv-btn solid" onClick={() => { onOpen(plan === "long" || plan === "short" ? plan : "none", horizon); dialog.current?.close(); }}>{id ? "Lihat di grafik" : "See the chart"}</button></div>
        <p className="hv-fine">{id ? "Ini kondisi risikonya, bukan ajakan beli atau jual." : "This rates the risk. It is not a call to buy or sell."}</p>
      </div>
    );
  };

  return (
    <dialog className="hv-share hv-compass" ref={dialog} tabIndex={-1} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }} aria-label={id ? "Lagi bingung?" : "Not sure?"}>
      <div className="hv-share-in">
        <div className="hv-share-head">{step > 0 ? <button type="button" className="back" onClick={() => setStep(step - 1)} aria-label={id ? "Kembali" : "Back"}>‹</button> : <span />}
          <p aria-hidden="true">{[...steps, null].map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}</p>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={id ? "Tutup" : "Close"}>×</button></div>
        <div key={step} className="hv-slide">{step < steps.length ? steps[step]() : result()}</div>
      </div>
    </dialog>
  );
}

/** Three stacked capsules; as many are filled as the risk is high. */
const Dial = ({ level }: { level: number }) => <svg className="hv-level" viewBox="0 0 96 44" aria-hidden="true">{[0, 1, 2].map((i) => <rect key={i} x={8 + i * 30} y={22 - (8 + i * 6)} width="20" height={(8 + i * 6) * 2} rx="10" className={i <= level ? "on" : ""} />)}</svg>;
