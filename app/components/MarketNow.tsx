"use client";

import { useEffect, useState } from "react";
import { sharedFetch } from "../lib/shared-fetch";

type MarketCoin = { symbol: string; price: number; change: number; sparkline?: number[] };
type MarketData = { dataAt?: string | null; coins: MarketCoin[]; total2: number; total2Change: number | null; total3: number; total3Change: number | null };

const fallback: MarketData = {
  coins: [
    { symbol: "BTC", price: 0, change: 0, sparkline: [] },
    { symbol: "ETH", price: 0, change: 0, sparkline: [] },
    { symbol: "SOL", price: 0, change: 0, sparkline: [] },
  ],
  total2: 0,
  total2Change: 0,
  total3: 0,
  total3Change: 0,
};

function formatPrice(price: number) {
  if (!price) return "—";
  if (price >= 1000) return `$${price.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (price >= 1) return `$${price.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${price.toLocaleString(undefined, { maximumFractionDigits: 5 })}`;
}

function formatCap(value: number) {
  if (!value) return "—";
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  return `$${(value / 1e9).toFixed(0)}B`;
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <div className="muted">—</div>;
  return <div className={value >= 0 ? "up" : "down"}>{value >= 0 ? "+" : ""}{value.toFixed(2)}%</div>;
}

function Sparkline({ values, positive }: { values?: number[]; positive: boolean }) {
  if (!values || values.length < 2) return <span className="spark-empty" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 100;
    const y = 30 - ((value - min) / range) * 25;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg className={`sparkline ${positive ? "" : "spark-down"}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function MarketNow() {
  const [market, setMarket] = useState(fallback);
  const [updated, setUpdated] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await sharedFetch("/api/market");
        if (!res.ok) throw new Error("market request failed");
        const data = await res.json();
        if (mounted) {
          setMarket(data);
          setUpdated(true);
          setFailed(false);
        }
      } catch {
        // Keep the last good snapshot rather than showing invented values.
        if (mounted) setFailed(true);
      }
    };
    load();
    const timer = setInterval(load, 15000);
    return () => { mounted = false; clearInterval(timer); };
  }, []);

  // LIVE is a claim about the prices, so it depends on when they were observed.
  const observedAt = Date.parse(market.dataAt ?? "");
  const stale = failed || (Number.isFinite(observedAt) && Date.now() - observedAt > 10 * 60 * 1000);
  const badge = !updated ? (failed ? "DATA UNAVAILABLE" : "CONNECTING") : stale ? "DELAYED" : "● LIVE · 15s";
  const rows = [
    ...market.coins.map((coin) => ({ symbol: coin.symbol, price: formatPrice(coin.price), change: coin.price ? coin.change : null, sparkline: coin.sparkline })),
    { symbol: "TOTAL2", price: formatCap(market.total2), change: market.total2 ? market.total2Change : null, sparkline: [] },
    { symbol: "TOTAL3", price: formatCap(market.total3), change: market.total3 ? market.total3Change : null, sparkline: [] },
  ];

  return (
    <div className="market" id="market">
      <div className="markethead">
        <span className="label">Market Pulse</span>
        <span className="regime" style={updated && !stale ? undefined : { color: "var(--yellow)" }}>{badge}</span>
      </div>
      <div className="coins">
        {rows.map((row) => (
          <div className="coin" key={row.symbol}>
            <b>{row.symbol}</b>
            <strong>{row.price}</strong>
            <Sparkline values={row.sparkline} positive={(row.change ?? 0) >= 0} />
            <Change value={row.change} />
          </div>
        ))}
      </div>
    </div>
  );
}
