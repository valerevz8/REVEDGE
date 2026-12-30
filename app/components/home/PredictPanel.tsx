"use client";

import { useEffect, useRef, useState } from "react";
import { IMPACT } from "../../../lib/calendar/impact";
import { ASSETS, ASSET_KEYS, price as priceText, type Asset } from "../../../lib/assets";
import type { Board } from "../../../lib/predict/board";
import type { SpanKey, Why } from "../../../lib/predict/direction";
import type { Call, Prediction, Predictions } from "../../../lib/predict/predict";
import { clock, day, nameOf, num, reasonText, signed, spanOf } from "../../lib/copy";
import { named, type Picked } from "../../../lib/predict/side";
import Duel from "./Duel";
import PatternView from "./PatternView";
import { Choice, Waiting } from "./ui";
import { useLive } from "./use-live";

const KEYS: SpanKey[] = ["h24", "h72", "d7"], MACRO = ["dollar", "yields", "nasdaq", "vix"];
const tone = (up: number) => (up >= 0.5 ? "up" : "down");
/** The named side with its chance, never below one half. */
export const oddsOf = (up: number, id: boolean) => { const p = Math.max(up, 1 - up) * 100; return `${num(p, id, p < 52 ? 1 : 0)}%`; };
export const sideOf = (up: number, id: boolean) => `${up >= 0.5 ? (id ? "Naik" : "Up") : id ? "Turun" : "Down"} ${oddsOf(up, id)}`;
const strength = (up: number, id: boolean) => { const d = Math.abs(up - 0.5); return d < 0.015 ? (id ? "Hampir seimbang" : "Almost even") : d < 0.035 ? (id ? "Condong tipis" : "Slight lean") : d < 0.07 ? (id ? "Condong" : "Leaning") : id ? "Condong kuat" : "Strong lean"; };

/** The call in a few words: a side only when leaning that way has worked before. */
export const callOf = (p: { up: number; tested: { picked?: Picked } }, id: boolean) => (named(p.up, p.tested.picked) ? sideOf(p.up, id) : id ? "Belum ada arah" : "No clear side");

/** What stands behind a prediction: first the macro readings, then price itself, then the releases on the way. */
function Reasons({ p, asset, id }: { p: Prediction; asset: Asset; id: boolean }) {
  const all = [...p.why].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)), say = (w: Why) => reasonText(w, asset, id), low = (t: string) => t.replace(/^(Naik|Turun|Harga|Up|Down|Price|Pembeli|Aggressive|Yield|Pola|Chart|Baru|Just)\b/, (m) => m.toLowerCase());
  const felt = all.filter((w) => Math.abs(w.points) >= 0.05), up = felt.find((w) => w.points > 0), down = felt.find((w) => w.points < 0), scale = Math.max(0.5, ...all.map((w) => Math.abs(w.points)));
  const rows = (list: Why[]) => <ul>{list.map((w) => <li key={w.key}><span>{say(w)}</span><span className="hv-push">{Math.abs(w.points) >= 0.05 && <i className={w.points > 0 ? "up" : "down"} style={{ width: `${(Math.abs(w.points) / scale) * 50}%` }} />}<b className="hv-sr">{w.points >= 0 ? "+" : "−"}{num(Math.abs(w.points), id)}</b></span></li>)}</ul>;
  const head = (title: string) => <div className="hv-why-head"><h3>{title}</h3><span><em className="down">{id ? "turun" : "down"}</em><em className="up">{id ? "naik" : "up"}</em></span></div>;
  const macro = all.filter((w) => MACRO.includes(w.key)), price = all.filter((w) => !MACRO.includes(w.key)), own = [...price.filter((w) => w.key === "structure"), ...price.filter((w) => w.key !== "structure").slice(0, 3)];
  return (
    <>
      <p className="hv-because">{!felt.length ? (id ? `Makro dan harga sudah dicek, tapi belum ada yang terbukti menggeser arah ${nameOf(asset, id)} di jangka ini. Angkanya dari seberapa sering harga naik di masa lalu.` : `Macro and price were checked, but none has proven to move ${nameOf(asset, id)} over this span. The odds come from how often it rose in the past.`)
        : id ? `${up ? `Paling mendorong naik: ${low(say(up))}. ` : ""}${down ? `Paling menekan turun: ${low(say(down))}.` : ""}` : `${up ? `Biggest push up: ${low(say(up))}. ` : ""}${down ? `Biggest push down: ${low(say(down))}.` : ""}`}</p>
      {macro.length > 0 && <div className="hv-why">{head(id ? "Makro" : "Macro")}{rows(macro)}</div>}
      {own.length > 0 && <div className="hv-why">{head(id ? "Chart dan harga" : "Chart and price")}{rows(own)}</div>}
      {p.events.length > 0 && <div className="hv-why"><div className="hv-why-head"><h3>{id ? "Rilis di jangka ini" : "Releases on the way"}</h3></div><ul className="hv-notes">{p.events.map((e) => { const i = IMPACT[e.type]; return <li key={e.title}>{e.type}, {day(e.utcMs, id)}. {id ? `Setelah rilis ini BTC naik ${i.up} dari ${i.n} kali. Arahnya bisa berubah cepat, jadi rentangnya dilebarkan.` : `BTC rose after ${i.up} of ${i.n}. Direction can flip fast, so the range is wider.`}</li>; })}</ul></div>}
    </>
  );
}

const told = (c: Call, asset: Asset, id: boolean) => `${sideOf(c.up, id)}, ${priceText(c.low, asset, id)} – ${priceText(c.high, asset, id)}`;

/** Each block is one finished prediction: as wide as its span, as tall as its range, with the real price running through it. */
function History({ p, asset, span, id }: { p: Prediction; asset: Asset; span: SpanKey; id: boolean }) {
  const holder = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    if (!holder.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  const { calls, line } = p, height = width < 600 ? 250 : 320, foot = 30, last = Math.max(line.length - 1, ...calls.map((c) => c.to));
  const values = [...line.map((l) => l[0]), ...calls.flatMap((c) => [c.low, c.high])], lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo) * 0.04;
  const x = (i: number) => 1 + (i / Math.max(1, last)) * (width - 2), y = (v: number) => 6 + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (height - foot - 12), gap = width / Math.max(1, calls.length) > 12 ? 1.5 : 0.75;
  const c = at === null ? null : calls[at], pick = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(), i = ((e.clientX - r.left) / r.width) * last; setAt(calls.findIndex((k) => i >= k.at && i < k.to)); };
  const done = calls.filter((k) => k.end !== undefined), inside = done.filter((k) => k.inside).length, leaned = done.filter((k) => k.leans), hits = leaned.filter((k) => k.hit).length;
  return (
    <>
      <p className="hv-strip-read">{c ? <>{day(c.from, id)}: {told(c, asset, id)}. {c.end === undefined ? (id ? "Masih berjalan." : "Still running.") : <>{id ? "Hasil" : "Result"} <b className={c.inside ? "gold" : "down"}>{priceText(c.end, asset, id)}</b> ({signed((c.end / c.price - 1) * 100, id, Math.abs(c.end / c.price - 1) < 0.01 ? 2 : 1)}), {!c.leans ? (id ? "arah tidak dipilih" : "no side named") : id ? `arah ${c.hit ? "tepat" : "meleset"}` : `direction ${c.hit ? "right" : "wrong"}`}.</>}</> : "\u00a0"}</p>
      <div className="hv-calls" ref={holder} style={{ height }}>
        {width > 40 && <svg width={width} height={height} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} role="img" aria-label={id ? `${inside} dari ${done.length} prediksi berakhir di dalam rentang, arah tepat ${hits} dari ${leaned.length} kali` : `${inside} of ${done.length} predictions ended inside the range, direction right ${hits} of ${leaned.length} times`}>
          {calls.map((k, i) => <g key={k.from} className={`${k.end === undefined ? "run" : k.inside ? "in" : "out"}${i === at ? " on" : ""}`}>
            <rect x={x(k.at) + gap} y={y(k.high)} width={Math.max(2, x(k.to) - x(k.at) - gap * 2)} height={Math.max(2, y(k.low) - y(k.high))} rx={Math.min(7, (x(k.to) - x(k.at)) / 3)} />
            <path className={k.end === undefined || !k.leans ? "wait" : k.hit ? "up" : "down"} transform={`translate(${(x(k.at) + x(k.to)) / 2} ${height - 14}) scale(${Math.min(1, (x(k.to) - x(k.at)) / 12)} ${(k.up >= 0.5 ? 1 : -1) * Math.min(1, (x(k.to) - x(k.at)) / 12)})`} d="M0 -5 5 4H-5Z" />
          </g>)}
          <polyline points={line.map(([v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />
          {calls.map((k) => k.end !== undefined && <circle key={k.from} className={k.inside ? "in" : "out"} cx={x(k.to)} cy={y(k.end)} r={gap > 1 ? 3 : 2.2} />)}
        </svg>}
      </div>
      <p className="hv-strip-days"><span>{day(line[0][1], id)}</span><span>{day(line[line.length - 1][1], id)}</span></p>
      <p className="hv-key"><span><i className="range" />{id ? "Masuk rentang" : "Inside the range"}</span><span><i className="miss" />{id ? "Keluar rentang" : "Outside"}</span><span><i className="tri up" />{id ? "Arah tepat" : "Direction right"}</span><span><i className="tri down" />{id ? "Arah meleset" : "Direction wrong"}</span><span><i className="tri even" />{id ? "Hampir seimbang, tidak dihitung" : "Almost even, not counted"}</span></p>
      <dl className="hv-facts lead hv-tally">
        <div><dt>{id ? "Masuk rentang" : "Inside the range"}</dt><dd className="gold">{inside}/{done.length}</dd></div>
        <div><dt>{id ? "Arah tepat" : "Direction right"}</dt><dd>{leaned.length ? `${hits}/${leaned.length}` : "—"}</dd></div>
        <div><dt>{id ? `Uji rentang, sejak ${new Date(p.tested.from).getFullYear()}` : `Range tested since ${new Date(p.tested.from).getFullYear()}`}</dt><dd>{num(p.covered * 100, id, 0)}%</dd></div>
        <div><dt>{id ? `Uji arah, ${num(p.tested.n, id, 0)} kali` : `Direction tested ${num(p.tested.n, id, 0)} times`}</dt><dd>{num(p.tested.hit * 100, id, 0)}%</dd></div>
      </dl>
      <span className="hv-sr">{spanOf(asset, span, id)}</span>
    </>
  );
}

function Results({ p, asset, id }: { p: Prediction; asset: Asset; id: boolean }) {
  const [all, setAll] = useState(false), list = [...p.calls].reverse(), live = list.some((c) => c.recorded);
  return (
    <section className="hv-block">
      <h3>{id ? "Hasil tiap prediksi" : "Every result"}</h3>
      <table className="hv-table hv-results"><thead><tr><th scope="col">{id ? "Dibuat" : "Made"}</th><th scope="col">{id ? "Prediksi" : "Prediction"}</th><th scope="col">{id ? "Hasil" : "Result"}</th><th scope="col">{id ? "Rentang" : "Range"}</th></tr></thead>
        <tbody>{list.slice(0, all ? undefined : 10).map((c) => <tr key={c.from} className={c.recorded ? "new" : ""}><th scope="row">{day(c.from, id)}</th><td className={c.leans ? tone(c.up) : "muted"}>{sideOf(c.up, id)}</td>
          <td className={c.end === undefined ? "flat" : !c.leans ? "muted" : c.hit ? "up" : "down"}>{c.end === undefined ? (id ? "Berjalan" : "Running") : `${signed((c.end / c.price - 1) * 100, id, Math.abs(c.end / c.price - 1) < 0.01 ? 2 : 1)} ${!c.leans ? "" : c.hit ? "✓" : "✗"}`}</td>
          <td className={c.end === undefined ? "flat" : c.inside ? "gold" : "down"}>{c.end === undefined ? "—" : c.inside ? (id ? "Masuk" : "Inside") : id ? "Keluar" : "Outside"}</td></tr>)}</tbody></table>
      {list.length > 10 && <button type="button" className="hv-link" onClick={() => setAll(!all)}>{all ? (id ? "Tampilkan lebih sedikit" : "Show fewer") : id ? `Lihat semua ${list.length}` : `Show all ${list.length}`}</button>}
      <p className="hv-fine">{live ? (id ? "Titik emas: dicatat saat prediksinya dibuat. Sisanya dihitung ulang, arahnya hanya memakai data sebelum tanggal itu." : "Gold dot: written down when it was made. The rest is worked out afterwards, with the direction using only earlier data.") : id ? "Dihitung ulang, arahnya hanya memakai data sebelum tanggal itu. Catatan langsung mulai terkumpul sekarang." : "Worked out afterwards, with the direction using only earlier data. Live records start now."}</p>
    </section>
  );
}

/** All assets at a glance; picking one moves the whole page to it. */
function Everything({ asset, span, onAsset, id }: { asset: Asset; span: SpanKey; onAsset: (asset: Asset) => void; id: boolean }) {
  // The answer can come before every asset is ready; then it is asked again soon.
  const [every, setEvery] = useState(10 * 60_000), { data, failed } = useLive<Board>("/api/halver/board", every), ready = data ? data.rows.length >= ASSET_KEYS.length : true;
  useEffect(() => setEvery(ready ? 10 * 60_000 : 45_000), [ready]);
  return (
    <section className="hv-block">
      <h3>{id ? "Semua aset" : "All assets"}</h3>
      {!data ? <Waiting failed={failed} id={id} lines={8} /> : <table className="hv-table hv-board"><thead><tr><th scope="col">{id ? "Aset" : "Asset"}</th>{KEYS.map((k) => <th key={k} scope="col" className={k === span ? "on" : ""}>{spanOf("BTC", k, id, true)}</th>)}</tr></thead>
        <tbody>{data.rows.map((r) => <tr key={r.asset} className={r.asset === asset ? "on" : ""}><th scope="row"><button type="button" onClick={() => onAsset(r.asset)}>{nameOf(r.asset, id)}</button></th>{KEYS.map((k) => <td key={k} className={named(r.spans[k].up, r.spans[k].tested.picked) ? tone(r.spans[k].up) : "muted"}><span aria-hidden="true">{r.spans[k].up >= 0.5 ? "▲" : "▼"}</span><span className="hv-sr">{r.spans[k].up >= 0.5 ? (id ? "Naik" : "Up") : id ? "Turun" : "Down"}</span> {oddsOf(r.spans[k].up, id)}</td>)}</tr>)}</tbody></table>}
      {data && <p className="hv-fine">{id ? "Berwarna: condongnya cukup kuat dan sudah terbukti waktu diuji. Abu-abu: hampir lempar koin, pakai rentangnya." : "In colour: the lean is strong enough and has worked in testing. Grey: close to a coin flip, use the range."}</p>}
    </section>
  );
}

export default function PredictPanel({ asset, data, live, clockNow, failed, onAsset, onShare, id }: { asset: Asset; data: Predictions | null; /** Price right now. */ live?: number; clockNow: number; failed: boolean; onAsset: (asset: Asset) => void; onShare: (span: SpanKey) => void; id: boolean }) {
  const [span, setSpan] = useState<SpanKey>("h24"), mine = data?.asset === asset ? data : null, p = mine?.spans[span], name = nameOf(asset, id), now = mine && live ? live / mine.price : 1, money = (v: number) => priceText(v * now, asset, id); // counted from the live price, like the chart above
  const head = <div className="hv-block-head"><h3>{id ? `Prediksi ${name}` : `${name} prediction`}</h3><Choice<SpanKey> label={id ? "Jangka prediksi" : "Prediction span"} value={span} onChange={setSpan} options={KEYS.map((k) => ({ value: k, label: spanOf(asset, k, id, true) }))} /></div>;
  if (!p) return <div className="hv-predict">{head}<Waiting failed={failed} id={id} lines={8} /></div>;
  const session = ASSETS[asset].kind === "session", t = p.tested.picked, clear = named(p.up, t), pc = (v: number) => num(v * 100, id, 0);
  return (
    <div className="hv-predict">
      {clockNow > 0 && <Duel key={asset} asset={asset} up={mine.spans.h24.up} live={live} now={clockNow} id={id} />}
      <div className="hv-cols">
        <section className="hv-block">
          {head}
          <p className={`hv-call${clear ? "" : " even"}`}><b className={clear ? tone(p.up) : ""}>{callOf(p, id)}</b><span>{clear ? strength(p.up, id) : sideOf(p.up, id)}, {spanOf(asset, span, id)}</span></p>
          <p className="hv-say hv-proof">{clear ? (id ? `Waktu condong begini, arahnya tepat ${pc(t!.hit)}% dari ${num(t!.n, id, 0)} kali uji.` : `When it leaned like this, it was right ${pc(t!.hit)}% of ${num(t!.n, id, 0)} times in testing.`) : Math.abs(p.up - 0.5) < 0.02 ? (id ? "Naik dan turunnya hampir sama kuat, jadi HALVER tidak memilih arah. Pakai rentangnya." : "Up and down are about as strong, so HALVER names no side. Use the range.") : id ? `Ada condong tipis, tapi waktu diuji condong begini hanya tepat ${t ? pc(t.hit) : pc(p.tested.hit)}%. Belum cukup buat dipegang, pakai rentangnya.` : `There is a slight lean, but in testing such leans were right only ${t ? pc(t.hit) : pc(p.tested.hit)}% of the time. Not enough to rely on; use the range.`}</p>
          <dl className="hv-rows">
            <div><dt>{id ? "8 dari 10 kali berakhir di" : "Ends here 8 times in 10"}</dt><dd className="gold">{money(p.low)} – {money(p.high)}</dd></div>
            <div><dt>{id ? "9 dari 10 kali berakhir di" : "Ends here 9 times in 10"}</dt><dd>{money(p.wide.low)} – {money(p.wide.high)}</dd></div>
            {clear && <div><dt>{p.up >= 0.5 ? (id ? "Kalau naik, umumnya ke" : "If up, usually to") : id ? "Kalau turun, umumnya ke" : "If down, usually to"}</dt><dd>{money(p.target)}</dd></div>}
            <div><dt>{id ? "Rentang terbukti waktu diuji" : "Ranges held in testing"}</dt><dd>{num(p.covered * 100, id, 0)}% {id ? "dan" : "and"} {num(p.wide.covered * 100, id, 0)}%</dd></div>
            <div><dt>{id ? "Berlaku sampai" : "Holds until"}</dt><dd>{day(p.until, id)}{session ? "" : `, ${clock(p.until)}`}</dd></div>
          </dl>
          <Reasons p={p} asset={asset} id={id} />
        </section>
        <section className="hv-block">
          <div className="hv-block-head"><h3>{id ? "Prediksi sebelumnya" : "Earlier predictions"}</h3></div>
          <History key={`${asset}-${span}`} p={p} asset={asset} span={span} id={id} />
          <button type="button" className="hv-btn" onClick={() => onShare(span)}>{id ? "Bagikan hasilnya" : "Share the results"}</button>
        </section>
      </div>
      {mine.structure && <PatternView key={asset} s={mine.structure} live={live} asset={asset} id={id} />}
      <div className="hv-cols hv-lists"><Results key={`${asset}-${span}`} p={p} asset={asset} id={id} /><Everything asset={asset} span={span} onAsset={onAsset} id={id} /></div>
    </div>
  );
}
