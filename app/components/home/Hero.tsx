"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointer } from "react";
import type { AssetForecast, Forecast } from "../../../lib/forecast/forecast";
import type { AssetBreakout } from "../../../lib/risk/breakout";
import { HORIZON_HOURS, distanceFor, liquidationDistance, touchChance, type HorizonKey } from "../../../lib/risk/math";
import type { AssetRisk, Path, Point } from "../../../lib/risk/risk";
import { ASSETS, price as priceText, type Asset } from "../../../lib/assets";
import { clock, day, leanText, leanTone, nameOf, num, reasonText, signed, spanOf } from "../../lib/copy";
import { ticks } from "../../lib/cone";
import { Choice, Term } from "./ui";

export type Side = "none" | "long" | "short";
const BAR = 4 * 3600_000;
const LEVERS = [1, 2, 3, 5, 10, 20, 50, 100];

type Props = {
  asset: Asset; forecast: Forecast | null; /** Only coins have a direction forecast. */ data: AssetForecast | null; risk: AssetRisk | null; breakout: AssetBreakout | null;
  live?: { price: number; change: number | null }; side: Side; onSide: (side: Side) => void; onShare: () => void; onContext: (text: string) => void; id: boolean;
};

/**
 * The opening: past price on the left, and on the right what really followed on days as nervous as today.
 * Every thread is one past day. Set a stop and the days that would have hit it turn red.
 */
export default function Hero({ asset, forecast, data, risk, breakout, live, side, onSide, onShare, onContext, id }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 440 });
  const [span, setSpan] = useState<"3" | "7" | "30">("3");
  const [horizon, setHorizon] = useState<HorizonKey>("h24");
  const [lever, setLever] = useState(3); // index into LEVERS
  const [own, setOwn] = useState<{ stop?: number; target?: number }>({});
  const [step, setStep] = useState<number | null>(null);
  const drag = useRef<"stop" | "target" | null>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => { const width = Math.round(entry.contentRect.width); setBox({ width, height: width < 700 ? 330 : 450 }); });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Picking a holding time from the table keeps the levels, so the three chances stay comparable.
  const held = useRef<{ stop: number; target: number } | null>(null);
  useEffect(() => { setOwn(held.current ?? {}); held.current = null; }, [asset, horizon, side]);

  const session = ASSETS[asset].kind === "session", lever1 = ASSETS[asset].kind === "basket";
  const name = nameOf(asset, id), money = (v: number) => priceText(v, asset, id);
  const price = live?.price ?? data?.price ?? risk!.price;
  const h = risk?.horizons[horizon] ?? null;
  const long = side !== "short", open = side !== "none";
  const leverage = lever1 ? 1 : LEVERS[lever];
  const round = (v: number) => Math.round(v * 10000) / 10000;
  const most = h ? round(Math.min(0.6, h.sigma * 3)) : 0.1;
  const stop = own.stop ?? (h ? round(distanceFor(h, 0.3, long)) : 0.02);
  const target = own.target ?? (h ? round(distanceFor(h, 0.2, !long)) : 0.03);
  const liq = liquidationDistance(leverage);
  const levelOf = (distance: number, against: boolean) => price * (long === against ? 1 - distance : 1 + distance);
  const chance = h ? { stop: touchChance(h, stop, long), target: touchChance(h, target, !long), liq: leverage > 1 ? touchChance(h, liq, long) : 0, calm: touchChance({ ...h, sigma: h.calm }, stop, long) } : null;
  const fine = most < 0.08 ? 2 : 1, least = Math.min(0.002, most / 40);
  const pct = (v: number) => (v > 0 && v < 0.005 ? "<1%" : `${num(v * 100, id, 0)}%`), far = (v: number) => `${num(v * 100, id, fine)}%`;
  const hours = HORIZON_HOURS[horizon];
  const within = spanOf(asset, horizon, id);

  useEffect(() => {
    onContext(open && chance ? `${asset} ${side} ${leverage}x, stop ${levelOf(stop, true).toFixed(0)}, target ${levelOf(target, false).toFixed(0)}, horizon ${hours}h` : `${asset}, no position chosen`);
  });

  /* geometry */
  const { width, height } = box, small = width < 700;
  const right = small ? 74 : 118, top = 26, bottom = 34;
  const nowX = Math.round(width * (small ? 0.34 : 0.42)), endX = width - right;
  const start = Date.parse(risk?.closedAt ?? forecast?.candleClosedAt ?? "") || 0, until = h?.until ?? start + hours * 3600_000;
  const all: Point[] = risk?.history ?? data!.history.map(([c, up, down], i, list) => [c, up, down, start - (list.length - i) * BAR]);
  const past = all.slice(-(risk?.perDay ?? 6) * (session ? { "3": 3, "7": 5, "30": 22 }[span] : Number(span)));
  const threads: Path[] = h?.paths ?? [];
  const reach = h ? h.sigma * 2.5 : Math.log(data!.high / data!.price) * 1.4;
  const lo = Math.min(price * Math.exp(-reach), ...past.map((b) => b[2]), open ? Math.max(price * Math.exp(-reach * 1.25), Math.min(levelOf(stop, true), levelOf(target, false))) : price);
  const hi = Math.max(price * Math.exp(reach), ...past.map((b) => b[1]), open ? Math.min(price * Math.exp(reach * 1.25), Math.max(levelOf(stop, true), levelOf(target, false))) : price);
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);
  const slot = nowX / (past.length + 0.5), xPast = (i: number) => slot * (i + 0.5);
  const xAhead = (share: number) => nowX + (endX - nowX) * share;

  const lines = useMemo(() => {
    if (!h || !width) return [];
    return threads.map((t) => {
      let d = `M${nowX} ${y(price).toFixed(1)}`;
      t.p.forEach((z, k) => { d += `L${xAhead((k + 1) / 24).toFixed(1)} ${y(price * Math.exp((z / 100) * h.sigma)).toFixed(1)}`; });
      return d;
    });
    // y and xAhead only depend on the values listed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threads, h?.sigma, width, height, lo, hi, price]);
  const stopZ = h ? Math.log(levelOf(stop, true) / price) / h.sigma * 100 : 0, targetZ = h ? Math.log(levelOf(target, false) / price) / h.sigma * 100 : 0;
  const fate = (t: Path) => !open ? (t.p[23] >= 0 ? "rise" : "fall") : (long ? t.lo <= stopZ : t.hi >= stopZ) ? "hit" : (long ? t.hi >= targetZ : t.lo <= targetZ) ? "win" : "calm";
  const fates = threads.map(fate), hits = fates.filter((f) => f === "hit").length, rises = fates.filter((f) => f === "rise").length;

  const move = (e: ReactPointer<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (drag.current) {
      const v = lo + (1 - (py - top) / (height - top - bottom)) * (hi - lo), away = v / price - 1;
      const against = drag.current === "stop", signedAway = long === against ? -away : away;
      setOwn((o) => ({ ...o, [drag.current!]: round(Math.max(least, Math.min(most, signedAway))) }));
      return;
    }
    setStep(px < nowX ? -Math.max(1, Math.min(past.length, Math.ceil((nowX - px) / slot))) : px <= endX ? Math.max(1, Math.min(24, Math.round(((px - nowX) / (endX - nowX)) * 24))) : null);
  };
  const grab = (which: "stop" | "target") => (e: ReactPointer<SVGGElement>) => { drag.current = which; setStep(null); e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId); e.stopPropagation(); };
  const drop = () => { drag.current = null; };

  const stamp = (t: number) => `${day(t, id)}, ${clock(t)}`;
  const seen = step !== null && step < 0 ? past[past.length + step] : null, ahead = step !== null && step > 0 ? step : null;
  const above = ahead && threads.length ? threads.filter((t) => t.p[ahead - 1] >= 0).length : 0;
  const tag = (v: number, kind: "stop" | "target", name: string, away: number) => (
    <g className={`hv-line ${kind}`}>
      <path d={`M0 ${y(v)}H${endX}`} />
      <g onPointerDown={grab(kind)} style={{ touchAction: "none" }}>
        <rect className="hit" x={endX - 60} y={y(v) - 24} width={right + 60} height={48} />
        <rect x={endX + 4} y={y(v) - 18} width={right - 18} height={36} rx={10} />
        <text x={endX + 14} y={y(v) - 3}>{name}</text><text x={endX + 14} y={y(v) + 12}>{small ? far(away) : money(v)}</text>
      </g>
    </g>
  );

  /* reading */
  const report = h?.report, near = report && chance ? [...report.buckets].sort((a, b) => Math.abs(a.said - chance.stop) - Math.abs(b.said - chance.stop))[0] : null;
  const better = h ? distanceFor(h, 0.2, long) : 0;
  const lean = !data || data.lean === "NEUTRAL" ? 0 : data.lean === "BULLISH" ? 1 : -1;
  const verdict = !chance ? null : chance.liq >= 0.08 ? { tone: "down", text: id ? "Leverage-nya terlalu tinggi" : "The leverage is too high" }
    : chance.stop >= 0.5 ? { tone: "down", text: id ? "Stop-mu terlalu dekat" : "Your stop is too close" }
    : chance.stop >= 0.32 ? { tone: "flat", text: id ? "Stop-mu agak dekat" : "Your stop is a bit close" }
    : chance.stop >= 0.12 ? { tone: "up", text: id ? "Jarak stop-mu wajar" : "Your stop has a fair distance" }
    : { tone: "up", text: id ? "Stop-mu longgar" : "Your stop has plenty of room" };
  const why: string[] = [], pace = risk?.pace ?? 1;
  const paceText = pace > 1.15 ? (id ? `${name} sedang ${num(pace, id)}x lebih liar dari normalnya setahun.` : `${name} is ${num(pace, id)}x wilder than its one-year normal.`) : pace < 0.85 ? (id ? `${name} sedang lebih tenang dari biasanya (${num(pace, id)}x normal).` : `${name} is calmer than usual (${num(pace, id)}x normal).`) : id ? `Gerakan ${name} sedang normal.` : `${name} is moving at its normal pace.`;
  if (open && h && risk && chance) {
    why.push(paceText);
    if (h.events.length) { const names = [...new Set(h.events.map((e) => e.type))].join(", "); why.push(id ? `Ada ${names} dalam ${within}. Tanpa rilis itu, peluang kena stop ${pct(chance.calm)}.` : `${names} falls within ${within}. Without it, the chance of hitting the stop is ${pct(chance.calm)}.`); }
    if (stop < better) why.push(id ? `Stop di ${money(price * (long ? 1 - better : 1 + better))} (${far(better)}) menurunkan peluangnya ke 20%.` : `A stop at ${money(price * (long ? 1 - better : 1 + better))} (${far(better)}) brings that down to 20%.`);
    if (leverage > 1 && liq <= stop) why.push(id ? `Di ${leverage}x, likuidasi datang lebih dulu dari stop-mu.` : `At ${leverage}x, liquidation comes before your stop.`);
    if (lean) why.push((lean > 0) === long ? (id ? "Prediksi arah HALVER sedikit searah dengan posisimu." : "HALVER's direction reading leans slightly your way.") : id ? "Prediksi arah HALVER sedikit berlawanan dengan posisimu." : "HALVER's direction reading leans slightly against you.");
    if (breakout?.active) { const withYou = (breakout.active.side === "up") === long; why.push(id ? `Ada tembusan ${breakout.active.side === "up" ? "ke atas" : "ke bawah"} ${money(breakout.active.level)}, peluang bertahan ${pct(breakout.active.chance)}${withYou ? "" : ", berlawanan dengan posisimu"}.` : `A break ${breakout.active.side === "up" ? "above" : "below"} ${money(breakout.active.level)} has a ${pct(breakout.active.chance)} chance of holding${withYou ? "" : ", against your position"}.`); }
  }
  // Without a direction model, the page shows how the asset stands now instead of guessing.
  const state: string[] = [];
  if (!data && risk) {
    const closes = risk.history, top30 = Math.max(price, ...closes.map((b) => b[1])), low30 = Math.min(price, ...closes.map((b) => b[2]));
    const week = closes[Math.max(0, closes.length - risk.perDay * (session ? 5 : 7) - 1)][0], since = (price / week - 1) * 100;
    state.push(paceText, id ? `${since >= 0 ? "Naik" : "Turun"} ${num(Math.abs(since), id)}% dalam seminggu terakhir.` : `${since >= 0 ? "Up" : "Down"} ${num(Math.abs(since), id)}% over the last week.`, id ? `Harga di ${num(((price - low30) / (top30 - low30)) * 100, id, 0)}% dari rentang sebulan (0% paling bawah, 100% paling atas).` : `Price sits at ${num(((price - low30) / (top30 - low30)) * 100, id, 0)}% of its one-month range (0% is the bottom, 100% the top).`);
    const soon = risk.horizons.d7.events; if (soon.length) state.push(id ? `Rilis dalam ${spanOf(asset, "d7", id)}: ${[...new Set(soon.map((e) => e.type))].join(", ")}.` : `Releases within ${spanOf(asset, "d7", id)}: ${[...new Set(soon.map((e) => e.type))].join(", ")}.`);
  }
  const rose = report?.rose ?? 0.5;
  const reasons = (data?.reasons ?? []).filter((r) => Math.abs(r.points) >= 0.05).slice(0, 4), scale = Math.max(0.5, ...reasons.map((r) => Math.abs(r.points)));

  return (
    <section className="hv-hero">
      <div className="shell hv-hero-bar">
        <div className="hv-price">
          {seen ? <><b>{money(seen[0])}</b><span>{stamp(seen[3])}</span></>
            : ahead ? <><b>{session ? (id ? `Hari bursa ke-${Math.ceil((ahead / 24) * (hours === 168 ? 5 : hours / 24))}` : `Trading day ${Math.ceil((ahead / 24) * (hours === 168 ? 5 : hours / 24))}`) : stamp(start + (ahead / 24) * hours * 3600_000)}</b><span>{id ? `${above} dari ${threads.length} hari serupa ada di atas harga sekarang` : `${above} of ${threads.length} similar days were above today's price`}</span></>
            : <><b>{money(price)}</b><span>{name} {live?.change != null && <em className={live.change >= 0 ? "up" : "down"}>{signed(live.change, id, asset === "USDIDR" ? 2 : 1)} {session ? (id ? "dari penutupan lalu" : "since the last close") : id ? "dalam 24 jam" : "in 24 hours"}</em>}</span></>}
        </div>
        {open && <div className="hv-chance" aria-live="polite"><b className="down">{chance ? pct(chance.stop) : "—"}</b><span>{id ? <>peluang kena stop<br /> dalam {within}</> : <>chance of hitting<br /> the stop within {within}</>}</span></div>}
        <Choice<Side> label={id ? "Posisimu" : "Your position"} value={side} onChange={onSide} options={[{ value: "none", label: id ? "Belum tahu" : "Not sure" }, { value: "long", label: "Long", tone: "up" }, { value: "short", label: "Short", tone: "down" }]} />
      </div>

      <div className="hv-stage" ref={frame} style={{ height }}>
        {width > 0 && <svg width={width} height={height} role="img" onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { if (!drag.current) setStep(null); }}
          aria-label={open && chance ? (id ? `Peluang kena stop dalam ${within}: ${pct(chance.stop)}` : `Chance of hitting the stop within ${within}: ${pct(chance.stop)}`) : id ? `Grafik ${name} dan ${threads.length} kemungkinan jalan harga dari hari serupa` : `${name} chart with ${threads.length} paths from similar past days`}>
          <defs><linearGradient id="hv-fade" x1="0" x2="1"><stop offset="0" stopColor="var(--bg)" /><stop offset="1" stopColor="var(--bg)" stopOpacity="0" /></linearGradient></defs>
          {ticks([lo, hi], small ? 4 : 5).filter((v) => y(v) > 14 && y(v) < height - bottom && !(open && [levelOf(stop, true), levelOf(target, false)].some((l) => Math.abs(y(l) - y(v)) < 26))).map((v) => <g key={v}><path className="grid" d={`M0 ${y(v)}H${endX}`} /><text className="axis" x={endX + 10} y={y(v) + 4}>{money(v)}</text></g>)}
          <g className="threads" key={`${asset}-${horizon}`}>{lines.map((d, i) => <path key={i} d={d} pathLength={1} className={fates[i]} style={{ animationDelay: `${(i % 33) * 14}ms` }} />)}</g>
          {past.length > 90 ? <path className="line" d={past.map((b, i) => `${i ? "L" : "M"}${xPast(i).toFixed(1)} ${y(b[0]).toFixed(1)}`).join("") + `L${nowX} ${y(price)}`} /> : past.map((b, i) => {
            const from = i ? past[i - 1][0] : b[0], rise = b[0] >= from, body = Math.max(2, slot * 0.58), a = y(Math.max(from, b[0])), z = y(Math.min(from, b[0]));
            return <g key={i} className={rise ? "up" : "down"}><path d={`M${xPast(i)} ${y(b[1])}V${y(b[2])}`} /><rect x={xPast(i) - body / 2} y={a} width={body} height={Math.max(1.5, z - a)} rx={Math.min(1.5, body / 4)} /></g>;
          })}
          <rect x="0" y="0" width={small ? 14 : 60} height={height} fill="url(#hv-fade)" pointerEvents="none" />
          {h?.events.map((e) => { const x = xAhead(e.at); return x > nowX && x < endX ? <g key={e.title} className="hv-mark"><path d={`M${x} 22V${height - bottom}`} /><text x={x} y={15} textAnchor="middle">{e.type}</text></g> : null; })}
          {open && chance && <>
            {leverage > 1 && levelOf(liq, true) > lo && levelOf(liq, true) < hi && <g className="hv-liq"><path d={`M${nowX} ${y(levelOf(liq, true))}H${endX}`} /><text x={nowX + 10} y={y(levelOf(liq, true)) - 6}>{id ? "Likuidasi" : "Liquidation"}</text></g>}
            {tag(levelOf(target, false), "target", "Target", target)}{tag(levelOf(stop, true), "stop", "Stop", stop)}
          </>}
          <path className="now" d={`M${nowX} 22V${height - bottom}`} /><circle className="pulse" cx={nowX} cy={y(price)} r="5" /><circle className="dot" cx={nowX} cy={y(price)} r="5" />
          {step !== null && <path className="cursor" d={`M${seen ? xPast(past.length + step) : xAhead(step / 24)} 22V${height - bottom}`} />}
          <text className="axis" x={small ? 12 : 24} y={height - 12}>{past[0] ? day(past[0][3], id) : ""}</text>
          <text className="axis strong" x={nowX} y={height - 12} textAnchor="middle">{id ? "sekarang" : "now"}</text>
          <text className="axis" x={endX} y={height - 12} textAnchor="end">{session ? day(until, id) : stamp(until)}</text>
        </svg>}
      </div>

      <div className="shell hv-under">
        <p>{!threads.length ? "" : open ? (id ? <>Tiap garis {within} yang nyata, disesuaikan dengan seliarnya market sekarang. <b className="down">{hits} dari {threads.length}</b> menyentuh stop-mu.</> : <>Each line is a real past stretch of {within}, scaled to how wild the market is now. <b className="down">{hits} of {threads.length}</b> touched your stop.</>)
          : id ? <>Tiap garis {within} yang nyata, disesuaikan dengan seliarnya market sekarang: <b className="up">{rises} berakhir naik</b>, <b className="down">{threads.length - rises} turun</b>.</> : <>Each line is a real past stretch of {within}, scaled to how wild the market is now: <b className="up">{rises} ended higher</b>, <b className="down">{threads.length - rises} lower</b>.</>}</p>
        <div><Choice<HorizonKey> label={id ? "Berapa lama ditahan" : "How long you hold"} value={horizon} onChange={setHorizon} options={(["h24", "h72", "d7"] as HorizonKey[]).map((value) => ({ value, label: spanOf(asset, value, id, true) }))} />
          <Choice<"3" | "7" | "30"> label={id ? "Riwayat harga" : "Price history"} value={span} onChange={setSpan} options={[{ value: "3", label: "3D" }, { value: "7", label: "7D" }, { value: "30", label: "30D" }]} /></div>
      </div>

      <div className="shell hv-deck">
        {open ? <>
          <div className="hv-control">
            {([["stop", id ? "Stop loss" : "Stop loss", stop, levelOf(stop, true)], ["target", "Target", target, levelOf(target, false)]] as const).map(([key, name, value, level]) => (
              <label key={key} className={key}><span><b>{name}</b><em>{money(level)}, {far(value)}</em></span>
                <input type="range" min={least} max={most} step={round(most / 300)} value={value} onChange={(e) => setOwn((o) => ({ ...o, [key]: Number(e.target.value) }))} aria-valuetext={`${far(value)}, ${money(level)}`} style={{ "--at": `${((value - least) / (most - least)) * 100}%` } as CSSProperties} /></label>
            ))}
            {!lever1 && <label className="lever"><span><b>Leverage</b><em>{leverage}x</em></span>
              <input type="range" min={0} max={LEVERS.length - 1} step={1} value={lever} onChange={(e) => setLever(Number(e.target.value))} aria-valuetext={`${leverage}x`} style={{ "--at": `${(lever / (LEVERS.length - 1)) * 100}%` } as CSSProperties} /></label>}
          </div>
          <div className="hv-odds3">
            <div className="hold"><h3>{id ? "Peluang kena stop kalau ditahan" : "Chance of hitting the stop if held"}</h3>
              {risk && (["h24", "h72", "d7"] as HorizonKey[]).map((key) => { const v = touchChance(risk.horizons[key], stop, long); return <button key={key} type="button" aria-pressed={key === horizon} onClick={() => { const keep = { stop, target }; setHorizon(key); held.current = keep; }}><span>{spanOf(asset, key, id, session)}</span><i><i style={{ width: `${v * 100}%` }} /></i><b>{pct(v)}</b></button>; })}</div>
            <div><b className="up">{chance ? pct(chance.target) : "—"}</b><span>{id ? "peluang menyentuh target" : "chance of touching the target"}</span></div>
            {!lever1 && <div><b className={chance && chance.liq >= 0.03 ? "down" : ""}>{!chance || leverage === 1 ? "—" : pct(chance.liq)}</b><span><Term k="liquidation">{id ? "peluang likuidasi" : "chance of liquidation"}</Term></span></div>}
          </div>
          <div className="hv-read">
            {verdict && <h2 className={verdict.tone}>{verdict.text}</h2>}
            <ul>{why.slice(0, 4).map((line) => <li key={line}>{line}</li>)}</ul>
            {near && report && <p className="hv-proof">{id ? <>Diuji {num(report.days, id, 0)} hari: saat HALVER bilang sekitar {pct(near.said)}, kejadiannya <b>{pct(near.was)}</b>.</> : <>Tested over {num(report.days, id, 0)} days: when HALVER said about {pct(near.said)}, it happened <b>{pct(near.was)}</b> of the time.</>}</p>}
          </div>
        </> : data ? <>
          <div className="hv-lean">
            <p>{id ? `${asset}, 24 jam ke depan` : `${asset}, next 24 hours`}</p>
            <h2 className={leanTone(data.lean)}>{data.lean === "NEUTRAL" ? <Term k="neutral">{leanText(data.lean, id)}</Term> : leanText(data.lean, id)}</h2>
            <div className="hv-odds"><div className="hv-odds-bar" role="img" aria-label={`${pct(data.up)} bullish, ${pct(1 - data.up)} bearish`}><i style={{ width: `${data.up * 100}%` }} /></div>
              <div><span className="up">{Math.round(data.up * 100)}% bullish</span><span className="down">{100 - Math.round(data.up * 100)}% bearish</span></div></div>
          </div>
          <div className="hv-why">
            <div className="hv-why-head"><h3>{id ? "Alasannya" : "Why"}</h3><span><em className="down">{id ? "turun" : "down"}</em><em className="up">{id ? "naik" : "up"}</em></span></div>
            {reasons.length ? <ul>{reasons.map((r) => <li key={r.key}><span>{reasonText(r, asset, id)}</span><span className="hv-push"><i className={r.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(r.points) / scale) * 50}%` }} /><b className="hv-sr">{r.points >= 0 ? "+" : "−"}{num(Math.abs(r.points), id)}</b></span></li>)}</ul> : <p>{id ? "Belum ada faktor yang cukup kuat mendorong ke satu arah." : "No factor pushes clearly to one side."}</p>}
          </div>
          <div className="hv-read">
            <p className="hv-lead2">{id ? <><Term k="range">8 dari 10 kali</Term>, harga berakhir di antara</> : <><Term k="range">8 times out of 10</Term>, price ends between</>}</p>
            <h2 className="gold">{money(data.low)} – {money(data.high)}</h2>
            <p className="hv-proof">{id ? <>Rentang ini tepat <b>{num(data.test.range.covered * 100, id)}%</b> di {num(data.test.independent, id, 0)} hari uji. Arahnya sendiri {num(data.test.hitRate * 100, id)}%, jadi pilih Long atau Short di atas untuk mengecek risikonya.</> : <>This range was right <b>{num(data.test.range.covered * 100, id)}%</b> of {num(data.test.independent, id, 0)} tested days. Direction alone: {num(data.test.hitRate * 100, id)}%, so pick Long or Short above to check the risk.</>}</p>
            <button type="button" className="hv-btn" onClick={onShare}>{id ? "Bagikan prediksi" : "Share forecast"}</button>
          </div>
        </> : h && report && <>
          <div className="hv-lean">
            <p>{name}, {within}</p>
            <h2 className={rose >= 0.53 ? "up" : rose <= 0.47 ? "down" : "flat"}>{rose >= 0.53 ? (id ? "Lebih sering naik" : "More often up") : rose <= 0.47 ? (id ? "Lebih sering turun" : "More often down") : id ? "Hampir imbang" : "Almost even"}</h2>
            <div className="hv-odds"><div className="hv-odds-bar" role="img" aria-label={id ? `${pct(rose)} naik` : `${pct(rose)} up`}><i style={{ width: `${rose * 100}%` }} /></div>
              <div><span className="up">{Math.round(rose * 100)}% {id ? "naik" : "up"}</span><span className="down">{100 - Math.round(rose * 100)}% {id ? "turun" : "down"}</span></div></div>
            <p className="hv-proof">{id ? <>Ini kebiasaan {name} sejak {day(report.since, id, true)}, bukan tebakan untuk hari ini. Prediksi arah HALVER baru ada untuk koin.</> : <>This is how {name} has behaved since {day(report.since, id, true)}, not a call for today. HALVER's direction forecast covers coins only.</>}</p>
          </div>
          <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Kondisinya sekarang" : "Where it stands"}</h3></div><ul className="hv-state">{state.map((line) => <li key={line}>{line}</li>)}</ul></div>
          <div className="hv-read">
            <p className="hv-lead2">{id ? <><Term k="range">8 dari 10 kali</Term>, dalam {within} harga berakhir di antara</> : <><Term k="range">8 times out of 10</Term>, price ends the next {within} between</>}</p>
            <h2 className="gold">{money(price * Math.exp(-h.range))} – {money(price * Math.exp(h.range))}</h2>
            <p className="hv-proof">{id ? <>Rentang ini tepat <b>{num(report.covered * 100, id)}%</b> di {num(report.days, id, 0)} hari uji. Pilih Long atau Short di atas untuk mengecek risikonya.</> : <>This range was right <b>{num(report.covered * 100, id)}%</b> of the time over {num(report.days, id, 0)} tested days. Pick Long or Short above to check the risk.</>}</p>
          </div>
        </>}
      </div>
      <p className="shell hv-stamp">{session ? (id ? `Volatilitas dari penutupan ${day(start, id)}. Harga dari Yahoo Finance, bisa telat sekitar 15 menit.${asset === "GOLD" ? " Yang dipakai kontrak emas COMEX, jadi bisa beda sedikit dari XAUUSD." : ""}` : `Volatility from the ${day(start, id)} close. Prices from Yahoo Finance, up to about 15 minutes late.${asset === "GOLD" ? " This is the COMEX gold contract, so it can differ slightly from XAUUSD." : ""}`)
        : <>{id ? `Dihitung dari candle yang tutup ${clock(start)}, diperbarui ${clock(start + BAR)}.` : `Calculated from the candle that closed ${clock(start)}, updates ${clock(start + BAR)}.`}{lever1 && <> {id ? <>Riwayat <Term k="total3">{asset}</Term> disusun dari 14 altcoin terbesar{asset === "TOTAL2" ? " dan ETH" : ""}, nilainya dari CoinGecko.</> : <>The <Term k="total3">{asset}</Term> history is rebuilt from the 14 largest altcoins{asset === "TOTAL2" ? " and ETH" : ""}, its value comes from CoinGecko.</>}</>}</>}</p>
    </section>
  );
}
