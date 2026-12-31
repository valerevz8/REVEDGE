"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { identity, openAccount, problemOf, signedIn, useAccount, type Mode, type Problem } from "../../lib/account";
import { useIndonesian } from "./ui";

const LEAST = 8;
const PROBLEMS: Record<Problem, [string, string]> = {
  wrong: ["Email atau password salah.", "The email or password is wrong."],
  unconfirmed: ["Email ini belum dikonfirmasi. Buka link di email dari HALVER dulu.", "This email is not confirmed yet. Open the link in the email from HALVER first."],
  taken: ["Email ini sudah punya akun. Coba masuk.", "This email already has an account. Try signing in."],
  closed: ["Pendaftaran sedang ditutup.", "Sign-ups are closed right now."],
  wait: ["Emailnya baru saja dikirim. Cek inbox dan spam, lalu coba lagi 15 menit lagi.", "An email was just sent. Check your inbox and spam, then try again in 15 minutes."],
  weak: [`Password minimal ${LEAST} karakter.`, `Use at least ${LEAST} characters.`],
  off: ["Login belum aktif di situs ini.", "Sign-in is not switched on for this site yet."],
  other: ["Belum berhasil. Cek koneksi internet, lalu coba lagi.", "That did not work. Check your connection and try again."],
};

/** Opens the account window. Signed in, it shows the first letter of the email. */
export function AccountButton() {
  const id = useIndonesian(), { person } = useAccount();
  return (
    <button type="button" className={`hv-me${person ? " in" : ""}`} onClick={() => openAccount(person ? "account" : "login")} aria-label={person ? `${id ? "Akun" : "Account"} ${person.email}` : id ? "Masuk" : "Sign in"}>
      {person ? person.email.slice(0, 1).toUpperCase() : <><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></svg><span>{id ? "Masuk" : "Sign in"}</span></>}
    </button>
  );
}

export default function AccountDialog() {
  const { open } = useAccount();
  return open ? <Window key="account" mode={open} /> : null;
}

function Window({ mode }: { mode: Mode }) {
  const id = useIndonesian(), t = (a: string, b: string) => (id ? a : b), { person, note, pro } = useAccount();
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<Problem | null>(null), [sent, setSent] = useState<"confirm" | "recover" | "changed" | null>(null), [sure, setSure] = useState(false);
  const [google, setGoogle] = useState(false), auto = useRef(false);
  useEffect(() => { const node = dialog.current; node?.showModal(); node?.focus(); return () => node?.close(); }, []);
  useEffect(() => { let on = true; identity().then((lib) => lib.getSettings()).then((s) => { if (on) { setGoogle(s.providers.google); auto.current = s.autoconfirm; } }).catch((e) => { if (on && !person) setProblem(problemOf(e)); }); return () => { on = false; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const go = (next: Mode) => { setProblem(null); setSent(null); setPassword(""); setSure(false); openAccount(next); };

  const attempt = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); setProblem(null); try { await work(); } catch (error) { setProblem(problemOf(error)); } setBusy(false); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if ((mode === "signup" || mode === "reset") && password.length < LEAST) return setProblem("weak");
    void attempt(async () => {
      const lib = await identity();
      if (mode === "login") { signedIn(await lib.login(email.trim(), password)); openAccount(null); }
      else if (mode === "signup") {
        await lib.signup(email.trim(), password);
        const now = await lib.getUser(); // Signed in at once only where email confirmation is switched off.
        if (now) { signedIn(now); openAccount(null); } else setSent("confirm");
      }
      else if (mode === "forgot") { await lib.requestPasswordRecovery(email.trim()); setSent("recover"); }
      else { signedIn(await lib.updateUser({ password })); setSent("changed"); setPassword(""); openAccount("account"); }
    });
  };
  const leave = () => attempt(async () => { const lib = await identity(); await lib.logout().catch(() => undefined); signedIn(null); openAccount(null); });
  const remove = () => attempt(async () => {
    const answer = await fetch("/api/account", { method: "DELETE" });
    if (!answer.ok) throw new Error("delete failed");
    const lib = await identity(); await lib.logout().catch(() => undefined);
    signedIn(null); openAccount(null);
  });

  const title = { login: t("Masuk", "Sign in"), signup: t("Buat akun", "Create an account"), forgot: t("Lupa password", "Forgot your password"), reset: t("Password baru", "New password"), account: t("Akun", "Account") }[mode];
  const mailed = sent === "confirm" || sent === "recover";
  return (
    <dialog className="hv-share hv-account" ref={dialog} tabIndex={-1} aria-label={title} onClose={() => openAccount(null)} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
      <div className="hv-share-in">
        <div className="hv-share-head"><h2>{mailed ? t("Cek email kamu", "Check your email") : title}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={t("Tutup", "Close")}>×</button></div>

        {mailed ? <>
          <p>{sent === "confirm" ? t(`Link konfirmasi sudah dikirim ke ${email.trim()}. Buka linknya, lalu kamu langsung masuk.`, `A confirmation link is on its way to ${email.trim()}. Open it and you are signed in.`) : t(`Kalau ${email.trim()} punya akun, link untuk membuat password baru sudah dikirim.`, `If ${email.trim()} has an account, a link to set a new password is on its way.`)}</p>
          <p className="hv-fine">{t("Belum ada? Cek folder spam.", "Nothing there? Check your spam folder.")}</p>
          <button type="button" className="hv-btn" onClick={() => go("login")}>{t("Kembali", "Back")}</button>
        </> : mode === "account" ? <>
          {(note === "confirmed" || sent === "changed") && <p className="up">{sent === "changed" ? t("Password sudah diganti.", "Your password has been changed.") : t("Email dikonfirmasi. Selamat datang.", "Email confirmed. Welcome.")}</p>}
          {person ? <>
            <dl className="hv-rows"><div><dt>Email</dt><dd>{person.email}</dd></div><div><dt>{t("Paket", "Plan")}</dt><dd>{pro ? "HALVER Pro" : t("Gratis", "Free")}</dd></div></dl>
            <p className="hv-fine">{t("Posisi, hasil, dan tebakanmu tersimpan di akun ini dan muncul di semua perangkat.", "Your positions, results and guesses are kept in this account and show up on every device.")}</p>
            <button type="button" className="hv-btn" disabled={busy} onClick={leave}>{t("Keluar", "Sign out")}</button>
            {sure ? <div className="hv-sure"><p>{t("Akun, posisi, hasil, dan tebakan di dalamnya dihapus permanen.", "The account and every position, result and guess in it are deleted for good.")}</p><div className="hv-share-do"><button type="button" className="hv-btn" onClick={() => setSure(false)}>{t("Batal", "Cancel")}</button><button type="button" className="hv-btn danger" disabled={busy} onClick={remove}>{t("Hapus akun", "Delete account")}</button></div></div>
              : <button type="button" className="hv-link" onClick={() => setSure(true)}>{t("Hapus akun", "Delete account")}</button>}
          </> : <button type="button" className="hv-btn solid" onClick={() => go("login")}>{t("Masuk", "Sign in")}</button>}
        </> : <form onSubmit={submit}>
          {note === "link-failed" && <p className="down">{t("Link itu sudah tidak berlaku. Masuk, atau minta link baru.", "That link no longer works. Sign in, or ask for a new one.")}</p>}
          {(mode === "login" || mode === "signup") && <p className="hv-fine">{t("Posisi, hasil, dan tebakanmu tersimpan dan muncul di semua perangkat.", "Your positions, results and guesses are saved and show up on every device.")}</p>}
          {google && (mode === "login" || mode === "signup") && <><button type="button" className="hv-btn" onClick={() => attempt(async () => { (await identity()).oauthLogin("google"); })}>{t("Lanjut dengan Google", "Continue with Google")}</button><p className="hv-or">{t("atau", "or")}</p></>}
          {mode !== "reset" && <label className="hv-field"><span>Email</span><span><input type="email" name="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></span></label>}
          {mode !== "forgot" && <label className="hv-field"><span>{mode === "login" ? "Password" : t(`Password, minimal ${LEAST} karakter`, `Password, at least ${LEAST} characters`)}</span><span><input type="password" name="password" required autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></span></label>}
          <button type="submit" className="hv-btn solid" disabled={busy}>{busy ? t("Sebentar", "One moment") : { login: t("Masuk", "Sign in"), signup: t("Buat akun", "Create account"), forgot: t("Kirim link", "Send link"), reset: t("Simpan password", "Save password") }[mode]}</button>
          {mode === "signup" && <p className="hv-fine">{t("HALVER menyimpan email, posisi, hasil, dan tebakanmu. Akun bisa dihapus kapan saja.", "HALVER keeps your email, positions, results and guesses. You can delete the account at any time.")} <a href="/guide#privasi">{t("Privasi", "Privacy")}</a>, <a href="/guide#ketentuan">{t("ketentuan", "terms")}</a>.</p>}
          {mode !== "reset" && <div className="hv-links">
            {mode === "login" ? <><button type="button" className="hv-link" onClick={() => go("signup")}>{t("Buat akun", "Create an account")}</button><button type="button" className="hv-link" onClick={() => go("forgot")}>{t("Lupa password?", "Forgot password?")}</button></> : <button type="button" className="hv-link" onClick={() => go("login")}>{t("Sudah punya akun? Masuk", "Have an account? Sign in")}</button>}
          </div>}
        </form>}
        {problem && !mailed && <p className="hv-problem" role="alert">{PROBLEMS[problem][id ? 0 : 1]}</p>}
      </div>
    </dialog>
  );
}
