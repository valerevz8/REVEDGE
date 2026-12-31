"use client";

import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../../../lib/forecast/forecast";
import type { Breakouts } from "../../../lib/risk/breakout";
import { ASSETS, isAsset, isCoin, type Asset } from "../../../lib/assets";
import type { AssetRisk } from "../../../lib/risk/risk";
import type { Predictions } from "../../../lib/predict/predict";
import { quoteOf, type Span } from "../../lib/chart";
import { nameOf, num, say, signed } from "../../lib/copy";
import { colorStyle, useColors } from "../../lib/colors";
import { usePreferences } from "../Preferences";
import { useGuesses } from "../../lib/guesses";
import { askForCheck, keepAlerts } from "../../lib/push";
import AlertsDialog, { AlertsButton } from "./Alerts";
import Ask from "./Ask";
import BiasStrip from "./Bias";
import Compass from "./Compass";
import DcaPanel from "./Dca";
import EventPanel, { currentEvent, eventType, left } from "./EventPanel";
import FolioPanel from "./Folio";
import GlassBar from "./Glass";
import MapPanel from "./MapPanel";
import MarketPanel from "./MarketPanel";
import NewsPanel, { ago, fresh } from "./NewsPanel";
import Hero, { type Side } from "./Hero";
import Header from "./Header";
import Invest from "./Invest";
import PlanPanel from "./Plan";
import Duel from "./Duel";
import RadarStrip from "./Radar";
import PredictPanel, { callOf, oddsOf } from "./PredictPanel";
import Positions, { Watch, usePositions, type Draft, type Status } from "./Positions";
import RecordPanel from "./RecordPanel";
import ShareDialog from "./ShareDialog";
import Tape from "./Tape";
import TodayStrip from "./Today";
import TrapPanel from "./TrapPanel";
import ValuePanel, { ValueStrip } from "./Value";
import type { DayMap } from "../../../lib/map";
import type { Value } from "../../../lib/value";
import { sideOfBull, type Bias } from "../../../lib/bias";
import { biasName } from "../../lib/bias";
import { holdings, saving } from "../../lib/dca";
import { scoreName } from "../../lib/value";
import type { CalendarEvent, Live, Market, News, Suite } from "./types";
import { named } from "../../../lib/predict/side";
import type { Radar } from "../../../lib/radar";
import type { Today } from "../../../lib/today";
import type { HorizonKey } from "../../../lib/risk/math";
import { Choice, Waiting, moveTab, useIndonesian } from "./ui";
import { useLive, useNow } from "./use-live";

const TRADE = ["plan", "map", "predict", "position", "trap", "event", "news", "market", "record"] as const, INVEST = ["value", "dca", "folio", "map", "event", "news", "market"] as const;
type Tab = (typeof TRADE)[number] | (typeof INVEST)[number];
const TABS: Record<"trade" | "invest", readonly Tab[]> = { trade: TRADE, invest: INVEST };
// Addresses the old page used keep working.
const OLD: Record<string, Tab> = { impact: "news", sectors: "market" };

export default function Home() {
  const id = useIndonesian();
  const now = useNow(30_000);
  const [asset, setAsset] = useState<Asset>("BTC");
  const [tab, setTab] = useState<Tab>("plan");
  const [sharing, setSharing] = useState<{ horizon: HorizonKey; span: Span; calls?: boolean; week?: Record<string, number> } | null>(null);
  const work = useRef<HTMLElement>(null), sheet = useRef<HTMLDivElement>(null);

  const forecast = useLive<Forecast>("/api/halver/forecast", 60_000);
  const risk = useLive<AssetRisk>(`/api/halver/risk?asset=${asset}`, 3 * 60_000);
  const predictions = useLive<Predictions>(`/api/halver/predict?asset=${asset}`, 5 * 60_000);
  const riskBtc = useLive<AssetRisk>("/api/halver/risk?asset=BTC", 3 * 60_000); // releases are measured on BTC
  const today = useLive<Today>(`/api/halver/today?asset=${asset}`, 5 * 60_000);
  const radar = useLive<Radar>(`/api/halver/radar?asset=${asset}`, 5 * 60_000);
  const bias = useLive<Bias>(`/api/halver/bias?asset=${asset}`, 5 * 60_000);
  const [view, setView] = useState<"trade" | "invest">("trade");
  const value = useLive<Value>(view === "invest" && ASSETS[asset].kind !== "basket" ? `/api/halver/value?asset=${asset}` : null, 30 * 60_000);
  const map = useLive<DayMap>("/api/halver/map", 5 * 60_000), pieces = holdings.use().list.length, plan = saving.use();
  const breakouts = useLive<Breakouts>("/api/halver/breakout", 3 * 60_000);
  const elsewhere = useLive<Today>(tab === "market" && asset !== "BTC" ? "/api/halver/today?asset=BTC" : null, 5 * 60_000), todayBtc = asset === "BTC" ? today : elsewhere;
  const [side, setSide] = useState<Side>("none");
  const [context, setContext] = useState("");
  const [lost, setLost] = useState(false);
  const [wish, setWish] = useState<{ horizon: HorizonKey } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const saved = usePositions(), alarms = saved.list.filter((p) => status[p.key]?.tone === "down").length;
  const market = useLive<Market>("/api/market", 15_000);
  const news = useLive<News>("/api/intelligence", 30_000);
  const calendar = useLive<{ events: CalendarEvent[] }>("/api/calendar", 10 * 60_000);
  const events = calendar.data?.events ?? [];
  const event = calendar.data ? currentEvent(events, now || Date.now()) : null;
  const fomc = events.find((e) => /FOMC Decision/i.test(e.title));
  const type = event ? eventType(event.title) : null;
  const live = useLive<Live>(event ? `/api/halver/live?${new URLSearchParams({ eventMs: String(event.utcMs), eventType: type!, ...(type === "FOMC" ? { preset: "fomc" } : {}) })}` : null, 15_000);
  const suite = useLive<Suite>(calendar.data || calendar.failed ? `/api/halver/intelligence${fomc ? `?eventMs=${fomc.utcMs}` : ""}` : null, 15_000);

  const guesses = useGuesses();
  useEffect(() => { keepAlerts(saved.list, guesses, id); }, [saved.list, guesses, id]);
  useEffect(() => { const timer = window.setInterval(askForCheck, 60_000); return () => window.clearInterval(timer); }, []);
  // An alert opens the page on the asset it is about.
  useEffect(() => { const wanted = new URLSearchParams(window.location.search).get("asset"); if (isAsset(wanted)) setAsset(wanted); }, []);
  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1), next = [...TRADE, ...INVEST].find((t) => t === hash) ?? OLD[hash];
      if (!next) return;
      // Each view has its own sections; an address may ask for one of the other view.
      setView((old) => (TABS[old].includes(next) ? old : old === "trade" ? "invest" : "trade")); setTab(next);
      work.current?.scrollIntoView();
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
    // Deep in a long section, a new one would otherwise open halfway down.
    if (work.current && work.current.getBoundingClientRect().top < 0) work.current.scrollIntoView({ behavior: "instant" });
  };

  const look = (next: "trade" | "invest") => { setView(next); if (!TABS[next].includes(tab)) { setTab(TABS[next][0]); window.history.replaceState(null, "", `#${TABS[next][0]}`); } };
  const pick = (next: Asset) => { setAsset(next); document.getElementById("top")?.scrollIntoView({ behavior: "smooth" }); };

  const data = forecast.data?.assets.find((a) => a.asset === asset) ?? null, dataBtc = forecast.data?.assets.find((a) => a.asset === "BTC") ?? null;
  const stories = fresh(news.data);
  const mine = risk.data;
  const broke = breakouts.data?.assets.find((a) => a.asset === asset) ?? null;
  const price = quoteOf(market.data, asset), called = predictions.data?.asset === asset ? predictions.data.spans.h24 : null;
  const report = (key: string, next: Status) => setStatus((old) => (JSON.stringify(old[key]) === JSON.stringify(next) ? old : { ...old, [key]: next }));
  const rupiah = market.data?.quotes?.USDIDR.value ?? null, size = (next: Draft) => { setDraft(next); go("position"); work.current?.scrollIntoView({ behavior: "smooth" }); };
  const sides = map.data?.rows.map((r) => sideOfBull(r.bull[view])) ?? [], bulls = sides.filter((s) => s === "bull").length, bears = sides.filter((s) => s === "bear").length, score = value.data?.asset === asset ? value.data.score : null, lean = bias.data?.asset === asset ? bias.data.bull.trade : null;
  const alts = market.data?.total3Change ?? null;
  const tile: Record<Tab, { name: string; brief: [name: string, state: string]; state: string; tone?: string }> = {
    plan: { name: id ? "Trading plan" : "Trading plan", brief: [id ? "Plan" : "Plan", lean === null ? "–" : biasName(lean, id).split(" ")[0].toLowerCase()], state: lean === null ? "" : biasName(lean, id) },
    map: { name: id ? "Overview" : "Overview", brief: [id ? "Overview" : "Overview", sides.length ? `${bulls}▲ ${bears}▼` : "–"], state: sides.length ? `${bulls} ▲  ${bears} ▼` : "" },
    value: { name: id ? "Valuasi" : "Valuation", brief: [id ? "Valuasi" : "Value", score === null ? "–" : `${score}/100`], state: score === null ? "" : `${scoreName(score, id)}, ${score}/100` },
    dca: { name: id ? "DCA" : "DCA", brief: [id ? "DCA" : "DCA", plan.amount ? `${plan.months / 12} ${id ? "thn" : "yr"}` : id ? "atur" : "set up"], state: plan.amount ? `${plan.unit}${plan.amount}${id ? "/bulan" : "/month"}` : id ? "Atur budgetmu" : "Set your budget" },
    folio: { name: id ? "Portofolio" : "Portfolio", brief: [id ? "Porto" : "Portfolio", pieces ? `${pieces} ${id ? "aset" : "held"}` : id ? "isi" : "fill in"], state: pieces ? `${pieces} ${id ? "aset" : "assets"}` : id ? "Cek risikonya" : "Check its risk" },
    predict: { name: id ? "Prediksi" : "Prediction", brief: [id ? "Prediksi" : "Predict", called === null ? "–" : !named(called.up, called.tested.picked) ? (id ? "netral" : "neutral") : `${called.up >= 0.5 ? "▲" : "▼"} ${oddsOf(called.up, id)}`], state: called === null ? "" : `${callOf(called, id)}, 1D` },
    position: { name: id ? "Posisi" : "Positions", brief: [id ? "Posisi" : "Position", alarms ? `${alarms} ${id ? "cek" : "check"}` : String(saved.list.length)], state: alarms ? (id ? `${alarms} perlu dicek` : `${alarms} to check`) : saved.list.length ? (id ? `${saved.list.length} dipantau, aman` : `${saved.list.length} watched, fine`) : id ? "Hitung dan pantau" : "Size and watch", tone: alarms ? "down" : undefined },
    trap: { name: id ? "Breakout atau fakeout?" : "Breakout or fakeout?", brief: [id ? "Breakout" : "Breakout", broke ? (broke.active ? `${num(broke.active.chance * 100, id, 0)}%` : "–") : "–"], state: !isCoin(asset) ? (id ? "Khusus koin" : "Coins only") : broke ? (broke.active ? `${id ? "Breakout, peluang bertahan" : "Breakout, chance to hold"} ${num(broke.active.chance * 100, id, 0)}%` : id ? "Belum ada breakout" : "No breakout") : "" , tone: broke?.active ? "gold" : undefined },
    event: { name: id ? "Event berikutnya" : "Next event", brief: ["Event", event ? (event.utcMs > now ? left(event.utcMs - now, id).split(" ").slice(0, id ? 2 : 1).join(" ") : id ? "baru rilis" : "just out") : "–"], state: event ? `${type === "MACRO" ? say(event.title, id) : type} ${event.utcMs > now ? `${id ? "dalam" : "in"} ${left(event.utcMs - now, id)}` : id ? "baru rilis" : "just out"}` : calendar.data ? (id ? "Belum ada" : "None soon") : "", tone: event && event.utcMs - now < 24 * 3600_000 ? "gold" : undefined },
    news: { name: id ? "Berita penting" : "Key news", brief: [id ? "Berita" : "News", stories[0] ? `${num(stories[0].impact, id)}/10` : "–"], state: stories[0] ? `${num(stories[0].impact, id)}/10, ${ago(stories[0].publishedAt, id)}` : news.data ? (id ? "Sedang sepi" : "Quiet") : news.failed ? (id ? "Tidak termuat" : "Not loaded") : "" },
    market: { name: id ? "Kondisi market" : "Market conditions", brief: ["Market", alts === null ? "–" : `Alt ${signed(alts, id)}`], state: alts === null ? "" : `TOTAL3 ${signed(alts, id)}` },
    record: { name: id ? "Track record" : "Track record", brief: [id ? "Bukti" : "Proof", mine ? `±${num(mine.horizons.h24.report.error * 100, id)}` : "–"], state: mine ? `${id ? "Rata-rata error" : "Average error"} ${num(mine.horizons.h24.report.error * 100, id)} ${id ? "poin" : "points"}` : "" },
  };

  return (
    <main className="hv" data-no-translate style={colorStyle(useColors(), usePreferences().theme === "dark")}>
      <Header page="data" />
      <h1 className="hv-sr">{id ? "HALVER, data risiko dan arah market" : "HALVER, market risk and direction data"}</h1>
      <div className="shell" id="top"><Tape market={market.data} asset={asset} onAsset={setAsset} id={id} /></div>
      <div className="shell hv-modes">
        <Choice<"trade" | "invest"> label={id ? "Tampilan" : "View"} value={view} onChange={look} options={[{ value: "trade", label: "Trader" }, { value: "invest", label: "Investor" }]} />
        <div className="hv-aids"><AlertsButton id={id} />
        <button type="button" onClick={() => setLost(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z" fill="currentColor" /></svg>{id ? "Lagi bingung?" : "Not sure?"}</button></div>
      </div>
      <section className="shell hv-today"><div className="hv-day">
        <BiasStrip asset={asset} data={bias.data?.asset === asset ? bias.data : null} failed={bias.failed} lens={view} ahead={called ? callOf(called, id) : null} id={id} />
        {view === "trade" && <RadarStrip key={asset} asset={asset} data={radar.data?.asset === asset ? radar.data : null} failed={radar.failed} live={price?.price} onPlan={() => { go("plan"); work.current?.scrollIntoView({ behavior: "smooth" }); }} id={id} />}
        {view === "trade" && now > 0 && <TodayStrip asset={asset} data={today.data?.asset === asset ? today.data : null} failed={today.failed} now={now} list={saved.list} rate={rupiah} live={price?.price} id={id} onBrake={() => { go("position"); work.current?.scrollIntoView({ behavior: "smooth" }); }} />}
        {view === "invest" && <ValueStrip asset={asset} data={value.data?.asset === asset ? value.data : null} failed={value.failed} onOpen={() => { go("value"); work.current?.scrollIntoView({ behavior: "smooth" }); }} id={id} />}
      </div></section>
      {view === "invest" ? <Invest asset={asset} live={price} id={id} /> : data || mine ? (
        <Hero wish={wish} onSize={size} asset={asset} forecast={forecast.data} data={data} risk={mine} breakout={broke} live={price} side={side} onSide={setSide} onShare={setSharing} onContext={setContext} waiting={isCoin(asset) && !forecast.data && !forecast.failed} next={event && event.utcMs > now && now ? `${type === "MACRO" ? say(event.title, id) : type}, ${left(event.utcMs - now, id).split(" ").slice(0, id ? 2 : 1).join(" ")}` : ""} id={id} />
      ) : (
        <section className="shell hv-desk"><div className="hv-hero-wait"><Waiting failed={risk.failed && (forecast.failed || !isCoin(asset))} id={id} lines={8} /></div></section>
      )}


      <section className="shell hv-work" ref={work}>
        <GlassBar panel={sheet}>
        <div className="hv-tabs" role="tablist" aria-label={id ? "Bagian" : "Sections"}>
          {TABS[view].map((key, i) => (
            <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls="hv-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => go(key)}
              onKeyDown={(e) => moveTab(e, i, TABS[view].length, (n) => { go(TABS[view][n]); document.getElementById(`tab-${TABS[view][n]}`)?.focus(); })}>
              <b><i>{tile[key].brief[0]}</i><em>{tile[key].name}</em></b><span className={tile[key].tone}><i>{tile[key].brief[1]}</i><em>{tile[key].state || "\u00a0"}</em></span>
            </button>
          ))}
        </div>
        </GlassBar>
        <div className="hv-panel" ref={sheet} role="tabpanel" id="hv-panel" aria-labelledby={`tab-${tab}`}>
          {/* The guess stands on top of whatever opens first, in both views. The prediction tab brings its own. */}
          {(tab === "plan" || tab === "value") && now > 0 && <Duel key={asset} asset={asset} up={called?.up ?? null} live={price?.price} now={now} id={id} />}
          {tab === "plan" ? <PlanPanel asset={asset} live={price?.price} risk={mine} today={today.data?.asset === asset ? today.data : null} bias={bias.data?.asset === asset ? bias.data : null} list={saved.list} rate={rupiah} now={now} onSize={size} id={id} />
            : tab === "map" ? <MapPanel data={map.data} failed={map.failed} market={market.data} lens={view} now={now} asset={asset} onAsset={pick} id={id} />
            : tab === "value" ? <ValuePanel asset={asset} data={value.data?.asset === asset ? value.data : null} failed={value.failed} live={price?.price} id={id} />
            : tab === "dca" ? <DcaPanel key={asset} asset={asset} value={value.data?.asset === asset ? value.data : null} failed={value.failed} live={price?.price} rate={rupiah} now={now} id={id} />
            : tab === "folio" ? <FolioPanel asset={asset} id={id} />
            : tab === "predict" ? <PredictPanel asset={asset} data={predictions.data} live={price?.price} clockNow={now} failed={predictions.failed} onAsset={setAsset} onShare={(horizon) => setSharing({ horizon, span: "3", calls: true })} id={id} />
            : tab === "position" ? <Positions asset={asset} draft={draft} risk={mine} market={market.data} list={saved.list} status={status} onAdd={saved.add} onRemove={saved.remove} onShare={(week) => setSharing({ horizon: "h24", span: "3", week })} id={id} />
            : tab === "trap" ? <TrapPanel data={breakouts.data} failed={breakouts.failed} asset={asset} price={price?.price} change={price?.change ?? undefined} id={id} />
            : tab === "event" ? (calendar.data ? <EventPanel events={events} live={live.data} liveFailed={live.failed} risk={riskBtc.data} forecast={dataBtc} id={id} /> : <Waiting failed={calendar.failed} id={id} lines={6} />)
            : tab === "news" ? <NewsPanel news={news.data} failed={news.failed} id={id} />
            : tab === "market" ? <MarketPanel suite={suite.data} failed={suite.failed} live={live.data} market={market.data} risk={riskBtc.data} up={dataBtc?.up ?? 0.5} today={todayBtc.data?.asset === "BTC" ? todayBtc.data : null} now={now} next={event} events={events} id={id} />
            : <RecordPanel asset={asset} risk={mine} id={id} />}
        </div>
      </section>

      <footer className="shell hv-foot"><p>{id ? "Informasi market, bukan saran keuangan." : "Market information, not financial advice."}</p><p><a href="/guide#privasi">{id ? "Privasi" : "Privacy"}</a> · <a href="/guide#ketentuan">{id ? "Ketentuan" : "Terms of use"}</a></p><p>Binance, Yahoo Finance, Swissquote. <a href="https://www.coingecko.com" target="_blank" rel="noopener">Data provided by CoinGecko</a></p></footer>
      <Ask asset={asset} data={{ asset, forecast: data ?? undefined, risk: mine ?? undefined, breakout: broke ?? undefined, report: breakouts.data?.report, events, price: price?.price, change: price?.change ?? undefined }} context={context} id={id} />
      {saved.list.map((p) => <Watch key={p.key} position={p} market={market.data} id={id} onStatus={report} />)}
      <AlertsDialog asset={asset} watched={saved.list.length} id={id} />
      {lost && <Compass asset={asset} risk={mine} forecast={data} breakout={broke} price={price?.price} id={id} onClose={() => setLost(false)} onOpen={(next, horizon) => { look("trade"); setSide(next); setWish({ horizon }); }} />}
      {sharing && <ShareDialog asset={asset} {...sharing} id={id} onClose={() => setSharing(null)} />}
    </main>
  );
}
