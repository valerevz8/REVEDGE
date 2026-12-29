"use client";

import { big, money, num, signed } from "../../lib/copy";
import type { Market } from "./types";
import { Term, toneOf } from "./ui";

export default function Ticker({ market, id }: { market: Market | null; id: boolean }) {
  const cross = market?.crossAsset;
  const other = (r?: { value: number | null; changePct: number }) => (r && r.value !== null ? r : null);
  const dxy = other(cross?.dxy), ten = other(cross?.yields10y), nasdaq = other(cross?.nasdaq);
  const rows: Array<{ name: string; value: string; change: number | null }> = [
    ...["BTC", "ETH", "SOL"].map((symbol) => { const coin = market?.coins.find((c) => c.symbol === symbol); return { name: symbol, value: coin ? money(coin.price, id) : "—", change: coin?.change ?? null }; }),
    { name: "TOTAL2", value: market?.total2 ? big(market.total2, id) : "—", change: market?.total2 ? market.total2Change : null },
    { name: "TOTAL3", value: market?.total3 ? big(market.total3, id) : "—", change: market?.total3 ? market.total3Change : null },
    { name: id ? "Dolar AS" : "US dollar", value: dxy ? num(dxy.value!, id, 2) : "—", change: dxy?.changePct ?? null },
    { name: id ? "Yield AS 10 th" : "US 10-year", value: ten ? `${num(ten.value!, id, 2)}%` : "—", change: ten?.changePct ?? null },
    { name: "Nasdaq", value: nasdaq ? num(nasdaq.value!, id, 0) : "—", change: nasdaq?.changePct ?? null },
    { name: id ? "Emas" : "Gold", value: "", change: market?.goldChange ?? null },
  ];
  return (
    <div className="hv-ticker" role="region" aria-label={id ? "Harga market sekarang" : "Market prices now"} tabIndex={0}>
      {rows.map((row) => (
        <div key={row.name}>
          <span>{row.name.startsWith("TOTAL") ? <Term k="total3">{row.name}</Term> : row.name}</span>
          {row.value && <b>{row.value}</b>}
          <em className={toneOf(row.change)}>{row.change === null ? "—" : signed(row.change, id)}</em>
        </div>
      ))}
    </div>
  );
}
