"use client";

import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../../../lib/forecast/forecast";
import { num, say } from "../../lib/copy";
import { HeaderPreferences } from "../Preferences";
import EventPanel, { currentEvent, eventType, left } from "./EventPanel";
import MarketPanel from "./MarketPanel";
import NewsPanel, { ago, fresh } from "./NewsPanel";
import PriceChart from "./PriceChart";
import RecordPanel from "./RecordPanel";
import ShareDialog from "./ShareDialog";
import Ticker from "./Ticker";
import type { CalendarEvent, Live, Market, News, Suite } from "./types";
import { Choice, Waiting, moveTab, useIndonesian } from "./ui";
import { useLive, useNow } from "./use-live";
import Verdict from "./Verdict";

type Asset = "BTC" | "ETH";
const TABS = ["event", "news", "market", "record"] as const;
type Tab = (typeof TABS)[number];
// Addresses the old page used keep working.
const OLD: Record<string, Tab> = { impact: "news", sectors: "market" };

export default function Home() {
  const id = useIndonesian();
  const now = useNow(30_000);
  const [asset, setAsset] = useState<Asset>("BTC");
  const [tab, setTab] = useState<Tab>("event");
  const [sharing, setSharing] = useState(false);
  const work = useRef<HTMLElement>(null);

  const forecast = useLive<Forecast>("/api/halver/forecast", 60_000);
  const market = useLive<Market>("/api/market", 15_000);
  const news = useLive<News>("/api/intelligence", 30_000);
  const calendar = useLive<{ events: CalendarEvent[] }>("/api/calendar", 10 * 60_000);
  const events = calendar.data?.events ?? [];
  const event = calendar.data ? currentEvent(events, now || Date.now()) : null;
  const fomc = events.find((e) => /FOMC Decision/i.test(e.title));
  const type = event ? eventType(event.title) : null;
  const live = useLive<Live>(event ? `/api/halver/live?${new URLSearchParams({ eventMs: String(event.utcMs), eventType: type!, ...(type === "FOMC" ? { preset: "fomc" } : {}) })}` : null, 15_000);
  const suite = useLive<Suite>(calendar.data || calendar.failed ? `/api/halver/intelligence${fomc ? `?eventMs=${fomc.utcMs}` : ""}` : null, 15_000);

  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1), next = (TABS as readonly string[]).includes(hash) ? (hash as Tab) : OLD[hash];
      if (!next) return;
      setTab(next);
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

  const data = forecast.data?.assets.find((a) => a.asset === asset);
  const stories = fresh(news.data);
  const soon = event && event.utcMs - now < 25 * 3600_000 ? { title: say(event.title, id), utcMs: event.utcMs } : null;
  const tile: Record<Tab, { name: string; brief: [name: string, state: string]; state: string; tone?: string }> = {
    event: { name: id ? "Event berikutnya" : "Next event", brief: ["Event", event ? (event.utcMs > now ? left(event.utcMs - now, id).split(" ").slice(0, id ? 2 : 1).join(" ") : id ? "baru rilis" : "just out") : "–"], state: event ? `${type === "MACRO" ? say(event.title, id) : type} ${event.utcMs > now ? `${id ? "dalam" : "in"} ${left(event.utcMs - now, id)}` : id ? "baru rilis" : "just out"}` : calendar.data ? (id ? "Belum ada" : "None soon") : "", tone: event && event.utcMs - now < 24 * 3600_000 ? "gold" : undefined },
    news: { name: id ? "Berita penting" : "Key news", brief: [id ? "Berita" : "News", stories[0] ? `${num(stories[0].impact, id)}/10` : "–"], state: stories[0] ? `${num(stories[0].impact, id)}/10, ${ago(stories[0].publishedAt, id)}` : news.data ? (id ? "Sedang sepi" : "Quiet") : news.failed ? (id ? "Tidak termuat" : "Not loaded") : "" },
    market: { name: id ? "Kondisi market" : "Market conditions", brief: ["Market", suite.data ? `${suite.data.vex.score}/100` : "–"], state: suite.data ? `${suite.data.vex.score}/100, ${say(suite.data.vex.state, id).toLowerCase()}` : "" },
    record: { name: id ? "Rekam jejak" : "Track record", brief: [id ? "Rekam jejak" : "Record", data ? `${num(data.test.range.covered * 100, id, 0)}% ${id ? "tepat" : "right"}` : "–"], state: data ? `${id ? "Rentang tepat" : "Range right"} ${num(data.test.range.covered * 100, id, 0)}%` : "" },
  };

  return (
    <main className="hv" data-no-translate>
      <header className="shell nav">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <a className="brand" href="/" aria-label="HALVER"><img src="/halver-logo.png" alt="HALVER" width="138" height="39" /></a>
        <nav className="navlinks"><a href="/" className="active-nav">{id ? "Prediksi" : "Forecast"}</a><a href="/calendar">{id ? "Kalender Event" : "Event Calendar"}</a><a href="#record">{id ? "Rekam jejak" : "Track record"}</a><a href="#pro">Pro</a></nav>
        <div className="navright"><HeaderPreferences /><a className="probtn" href="#pro">Go Pro</a></div>
      </header>

      <section className="shell hv-top" id="top">
        <div className="hv-intro">
          <h1>{id ? "Saring kebisingannya. Temukan yang penting." : "Cut through the noise. Find what matters."}</h1>
          <Choice<Asset> label={id ? "Koin" : "Coin"} value={asset} onChange={setAsset} options={[{ value: "BTC", label: "BTC" }, { value: "ETH", label: "ETH" }]} />
        </div>
        {data && forecast.data ? (
          <div className="hv-forecast">
            <PriceChart data={data} closedAt={forecast.data.candleClosedAt} live={market.data?.coins.find((c) => c.symbol === asset)} event={soon} id={id} />
            <Verdict data={data} forecast={forecast.data} id={id} onShare={() => setSharing(true)} />
          </div>
        ) : <div className="hv-forecast wait"><Waiting failed={forecast.failed} id={id} lines={7} /></div>}
      </section>

      <div className="shell"><Ticker market={market.data} id={id} /></div>

      <section className="shell hv-work" ref={work}>
        <div className="hv-tabs" role="tablist" aria-label={id ? "Bagian" : "Sections"}>
          {TABS.map((key, i) => (
            <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls="hv-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => go(key)}
              onKeyDown={(e) => moveTab(e, i, TABS.length, (n) => { go(TABS[n]); document.getElementById(`tab-${TABS[n]}`)?.focus(); })}>
              <b><i>{tile[key].brief[0]}</i><em>{tile[key].name}</em></b><span className={tile[key].tone}><i>{tile[key].brief[1]}</i><em>{tile[key].state || "\u00a0"}</em></span>
            </button>
          ))}
        </div>
        <div className="hv-panel" role="tabpanel" id="hv-panel" aria-labelledby={`tab-${tab}`}>
          {tab === "event" ? (calendar.data ? <EventPanel events={events} live={live.data} liveFailed={live.failed} id={id} /> : <Waiting failed={calendar.failed} id={id} lines={6} />)
            : tab === "news" ? <NewsPanel news={news.data} failed={news.failed} id={id} />
            : tab === "market" ? <MarketPanel suite={suite.data} failed={suite.failed} live={live.data} market={market.data} next={event} id={id} />
            : <RecordPanel asset={asset} id={id} />}
        </div>
      </section>

      <section className="shell hv-pro" id="pro">
        <div><h2>HALVER Pro</h2><p>{id ? "Watchlist pribadi, dampak yang disesuaikan, alert khusus, dan sinyal sektor lebih dalam. Yang gratis tetap terbuka." : "Personal watchlist, tailored impact, custom alerts and deeper sector signals. What is free stays open."}</p></div>
        <span>{id ? "Segera hadir" : "Coming soon"}</span>
      </section>
      <footer className="shell hv-foot"><p>{id ? "Informasi market, bukan saran keuangan. Keputusan akhir tetap di tanganmu." : "Market information, not financial advice. You make the final call."}</p><p>{id ? "HALVER, produk ekosistem REVE. Data dari Binance, CoinGecko, dan Yahoo Finance." : "HALVER, a REVE ecosystem product. Data from Binance, CoinGecko and Yahoo Finance."}</p></footer>
      {sharing && data && <ShareDialog asset={asset} id={id} onClose={() => setSharing(false)} />}
    </main>
  );
}
