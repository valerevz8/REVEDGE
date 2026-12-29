"use client";

import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../../../lib/forecast/forecast";
import type { Breakouts } from "../../../lib/risk/breakout";
import { isCoin, type Asset } from "../../../lib/assets";
import type { AssetRisk } from "../../../lib/risk/risk";
import { num, say } from "../../lib/copy";
import { HeaderPreferences } from "../Preferences";
import Ask from "./Ask";
import EventPanel, { currentEvent, eventType, left } from "./EventPanel";
import MarketPanel from "./MarketPanel";
import NewsPanel, { ago, fresh } from "./NewsPanel";
import Hero, { type Side } from "./Hero";
import Pro from "./Pro";
import RecordPanel from "./RecordPanel";
import ShareDialog from "./ShareDialog";
import Tape, { quoteOf } from "./Tape";
import TrapPanel from "./TrapPanel";
import type { CalendarEvent, Live, Market, News, Suite } from "./types";
import { Waiting, moveTab, useIndonesian } from "./ui";
import { useLive, useNow } from "./use-live";

const TABS = ["trap", "event", "news", "market", "record"] as const;
type Tab = (typeof TABS)[number];
// Addresses the old page used keep working.
const OLD: Record<string, Tab> = { impact: "news", sectors: "market" };

export default function Home() {
  const id = useIndonesian();
  const now = useNow(30_000);
  const [asset, setAsset] = useState<Asset>("BTC");
  const [tab, setTab] = useState<Tab>("trap");
  const [sharing, setSharing] = useState(false);
  const work = useRef<HTMLElement>(null);

  const forecast = useLive<Forecast>("/api/halver/forecast", 60_000);
  const risk = useLive<AssetRisk>(`/api/halver/risk?asset=${asset}`, 3 * 60_000);
  const riskBtc = useLive<AssetRisk>("/api/halver/risk?asset=BTC", 3 * 60_000); // releases are measured on BTC
  const breakouts = useLive<Breakouts>("/api/halver/breakout", 3 * 60_000);
  const [side, setSide] = useState<Side>("none");
  const [context, setContext] = useState("");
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

  const data = forecast.data?.assets.find((a) => a.asset === asset) ?? null, dataBtc = forecast.data?.assets.find((a) => a.asset === "BTC") ?? null;
  const stories = fresh(news.data);
  const mine = risk.data;
  const broke = breakouts.data?.assets.find((a) => a.asset === asset) ?? null;
  const price = quoteOf(market.data, asset);
  const tile: Record<Tab, { name: string; brief: [name: string, state: string]; state: string; tone?: string }> = {
    trap: { name: id ? "Asli atau jebakan?" : "Real or trap?", brief: [id ? "Jebakan" : "Trap", broke ? (broke.active ? `${num(broke.active.chance * 100, id, 0)}%` : id ? "tenang" : "quiet") : "–"], state: !isCoin(asset) ? (id ? "Khusus koin" : "Coins only") : broke ? (broke.active ? `${id ? "Tembusan, peluang bertahan" : "Break, chance to hold"} ${num(broke.active.chance * 100, id, 0)}%` : id ? "Belum ada tembusan" : "No breakout") : "" , tone: broke?.active ? "gold" : undefined },
    event: { name: id ? "Event berikutnya" : "Next event", brief: ["Event", event ? (event.utcMs > now ? left(event.utcMs - now, id).split(" ").slice(0, id ? 2 : 1).join(" ") : id ? "baru rilis" : "just out") : "–"], state: event ? `${type === "MACRO" ? say(event.title, id) : type} ${event.utcMs > now ? `${id ? "dalam" : "in"} ${left(event.utcMs - now, id)}` : id ? "baru rilis" : "just out"}` : calendar.data ? (id ? "Belum ada" : "None soon") : "", tone: event && event.utcMs - now < 24 * 3600_000 ? "gold" : undefined },
    news: { name: id ? "Berita penting" : "Key news", brief: [id ? "Berita" : "News", stories[0] ? `${num(stories[0].impact, id)}/10` : "–"], state: stories[0] ? `${num(stories[0].impact, id)}/10, ${ago(stories[0].publishedAt, id)}` : news.data ? (id ? "Sedang sepi" : "Quiet") : news.failed ? (id ? "Tidak termuat" : "Not loaded") : "" },
    market: { name: id ? "Kondisi market" : "Market conditions", brief: ["Market", suite.data ? `${suite.data.vex.score}/100` : "–"], state: suite.data ? `${suite.data.vex.score}/100, ${say(suite.data.vex.state, id).toLowerCase()}` : "" },
    record: { name: id ? "Rekam jejak" : "Track record", brief: [id ? "Bukti" : "Proof", mine ? `±${num(mine.horizons.h24.report.error * 100, id)}` : "–"], state: mine ? `${id ? "Meleset rata-rata" : "Off by"} ${num(mine.horizons.h24.report.error * 100, id)} ${id ? "poin" : "points"}` : "" },
  };

  return (
    <main className="hv" data-no-translate>
      <header className="shell nav">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <a className="brand" href="/" aria-label="HALVER"><img src="/halver-logo.png" alt="HALVER" width="138" height="39" /></a>
        <nav className="navlinks"><a href="/" className="active-nav">{id ? "Cek risiko" : "Check risk"}</a><a href="#ask">{id ? "Tanya HALVER" : "Ask HALVER"}</a><a href="/calendar">{id ? "Kalender Event" : "Event Calendar"}</a><a href="#record">{id ? "Rekam jejak" : "Track record"}</a><a href="#pro">Pro</a></nav>
        <div className="navright"><HeaderPreferences /><a className="probtn" href="#pro">Go Pro</a></div>
      </header>

      <div className="shell hv-hero-top" id="top">
        <h1>{id ? "Tahu risikonya sebelum ambil posisi." : "Know the risk before you take the trade."}</h1>
        <p>{id ? "Pilih aset dan posisimu. HALVER mencocokkannya dengan ribuan hari yang benar-benar terjadi." : "Pick an asset and your position. HALVER checks it against thousands of days that really happened."}</p>
        <Tape market={market.data} asset={asset} onAsset={setAsset} id={id} />
      </div>
      {data || mine ? (
        <Hero asset={asset} forecast={forecast.data} data={data} risk={mine} breakout={broke} live={price} side={side} onSide={setSide} onShare={() => setSharing(true)} onContext={setContext} id={id} />
      ) : (
        <section className="hv-hero"><div className="shell hv-hero-wait"><Waiting failed={risk.failed && (forecast.failed || !isCoin(asset))} id={id} lines={8} /></div></section>
      )}

      <div className="shell"><Ask asset={asset} data={{ asset, forecast: data ?? undefined, risk: mine ?? undefined, breakout: broke ?? undefined, report: breakouts.data?.report, events, price: price?.price, change: price?.change ?? undefined }} context={context} id={id} /></div>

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
          {tab === "trap" ? <TrapPanel data={breakouts.data} failed={breakouts.failed} asset={asset} price={price?.price} change={price?.change ?? undefined} id={id} />
            : tab === "event" ? (calendar.data ? <EventPanel events={events} live={live.data} liveFailed={live.failed} risk={riskBtc.data} forecast={dataBtc} id={id} /> : <Waiting failed={calendar.failed} id={id} lines={6} />)
            : tab === "news" ? <NewsPanel news={news.data} failed={news.failed} id={id} />
            : tab === "market" ? <MarketPanel suite={suite.data} failed={suite.failed} live={live.data} market={market.data} next={event} id={id} />
            : <RecordPanel asset={asset} risk={mine} id={id} />}
        </div>
      </section>

      <Pro id={id} />
      <footer className="shell hv-foot"><p>{id ? "Informasi market, bukan saran keuangan. Keputusan akhir tetap di tanganmu." : "Market information, not financial advice. You make the final call."}</p><p>{id ? "HALVER, produk ekosistem REVE. Data dari Binance, CoinGecko, dan Yahoo Finance." : "HALVER, a REVE ecosystem product. Data from Binance, CoinGecko and Yahoo Finance."}</p></footer>
      {sharing && data && <ShareDialog asset={asset} id={id} onClose={() => setSharing(false)} />}
    </main>
  );
}
