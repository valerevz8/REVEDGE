"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointer } from "react";
import type { AssetForecast, Forecast } from "../../../lib/forecast/forecast";
import type { AssetBreakout } from "../../../lib/risk/breakout";
import { HORIZON_HOURS, distanceFor, liquidationDistance, touchChance, type HorizonKey } from "../../../lib/risk/math";
import type { AssetRisk, Path, Point } from "../../../lib/risk/risk";
import { ASSETS, price as priceText, type Asset } from "../../../lib/assets";
import { clock, day, leanText, leanTone, nameOf, num, reasonText, signed, spanOf } from "../../lib/copy";
import { ticks } from "../../lib/cone";
import { Choice, Waiting } from "./ui";

export type Side = "none" | "long" | "short";
const BAR = 4 * 3600_000;
const LEVERS = [1, 2, 3, 5, 10, 20, 50, 100];

type Props = {
  asset: Asset; forecast: Forecast | null; /** Only coins have a direction forecast. */ data: AssetForecast | null; risk: AssetRisk | null; breakout: AssetBreakout | null;
  live?: { price: number; change: number | null }; side: Side; onSide: (side: Side) => void; onShare: () => void; onContext: (text: string) => void; /** The next big release, already in words. */ next: string; /** The direction forecast is still on its way. */ waiting: boolean; id: boolean;
};

/**
 * The opening: past price on the left, and on the right what really followed on days as nervous as today.
 * Every thread is one past day. Set a stop and the days that would have hit it turn red.
 */
export default function Hero({ asset, forecast, data, risk, breakout, live, side, onSide, onShare, onContext, next, waiting, id }: Props) {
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
    const observer = new ResizeObserver(([entry]) => { const width = Math.round(entry.contentRect.width); setBox({ width, height: width < 700 ? 330 : 452 }); });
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
  const right = small ? 74 : 104, top = 26, bottom = 34;
  const nowX = Math.round(width * (small ? 0.34 : 0.4)), endX = width - right;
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
  type Fact = [name: string, value: string, tone?: string];
  const pace = risk?.pace ?? 1, times = (v: number, digits = 2) => `${num(v, id, digits)}x`;
  const why: Fact[] = [];
  if (open && h && risk && chance) {
    why.push([id ? "Volatilitas" : "Volatility", `${times(pace)} ${id ? "normal setahun" : "of its year"}`, pace > 1.15 ? "down" : pace < 0.85 ? "up" : ""]);
    if (h.events.length) why.push([`${[...new Set(h.events.map((e) => e.type))].join(", ")} ${id ? "dalam" : "within"} ${within}`, id ? `tanpa rilis ${pct(chance.calm)}` : `${pct(chance.calm)} without it`, "down"]);
    if (stop < better) why.push([id ? "Stop untuk peluang 20%" : "Stop for a 20% chance", `${money(price * (long ? 1 - better : 1 + better))} (${far(better)})`]);
    if (leverage > 1 && liq <= stop) why.push([id ? "Likuidasi" : "Liquidation", id ? "lebih dulu dari stop" : "comes before the stop", "down"]);
    if (lean) why.push([id ? "Prediksi arah" : "Direction", (lean > 0) === long ? (id ? "searah posisimu" : "with you") : id ? "melawan posisimu" : "against you", (lean > 0) === long ? "up" : "down"]);
    if (breakout?.active) { const withYou = (breakout.active.side === "up") === long; why.push([`${id ? "Tembus" : "Broke"} ${money(breakout.active.level)}`, `${pct(breakout.active.chance)} ${id ? "bertahan" : "to hold"}`, withYou ? "up" : "down"]); }
  }
  const month = risk?.history ?? [], top30 = Math.max(price, ...month.map((b) => b[1])), low30 = Math.min(price, ...month.map((b) => b[2]));
  const weekAgo = risk && month.length ? month[Math.max(0, month.length - risk.perDay * (session ? 5 : 7) - 1)][0] : null, week = weekAgo ? (price / weekAgo - 1) * 100 : null;
  const stats: Fact[] = [[id ? "Volatilitas" : "Volatility", risk ? times(pace) : "—", pace > 1.15 ? "down" : pace < 0.85 ? "up" : ""]];
  if (breakout) stats.push([id ? "Volume 24 jam" : "24h volume", times(breakout.now.volume), breakout.now.volume > 1.2 ? "up" : breakout.now.volume < 0.85 ? "flat" : ""], [id ? "Pembeli agresif" : "Taker buys", `${num(breakout.now.takers, id)}%`, breakout.now.takers > 50.5 ? "up" : breakout.now.takers < 49.5 ? "down" : ""]);
  stats.push([id ? "7 hari" : "7 days", week === null ? "—" : signed(week, id, asset === "USDIDR" ? 2 : 1), week === null ? "" : week >= 0 ? "up" : "down"], [id ? "Rentang 30 hari" : "30-day range", risk ? `${num(((price - low30) / (top30 - low30)) * 100, id, 0)}%` : "—"]);
  if (next) stats.push([id ? "Rilis berikutnya" : "Next release", next]);
  const rose = report?.rose ?? 0.5;
  const reasons = (data?.reasons ?? []).filter((r) => Math.abs(r.points) >= 0.05).slice(0, 4), scale = Math.max(0.5, ...reasons.map((r) => Math.abs(r.points)));

  const list = (rows: Fact[], className: string) => <dl className={className}>{rows.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>;

  return (
    <section className="shell hv-desk" aria-label={name}>
      <div className="hv-chart">
        <div className="hv-chart-bar">
          <div className="hv-price">
            {seen ? <><b>{money(seen[0])}</b><span>{stamp(seen[3])}</span></>
              : ahead ? <><b>{session ? `${id ? "Hari bursa" : "Trading day"} ${Math.ceil((ahead / 24) * (hours === 168 ? 5 : hours / 24))}` : stamp(start + (ahead / 24) * hours * 3600_000)}</b><span>{id ? `${above} dari ${threads.length} di atas harga sekarang` : `${above} of ${threads.length} above today's price`}</span></>
              : <><b>{money(price)}</b><span>{name} {live?.change != null && <em className={live.change >= 0 ? "up" : "down"}>{signed(live.change, id, asset === "USDIDR" ? 2 : 1)} {session ? (id ? "dari penutupan" : "since close") : id ? "24 jam" : "24h"}</em>}</span></>}
          </div>
          {open && <div className="hv-chance top"><b className="down">{chance ? pct(chance.stop) : "—"}</b><span>{id ? `kena stop, ${within}` : `stop hit, ${within}`}</span></div>}
          <div className="hv-picks"><Choice<HorizonKey> label={id ? "Berapa lama ditahan" : "How long you hold"} value={horizon} onChange={setHorizon} options={(["h24", "h72", "d7"] as HorizonKey[]).map((value) => ({ value, label: spanOf(asset, value, id, true) }))} />
            <Choice<"3" | "7" | "30"> label={id ? "Riwayat harga" : "Price history"} value={span} onChange={setSpan} options={[{ value: "3", label: "3D" }, { value: "7", label: "7D" }, { value: "30", label: "30D" }]} /></div>
        </div>
        <div className="hv-stage" ref={frame} style={{ height }}>
        {width > 0 && <svg width={width} height={height} role="img" onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { if (!drag.current) setStep(null); }}
          aria-label={open && chance ? (id ? `Peluang kena stop dalam ${within}: ${pct(chance.stop)}` : `Chance of hitting the stop within ${within}: ${pct(chance.stop)}`) : id ? `Grafik ${name} dan ${threads.length} kemungkinan jalan harga dari hari serupa` : `${name} chart with ${threads.length} paths from similar past days`}>
          <defs><linearGradient id="hv-fade" x1="0" x2="1"><stop offset="0" stopColor="var(--desk)" /><stop offset="1" stopColor="var(--desk)" stopOpacity="0" /></linearGradient></defs>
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
        <p className="hv-legend">{threads.length > 0 && (open
          ? <><span><i className="down" />{hits} {id ? "kena stop" : "hit the stop"}</span><span><i className="up" />{fates.filter((f) => f === "win").length} {id ? "kena target" : "hit the target"}</span><span><i className="gold" />{fates.filter((f) => f === "calm").length} {id ? "tidak keduanya" : "neither"}</span></>
          : <><span><i className="up" />{rises} {id ? "naik" : "up"}</span><span><i className="down" />{threads.length - rises} {id ? "turun" : "down"}</span></>)}
          <span className="end">{threads.length > 0 && `${threads.length} ${id ? "jalur historis" : "past paths"}, `}{session ? `${id ? "penutupan" : "close"} ${day(start, id)}, Yahoo` : `candle ${clock(start)}, ${lever1 ? "CoinGecko" : "Binance"}`}</span></p>
        {list(stats, "hv-stats")}
      </div>

      <aside className="hv-side">
        <Choice<Side> label={id ? "Posisimu" : "Your position"} value={side} onChange={onSide} options={[{ value: "none", label: id ? "Arah" : "Direction" }, { value: "long", label: "Long", tone: "up" }, { value: "short", label: "Short", tone: "down" }]} />
        {open ? <>
          <div className="hv-chance" aria-live="polite"><b className="down">{chance ? pct(chance.stop) : "—"}</b><span>{id ? <>peluang kena stop<br />{within}</> : <>chance of hitting the stop<br />{within}</>}</span></div>
          {verdict && <p className={`hv-verdict ${verdict.tone}`}>{verdict.text}</p>}
          <div className="hold">{risk && (["h24", "h72", "d7"] as HorizonKey[]).map((key) => { const v = touchChance(risk.horizons[key], stop, long); return <button key={key} type="button" aria-pressed={key === horizon} onClick={() => { const keep = { stop, target }; setHorizon(key); held.current = keep; }}><span>{spanOf(asset, key, id, session)}</span><i><i style={{ width: `${v * 100}%` }} /></i><b>{pct(v)}</b></button>; })}</div>
          <div className="hv-control">
            {([["stop", "Stop loss", stop, levelOf(stop, true)], ["target", "Target", target, levelOf(target, false)]] as const).map(([key, label, value, level]) => (
              <label key={key} className={key}><span><b>{label}</b><em>{money(level)}, {far(value)}</em></span>
                <input type="range" min={least} max={most} step={round(most / 300)} value={value} onChange={(e) => setOwn((o) => ({ ...o, [key]: Number(e.target.value) }))} aria-valuetext={`${far(value)}, ${money(level)}`} style={{ "--at": `${((value - least) / (most - least)) * 100}%` } as CSSProperties} /></label>
            ))}
            {!lever1 && <label className="lever"><span><b>Leverage</b><em>{leverage}x</em></span>
              <input type="range" min={0} max={LEVERS.length - 1} step={1} value={lever} onChange={(e) => setLever(Number(e.target.value))} aria-valuetext={`${leverage}x`} style={{ "--at": `${(lever / (LEVERS.length - 1)) * 100}%` } as CSSProperties} /></label>}
          </div>
          {list([[id ? "Peluang kena target" : "Chance of target", chance ? pct(chance.target) : "—", "up"], ...(lever1 ? [] : [[id ? "Peluang likuidasi" : "Chance of liquidation", !chance || leverage === 1 ? "—" : pct(chance.liq), chance && chance.liq >= 0.03 ? "down" : ""] as Fact]), ...why, ...(near ? [[id ? `Uji: dibilang ${pct(near.said)}` : `Tested: said ${pct(near.said)}`, id ? `terjadi ${pct(near.was)}` : `happened ${pct(near.was)}`] as Fact] : [])], "hv-rows")}
        </> : data ? <>
          <div className="hv-lean"><p>{asset}, {id ? "24 jam ke depan" : "next 24 hours"}</p>
            <h2 className={leanTone(data.lean)}>{leanText(data.lean, id)}</h2>
            <div className="hv-odds"><div className="hv-odds-bar" role="img" aria-label={`${pct(data.up)} bullish, ${pct(1 - data.up)} bearish`}><i style={{ width: `${data.up * 100}%` }} /></div>
              <div><span className="up">{Math.round(data.up * 100)}% bullish</span><span className="down">{100 - Math.round(data.up * 100)}% bearish</span></div></div></div>
          <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Alasan" : "Reasons"}</h3><span><em className="down">{id ? "turun" : "down"}</em><em className="up">{id ? "naik" : "up"}</em></span></div>
            <ul>{reasons.map((r) => <li key={r.key}><span>{reasonText(r, asset, id)}</span><span className="hv-push"><i className={r.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(r.points) / scale) * 50}%` }} /><b className="hv-sr">{r.points >= 0 ? "+" : "−"}{num(Math.abs(r.points), id)}</b></span></li>)}</ul></div>
          {list([[id ? "Rentang 24 jam" : "24h range", `${money(data.low)} – ${money(data.high)}`, "gold"], [id ? "Uji: rentang tepat" : "Tested: range right", `${num(data.test.range.covered * 100, id)}%`], [id ? "Uji: arah tepat" : "Tested: direction right", `${num(data.test.hitRate * 100, id)}%`], [id ? "Hari diuji" : "Days tested", num(data.test.independent, id, 0)]], "hv-rows")}
          <button type="button" className="hv-btn" onClick={onShare}>{id ? "Bagikan" : "Share"}</button>
        </> : waiting ? <Waiting failed={false} id={id} lines={8} /> : h && report && <>
          <div className="hv-lean"><p>{name}, {within}, {id ? "sejak" : "since"} {new Date(report.since).getFullYear()}</p>
            <h2 className={rose >= 0.53 ? "up" : rose <= 0.47 ? "down" : "flat"}>{rose >= 0.53 ? (id ? "Lebih sering naik" : "More often up") : rose <= 0.47 ? (id ? "Lebih sering turun" : "More often down") : id ? "Hampir imbang" : "Almost even"}</h2>
            <div className="hv-odds"><div className="hv-odds-bar" role="img" aria-label={id ? `${pct(rose)} naik` : `${pct(rose)} up`}><i style={{ width: `${rose * 100}%` }} /></div>
              <div><span className="up">{Math.round(rose * 100)}% {id ? "naik" : "up"}</span><span className="down">{100 - Math.round(rose * 100)}% {id ? "turun" : "down"}</span></div></div></div>
          {list([[id ? "Rentang" : "Range", `${money(price * Math.exp(-h.range))} – ${money(price * Math.exp(h.range))}`, "gold"], [id ? "Uji: rentang tepat" : "Tested: range right", `${num(report.covered * 100, id)}%`], [id ? "Hari diuji" : "Days tested", num(report.days, id, 0)], ...(ASSETS[asset].kind === "coin" ? [] : [[id ? "Prediksi arah" : "Direction forecast", id ? "khusus koin" : "coins only"] as Fact])], "hv-rows")}
        </>}
      </aside>
    </section>
  );
}
