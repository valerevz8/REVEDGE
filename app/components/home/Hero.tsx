"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointer } from "react";
import type { AssetForecast, Forecast } from "../../../lib/forecast/forecast";
import type { AssetBreakout } from "../../../lib/risk/breakout";
import { HORIZON_HOURS, chanceBelow, cutsFor, distanceFor, liquidationDistance, touchChance, usualMoves, zonesFor, type HorizonKey } from "../../../lib/risk/math";
import { leans } from "../../../lib/predict/side";
import type { AssetRisk, Point } from "../../../lib/risk/risk";
import { ASSETS, isPair, pipsIn, price as priceText, type Asset } from "../../../lib/assets";
import { clock, day, nameOf, num, reasonText, signed, spanOf } from "../../lib/copy";
import { pastOf, smooth, ticks, upOf, type Span } from "../../lib/chart";
import { Capsules } from "./Capsules";
import type { Draft } from "./Positions";
import { Choice, Waiting } from "./ui";
import ChartSettings from "./ChartColors";

export type Side = "none" | "long" | "short";
const BAR = 4 * 3600_000;
const LEVERS = [1, 2, 3, 5, 10, 20, 50, 100];

type Props = {
  asset: Asset; forecast: Forecast | null; /** Only coins have a direction forecast. */ data: AssetForecast | null; risk: AssetRisk | null; breakout: AssetBreakout | null;
  live?: { price: number; change: number | null }; /** Set from outside, when the three questions end. */ wish: { horizon: HorizonKey } | null; /** Sends the levels to the position calculator. */ onSize: (draft: Draft) => void; side: Side; onSide: (side: Side) => void; onShare: (shown: { horizon: HorizonKey; span: Span }) => void; onContext: (text: string) => void; /** The next big release, already in words. */ next: string; /** The direction forecast is still on its way. */ waiting: boolean; id: boolean;
};

/**
 * Past price on the left. On the right, how likely price is to end in each zone by the end of the horizon,
 * or, with a position, how likely it is to touch the stop and the target. Both can be dragged.
 */
export default function Hero({ asset, forecast, data, risk, breakout, live, wish, onSize, side, onSide, onShare, onContext, next, waiting, id }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 440 });
  const [span, setSpan] = useState<Span>("3");
  const [horizon, setHorizon] = useState<HorizonKey>("h24");
  const [lever, setLever] = useState(3); // index into LEVERS
  const [own, setOwn] = useState<{ stop?: number; target?: number }>({});
  const [step, setStep] = useState<number | null>(null);
  const [probe, setProbe] = useState<number | null>(null); // a log move from the price now
  const drag = useRef<"stop" | "target" | null>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => { const { width, height } = entry.contentRect; /* No size yet while the page is still being styled. */ if (width > 120) setBox({ width: Math.round(width), height: Math.round(height) }); });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Picking a holding time from the table keeps the levels, so the three chances stay comparable.
  const held = useRef<{ stop: number; target: number } | null>(null);
  useEffect(() => { setOwn(held.current ?? {}); held.current = null; }, [asset, horizon, side]);

  const session = ASSETS[asset].kind === "session", basket = ASSETS[asset].kind === "basket", pair = isPair(asset) ? asset : null;
  // Brokers close currency positions on the whole account, so one position has no liquidation price of its own.
  const lever1 = basket || pair !== null, dp = pair || asset === "USDIDR" || asset === "DXY" ? 2 : 1;
  const name = nameOf(asset, id), money = (v: number) => priceText(v, asset, id);
  const keys = (["h4", "h24", "h72", "d7"] as HorizonKey[]).filter((key) => key !== "h4" || (risk ? risk.horizons.h4 : !session)), fineBars = !session || Boolean(risk?.hours);
  const price = live?.price ?? data?.price ?? risk!.price;
  const h = risk?.horizons[horizon] ?? null, turn = horizon === "h4" ? h?.turn : undefined;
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
  /** A stop or target distance the way its traders count it. */
  const gap = (share: number) => (pair ? `${num(pipsIn(pair, price * share), id, 0)} ${id ? "pip" : "pips"}` : far(share));
  const hours = HORIZON_HOURS[horizon];
  const within = spanOf(asset, horizon, id);

  useEffect(() => {
    onContext(open && chance ? `${asset} ${side} ${leverage}x, stop ${priceText(levelOf(stop, true), asset, false)}, target ${priceText(levelOf(target, false), asset, false)}, horizon ${hours}h` : `${asset}, no position chosen`);
  });

  /* geometry */
  const { width, height } = box, small = width < 700;
  const right = small ? 62 : 134, top = 26, bottom = 34;
  const nowX = Math.round(width * (small ? 0.34 : 0.4)), endX = width - right;
  const start = Date.parse(risk?.closedAt ?? forecast?.candleClosedAt ?? "") || 0, until = h?.until ?? start + hours * 3600_000;
  const past = pastOf(risk ?? { asset, perDay: 6, history: data!.history.map(([c, up, down], i, list): Point => [c, up, down, start - (list.length - i) * BAR]) }, span);
  const up = upOf(data, risk, horizon);
  const zones = h ? zonesFor(h, up) : [], usual = h ? usualMoves(h) : null, cuts = h ? cutsFor(h.sigma) : [];
  const reach = h ? h.sigma * 1.75 : Math.log(data!.high / data!.price) * 1.4;
  const lo = Math.min(price * Math.exp(-reach), ...past.map((b) => b[2]), open ? Math.max(price * Math.exp(-reach * 1.25), Math.min(levelOf(stop, true), levelOf(target, false))) : price);
  const hi = Math.max(price * Math.exp(reach), ...past.map((b) => b[1]), open ? Math.min(price * Math.exp(reach * 1.25), Math.max(levelOf(stop, true), levelOf(target, false))) : price);
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);
  const slot = nowX / (past.length + 0.5), xPast = (i: number) => slot * (i + 0.5);
  const xAhead = (share: number) => nowX + (endX - nowX) * share;

  const step1 = (v: number) => `${v > 0 ? "+" : "−"}${num(Math.abs(v) * 100, id, Math.abs(v) * 100 % 1 ? (Math.abs(v) < 0.01 ? 2 : 1) : 0).replace(/([.,]\d)0$/, "$1")}%`;
  const zoneText = (z: (typeof zones)[number]) => z.to === null ? `${id ? "lebih dari" : "more than"} ${step1(z.from!)}` : z.from === null ? `${id ? "lebih dari" : "more than"} ${step1(z.to)}` : z.up ? `${z.from ? step1(z.from) : "0%"} ${id ? "sampai" : "to"} ${step1(z.to)}` : `${z.to ? step1(z.to) : "0%"} ${id ? "sampai" : "to"} ${step1(z.from)}`;
  const curve = smooth([...past.map((b, i): [number, number] => [xPast(i), y(b[0])]), [nowX, y(price)]]);
  const flat = y(price), tones: Array<[number, "up" | "mid" | "down"]> = open
    ? (() => { const s1 = y(levelOf(stop, true)), t1 = y(levelOf(target, false)), [a, b] = long ? [t1, s1] : [s1, t1], [first, last] = long ? ["up", "down"] as const : ["down", "up"] as const; return [[0, first], [a - 1, first], [a + 1, "mid"], [b - 1, "mid"], [b + 1, last], [height, last]]; })()
    : [[0, "up"], [flat - 0.5, "up"], [flat + 0.5, "down"], [height, "down"]];

  const move = (e: ReactPointer<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (drag.current) {
      const v = lo + (1 - (py - top) / (height - top - bottom)) * (hi - lo), away = v / price - 1;
      const against = drag.current === "stop", signedAway = long === against ? -away : away;
      setOwn((o) => ({ ...o, [drag.current!]: round(Math.max(least, Math.min(most, signedAway))) }));
      return;
    }
    setStep(px < nowX ? -Math.max(1, Math.min(past.length, Math.ceil((nowX - px) / slot))) : null);
    setProbe(px < nowX || !h || py < top || py > height - bottom ? null : Math.log((lo + (1 - (py - top) / (height - top - bottom)) * (hi - lo)) / price));
  };
  const grab = (which: "stop" | "target") => (e: ReactPointer<SVGGElement>) => { drag.current = which; setStep(null); e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId); e.stopPropagation(); };
  const drop = () => { drag.current = null; };

  const stamp = (t: number) => `${day(t, id)}, ${clock(t)}`;
  const seen = step !== null ? past[past.length + step] : null, level = probe === null ? null : price * Math.exp(probe);
  const spot = level === null || !h ? null : { above: probe! >= 0, ends: probe! >= 0 ? 1 - chanceBelow(h, up, probe!) : chanceBelow(h, up, probe!), touch: touchChance(h, Math.abs(level / price - 1), probe! < 0), level };
  const pick = (next: HorizonKey) => { setHorizon(next); setProbe(null); if (next === "h4" && fineBars) setSpan("1"); else if (span === "1") setSpan("3"); };
  useEffect(() => { if (wish) pick(wish.horizon); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [wish]);
  const tag = (v: number, kind: "stop" | "target", name: string, away: number) => (
    <g className={`hv-line ${kind}`}>
      <path d={`M0 ${y(v)}H${endX}`} />
      <g onPointerDown={grab(kind)} style={{ touchAction: "none" }}>
        <rect className="hit" x={endX - 60} y={y(v) - 24} width={right + 60} height={48} />
        <rect x={endX + 4} y={y(v) - 18} width={right - (small ? 8 : 18)} height={36} rx={10} />
        <text x={endX + (small ? 11 : 14)} y={y(v) - 3}>{name}</text><text x={endX + (small ? 11 : 14)} y={y(v) + 12}>{small ? gap(away) : money(v)}</text>
      </g>
    </g>
  );

  /* reading */
  const report = h?.report, near = report && chance ? [...report.buckets].sort((a, b) => Math.abs(a.said - chance.stop) - Math.abs(b.said - chance.stop))[0] : null;
  const better = h ? distanceFor(h, 0.2, long) : 0;
  const lean = !data || data.lean === "NEUTRAL" ? 0 : data.lean === "BULLISH" ? 1 : -1;
  const verdict = !chance ? null : chance.liq >= 0.08 ? { tone: "down", text: id ? "Leverage-nya terlalu tinggi" : "The leverage is too high" }
    : chance.stop >= 0.5 ? { tone: "down", text: id ? "Stop loss terlalu ketat" : "Your stop loss is too tight" }
    : chance.stop >= 0.32 ? { tone: "flat", text: id ? "Stop loss agak ketat" : "Your stop loss is a bit tight" }
    : chance.stop >= 0.12 ? { tone: "up", text: id ? "Jarak stop loss ideal" : "Your stop loss distance is fair" }
    : { tone: "up", text: id ? "Stop loss cukup lebar" : "Your stop loss has plenty of room" };
  type Fact = [name: string, value: string, tone?: string];
  const pace = risk?.pace ?? 1, times = (v: number, digits = 2) => `${num(v, id, digits)}x`;
  const why: Fact[] = [];
  if (open && h && risk && chance) {
    why.push([id ? "Volatilitas" : "Volatility", `${times(pace)} ${id ? "normal setahun" : "of its year"}`, pace > 1.15 ? "down" : pace < 0.85 ? "up" : ""]);
    if (h.events.length) why.push([`${[...new Set(h.events.map((e) => e.type))].join(", ")} ${id ? "dalam" : "within"} ${within}`, id ? `tanpa rilis ${pct(chance.calm)}` : `${pct(chance.calm)} without it`, "down"]);
    if (stop < better) why.push([id ? "Stop loss untuk risiko kena 20%" : "Stop loss for a 20% hit risk", `${money(price * (long ? 1 - better : 1 + better))} (${gap(better)})`]);
    if (leverage > 1 && liq <= stop) why.push([id ? "Likuidasi" : "Liquidation", id ? "lebih dulu dari stop" : "comes before the stop", "down"]);
    if (lean) why.push([id ? "Prediksi arah" : "Direction", (lean > 0) === long ? (id ? "searah posisimu" : "with you") : id ? "melawan posisimu" : "against you", (lean > 0) === long ? "up" : "down"]);
    if (breakout?.active) { const withYou = (breakout.active.side === "up") === long; why.push([`${id ? "Breakout" : "Breakout"} ${money(breakout.active.level)}`, `${pct(breakout.active.chance)} ${id ? "bertahan" : "to hold"}`, withYou ? "up" : "down"]); }
  }
  const month = risk?.history ?? [], top30 = Math.max(price, ...month.map((b) => b[1])), low30 = Math.min(price, ...month.map((b) => b[2]));
  const weekAgo = risk && month.length ? month[Math.max(0, month.length - risk.perDay * (session ? 5 : 7) - 1)][0] : null, week = weekAgo ? (price / weekAgo - 1) * 100 : null;
  const stats: Fact[] = [[id ? "Volatilitas" : "Volatility", risk ? times(pace) : "—", pace > 1.15 ? "down" : pace < 0.85 ? "up" : ""]];
  if (breakout) stats.push([id ? "Volume 24 jam" : "24h volume", times(breakout.now.volume), breakout.now.volume > 1.2 ? "up" : breakout.now.volume < 0.85 ? "flat" : ""], [id ? "Taker buy" : "Taker buys", `${num(breakout.now.takers, id)}%`, breakout.now.takers > 50.5 ? "up" : breakout.now.takers < 49.5 ? "down" : ""]);
  stats.push([id ? "7 hari" : "7 days", week === null ? "—" : signed(week, id, dp), week === null ? "" : week >= 0 ? "up" : "down"], [id ? "Range 30 hari" : "30-day range", risk ? `${num(((price - low30) / (top30 - low30)) * 100, id, 0)}%` : "—"]);
  if (next) stats.push([id ? "Rilis berikutnya" : "Next release", next]);
  const reading = data && horizon === "h24" ? null : h?.lean, reasons = [...(data && horizon === "h24" ? data.reasons : reading?.why ?? [])].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).filter((r) => Math.abs(r.points) >= 0.05).slice(0, 3), scale = Math.max(0.5, ...reasons.map((r) => Math.abs(r.points)));

  const list = (rows: Fact[], className: string) => <dl className={className}>{rows.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>;

  return (
    <section className="shell hv-desk" aria-label={name}>
      <div className="hv-chart">
        <div className="hv-chart-bar">
          <div className="hv-price">
            {seen ? <><b>{money(seen[0])}</b><span>{stamp(seen[3])}</span></>
              : spot ? <><b className={spot.above ? "up" : "down"}>{pct(spot.ends)}</b><span>{id ? `berakhir di ${spot.above ? "atas" : "bawah"} ${money(spot.level)}` : `ends ${spot.above ? "above" : "below"} ${money(spot.level)}`}, {pct(spot.touch)} {id ? "sempat menyentuh" : "touches it"}</span></>
              : <><b>{money(price)}</b><span>{name} {live?.change != null && <em className={live.change >= 0 ? "up" : "down"}>{signed(live.change, id, dp)} {session ? (id ? "dari penutupan" : "since close") : id ? "24 jam" : "24h"}</em>}</span></>}
          </div>
          {open && <div className="hv-chance top"><b className="down">{chance ? pct(chance.stop) : "—"}</b><span>{id ? `kena stop, ${within}` : `stop hit, ${within}`}</span></div>}
          <div className="hv-picks"><Choice<HorizonKey> label={id ? "Timeframe" : "Timeframe"} value={horizon} onChange={pick} options={keys.map((value) => ({ value, label: spanOf(asset, value, id, true) }))} /><ChartSettings id={id} /></div>
        </div>
        <div className="hv-stage" ref={frame}>
        {width > 0 && <svg width={width} height={height} role="img" onPointerDown={move} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { if (!drag.current) { setStep(null); setProbe(null); } }}
          aria-label={open && chance ? (id ? `Peluang kena stop dalam ${within}: ${pct(chance.stop)}` : `Chance of hitting the stop within ${within}: ${pct(chance.stop)}`) : `${name}, ${within}: ${zones.map((z) => `${zoneText(z)} ${pct(z.chance)}`).join("; ")}`}>
          <defs>
            <clipPath id="hv-plot"><rect x="0" y="8" width={endX} height={height - bottom - 8} /></clipPath>
            <linearGradient id="hv-fade" x1="0" x2="1"><stop offset="0" stopColor="var(--desk)" /><stop offset="1" stopColor="var(--desk)" stopOpacity="0" /></linearGradient>
            {/* Colour follows the price: green above and red below, or, with a position, red past the stop and green past the target. */}
            <linearGradient id="hv-tone" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={height}>{tones.map(([at, tone], i) => <stop key={i} offset={Math.max(0, Math.min(1, at / height))} style={{ stopColor: `var(--zone-${tone})` }} />)}</linearGradient>
            <linearGradient id="hv-under" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--text)" stopOpacity=".13" /><stop offset="1" stopColor="var(--text)" stopOpacity="0" /></linearGradient>
          </defs>
          {ticks([lo, hi], small ? 4 : 5).filter(() => open || !h).filter((v) => y(v) > 14 && y(v) < height - bottom && !(open && [levelOf(stop, true), levelOf(target, false)].some((l) => Math.abs(y(l) - y(v)) < 26))).map((v) => <g key={v}><path className="grid" d={`M0 ${y(v)}H${endX}`} /><text className="axis" x={endX + 10} y={y(v) + 4}>{money(v).replace(/[.,]00$/, "")}</text></g>)}
          {h && <g className="hv-future" clipPath="url(#hv-plot)" key={`${asset}-${horizon}`}><Capsules h={h} up={up} price={price} nowX={nowX} endX={endX} y={y} small={small} label={open ? null : [`${id ? "Naik" : "Up"} ${Math.round(up * 100)}%`, `${id ? "Turun" : "Down"} ${100 - Math.round(up * 100)}%`]} /></g>}
          {h && !open && cuts.flatMap((c) => [c, -c]).filter((c) => y(price * (1 + c)) > 12 && y(price * (1 + c)) < height - bottom).map((c) => <g key={c} className="hv-steps"><text x={endX + 10} y={y(price * (1 + c)) + 4} className={c > 0 ? "up" : "down"}>{step1(c)}{!small && <tspan dx="7">{money(price * (1 + c))}</tspan>}</text></g>)}
          {past.length > 90 ? <g className="hv-past"><path className="under" d={`${curve}L${nowX} ${height - bottom}L0 ${height - bottom}Z`} /><path className="line" d={curve} /></g> : past.map((b, i) => {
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
          {spot && !open && <g className="hv-probe"><path d={`M${nowX} ${y(spot.level)}H${endX}`} /><rect x={endX + 4} y={y(spot.level) - 13} width={right - (small ? 6 : 34)} height={26} rx={13} /><text x={endX + 4 + (right - (small ? 6 : 34)) / 2} y={y(spot.level) + 4.5} textAnchor="middle">{small ? step1(Number((spot.level / price - 1).toFixed(3))) : money(spot.level)}</text></g>}
          {step !== null && <path className="cursor" d={`M${xPast(past.length + step)} 22V${height - bottom}`} />}
          <text className="axis" x={small ? 12 : 24} y={height - 12}>{past[0] ? (span === "1" ? clock(past[0][3]) : day(past[0][3], id)) : ""}</text>
          <text className="axis strong" x={nowX} y={height - 12} textAnchor="middle">{id ? "sekarang" : "now"}</text>
          <text className="axis" x={endX} y={height - 12} textAnchor="end">{session && horizon !== "h4" ? day(until, id) : stamp(until)}</text>
        </svg>}
        </div>
        <div className="hv-back"><span>{id ? "Riwayat" : "History"}</span><Choice<Span> label={id ? "Riwayat harga" : "Price history"} value={span} onChange={setSpan} options={[...(fineBars ? [{ value: "1" as const, label: "1D" }] : []), { value: "3", label: "3D" }, { value: "7", label: "1W" }, { value: "30", label: "1M" }]} /></div>
        <p className="hv-legend"><span>{!h ? "" : open ? (id ? "Merah: lewat stop. Hijau: lewat target. Keemasan: di antaranya." : "Red: past the stop. Green: past the target. Gold: in between.") : id ? "Transparan: range 80%. Solid: bias arah, selisihnya diperbesar supaya terlihat." : "Pale: 80% range. Solid: the bias, with the difference enlarged so it can be seen."}</span>
          <span className="end">{session && horizon !== "h4" ? `${id ? "penutupan" : "close"} ${day(start, id)}, ${asset === "GOLD" ? "Swissquote, Yahoo" : "Yahoo"}` : `${horizon === "h4" && risk ? `${id ? "dihitung" : "counted"} ${clock(risk.at)}` : `candle ${clock(start)}`}, ${basket ? "CoinGecko" : asset === "GOLD" ? "Swissquote, Yahoo" : session ? "Yahoo" : "Binance"}`}</span></p>
        {list(stats, "hv-stats")}
      </div>

      <aside className="hv-side">
        <Choice<Side> label={id ? "Posisimu" : "Your position"} value={side} onChange={onSide} options={[{ value: "none", label: id ? "Peluang" : "Odds" }, { value: "long", label: "Long", tone: "up" }, { value: "short", label: "Short", tone: "down" }]} />
        {open ? <>
          <div className="hv-chance" aria-live="polite"><b className="down">{chance ? pct(chance.stop) : "—"}</b><span>{id ? <>peluang kena stop<br />{within}</> : <>chance of hitting the stop<br />{within}</>}</span></div>
          {verdict && <p className={`hv-verdict ${verdict.tone}`}>{verdict.text}</p>}
          <div className="hold">{risk && keys.map((key) => { const v = touchChance(risk.horizons[key]!, stop, long); return <button key={key} type="button" aria-pressed={key === horizon} onClick={() => { const keep = { stop, target }; pick(key); held.current = keep; }}><span>{spanOf(asset, key, id, true)}</span><i><i style={{ width: `${v * 100}%` }} /></i><b>{pct(v)}</b></button>; })}</div>
          <div className="hv-control">
            {([["stop", "Stop loss", stop, levelOf(stop, true)], ["target", "Target", target, levelOf(target, false)]] as const).map(([key, label, value, level]) => (
              <label key={key} className={key}><span><b>{label}</b><em>{money(level)}, {gap(value)}</em></span>
                <input type="range" min={least} max={most} step={most / 300} value={value} onChange={(e) => setOwn((o) => ({ ...o, [key]: Number(e.target.value) }))} aria-valuetext={`${gap(value)}, ${money(level)}`} style={{ "--at": `${((value - least) / (most - least)) * 100}%` } as CSSProperties} /></label>
            ))}
            {!lever1 && <label className="lever"><span><b>Leverage</b><em>{leverage}x</em></span>
              <input type="range" min={0} max={LEVERS.length - 1} step={1} value={lever} onChange={(e) => setLever(Number(e.target.value))} aria-valuetext={`${leverage}x`} style={{ "--at": `${(lever / (LEVERS.length - 1)) * 100}%` } as CSSProperties} /></label>}
          </div>
          {list([[id ? "Peluang kena target" : "Chance of target", chance ? pct(chance.target) : "—", "up"], ...(lever1 ? [] : [[id ? "Peluang likuidasi" : "Chance of liquidation", !chance || leverage === 1 ? "—" : pct(chance.liq), chance && chance.liq >= 0.03 ? "down" : ""] as Fact]), ...why, ...(near ? [[id ? `Backtest: prediksi ${pct(near.said)}` : `Backtest: predicted ${pct(near.said)}`, id ? `aktual ${pct(near.was)}` : `actual ${pct(near.was)}`] as Fact] : [])], "hv-rows")}
          {!basket && <button type="button" className="hv-btn" onClick={() => onSize({ asset, side: long ? "long" : "short", entry: price, stop: levelOf(stop, true), target: levelOf(target, false), leverage: pair ? 100 : leverage })}>{id ? "Hitung position size & pantau" : "Calculate size and watch"}</button>}
        </> : waiting ? <Waiting failed={false} id={id} lines={8} /> : <>
          {!leans(up) && <p className="hv-verdict flat">{id ? `Netral untuk ${within} ke depan. Peluang naik dan turun hampir sama.` : `Neutral for the next ${within.replace(/^1 /, "")}. Up and down are about equally likely.`}</p>}
          <div className="hv-split">
            <div><p>{id ? "Naik" : "Up"}</p><b className="up">{Math.round(up * 100)}%</b>{usual && <span>{id ? "umumnya" : "usually"} <em className="up">+{far(usual.up)}</em><br />{money(price * (1 + usual.up))}</span>}</div>
            <div><p>{id ? "Turun" : "Down"}</p><b className="down">{100 - Math.round(up * 100)}%</b>{usual && <span>{id ? "umumnya" : "usually"} <em className="down">−{far(Math.abs(usual.down))}</em><br />{money(price * (1 + usual.down))}</span>}</div>
            <div className="hv-odds-bar" role="img" aria-label={`${pct(up)} ${id ? "naik" : "up"}, ${pct(1 - up)} ${id ? "turun" : "down"}`}><i style={{ width: `${up * 100}%` }} /></div>
          </div>
          {h && <table className="hv-touch"><thead><tr><th scope="col">{id ? "Peluang tersentuh" : "Chance to touch"}</th><th scope="col">{id ? "Naik" : "Up"}</th><th scope="col">{id ? "Turun" : "Down"}</th></tr></thead>
            <tbody>{cuts.map((c) => <tr key={c}><th scope="row">{step1(c).slice(1)}</th><td><b>{pct(touchChance(h, c, false))}</b>{money(price * (1 + c))}</td><td><b>{pct(touchChance(h, c, true))}</b>{money(price * (1 - c))}</td></tr>)}</tbody></table>}
          {reasons.length > 0 && <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Faktor pendorong" : "Drivers"}</h3><span><em className="down">{id ? "turun" : "down"}</em><em className="up">{id ? "naik" : "up"}</em></span></div>
            <ul>{reasons.map((r) => <li key={r.key}><span>{reasonText(r, asset, id)}</span><span className="hv-push"><i className={r.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(r.points) / scale) * 50}%` }} /><b className="hv-sr">{r.points >= 0 ? "+" : "−"}{num(Math.abs(r.points), id)}</b></span></li>)}</ul></div>}
          {reasons.some((r) => r.key.startsWith("momentum") && (r.value ?? 0) > 0 !== r.points > 0) && <p className="hv-fine">{id ? "Harga yang baru naik tajam bisa dihitung menekan, karena di data historis sering diikuti koreksi. Berlaku juga sebaliknya." : "A sharp rise can count against price, because it was often followed by a pullback. The same goes the other way round."}</p>}
          {turn && <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Alasannya" : "Why"}</h3></div>
            <ul className="hv-notes">
              {turn.tested && <li>{id ? `4 jam terakhir ${turn.last >= 0 ? "naik" : "turun"} ${num(Math.abs(turn.last), id, 2)}%. Dari ${num(turn.n, id, 0)} gerakan seukuran ini, ${pct(turn.back)} berbalik ${turn.last >= 0 ? "turun" : "naik"} setelahnya.` : `${turn.last >= 0 ? "Up" : "Down"} ${num(Math.abs(turn.last), id, 2)}% in the last 4 hours. Of ${num(turn.n, id, 0)} moves this size, ${pct(turn.back)} turned ${turn.last >= 0 ? "down" : "up"} afterwards.`}</li>}
              {h?.clock && <li>{id ? `Volatilitas jam-jam ini biasanya ${times(h.clock)} dari rata-rata.` : `Volatility in these hours is usually ${times(h.clock)} the average.`}</li>}
              {h?.events.map((e) => <li key={e.title}>{e.type} {id ? "rilis di dalam 4 jam ini, jadi range-nya dilebarkan." : "comes out within these 4 hours, so the range is wider."}</li>)}
            </ul></div>}
          {list([...(h ? [[id ? "Range 80%" : "80% range", `${money(price * Math.exp(-h.range))} – ${money(price * Math.exp(h.range))}`, "gold"] as Fact] : data ? [[id ? "Range 80%" : "80% range", `${money(data.low)} – ${money(data.high)}`, "gold"] as Fact] : []),
            ...(report ? [[id ? "Error probabilitas (backtest)" : "Probability error (backtest)", `${num(report.zones * 100, id)} ${id ? "poin" : "points"}`] as Fact] : []),
            data && horizon === "h24" ? [id ? "Win rate arah (backtest)" : "Direction win rate (backtest)", `${num(data.test.hitRate * 100, id)}%`] as Fact : turn?.tested && report?.turn ? [id ? `Win rate arah, ${num(report.turn.n, id, 0)} backtest` : `Direction win rate, ${num(report.turn.n, id, 0)} backtests`, `${num(report.turn.hit * 100, id)}% ${id ? "tepat" : "right"}`] as Fact : reading ? [id ? "Win rate arah (backtest)" : "Direction win rate (backtest)", `${num(reading.tested.hit * 100, id)}%`] as Fact : [id ? "Naik/turun dari riwayat sejak" : "Up/down from history since", report ? String(new Date(report.since).getFullYear()) : "—"] as Fact], "hv-rows")}
          {risk && <button type="button" className="hv-btn" onClick={() => onShare({ horizon, span })}>{id ? "Bagikan" : "Share"}</button>}
        </>}
      </aside>
    </section>
  );
}
