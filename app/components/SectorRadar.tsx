"use client";

import { useEffect, useState } from "react";
import { sharedFetch } from "../lib/shared-fetch";
import { usePreferences } from "./Preferences";

type Row = { symbol: string; change: number };
type Sector = { name: string; change: number; breadth: number; leaders: Row[] };
type Data = { sectors: Sector[]; source?: string };

export default function SectorRadar() {
  const { language } = usePreferences();
  const id = language === "id";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const response = await sharedFetch("/api/sectors");
        if (!response.ok) throw new Error("unavailable");
        const next = await response.json();
        if (mounted) {
          setData(next);
          setError(false);
        }
      } catch {
        if (mounted) setError(true);
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => { mounted = false; clearInterval(timer); };
  }, []);

  return (
    <section className="shell section" id="sectors">
      <div className="sectiontitle">
        <div><div className="label">{id ? "Rotasi modal" : "Capital rotation"}</div><h2>{id ? "3 Sektor Teratas" : "Top 3 Sectors"}</h2></div>
        <span className="sub">{id ? "Live · 30 dtk · breadth + kekuatan relatif" : "Live · 30s · breadth + relative strength"}</span>
      </div>
      <div className="sectors card">
        {!data ? (
          <div className="newsempty">{error ? (id ? "HALVER tidak dapat terhubung ke penyedia data market. Mencoba lagi otomatis." : "HALVER could not reach the market data provider. Retrying automatically.") : (id ? "Memuat data sektor live…" : "Loading live sector data…")}</div>
        ) : data.sectors.map((sector, index) => (
          <div className="sector" key={sector.name}>
            <span className="rank">0{index + 1}</span>
            <div>
              <b>{sector.name}</b>
              <small>Breadth {sector.breadth}% · {id ? "Pemimpin" : "Leaders"} {sector.leaders.map((x) => x.symbol).join(", ")}</small>
            </div>
            <span className={sector.change >= 0 ? "gain" : "loss"}>{sector.change >= 0 ? "+" : ""}{sector.change.toFixed(2)}%</span>
          </div>
        ))}
      </div>
    </section>
  );
}
