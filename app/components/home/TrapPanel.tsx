"use client";

import { isCoin, type Asset } from "../../../lib/assets";
import type { AssetBreakout, Breakouts } from "../../../lib/risk/breakout";
import { breakoutReason, moveRead } from "../../lib/answers";
import { clock, day, money, nameOf, num } from "../../lib/copy";
import { Waiting } from "./ui";

/** Half a dial: left is a trap, right is a real move. */
function Dial({ value, id }: { value: number; id: boolean }) {
  const angle = -90 + value * 180, zone = (from: number, to: number) => { const p = (v: number) => { const a = Math.PI * (1 - v); return `${100 + 82 * Math.cos(a)} ${100 - 82 * Math.sin(a)}`; }; return `M${p(from)}A82 82 0 0 1 ${p(to)}`; };
  return (
    <svg className="hv-dial" viewBox="0 0 200 118" role="img" aria-label={id ? `Peluang bertahan ${num(value * 100, id, 0)}%` : `Chance of holding ${num(value * 100, id, 0)}%`}>
      <path className="z1" d={zone(0.01, 0.49)} /><path className="z2" d={zone(0.51, 0.64)} /><path className="z3" d={zone(0.66, 0.99)} />
      <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: "100px 100px" }}><path className="needle" d="M97 100L100 34L103 100Z" /></g><circle cx="100" cy="100" r="7" />
      <text x="18" y="116" textAnchor="middle">{id ? "jebakan" : "trap"}</text><text x="182" y="116" textAnchor="middle">{id ? "asli" : "real"}</text>
    </svg>
  );
}

function Level({ a, price, id }: { a: AssetBreakout; price: number; id: boolean }) {
  const at = Math.max(0, Math.min(1, (price - a.low) / (a.high - a.low)));
  return (
    <div className="hv-range"><div><i style={{ left: `${at * 100}%` }} /></div>
      <p><span><b>{money(a.low, id)}</b>{id ? "terendah 3 hari" : "3-day low"}</span><span><b>{money(price, id)}</b>{id ? "sekarang" : "now"}</span><span><b>{money(a.high, id)}</b>{id ? "tertinggi 3 hari" : "3-day high"}</span></p></div>
  );
}

export default function TrapPanel({ data, failed, asset, price, change, id }: { data: Breakouts | null; failed: boolean; asset: Asset; price?: number; change?: number; id: boolean }) {
  if (!isCoin(asset)) return <p className="hv-empty">{nameOf(asset, id)}: {id ? "tidak ada data pembeli dan penjual agresif. Tersedia untuk BTC, ETH, SOL, BNB." : "no taker data. Available for BTC, ETH, SOL, BNB."}</p>;
  const a = data?.assets.find((x) => x.asset === asset);
  if (!data || !a) return <Waiting failed={failed} id={id} lines={6} />;
  const { report: r } = data, now = price ?? a.price, read = moveRead(a, id, change), pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const t = a.active, up = t?.side === "up", beyond = t ? (up ? now > t.level : now < t.level) : false;
  const grade = !t ? null : t.chance >= 0.65 ? { tone: up ? "up" : "down", text: id ? "Cenderung asli" : "Looks real" } : t.chance < 0.5 ? { tone: "flat", text: id ? "Rawan jebakan" : "Likely a trap" } : { tone: "flat", text: id ? "Belum meyakinkan" : "Not convincing yet" };
  const widest = Math.max(2, ...(t?.reasons ?? []).map((x) => Math.abs(x.points)));
  const tested = <><h3>{id ? "Bertahan 24 jam setelah tembus" : "Still holding 24 hours after the break"}</h3>
    <ul className="hv-three">{([[id ? "Dinilai kuat" : "Rated strong", r.strong, "gold"], [id ? "Dinilai sedang" : "Rated middling", r.middle, ""], [id ? "Dinilai lemah" : "Rated weak", r.weak, ""]] as const).map(([name, g, tone]) => <li key={name}><b className={tone}>{pct(g.held)}</b><i><i style={{ width: pct(g.held).replace(",", ".") }} /></i><span>{name}, {num(g.n, id, 0)} {id ? "kejadian" : "cases"}</span></li>)}</ul>
    <p className="hv-fine">{num(r.tested, id, 0)} {id ? "tembusan sejak" : "breakouts since"} {day(r.from, id, true)}, BTC ETH SOL BNB</p></>;
  return (
    <div className="hv-trap">
      <div className="hv-cols">
        <section className="hv-block">
          {t && grade ? <>
            <p className="hv-lead">{id ? `${asset} menembus ${up ? "ke atas" : "ke bawah"} ${money(t.level, id)} pada ${day(t.at, id)}, ${clock(t.at)}` : `${asset} broke ${up ? "above" : "below"} ${money(t.level, id)} on ${day(t.at, id)}, ${clock(t.at)}`}</p>
            <h2 className={grade.tone}>{grade.text}</h2>
            <div className="hv-dial-row"><Dial value={t.chance} id={id} /><p><b>{pct(t.chance)}</b>{id ? "peluang bertahan 24 jam" : "chance to hold 24 hours"}</p></div>
            {!beyond && <p className="hv-final"><b>{id ? "Harga sudah kembali ke dalam rentang" : "Price is back inside the range"}</b></p>}
          </> : <>
            <p className="hv-lead">{id ? `${asset}, 24 jam terakhir` : `${asset}, last 24 hours`}</p>
            <h2 className={read.tone}>{read.title}</h2>
            <dl className="hv-rows">{read.rows.map(([name, value, tone]) => <div key={name}><dt>{name}</dt><dd className={tone}>{value}</dd></div>)}</dl>
            <Level a={a} price={now} id={id} />
          </>}
        </section>
        <section className="hv-block">
          {t ? <><h3>{id ? "Alasannya" : "Why"}</h3>
            <ul className="hv-reasons">{t.reasons.map((x) => <li key={x.key}><span>{breakoutReason(x, up, id)}</span><span className="hv-push"><i className={x.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(x.points) / widest) * 50}%` }} /></span></li>)}</ul>
</>
          : tested}
        </section>
      </div>
      {t && <section className="hv-block hv-proofs">{tested}</section>}
    </div>
  );
}
