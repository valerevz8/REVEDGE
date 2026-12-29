"use client";

import { useEffect, useState } from "react";
import type { AssetForecast, Forecast, Reason } from "../../lib/forecast/forecast";
import { sharedFetch } from "../lib/shared-fetch";
import { usePreferences } from "./Preferences";

const num = (value: number, id: boolean, digits = 1) => value.toLocaleString(id ? "id-ID" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const money = (value: number, id: boolean) => `$${value.toLocaleString(id ? "id-ID" : "en-US", { maximumFractionDigits: value >= 1000 ? 0 : 2 })}`;
const clock = (iso: string) => `${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })} WIB`;

function reasonText({ key, value }: Reason, asset: string, id: boolean): string {
  const v = value ?? 0, size = num(Math.abs(v), id), up = v >= 0, other = asset === "BTC" ? "ETH" : "BTC";
  switch (key) {
    case "trend": return id ? `Harga ${size}% di ${up ? "atas" : "bawah"} rata-rata 20 hari` : `Price is ${size}% ${up ? "above" : "below"} its 20-day average`;
    case "momentum1d": return id ? `${up ? "Naik" : "Turun"} ${size}% dalam 24 jam terakhir` : `${up ? "Up" : "Down"} ${size}% over the last 24 hours`;
    case "momentum7d": return id ? `${up ? "Naik" : "Turun"} ${size}% dalam 7 hari terakhir` : `${up ? "Up" : "Down"} ${size}% over the last 7 days`;
    case "range": return id ? `Posisi harga di ${num(v, id, 0)}% dari rentang 30 hari` : `Price sits at ${num(v, id, 0)}% of its 30-day range`;
    case "flow": return id ? `Pembeli agresif ${num(v, id)}% dari volume 24 jam` : `Aggressive buyers are ${num(v, id)}% of 24-hour volume`;
    case "relative": return id ? `${other} ${up ? "lebih kuat" : "lebih lemah"} ${size}% dari ${asset} dalam 7 hari` : `${other} is ${size}% ${up ? "stronger" : "weaker"} than ${asset} over 7 days`;
    case "dollar": return id ? `Dolar AS (DXY) ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `US dollar (DXY) ${up ? "up" : "down"} ${size}% over 5 sessions`;
    case "nasdaq": return id ? `Nasdaq ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `Nasdaq ${up ? "up" : "down"} ${size}% over 5 sessions`;
    case "yields": return id ? `Yield obligasi AS 10 tahun ${up ? "naik" : "turun"} ${size}% dalam 5 sesi` : `US 10-year yield ${up ? "up" : "down"} ${size}% over 5 sessions`;
  }
}

function Asset({ data, id }: { data: AssetForecast; id: boolean }) {
  const up = Math.round(data.up * 100), down = 100 - up;
  const tone = data.lean === "BULLISH" ? "var(--green)" : data.lean === "BEARISH" ? "var(--red)" : "var(--yellow)";
  const lean = data.lean === "BULLISH" ? (id ? "Condong bullish" : "Leaning bullish") : data.lean === "BEARISH" ? (id ? "Condong bearish" : "Leaning bearish") : (id ? "Netral" : "Neutral");
  const reasons = data.reasons.filter((reason) => Math.abs(reason.points) >= 0.05).slice(0, 5);
  return (
    <div className="forecast-asset">
      <div className="forecast-top"><b>{data.asset}</b><span>{money(data.price, id)}</span></div>
      <strong className="forecast-lean" style={{ color: tone }}>{lean}</strong>
      <div className="forecast-odds"><span className="up">▲ {up}% bullish</span><span className="down">{down}% bearish ▼</span></div>
      <div className="forecast-bar" role="img" aria-label={id ? `${up}% bullish, ${down}% bearish` : `${up}% bullish, ${down}% bearish`}><i style={{ width: `${data.up * 100}%` }} /></div>
      <div className="forecast-range">
        <span>{id ? "Perkiraan rentang 24 jam" : "Expected 24-hour range"}</span>
        <b>{money(data.low, id)} – {money(data.high, id)}</b>
        <small>{id ? `Dalam uji, harga berakhir di dalam rentang seperti ini ${Math.round(data.test.range.covered * 100)}% dari waktu.` : `In testing, price ended inside a range like this ${Math.round(data.test.range.covered * 100)}% of the time.`}</small>
      </div>
      <div className="forecast-why">{id ? "Alasannya" : "Why"}</div>
      {reasons.length ? (
        <ul>{reasons.map((reason) => (
          <li key={reason.key}>
            <i className={reason.points >= 0 ? "up" : "down"} aria-hidden="true">{reason.points >= 0 ? "▲" : "▼"}</i>
            <span>{reasonText(reason, data.asset, id)}</span>
            <b className={reason.points >= 0 ? "up" : "down"}>{reason.points >= 0 ? "+" : "−"}{num(Math.abs(reason.points), id)}</b>
          </li>
        ))}</ul>
      ) : <p>{id ? "Belum ada faktor yang cukup kuat mendorong ke satu arah." : "No factor is pushing clearly to one side."}</p>}
    </div>
  );
}

export default function DirectionForecast() {
  const { language } = usePreferences();
  const id = language === "id";
  const [data, setData] = useState<Forecast | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await sharedFetch("/api/halver/forecast");
        if (!response.ok) throw new Error("forecast");
        const next = await response.json();
        if (active) { setData(next); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const test = data?.assets[0]?.test;
  return (
    <section className="shell section forecast" id="forecast" aria-label={id ? "Prediksi arah HALVER" : "HALVER direction forecast"}>
      <div className="forecast-card">
        <div className="forecast-head">
          <div><div className="label">{id ? "PREDIKSI HALVER" : "HALVER FORECAST"}</div><h3>{id ? "Arah 24 jam ke depan" : "Direction, next 24 hours"}</h3></div>
          {data && <div className="forecast-stamp">{id ? "Dihitung dari candle 4 jam yang tutup" : "From the 4-hour candle closed at"} {clock(data.candleClosedAt)}<br />{id ? "Update berikutnya" : "Next update"} {clock(data.nextUpdateAt)}</div>}
        </div>
        {!data ? (
          <div className="forecast-empty">{failed ? (id ? "Prediksi lagi ga tersedia. HALVER coba lagi otomatis." : "The forecast is unavailable right now. HALVER will retry automatically.") : (id ? "Menghitung prediksi…" : "Calculating the forecast…")}</div>
        ) : (
          <>
            <div className="forecast-grid">{data.assets.map((asset) => <Asset key={asset.asset} data={asset} id={id} />)}</div>
            <div className="forecast-foot">
              <p>{id ? "Angka di kanan menunjukkan seberapa jauh tiap faktor menggeser peluang, dalam poin persen." : "The number on the right is how far each factor moves the odds, in percentage points."}</p>
              {test && <p>{id
                ? `Rekam uji: ${test.independent.toLocaleString("id-ID")} hari yang belum pernah dilihat model. Arah ${data.assets.map((asset) => `${asset.asset} benar ${num(asset.test.hitRate * 100, id)}%`).join(", ")}. Tebakan acak itu 50%, jadi pakai arah ini sebagai konteks, bukan sinyal entry.`
                : `Track record in testing: ${test.independent.toLocaleString("en-US")} days the model had never seen. Direction right ${data.assets.map((asset) => `${num(asset.test.hitRate * 100, id)}% for ${asset.asset}`).join(", ")}. A coin flip is 50%, so read direction as context, not an entry signal.`}</p>}
              {data.assets.some((asset) => asset.test.leaning.hitRate !== null) && <p>{id ? "Khusus hari saat HALVER condong ke satu sisi: " : "Only on days when HALVER leaned to one side: "}{data.assets.filter((asset) => asset.test.leaning.hitRate !== null).map((asset) => `${asset.asset} ${num(asset.test.leaning.hitRate! * 100, id)}% (${asset.test.leaning.independent} ${id ? "hari" : "days"})`).join(", ")}.</p>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
