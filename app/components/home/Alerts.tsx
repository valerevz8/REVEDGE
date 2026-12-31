"use client";

import { useEffect, useRef, useState } from "react";
import { ASSET_KEYS, GROUPS, groupOf, type Asset, type Group } from "../../../lib/assets";
import { nameOf } from "../../lib/copy";
import { choose, openAlerts, sendTest, turnOff, turnOn, useAlerts } from "../../lib/push";

const Bell = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6c0 5-2 6.5-2 8h16c0-1.500-2-3-2-8a6 6 0 0 0-6-6Z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M10 20.500a2.200 2.200 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;

export function AlertsButton({ id }: { id: boolean }) {
  const { where } = useAlerts(), on = where === "on";
  return <button type="button" className={`hv-bell${on ? " on" : ""}`} onClick={() => openAlerts(true)} aria-label={id ? `Notifikasi${on ? ", nyala" : ""}` : `Alerts${on ? ", on" : ""}`}><Bell on={on} /><span>{id ? "Notifikasi" : "Alerts"}</span></button>;
}

export default function AlertsDialog({ asset, watched, id }: { asset: Asset; /** Positions being watched. */ watched: number; id: boolean }) {
  const { open } = useAlerts();
  return open ? <Window asset={asset} watched={watched} id={id} /> : null;
}

function Window({ asset, watched, id }: { asset: Asset; watched: number; id: boolean }) {
  const t = (a: string, b: string) => (id ? a : b), { where, busy, problem, choices, scheduled } = useAlerts(), dialog = useRef<HTMLDialogElement>(null);
  const [group, setGroup] = useState(() => groupOf(asset)), [test, setTest] = useState<"sending" | "sent" | "failed" | null>(null);
  useEffect(() => { const node = dialog.current; node?.showModal(); node?.focus(); return () => node?.close(); }, []);
  const works = where === "off" || where === "on", nothing = !choices.positions && !choices.events && !choices.patterns.length && !choices.guesses && !choices.brief && !choices.weekly && !((choices.turns || choices.radar) && choices.patterns.length);
  const pick = (a: Asset) => choose({ patterns: choices.patterns.includes(a) ? choices.patterns.filter((x) => x !== a) : ASSET_KEYS.filter((x) => x === a || choices.patterns.includes(x)) });
  const row = (key: "positions" | "events" | "guesses" | "brief" | "weekly" | "turns" | "radar", name: string, text: string) => <label className="hv-switch"><span><b>{name}</b><small>{text}</small></span><input type="checkbox" role="switch" checked={choices[key]} onChange={(e) => choose({ [key]: e.target.checked })} /></label>;
  return (
    <dialog className="hv-share hv-account hv-alerts" ref={dialog} tabIndex={-1} aria-label={t("Notifikasi", "Alerts")} onClose={() => openAlerts(false)} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
      <div className="hv-share-in">
        <div className="hv-share-head"><h2>{t("Notifikasi", "Alerts")}{where === "on" && <em>{t("nyala", "on")}</em>}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={t("Tutup", "Close")}>×</button></div>

        {where === "install" && <>
          <p>{t("Di iPhone dan iPad, notifikasi hanya jalan kalau HALVER dipasang di Layar Utama.", "On iPhone and iPad, alerts only work once HALVER is on your Home Screen.")}</p>
          <ol className="hv-steps"><li>{t("Buka HALVER di Safari, lalu ketuk tombol Bagikan.", "Open HALVER in Safari and tap Share.")}</li><li>{t("Pilih Tambah ke Layar Utama.", "Choose Add to Home Screen.")}</li><li>{t("Buka HALVER dari ikon itu, lalu nyalakan notifikasi di sini.", "Open HALVER from that icon and switch alerts on here.")}</li></ol>
          <p className="hv-fine">{t("Perlu iOS atau iPadOS 16.4 ke atas. Versi di Layar Utama punya daftar posisi sendiri; masuk ke akun supaya isinya sama.", "Needs iOS or iPadOS 16.4 or later. The Home Screen version keeps its own list of positions; sign in to have the same list in both.")}</p>
        </>}
        {where === "none" && <p>{t("Browser ini belum mendukung notifikasi. Coba Chrome, Edge, Firefox, atau Safari versi terbaru, dan jangan pakai mode penyamaran.", "This browser does not support alerts. Try a recent Chrome, Edge, Firefox or Safari, outside private mode.")}</p>}
        {where === "blocked" && <><p>{t("Notifikasi HALVER sedang diblokir di browser ini.", "Alerts from HALVER are blocked in this browser.")}</p><p className="hv-fine">{t("Buka pengaturan situs di browser, izinkan Notifikasi, lalu muat ulang halaman.", "Open the site settings in your browser, allow Notifications, then reload the page.")}</p></>}
        {where === "checking" && <p className="hv-fine">{t("Sebentar", "One moment")}</p>}

        {works && <>
          {row("positions", t("Posisi yang dipantau", "Watched positions"), t(watched ? "Dekat stop, kena stop, atau sampai target." : "Dekat stop, kena stop, atau sampai target. Belum ada posisi yang dipantau.", watched ? "Close to the stop, stop hit, or target reached." : "Close to the stop, stop hit, or target reached. No position is being watched yet."))}
          {row("events", t("High impact news", "High-impact news"), t("Satu jam sebelum CPI, FOMC, NFP, dan PPI.", "One hour before CPI, FOMC, NFP and PPI."))}
          {row("guesses", t("Hasil tebakan", "Guess results"), t("Saat tebakanmu di Kamu vs HALVER selesai.", "When a guess in You vs HALVER is over."))}
          {row("brief", t("Brief pagi", "Morning brief"), t("Jam 07.00 WIB: bullish atau bearish, boleh trade atau jangan dulu, range hari ini, high impact news, dan posisimu.", "At 07:00 Jakarta time: bullish or bearish, whether today is a day to trade, the range, big releases and your positions."))}
          {row("weekly", t("Review mingguan", "Weekly review"), t("Minggu jam 19.00 WIB: rilis minggu depan, dan ajakan cek hasilmu.", "Sundays at 19:00 Jakarta time: next week's releases, and a nudge to look at your results."))}
          {row("radar", t("Gerakan besar", "Big moves"), t("Saat radar aset yang kamu ikuti naik ke Siaga, setup naik atau turunnya lengkap, atau gerakannya sudah mulai.", "When the radar of an asset you follow rises to High alert, a setup is complete, or a big move has begun."))}
          {row("turns", t("Bias berubah", "Bias changes"), t("Saat aset yang kamu ikuti pindah antara Bullish, Netral, dan Bearish.", "When an asset you follow moves between Bullish, Neutral and Bearish."))}
          <fieldset className="hv-asks"><legend><b>{t("Aset yang kamu ikuti", "Assets you follow")}</b><small>{t("Kabar saat pola chart-nya breakout, dan saat bias-nya berubah kalau dinyalakan.", "News when its chart pattern breaks out, and when its bias changes if switched on.")}</small></legend>
            <div className="hv-choice" role="group">{(Object.keys(GROUPS) as Group[]).map((g) => { const n = choices.patterns.filter((a) => groupOf(a) === g).length; return <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)}>{{ crypto: "Crypto", forex: "Forex", index: t("Indeks", "Indices") }[g]}{n > 0 && <i>{n}</i>}</button>; })}</div>
            <div className="hv-chips">{ASSET_KEYS.filter((a) => groupOf(a) === group).map((a) => <button key={a} type="button" aria-pressed={choices.patterns.includes(a)} onClick={() => pick(a)}>{nameOf(a, id)}</button>)}</div>
          </fieldset>
          {where === "off" ? <button type="button" className="hv-btn solid" disabled={busy || nothing} onClick={turnOn}>{busy ? t("Sebentar", "One moment") : t("Nyalakan notifikasi", "Switch alerts on")}</button>
            : <div className="hv-share-do"><button type="button" className="hv-btn" disabled={test === "sending"} onClick={async () => { setTest("sending"); setTest((await sendTest()) ? "sent" : "failed"); }}>{test === "sending" ? t("Mengirim", "Sending") : t("Kirim tes", "Send a test")}</button><button type="button" className="hv-btn" disabled={busy} onClick={turnOff}>{t("Matikan", "Switch off")}</button></div>}
          {test === "sent" && <p className="hv-fine" role="status">{t("Terkirim. Kalau tidak muncul, cek izin notifikasi browser dan mode Jangan Ganggu di perangkatmu.", "Sent. If nothing shows up, check the browser's notification permission and Do Not Disturb on your device.")}</p>}
          <p className="hv-fine">{!scheduled ? t("Ini versi beta. Pengecekan hanya jalan selama ada halaman HALVER yang terbuka.", "This is a test version. Checks only run while a HALVER page is open.") : t("Dicek tiap 5 menit, juga saat halaman ditutup.", "Checked every 5 minutes, also while the page is closed.")} {t("Posisi dan tebakanmu dikirim ke HALVER untuk dicek, dan dihapus saat notifikasi dimatikan.", "Your positions and guesses are sent to HALVER for these checks and deleted when alerts are switched off.")}</p>
        </>}
        {(problem || test === "failed") && <p className="hv-problem" role="alert">{problem === "service" ? t("Browser ini menolak layanan notifikasinya. Di Brave, nyalakan layanan push Google di pengaturan privasi. Mode penyamaran juga tidak bisa.", "This browser refused its push service. In Brave, allow Google push messaging in the privacy settings. Private mode does not work either.") : t("Belum berhasil. Cek koneksi internet, lalu coba lagi.", "That did not work. Check your connection and try again.")}</p>}
      </div>
    </dialog>
  );
}
