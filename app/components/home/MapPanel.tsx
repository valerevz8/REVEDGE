"use client";

import type { CSSProperties } from "react";
import { GROUPS, type Asset, type Group } from "../../../lib/assets";
import { sideOfBull, type Lens } from "../../../lib/bias";
import type { DayMap, MapRow } from "../../../lib/map";
import { judge } from "../../../lib/today";
import { biasName, biasTone } from "../../lib/bias";
import { quoteOf } from "../../lib/chart";
import { price as priceText } from "../../../lib/assets";
import { nameOf, num, signed } from "../../lib/copy";
import { verdictName, verdictTone } from "../../lib/today";
import { scoreName } from "../../lib/value";
import type { Market } from "./types";
import { Waiting, toneOf } from "./ui";

/** Every market on one screen: which way it leans, whether today suits trading it, and what changed since yesterday. */
export default function MapPanel({ data, failed, market, lens, now, asset, onAsset, id }: { data: DayMap | null; failed: boolean; market: Market | null; lens: Lens; now: number; asset: Asset; onAsset: (asset: Asset) => void; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b);
  if (!data || !now) return <Waiting failed={failed} id={id} lines={10} />;
  const { rows } = data, count = (side: string) => rows.filter((r) => sideOfBull(r.bull[lens]) === side).length, bulls = count("bull"), bears = count("bear"), evens = rows.length - bulls - bears;
  const open = rows.flatMap((r) => (r.day && judge(r.day, now).level !== "closed" ? [{ asset: r.asset, rough: r.day.rough }] : [])).sort((a, b) => a.rough - b.rough), calm = open[0], wild = open.at(-1);
  const turned = rows.filter((r) => { const before = r.past[lens].at(-2); return before !== undefined && sideOfBull(before) !== sideOfBull(r.bull[lens]); });
  const cheap = rows.flatMap((r) => (r.score === null ? [] : [{ asset: r.asset, score: r.score }])).sort((a, b) => a.score - b.score), names = (list: Array<{ asset: Asset }>) => list.map((r) => nameOf(r.asset, id)).join(", ");
  const line = (r: MapRow) => {
    const bull = r.bull[lens], q = quoteOf(market, r.asset), v = r.day && judge(r.day, now), before = r.past[lens].at(-2), changed = before !== undefined && sideOfBull(before) !== sideOfBull(bull);
    return (
      <tr key={r.asset} aria-current={r.asset === asset ? "true" : undefined} onClick={() => onAsset(r.asset)}>
        <th scope="row"><button type="button" onClick={(e) => { e.stopPropagation(); onAsset(r.asset); }}>{nameOf(r.asset, id)}</button><small>{q ? priceText(q.price, r.asset, id) : ""}</small></th>
        <td className={`wide ${toneOf(q?.change)}`}>{q?.change == null ? "–" : signed(q.change, id, Math.abs(q.change) < 1 ? 2 : 1)}</td>
        <td><b className={biasTone(bull)}>{biasName(bull, id)}</b><small>{changed ? `${t("kemarin", "was")} ${biasName(before, id)}` : t("sama seperti kemarin", "same as yesterday")}</small></td>
        <td className="wide" aria-hidden="true"><span className="hv-map-days">{r.past[lens].map((p, i) => <i key={i} className={biasTone(p)} data-up={p >= 0.5} style={{ "--size": `${Math.max(6, Math.abs(p - 0.5) * 100)}%` } as CSSProperties} />)}</span></td>
        {lens === "trade" ? <td>{v ? <><b className={verdictTone(v)}>{verdictName(v, id)}</b><small>{t("volatilitas", "volatility")} {num(r.day!.rough, id)}x</small></> : "–"}</td>
          : <td>{r.score === null ? "–" : <><b>{scoreName(r.score, id)}</b><small>{r.score} {t("dari 100", "of 100")}</small></>}</td>}
      </tr>
    );
  };
  return (
    <div className="hv-map">
      <div className="hv-map-top">
        <h2>{bulls > rows.length / 2 ? t("Mayoritas market bullish", "Most markets are bullish") : bears > rows.length / 2 ? t("Mayoritas market bearish", "Most markets are bearish") : t("Market masih mixed", "Markets are mixed")}</h2>
        <div className="hv-map-split" role="img" aria-label={`${bulls} bullish, ${evens} ${t("netral", "neutral")}, ${bears} bearish`}>{bulls > 0 && <i className="up" style={{ flexGrow: bulls }} />}{evens > 0 && <i className="flat" style={{ flexGrow: evens }} />}{bears > 0 && <i className="down" style={{ flexGrow: bears }} />}</div>
        <p><b className="up">{bulls} bullish</b><b className="flat">{evens} {t("netral", "neutral")}</b><b className="down">{bears} bearish</b></p>
      </div>
      <table className="hv-table hv-map-table">
        <thead><tr><th scope="col">{t("Aset", "Asset")}</th><th scope="col" className="wide">{t("24 jam", "24 hours")}</th><th scope="col">{lens === "trade" ? t("Bias hari ini", "Bias today") : t("Bias jangka panjang", "Long-term bias")}</th><th scope="col" className="wide">{t("14 hari", "14 days")}</th><th scope="col">{lens === "trade" ? t("Boleh trade?", "Trade it?") : t("Valuasi", "Valuation")}</th></tr></thead>
        {(Object.keys(GROUPS) as Group[]).map((g) => <tbody key={g}><tr className="group"><th colSpan={5} scope="rowgroup">{{ crypto: "Crypto", forex: "Forex", index: t("Indeks", "Indices") }[g]}</th></tr>{rows.filter((r) => (GROUPS[g] as readonly Asset[]).includes(r.asset)).map(line)}</tbody>)}
      </table>
      <dl className="hv-stats hv-plan-foot">
        <div><dt>{t("Bias berubah dari kemarin", "Bias changed since yesterday")}</dt><dd>{turned.length ? names(turned) : t("Tidak ada", "None")}</dd></div>
        {lens === "trade" ? <>{calm && <div><dt>{t("Volatilitas terendah", "Lowest volatility")}</dt><dd>{nameOf(calm.asset, id)}, {num(calm.rough, id)}x</dd></div>}{wild && wild !== calm && <div><dt>{t("Volatilitas tertinggi", "Highest volatility")}</dt><dd>{nameOf(wild.asset, id)}, {num(wild.rough, id)}x</dd></div>}</>
          : cheap.length > 1 && <><div><dt>{t("Paling undervalued", "Most undervalued")}</dt><dd>{nameOf(cheap[0].asset, id)}, {cheap[0].score}</dd></div><div><dt>{t("Paling overvalued", "Most overvalued")}</dt><dd>{nameOf(cheap.at(-1)!.asset, id)}, {cheap.at(-1)!.score}</dd></div></>}
      </dl>
      <p className="hv-fine">{lens === "trade" ? t("Ketuk satu aset untuk membuka rinciannya. Persentasenya adalah bias market sekarang, bukan probabilitas harga naik besok.", "Tap an asset to open it. The percentage is the market bias now, not the probability of a rise tomorrow.") : t("Ketuk satu aset untuk membuka rinciannya. Valuasi dihitung terhadap harga historis aset itu sendiri, jadi skornya tidak untuk membandingkan antar aset.", "Tap an asset to open it. Valuation is measured against each asset's own price history, so scores are not for comparing assets.")}</p>
    </div>
  );
}
