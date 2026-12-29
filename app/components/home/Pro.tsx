"use client";

import { useEffect, useRef, useState } from "react";

/** A night with HALVER Pro, played once when it scrolls into view. Clearly marked as an example. */
export default function Pro({ id }: { id: boolean }) {
  const box = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  const [open, setOpen] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); observer.disconnect(); } }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const night = id ? [
    ["23:10", "Long BTC-mu masuk pengawasan", "Peluang kena stop malam ini 18%.", "flat"],
    ["02:45", "Tembusan ini rawan jebakan", "BTC naik 1,9%, tapi volumenya di bawah biasa.", "flat"],
    ["04:20", "Peluang kena stop naik ke 41%", "Volatilitas melonjak. Jarak yang wajar sekarang 3,4%.", "down"],
    ["06:30", "CPI rilis malam ini, 20:30", "Stop-mu perlu ruang lebih. Ini tiga jarak yang bisa kamu pilih.", "gold"],
  ] : [
    ["23:10", "Your BTC long is being watched", "18% chance of hitting the stop tonight.", "flat"],
    ["02:45", "This breakout looks like a trap", "BTC is up 1.9%, but volume is below normal.", "flat"],
    ["04:20", "Stop risk has climbed to 41%", "Volatility jumped. A fair distance is now 3.4%.", "down"],
    ["06:30", "CPI is out tonight at 20:30", "Your stop needs more room. Here are three distances.", "gold"],
  ];
  const parts = id ? [
    ["Penjaga posisi", "Simpan posisimu. HALVER menghitung ulang risikonya terus dan memberi tahu saat ada yang berubah, bukan setiap kali harga bergerak."],
    ["Alarm jebakan", "Dapat kabar begitu ada tembusan, lengkap dengan peluang bertahannya dan alasannya."],
    ["Watchlist pribadi", "Cek risiko dan jebakan untuk koin pilihanmu, di luar sembilan aset yang sudah ada."],
    ["Tanya tanpa batas harian", "Ngobrol dengan HALVER soal rencanamu sepuasnya, dan ia ingat posisi yang kamu simpan."],
  ] : [
    ["Position guard", "Save your position. HALVER keeps recalculating its risk and speaks up when something changes, not every time price moves."],
    ["Trap alarm", "Hear about a breakout the moment it happens, with its chance of holding and the reasons."],
    ["Personal watchlist", "Risk and trap checks for the coins you choose, beyond the nine already here."],
    ["Ask without a daily limit", "Talk your plan through with HALVER as long as you like. It remembers the positions you saved."],
  ];
  return (
    <section className={`hv-pro${seen ? " seen" : ""}`} id="pro" ref={box}>
      <svg className="hv-pro-art" viewBox="0 0 1200 520" preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => { const e = 30 + i * 19, w = Math.sin(i * 1.7) * 60; return <path key={i} pathLength={1} style={{ transitionDelay: `${i * 35}ms` }} d={`M0 270C300 ${270 + w} 560 ${260 + (e - 270) * 0.35} 800 ${270 + (e - 270) * 0.7}S1120 ${e} 1200 ${e}`} />; })}</svg>
      <div className="shell hv-pro-in">
        <div className="hv-pro-text">
          <p className="hv-soon">{id ? "HALVER Pro, segera hadir" : "HALVER Pro, coming soon"}</p>
          <h2>{id ? <>Kamu tidur.<br />HALVER tetap berjaga.</> : <>You sleep.<br />HALVER keeps watch.</>}</h2>
          <div className="hv-pro-list">{parts.map(([name, text], i) => <div key={name} className={i === open ? "on" : ""}><button type="button" aria-expanded={i === open} onClick={() => setOpen(i)}>{name}</button><div><p>{text}</p></div></div>)}</div>
          <p className="hv-fine">{id ? "Yang gratis sekarang tetap gratis." : "What is free today stays free."}</p>
        </div>
        <div className="hv-night"><p>{id ? "Contoh satu malam" : "One night, as an example"}</p>
          <ol>{night.map(([time, title, text, tone], i) => <li key={time} style={{ transitionDelay: `${500 + i * 520}ms` }}><time>{time}</time><div><b className={tone}>{title}</b><span>{text}</span></div></li>)}</ol></div>
      </div>
    </section>
  );
}
