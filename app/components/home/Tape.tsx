"use client";

import { useEffect, useRef } from "react";
import { GROUPS, groupOf, isPair, price, type Asset, type Group } from "../../../lib/assets";
import { quoteOf } from "../../lib/chart";
import { nameOf, num, signed } from "../../lib/copy";
import type { Market } from "./types";
import { Choice, toneOf } from "./ui";

/** Pick a group, then what to look at. The US 10-year yield moves everything else, but has no risk check of its own. */
export default function Tape({ market, asset, onAsset, id }: { market: Market | null; asset: Asset; onAsset: (asset: Asset) => void; id: boolean }) {
  const strip = useRef<HTMLDivElement>(null), group = groupOf(asset);
  // Coming back to a group opens the asset that was last seen there.
  const last = useRef<Partial<Record<Group, Asset>>>({});
  last.current[group] = asset;
  useEffect(() => {
    const box = strip.current, on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [asset]);
  const cross = market?.crossAsset;
  const yields = cross?.yields10y, change = yields?.value ? yields.changePct : null;
  return (
    <div className="hv-prices">
      <Choice<Group> label={id ? "Kelompok aset" : "Asset group"} value={group} onChange={(next) => onAsset(last.current[next] ?? GROUPS[next][0])} options={[{ value: "crypto", label: "Crypto" }, { value: "forex", label: "Forex" }, { value: "index", label: id ? "Indeks" : "Indices" }]} />
      <div className="hv-tape" ref={strip}>
        <div role="group" aria-label={id ? "Pilih aset" : "Choose an asset"}>
          {GROUPS[group].map((key: Asset) => { const q = quoteOf(market, key); return (
            <button key={key} type="button" aria-pressed={key === asset} onClick={() => onAsset(key)}><span>{nameOf(key, id)}</span><b>{q ? price(q.price, key, id) : "—"}</b><em className={toneOf(q?.change)}>{q?.change == null ? "—" : signed(q.change, id, isPair(key) || key === "DXY" ? 2 : 1)}</em></button>
          ); })}
        </div>
        {group === "index" && <div className="hv-around"><p><span>{id ? "Yield 10 th" : "US 10-year"}</span><b>{yields?.value ? `${num(yields.value, id, 2)}%` : "—"}</b><em className={toneOf(change)}>{change === null ? "—" : signed(change, id)}</em></p></div>}
      </div>
    </div>
  );
}
