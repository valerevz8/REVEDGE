"use client";

import { useEffect, useRef } from "react";
import { ASSETS, ASSET_KEYS, isPair, price, type Asset } from "../../../lib/assets";
import { nameOf, num, signed } from "../../lib/copy";
import type { Market } from "./types";
import { toneOf } from "./ui";

export type Quote = { price: number; change: number | null };
/** Live price of any asset, wherever the market answer keeps it. */
export function quoteOf(market: Market | null, asset: Asset): Quote | undefined {
  if (!market) return undefined;
  if (asset === "TOTAL2" || asset === "TOTAL3") { const [value, change] = asset === "TOTAL2" ? [market.total2, market.total2Change] : [market.total3, market.total3Change]; return value > 0 ? { price: value, change } : undefined; }
  if (ASSETS[asset].kind === "session") { const q = market.quotes?.[asset as keyof NonNullable<Market["quotes"]>]; return q?.value ? { price: q.value, change: q.changePct } : undefined; }
  const coin = market.coins.find((c) => c.symbol === asset);
  return coin && { price: coin.price, change: coin.change };
}

/** Pick what to look at. The three readings at the end move everything else, but have no risk check of their own. */
export default function Tape({ market, asset, onAsset, id }: { market: Market | null; asset: Asset; onAsset: (asset: Asset) => void; id: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current, on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [asset]);
  const cross = market?.crossAsset;
  const around = ([[id ? "Dolar AS" : "US dollar", cross?.dxy, 2, ""], [id ? "Yield 10 th" : "US 10-year", cross?.yields10y, 2, "%"], ["Nasdaq", cross?.nasdaq, 0, ""]] as const).map(([name, r, digits, unit]) => ({ name, value: r?.value ? num(r.value, id, digits) + unit : "—", change: r?.value ? r.changePct : null }));
  return (
    <div className="hv-tape" ref={strip}>
      <div role="group" aria-label={id ? "Pilih aset" : "Choose an asset"}>
        {ASSET_KEYS.map((key) => { const q = quoteOf(market, key); return (
          <button key={key} type="button" aria-pressed={key === asset} onClick={() => onAsset(key)}><span>{nameOf(key, id)}</span><b>{q ? price(q.price, key, id) : "—"}</b><em className={toneOf(q?.change)}>{q?.change == null ? "—" : signed(q.change, id, isPair(key) ? 2 : 1)}</em></button>
        ); })}
      </div>
      <div className="hv-around">{around.map((r) => <p key={r.name}><span>{r.name}</span><b>{r.value}</b><em className={toneOf(r.change)}>{r.change === null ? "—" : signed(r.change, id)}</em></p>)}</div>
    </div>
  );
}
