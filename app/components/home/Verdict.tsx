"use client";

import type { AssetForecast, Forecast } from "../../../lib/forecast/forecast";
import { clock, leanText, leanTone, num, reasonText } from "../../lib/copy";
import { Term } from "./ui";

/** The answer in one word, the odds behind it, and what pushes them. */
export default function Verdict({ data, forecast, id, onShare }: { data: AssetForecast; forecast: Forecast; id: boolean; onShare: () => void }) {
  const up = Math.round(data.up * 100);
  const reasons = data.reasons.filter((r) => Math.abs(r.points) >= 0.05).slice(0, 5);
  const scale = Math.max(0.5, ...reasons.map((r) => Math.abs(r.points)));
  const lean = leanText(data.lean, id);
  return (
    <div className="hv-verdict">
      <p className="hv-lead">{id ? `${data.asset}, 24 jam ke depan` : `${data.asset}, next 24 hours`}</p>
      <h2 className={leanTone(data.lean)}>{data.lean === "NEUTRAL" ? <Term k="neutral">{lean}</Term> : lean}</h2>
      <div className="hv-odds">
        <div className="hv-odds-bar" role="img" aria-label={`${up}% bullish, ${100 - up}% bearish`}><i style={{ width: `${data.up * 100}%` }} /></div>
        <div><span className="up">{up}% bullish</span><span className="down">{100 - up}% bearish</span></div>
      </div>
      <div className="hv-why">
        <div className="hv-why-head"><h3>{id ? "Yang mendorong" : "What pushes it"}</h3><span><em className="down">{id ? "turun" : "down"}</em><em className="up">{id ? "naik" : "up"}</em></span></div>
        {reasons.length ? <ul>{reasons.map((r) => (
          <li key={r.key}>
            <span>{reasonText(r, data.asset, id)}</span>
            <span className="hv-push" title={id ? "Poin persen" : "Percentage points"}>
              <i className={r.points >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(r.points) / scale) * 50}%` }} />
              <b className="hv-sr">{r.points >= 0 ? "+" : "−"}{num(Math.abs(r.points), id)}</b>
            </span>
          </li>
        ))}</ul> : <p>{id ? "Belum ada faktor yang cukup kuat mendorong ke satu arah." : "No factor pushes clearly to one side."}</p>}
      </div>
      <div className="hv-verdict-foot">
        <button type="button" className="hv-btn" onClick={onShare}>{id ? "Bagikan prediksi" : "Share forecast"}</button>
        <p>{id ? `Dihitung ${clock(forecast.candleClosedAt)}, diperbarui ${clock(forecast.nextUpdateAt)}` : `Calculated ${clock(forecast.candleClosedAt)}, updates ${clock(forecast.nextUpdateAt)}`}</p>
      </div>
    </div>
  );
}
