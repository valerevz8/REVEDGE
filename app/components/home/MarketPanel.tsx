"use client";

import { useState } from "react";
import { chanceBelow, touchChance } from "../../../lib/risk/math";
import type { AssetRisk } from "../../../lib/risk/risk";
import { judge, type Today } from "../../../lib/today";
import { money, num, say, signed } from "../../lib/copy";
import { verdictName, verdictTone, verdictWhy } from "../../lib/today";
import type { CalendarEvent, Live, Market, Sectors, Suite } from "./types";
import { Term, Waiting, toneOf } from "./ui";
import { useLive } from "./use-live";
import Weather, { useBriefs } from "./Weather";

/** A read of the last minutes to hours. Worded as a move, so it is not mistaken for the 24h direction. */
const MOVE: Record<string, [string, string, string]> = { "EARLY BULLISH": ["Turning up", "Mulai naik", "up"], BULLISH: ["Up", "Naik", "up"], "CONFIRMED BULLISH": ["Strong up", "Naik kuat", "up"], "EARLY BEARISH": ["Turning down", "Mulai turun", "down"], BEARISH: ["Down", "Turun", "down"], "CONFIRMED BEARISH": ["Strong down", "Turun kuat", "down"], "REVERSAL WATCH": ["Possible reversal", "Bisa berbalik", "flat"], "NO EDGE": ["Flat", "Datar", "flat"] };

function followers(market: Market | null, id: boolean): [string, string] {
  if (!market) return ["—", "flat"];
  const of = (s: string) => market.coins.find((c) => c.symbol === s)?.change ?? 0;
  const btc = of("BTC"), eth = of("ETH"), sol = of("SOL"), alts = market.total3Change ?? 0;
  if (btc > 0 && alts > 0.5 && eth >= btc * 0.65) return [id ? "Altcoin ikut naik" : "Altcoins follow", "up"];
  if ((btc > 0 && alts < -0.5) || Math.abs(sol - btc) > 2) return [id ? "Altcoin tidak searah" : "Altcoins diverge", "flat"];
  if (btc < 0 && alts < -0.5 && eth <= 0) return [id ? "Turun bersama BTC" : "Falling with BTC", "down"];
  return [id ? "Campuran" : "Mixed", "flat"];
}
function mainRisk(market: Market | null, next: CalendarEvent | null, id: boolean): [string, string] {
  const btc = market?.coins.find((c) => c.symbol === "BTC")?.change ?? 0, gap = Math.abs(btc - (market?.total3Change ?? btc));
  if (gap >= 2.5) return [id ? "Liquidity sweep" : "Liquidity sweep", "down"];
  if (next && next.utcMs - Date.now() < 24 * 3600_000) return [id ? "Whipsaw saat event" : "Event whipsaw", "down"];
  if (gap >= 1.5) return [id ? "Breakout palsu" : "False breakout", "flat"];
  if (next) return [id ? "Rilis data makro" : "Macro release", "flat"];
  return [id ? "Rendah" : "Low", "up"];
}

/** `risk` and `today` are those of BTC, which this section is about. */
export default function MarketPanel({ suite, failed, live, market, risk, up, today, now, next, events, id }: { suite: Suite | null; failed: boolean; live: Live | null; market: Market | null; risk: AssetRisk | null; /** Chance that BTC ends the next 24 hours higher. */ up: number; today: Today | null; now: number; next: CalendarEvent | null; events: CalendarEvent[]; id: boolean }) {
  const { briefs, failed: noBriefs } = useBriefs();
  const sectors = useLive<Sectors>("/api/sectors", 30_000);
  const [scene, setScene] = useState(1);
  const move = MOVE[live?.result.marketState ?? ""], follow = followers(market, id), danger = mainRisk(market, next, id);
  const verdict = today && now ? judge(today, now) : null;
  const summary = (
    <><Weather briefs={briefs} failed={noBriefs} events={events} id={id} />
    <dl className="hv-facts lead">
      <div><dt>{id ? "Momentum saat ini" : "Moving now"}</dt><dd className={move?.[2]}>{move ? move[id ? 1 : 0] : "—"}</dd></div>
      <div><dt><Term k="breadth">{id ? "Altcoin" : "Altcoins"}</Term></dt><dd className={follow[1]}>{follow[0]}</dd></div>
      <div><dt>{id ? "Risiko utama" : "Main risk"}</dt><dd className={danger[1]}>{danger[0]}</dd></div>
      <div><dt>{id ? "Volatilitas BTC hari ini" : "BTC volatility today"}</dt><dd className={today ? (today.rough >= 1.35 ? "down" : today.rough >= 1 ? "flat" : "up") : ""}>{today ? `${num(today.rough, id)}x normal` : "—"}</dd></div>
    </dl></>
  );
  if (!suite) return <>{summary}<Waiting failed={failed} id={id} lines={6} /></>;

  const { liquidity: l } = suite;
  const price = market?.coins.find((c) => c.symbol === "BTC")?.price;
  const done = suite.checklist.filter((c) => c.ok).length;
  const spot = price ? Math.max(17, Math.min(83, ((l.buySideLevel - price) / Math.max(1, l.buySideLevel - l.sellSideLevel)) * 100)) : 50;
  // The same tested distribution as the chart: where the next 24 hours end, seen from yesterday's high and low.
  const h = risk?.horizons.h24, high = l.buySideLevel, low = l.sellSideLevel, pct = (v: number) => Math.round(v * 100);
  const above = h && price ? pct(1 - chanceBelow(h, up, Math.log(high / price))) : null, under = h && price ? pct(chanceBelow(h, up, Math.log(low / price))) : null;
  const reach = h && price ? [price >= high ? 1 : touchChance(h, high / price - 1, false), price <= low ? 1 : touchChance(h, 1 - low / price, true)].map(pct) : null;
  const ends = above === null || under === null ? null : [
    { name: id ? "Breakout ke atas" : "Breaks out upward", chance: above, note: id ? `BTC berakhir di atas high 24 jam (${money(high, id)}).` : `BTC ends above the 24-hour high (${money(high, id)}).` },
    { name: id ? "Tetap di dalam range" : "Stays in the range", chance: 100 - above - under, note: id ? "BTC berakhir di antara high dan low 24 jam. Termasuk fakeout: sempat tembus, lalu balik masuk." : "BTC ends between the 24-hour high and low. This includes fakeouts, which break a level and come back." },
    { name: id ? "Breakdown ke bawah" : "Breaks down", chance: under, note: id ? `BTC berakhir di bawah low 24 jam (${money(low, id)}).` : `BTC ends below the 24-hour low (${money(low, id)}).` },
  ];
  const wild = verdict && today?.test && (verdict.level === "go" || verdict.level === "care" || verdict.level === "wait") ? today.test.levels[verdict.level] : null;
  const assets: Array<[string, number | null]> = [["BTC", suite.market.btc], ["ETH", suite.market.eth], ["SOL", suite.market.sol], ["TOTAL3", suite.market.total3], [id ? "Nasdaq" : "Nasdaq", suite.market.nasdaq], ["XAU/USD", suite.market.gold], ["DXY", suite.market.dxy], ["US 10Y", suite.market.yields10y]];
  const widest = Math.max(1, ...assets.map(([, v]) => Math.abs(v ?? 0)));
  const sceneTone = ["up", "flat", "down"];

  return (
    <div className="hv-market">
      {summary}
      <div className="hv-cols three">
        <section className="hv-block">
          <h3>{id ? "Trade BTC hari ini?" : "Trade BTC today?"}</h3>
          {verdict && today ? <><p className="hv-big word"><b className={verdictTone(verdict)}>{verdictName(verdict, id)}</b></p><p className="hv-scene">{verdictWhy(verdict, today, now, id)}</p></> : <Waiting failed={false} id={id} lines={2} />}
          {wild && wild.n > 0 && <p className="hv-fine">{id ? `Backtest: di ${wild.n} hari dengan volatilitas setinggi ini, ${pct(wild.wild / wild.n)}% bergerak besar.` : `Backtest: of ${wild.n} days this volatile, ${pct(wild.wild / wild.n)}% moved a lot.`}</p>}
          <h4 className="hv-sub"><Term k="conviction">{id ? "Kondisi sekarang" : "Conditions now"}</Term></h4>
          <ul className="hv-bars">{suite.components.map((c) => <li key={c.name}><span>{say(c.name, id)}</span><i><i style={{ width: `${c.score}%` }} /></i><b>{Math.round(c.score)}</b></li>)}</ul>
        </section>

        <section className="hv-block">
          <h3>{id ? "BTC 24 jam ke depan" : "BTC over the next 24 hours"}</h3>
          {ends ? <>
            <div className="hv-stack" role="group" aria-label={id ? "Pilih skenario" : "Pick an outcome"}>{ends.map((s, i) => <button key={s.name} type="button" className={sceneTone[i]} aria-pressed={i === scene} style={{ flexGrow: Math.max(12, s.chance) }} onClick={() => setScene(i)}>{s.chance}%</button>)}</div>
            <p className="hv-scene"><b className={sceneTone[scene]}>{ends[scene].name}</b>{ends[scene].note}</p>
            <p className="hv-fine">{id ? "Dari model range yang sudah di-backtest." : "From the backtested range model."}</p>
          </> : <Waiting failed={false} id={id} lines={2} />}
        </section>

        <section className="hv-block">
          <h3><Term k="liquidity">{id ? "Likuiditas BTC" : "BTC liquidity"}</Term></h3>
          <div className="hv-ladder">
            <div style={{ top: 0 }}><b>{money(high, id)}</b><span>High 24 {id ? "jam" : "hours"}{reach ? `, ${id ? "peluang tersentuh" : "chance to touch"} ${reach[0]}%` : ""}</span></div>
            {price ? <div className="here" style={{ top: `${spot}%` }}><b>{money(price, id)}</b><span>{id ? "Harga sekarang" : "Price now"}</span></div> : null}
            <div style={{ top: "100%" }}><b>{money(low, id)}</b><span>Low 24 {id ? "jam" : "hours"}{reach ? `, ${id ? "peluang tersentuh" : "chance to touch"} ${reach[1]}%` : ""}</span></div>
          </div>
          <p className="hv-fine">{id ? "Banyak stop loss biasanya ditaruh di sekitar dua level ini." : "Many stop orders usually sit around these two levels."}</p>
        </section>
      </div>

      <div className="hv-cols three">
        <section className="hv-block">
          <h3>{id ? "Gerak 24 jam" : "24-hour moves"}</h3>
          <ul className="hv-diverge">{assets.map(([name, v]) => <li key={name}><span>{name === "TOTAL3" ? <Term k="total3">{name}</Term> : name}</span><i><i className={toneOf(v)} style={{ width: `${(Math.abs(v ?? 0) / widest) * 50}%` }} /></i><b className={toneOf(v)}>{v === null ? "—" : signed(v, id)}</b></li>)}</ul>
          <p className="hv-fine">{say(suite.transmissionRead, id).replace(/ · /g, ", ")}</p>
        </section>

        <section className="hv-block">
          <h3>{id ? "Sektor terkuat" : "Strongest sectors"}</h3>
          {sectors.data ? <ol className="hv-sectors" id="sectors">{sectors.data.sectors.map((s) => <li key={s.name}><div><b>{s.name}</b><em className={toneOf(s.change)}>{signed(s.change, id)}</em></div><i><i style={{ width: `${s.breadth}%` }} /></i><span>{id ? `${s.breadth}% koinnya naik` : `${s.breadth}% of coins up`}. {id ? "Teratas" : "Led by"} {s.leaders.map((c) => c.symbol).join(", ")}</span></li>)}</ol> : <Waiting failed={sectors.failed} id={id} />}
        </section>

        <section className="hv-block">
          <h3>{id ? "Syarat sebelum entry" : "Checks before an entry"}<em>{done}/{suite.checklist.length}</em></h3>
          <ul className="hv-checks">{suite.checklist.map((c) => <li key={c.label} className={c.ok ? "ok" : ""}><i aria-hidden="true" /><span className="hv-sr">{c.ok ? (id ? "Terpenuhi" : "Met") : id ? "Belum" : "Not yet"}: </span>{say(c.label, id)}</li>)}</ul>
          <p className="hv-fine">{id ? "Checklist untuk disiplin, bukan sinyal. Di backtest BTC 122 hari, lolos hampir semua syarat tidak membuat arah lebih akurat." : "A checklist for discipline, not a signal. In a 122-day BTC backtest, meeting nearly all of them did not make direction more accurate."}</p>
        </section>
      </div>
    </div>
  );
}
