"use client";

import { isCoin, type Asset } from "../../../lib/assets";
import type { AssetBreakout, Breakouts } from "../../../lib/risk/breakout";
import { breakoutReason, moveRead } from "../../lib/answers";
import { clock, day, money, nameOf, num } from "../../lib/copy";
import { Term, Waiting } from "./ui";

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
  if (!isCoin(asset)) return <div className="hv-trap"><p className="hv-lead">{nameOf(asset, id)}</p><h2 className="flat">{id ? "Cek jebakan baru ada untuk koin" : "The trap check covers coins only"}</h2><p className="hv-say">{id ? "HALVER butuh data siapa yang mengejar beli dan jual. Data itu cuma tersedia untuk koin di Binance: BTC, ETH, SOL, dan BNB. Pilih salah satunya di atas." : "HALVER needs to see who is chasing buys and sells. That data only exists for coins on Binance: BTC, ETH, SOL and BNB. Pick one of them above."}</p></div>;
  const a = data?.assets.find((x) => x.asset === asset);
  if (!data || !a) return <Waiting failed={failed} id={id} lines={6} />;
  const { report: r } = data, now = price ?? a.price, read = moveRead(a, id, change), pct = (v: number) => `${num(v * 100, id, 0)}%`;
  const t = a.active, up = t?.side === "up", beyond = t ? (up ? now > t.level : now < t.level) : false;
  const grade = !t ? null : t.chance >= 0.65 ? { tone: up ? "up" : "down", text: id ? "Cenderung asli" : "Looks real" } : t.chance < 0.5 ? { tone: "flat", text: id ? "Rawan jebakan" : "Likely a trap" } : { tone: "flat", text: id ? "Belum meyakinkan" : "Not convincing yet" };
  const widest = Math.max(2, ...(t?.reasons ?? []).map((x) => Math.abs(x.points)));
  return (
    <div className="hv-trap">
      <div className="hv-cols">
        <section className="hv-block">
          {t && grade ? <>
            <p className="hv-lead">{id ? `${asset} menembus ${up ? "ke atas" : "ke bawah"} ${money(t.level, id)} pada ${day(t.at, id)}, ${clock(t.at)}` : `${asset} broke ${up ? "above" : "below"} ${money(t.level, id)} on ${day(t.at, id)}, ${clock(t.at)}`}</p>
            <h2 className={grade.tone}>{grade.text}</h2>
            <div className="hv-dial-row"><Dial value={t.chance} id={id} /><p><b>{pct(t.chance)}</b>{id ? "peluang masih bertahan 24 jam setelah tembus" : "chance it still holds 24 hours after the break"}</p></div>
            {!beyond && <p className="hv-final"><b>{id ? "Harga sudah masuk lagi ke dalam rentang." : "Price is already back inside the range."}</b><span>{id ? "Tembusannya gagal untuk saat ini." : "The break has failed for now."}</span></p>}
          </> : <>
            <p className="hv-lead">{id ? `${asset}, 24 jam terakhir` : `${asset}, last 24 hours`}</p>
            <h2 className={read.tone}>{read.title}</h2>
            <ul className="hv-lines">{read.lines.map((l) => <li key={l}>{l}</li>)}</ul>
            <Level a={a} price={now} id={id} />
            <p className="hv-say">{id ? "Belum ada tembusan. Begitu candle 4 jam ditutup di luar rentang ini, HALVER menilai apakah itu asli atau jebakan." : "No breakout yet. Once a 4-hour candle closes outside this range, HALVER rates it as real or a trap."}</p>
          </>}
        </section>
        <section className="hv-block">
          {t ? <><h3>{id ? "Alasannya" : "Why"}</h3>
            <ul className="hv-reasons">{t.reasons.map((x) => <li key={x.key}><span>{breakoutReason(x, up, id)}</span><span className="hv-push"><i className={x.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(x.points) / widest) * 50}%` }} /></span></li>)}</ul>
            <p className="hv-fine">{id ? "Ke kanan memperkuat, ke kiri melemahkan." : "To the right supports it, to the left weakens it."}</p></>
          : <><h3>{id ? "Cara HALVER membedakannya" : "How HALVER tells them apart"}</h3>
            <ul className="hv-how">
              <li><b>{id ? "Seberapa jauh menembus" : "How far it went"}</b>{id ? "Tembus tipis lebih sering ditarik balik." : "Thin breaks get pulled back more often."}</li>
              <li><b><Term k="liquidity">{id ? "Volume" : "Volume"}</Term></b>{id ? "Naik tanpa volume sering cuma menyapu stop order." : "A move without volume often only sweeps stop orders."}</li>
              <li><b>{id ? "Siapa yang mengejar" : "Who is chasing"}</b>{id ? "Pembeli atau penjual agresif, dari data transaksi Binance." : "Aggressive buyers or sellers, from Binance trades."}</li>
              <li><b>{id ? "Penutupan candle" : "Where the candle closes"}</b>{id ? "Ditutup dekat ujung lebih kuat daripada menyisakan ekor panjang." : "A close near the extreme beats a long wick."}</li>
            </ul></>}
        </section>
      </div>
      <section className="hv-block hv-proofs">
        <h3>{id ? "Terbukti seberapa bagus?" : "How well does it work?"}</h3>
        <p className="hv-say">{id ? <>Diuji ke <b>{num(r.tested, id, 0)} tembusan</b> BTC, ETH, SOL, dan BNB sejak {day(r.from, id, true)}. Ini persentase yang masih bertahan setelah 24 jam:</> : <>Tested on <b>{num(r.tested, id, 0)} breakouts</b> of BTC, ETH, SOL and BNB since {day(r.from, id, true)}. Share still holding after 24 hours:</>}</p>
        <ul className="hv-three">{([[id ? "Dinilai kuat" : "Rated strong", r.strong, "gold"], [id ? "Dinilai sedang" : "Rated middling", r.middle, ""], [id ? "Dinilai lemah" : "Rated weak", r.weak, ""]] as const).map(([name, g, tone]) => <li key={name}><b className={tone}>{pct(g.held)}</b><i><i style={{ width: pct(g.held).replace(",", ".") }} /></i><span>{name}, {num(g.n, id, 0)} {id ? "kejadian" : "cases"}</span></li>)}</ul>
        <p className="hv-fine">{id ? "Bertahan artinya harga masih di luar level yang ditembus, bukan jaminan untung." : "Holding means price is still beyond the broken level. It does not guarantee a profit."}</p>
      </section>
    </div>
  );
}
