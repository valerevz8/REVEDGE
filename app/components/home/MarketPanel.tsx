"use client";

import { useState } from "react";
import { money, num, say, signed } from "../../lib/copy";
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
  if (gap >= 2.5) return [id ? "Sapuan likuiditas" : "Liquidity sweep", "down"];
  if (next && next.utcMs - Date.now() < 24 * 3600_000) return [id ? "Whipsaw saat event" : "Event whipsaw", "down"];
  if (gap >= 1.5) return [id ? "Breakout palsu" : "False breakout", "flat"];
  if (next) return [id ? "Rilis data makro" : "Macro release", "flat"];
  return [id ? "Rendah" : "Low", "up"];
}

export default function MarketPanel({ suite, failed, live, market, next, events, id }: { suite: Suite | null; failed: boolean; live: Live | null; market: Market | null; next: CalendarEvent | null; events: CalendarEvent[]; id: boolean }) {
  const { briefs, failed: noBriefs } = useBriefs();
  const sectors = useLive<Sectors>("/api/sectors", 30_000);
  const [scene, setScene] = useState(1);
  const move = MOVE[live?.result.marketState ?? ""], follow = followers(market, id), risk = mainRisk(market, next, id);
  const summary = (
    <><Weather briefs={briefs} failed={noBriefs} events={events} id={id} />
    <dl className="hv-facts lead">
      <div><dt>{id ? "Gerakan saat ini" : "Moving now"}</dt><dd className={move?.[2]}>{move ? move[id ? 1 : 0] : "—"}</dd></div>
      <div><dt><Term k="breadth">{id ? "Altcoin" : "Altcoins"}</Term></dt><dd className={follow[1]}>{follow[0]}</dd></div>
      <div><dt>{id ? "Risiko utama" : "Main risk"}</dt><dd className={risk[1]}>{risk[0]}</dd></div>
      <div><dt><Term k="tradeability">{id ? "Kelayakan trade" : "Tradeability"}</Term></dt><dd>{suite ? `${suite.decision.tradeability}%` : "—"}</dd></div>
    </dl></>
  );
  if (!suite) return <>{summary}<Waiting failed={failed} id={id} lines={6} /></>;

  const { vex, liquidity: l } = suite;
  const price = market?.coins.find((c) => c.symbol === "BTC")?.price;
  const done = suite.checklist.filter((c) => c.ok).length;
  const spot = price ? Math.max(17, Math.min(83, ((l.buySideLevel - price) / Math.max(1, l.buySideLevel - l.sellSideLevel)) * 100)) : 50;
  const assets: Array<[string, number | null]> = [["BTC", suite.market.btc], ["ETH", suite.market.eth], ["SOL", suite.market.sol], ["TOTAL3", suite.market.total3], [id ? "Nasdaq" : "Nasdaq", suite.market.nasdaq], [id ? "Emas" : "Gold", suite.market.gold], [id ? "Dolar AS" : "US dollar", suite.market.dxy], [id ? "Yield AS" : "US yields", suite.market.yields10y]];
  const widest = Math.max(1, ...assets.map(([, v]) => Math.abs(v ?? 0)));
  const chosen = suite.scenarios[scene];
  const sceneTone = ["up", "flat", "down"];

  return (
    <div className="hv-market">
      {summary}
      <div className="hv-cols three">
        <section className="hv-block">
          <h3><Term k="conviction">{id ? "Skor keyakinan" : "Conviction score"}</Term></h3>
          <p className="hv-big"><b>{vex.score}</b>/100<span className={vex.score >= 75 ? "up" : "flat"}>{say(vex.state, id)}</span></p>
          <ul className="hv-bars">{vex.components.map((c) => <li key={c.name}><span>{say(c.name, id)}</span><i><i style={{ width: `${c.score}%` }} /></i><b>{Math.round(c.score)}</b></li>)}</ul>
        </section>

        <section className="hv-block">
          <h3>{id ? "Tiga kemungkinan reaksi" : "Three possible reactions"}</h3>
          <div className="hv-stack" role="group" aria-label={id ? "Pilih skenario" : "Pick an outcome"}>{suite.scenarios.map((s, i) => <button key={s.id} type="button" className={sceneTone[i]} aria-pressed={i === scene} style={{ flexGrow: Math.max(12, s.probability) }} onClick={() => setScene(i)}>{s.probability}%</button>)}</div>
          <p className="hv-scene"><b className={sceneTone[scene]}>{chosen.id === "WHIPSAW" ? <Term k="whipsaw">{say(chosen.label, id)}</Term> : say(chosen.label, id)}</b>{say(chosen.note, id)}</p>
          <p className="hv-fine">{id ? "Belum diuji ke data historis" : "Not tested on past data"}</p>
        </section>

        <section className="hv-block">
          <h3><Term k="liquidity">{id ? "Likuiditas BTC" : "BTC liquidity"}</Term></h3>
          <div className="hv-ladder">
            <div style={{ top: 0 }}><b>{money(l.buySideLevel, id)}</b><span>{id ? "Stop di atas" : "Stops above"}, {l.buyStops}%</span></div>
            {price ? <div className="here" style={{ top: `${spot}%` }}><b>{money(price, id)}</b><span>{id ? "Harga sekarang" : "Price now"}</span></div> : null}
            <div style={{ top: "100%" }}><b>{money(l.sellSideLevel, id)}</b><span>{id ? "Stop di bawah" : "Stops below"}, {l.sellStops}%</span></div>
          </div>
          <p className="hv-scene"><b className={l.sweepRisk === "HIGH" ? "down" : l.sweepRisk === "LOW" ? "up" : "flat"}><Term k="sweep">{id ? "Risiko sapuan" : "Sweep risk"}</Term>: {say(l.sweepRisk, id).toLowerCase()}</b>{say(suite.decision.trigger, id)}</p>
        </section>
      </div>

      <div className="hv-cols three">
        <section className="hv-block">
          <h3>{id ? "Gerak 24 jam" : "24-hour moves"}</h3>
          <ul className="hv-diverge">{assets.map(([name, v]) => <li key={name}><span>{name === "TOTAL3" ? <Term k="total3">{name}</Term> : name}</span><i><i className={toneOf(v)} style={{ width: `${(Math.abs(v ?? 0) / widest) * 50}%` }} /></i><b className={toneOf(v)}>{v === null ? "—" : signed(v, id)}</b></li>)}</ul>
          <p className="hv-fine">{say(suite.decision.transmissionRead, id).replace(/ · /g, ", ")}</p>
        </section>

        <section className="hv-block">
          <h3>{id ? "Sektor terkuat" : "Strongest sectors"}</h3>
          {sectors.data ? <ol className="hv-sectors" id="sectors">{sectors.data.sectors.map((s) => <li key={s.name}><div><b>{s.name}</b><em className={toneOf(s.change)}>{signed(s.change, id)}</em></div><i><i style={{ width: `${s.breadth}%` }} /></i><span>{id ? `${s.breadth}% koinnya naik` : `${s.breadth}% of coins up`}. {id ? "Teratas" : "Led by"} {s.leaders.map((c) => c.symbol).join(", ")}</span></li>)}</ol> : <Waiting failed={sectors.failed} id={id} />}
        </section>

        <section className="hv-block">
          <h3>{id ? "Syarat sebelum entry" : "Checks before an entry"}<em>{done}/{suite.checklist.length}</em></h3>
          <ul className="hv-checks">{suite.checklist.map((c) => <li key={c.label} className={c.ok ? "ok" : ""}><i aria-hidden="true" /><span className="hv-sr">{c.ok ? (id ? "Terpenuhi" : "Met") : id ? "Belum" : "Not yet"}: </span>{say(c.label, id)}</li>)}</ul>
          <p className="hv-fine">{done >= 7 ? (id ? "Syaratnya cukup. Tetap jaga risiko." : "Enough checks are met. Keep risk controlled.") : id ? `Butuh 7 dari ${suite.checklist.length} sebelum HALVER menyebut setup ini terkonfirmasi.` : `HALVER needs 7 of ${suite.checklist.length} before it calls a setup confirmed.`}</p>
        </section>
      </div>
    </div>
  );
}
