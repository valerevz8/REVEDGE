"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePreferences } from "../Preferences";

export const useIndonesian = () => usePreferences().language === "id";

/** A small set of choices where exactly one is on. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: ReactNode; tone?: string }>; onChange: (value: T) => void }) {
  return (
    <div className="hv-choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} className={option.tone} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

export const TERMS: Record<string, { en: [string, string]; id: [string, string] }> = {
  range: { en: ["80% range", "Where price is expected to be 24 hours from now. In backtests it ended inside this range about 80% of the time."], id: ["Range 80%", "Perkiraan posisi harga 24 jam lagi. Di backtest, sekitar 80% harga berakhir di dalam range ini."] },
  breadth: { en: ["Breadth", "How many coins move together. When most coins rise with BTC, a rally is stronger than when BTC rises alone."], id: ["Breadth", "Seberapa banyak koin yang bergerak bersama. Kalau mayoritas koin ikut naik dengan BTC, kenaikannya lebih kuat daripada BTC naik sendirian."] },
  liquidity: { en: ["Liquidity", "Price levels where many stop orders are likely waiting. Price often visits them before choosing a direction."], id: ["Likuiditas", "Level harga tempat banyak stop order kemungkinan berkumpul. Harga sering mendatangi level ini dulu sebelum memilih arah."] },
  sweep: { en: ["Sweep risk", "The chance that price briefly breaks a level, triggers the stops there, then turns back."], id: ["Risiko liquidity sweep", "Kemungkinan harga menembus level sebentar, memicu stop di sana, lalu berbalik arah."] },
  conviction: { en: ["Conditions now", "A snapshot from 0 to 100. 50 is neutral, higher supports a rise, lower a fall. It describes the moment and does not predict the next move."], id: ["Kondisi sekarang", "Potret kondisi dari 0 sampai 100. 50 netral, di atasnya mendukung naik, di bawahnya mendukung turun. Ini menggambarkan keadaan sekarang, bukan prediksi."] },
  whipsaw: { en: ["Whipsaw", "Price shoots one way, then reverses quickly. Common in the first minutes after a data release."], id: ["Whipsaw", "Harga lari ke satu arah, lalu cepat berbalik. Sering terjadi di menit-menit awal setelah data rilis."] },
  thesis: { en: ["Thesis", "The idea HALVER holds before an event. The price reaction afterwards confirms or cancels it."], id: ["Tesis", "Dugaan HALVER sebelum event. Reaksi harga setelahnya yang membuktikan atau membatalkan."] },
  tradeability: { en: ["Setup quality", "How clean the conditions are for an entry. It says nothing about direction."], id: ["Kualitas setup", "Seberapa bersih kondisinya untuk entry. Ini tidak menunjukkan arah."] },
  riskon: { en: ["Risk-on and risk-off", "Risk-on: money moves into riskier assets such as crypto. Risk-off: money moves to safety such as the dollar."], id: ["Risk-on dan risk-off", "Risk-on: uang masuk ke aset berisiko seperti crypto. Risk-off: uang pindah ke tempat aman seperti dolar."] },
  total3: { en: ["TOTAL2 and TOTAL3", "TOTAL2 is the value of all crypto without BTC. TOTAL3 leaves out BTC and ETH, so it shows how altcoins are doing."], id: ["TOTAL2 dan TOTAL3", "TOTAL2 itu nilai semua crypto tanpa BTC. TOTAL3 tanpa BTC dan ETH, jadi menunjukkan kondisi altcoin."] },
  reclaim: { en: ["Trigger and invalidation", "Trigger: what must happen before the idea counts. Invalidation: what proves the idea wrong."], id: ["Trigger dan invalidasi", "Trigger: yang harus terjadi dulu supaya setup-nya valid. Invalidasi: yang membuktikan setup-nya salah."] },
  liquidation: { en: ["Liquidation", "The exchange closes your position because the margin has run out. The more leverage, the closer that price sits. Calculated for isolated margin; your exchange's figure can differ a little."], id: ["Likuidasi", "Bursa menutup paksa posisimu karena marginnya habis. Makin besar leverage, makin dekat harganya. Dihitung untuk margin isolated; angka di bursamu bisa sedikit berbeda."] },
  neutral: { en: ["Neutral", "The odds are within 2 points of 50%, so HALVER names no side."], id: ["Netral", "Peluangnya cuma beda kurang dari 2 poin dari 50%, jadi HALVER tidak memilih arah."] },
};

/** A word the reader can tap for a one-sentence explanation. */
export function Term({ k, children }: { k: keyof typeof TERMS & string; children: ReactNode }) {
  const id = useIndonesian();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const key = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => { if (event instanceof globalThis.KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    // Keep the bubble on screen wherever the word sits.
    const bubble = tip.current;
    if (bubble) { bubble.style.translate = "0px"; const r = bubble.getBoundingClientRect(); const over = Math.max(0, r.right - (document.documentElement.clientWidth - 12)); bubble.style.translate = `${over ? -over : Math.max(0, 12 - r.left)}px`; }
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const [title, body] = TERMS[k][id ? "id" : "en"];
  return (
    <span className="hv-term" ref={box}>
      <button type="button" aria-expanded={open} aria-controls={key} onClick={() => setOpen(!open)}>{children}</button>
      {open && <span className="hv-tip" id={key} role="note" ref={tip}><b>{title}</b>{body}</span>}
    </span>
  );
}

/** Arrow keys move between tabs, as people using a keyboard or screen reader expect. */
export function moveTab(event: KeyboardEvent<HTMLElement>, index: number, count: number, go: (index: number) => void) {
  const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: count - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  go((next + count) % count);
}

export function Waiting({ failed, id, lines = 4 }: { failed: boolean; id: boolean; lines?: number }) {
  if (failed) return <p className="hv-empty">{id ? "Datanya belum bisa dimuat. HALVER mencoba lagi otomatis." : "This data could not be loaded. HALVER retries on its own."}</p>;
  return <div className="hv-wait" role="img" aria-label={id ? "Memuat" : "Loading"}>{Array.from({ length: lines }, (_, i) => <i key={i} />)}</div>;
}

export const toneOf = (value: number | null | undefined, dead = 0.05) => (value == null || Math.abs(value) <= dead ? "flat" : value > 0 ? "up" : "down");
