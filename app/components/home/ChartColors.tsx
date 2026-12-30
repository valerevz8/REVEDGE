"use client";

import { useEffect, useRef, useState } from "react";
import { apart, colorStyle, OWN, PAIRS, setColors, SWATCHES, useColors, type Pair } from "../../lib/colors";
import { usePreferences } from "../Preferences";

/** The gear on the chart, where chart settings are on most trading platforms. */
export default function ChartSettings({ id }: { id: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="hv-gear" onClick={() => setOpen(true)} aria-label={id ? "Pengaturan chart" : "Chart settings"} title={id ? "Pengaturan chart" : "Chart settings"}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg></button>
    {open && <Window id={id} onClose={() => setOpen(false)} />}
  </>;
}

const Sample = ({ pair }: { pair: Pair | null }) => {
  const dark = usePreferences().theme === "dark";
  return <svg className="hv-sample" viewBox="0 0 44 30" aria-hidden="true" style={colorStyle(pair ?? OWN[dark ? "dark" : "light"], dark)}>{[[4, 12, 10, 0], [14, 6, 12, 0], [24, 8, 14, 1], [34, 14, 9, 1]].map(([x, y, h, down]) => <g key={x} className={down ? "down" : "up"}><path d={`M${x + 3} ${y - 4}V${y + h + 4}`} /><rect x={x} y={y} width="6" height={h} rx="1.2" /></g>)}</svg>;
};

function Window({ id, onClose }: { id: boolean; onClose: () => void }) {
  const t = (a: string, b: string) => (id ? a : b), pair = useColors(), dark = usePreferences().theme === "dark", dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current; node?.showModal(); node?.focus(); return () => node?.close(); }, []);
  const own: Pair = pair ?? OWN[dark ? "dark" : "light"], same = (p: Pair) => pair?.up === p.up && pair.down === p.down;
  const row = (key: "up" | "down", name: string) => {
    const now = own[key], listed = pair !== null && SWATCHES.includes(now), pick = (color: string) => setColors({ ...own, [key]: color });
    return <div className="hv-swatches" role="group" aria-label={name}><b>{name}</b><div>{SWATCHES.map((c) => <button key={c} type="button" aria-pressed={pair !== null && c === now} aria-label={c} style={{ background: c }} onClick={() => pick(c)} />)}
      <label className={pair !== null && !listed ? "on" : ""} title={t("Warna lain", "Any colour")}><input type="color" value={now} aria-label={`${name}, ${t("warna lain", "any colour")}`} onChange={(e) => pick(e.target.value)} /></label></div></div>;
  };
  return (
    <dialog className="hv-share hv-account hv-colors" ref={dialog} tabIndex={-1} aria-label={t("Warna chart", "Chart colours")} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
      <div className="hv-share-in">
        <div className="hv-share-head"><h2>{t("Warna chart", "Chart colours")}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={t("Tutup", "Close")}>×</button></div>
        <div className="hv-pairs-pick" role="group" aria-label={t("Pasangan warna", "Colour pairs")}>
          <button type="button" aria-pressed={pair === null} onClick={() => setColors(null)}><Sample pair={null} /><span>HALVER</span></button>
          {PAIRS.map((p) => <button key={p.key} type="button" aria-pressed={same(p)} onClick={() => setColors({ up: p.up, down: p.down })}><Sample pair={p} /><span>{p.name[id ? 0 : 1]}</span></button>)}
        </div>
        {row("up", t("Naik", "Up"))}{row("down", t("Turun", "Down"))}
        {pair && apart(pair.up, pair.down) < 130 && <p className="hv-problem" role="status">{t("Dua warna ini mirip, jadi naik dan turun susah dibedakan.", "These two look alike, so up and down are hard to tell apart.")}</p>}
        <p className="hv-fine">{t("Dipakai di semua chart dan angka naik turun, dan tersimpan di browser ini. Warna yang terlalu gelap atau terang disesuaikan sedikit supaya tetap terbaca.", "Used in every chart and every up or down number, and kept in this browser. A colour that is too dark or too light is adjusted slightly so it stays readable.")}</p>
        {pair && <button type="button" className="hv-btn" onClick={() => setColors(null)}>{t("Kembali ke warna HALVER", "Back to HALVER's colours")}</button>}
      </div>
    </dialog>
  );
}
