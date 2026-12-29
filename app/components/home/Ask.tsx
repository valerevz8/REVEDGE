"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ASSETS, isCoin, type Asset } from "../../../lib/assets";
import { nameOf } from "../../lib/copy";
import { quickAnswer, type QuickKey } from "../../lib/answers";

type Message = { role: "user" | "assistant"; content: string; quick?: boolean };
type Data = Omit<Parameters<typeof quickAnswer>[1], "id">;
const QUICK: Record<QuickKey, { en: string; id: string }> = {
  direction: { en: "Where is it heading?", id: "Mau ke mana arahnya?" },
  trap: { en: "Is this move real or a trap?", id: "Gerakan ini asli atau jebakan?" },
  safe: { en: "Is a 10x long safe?", id: "Aman tidak long 10x?" },
  event: { en: "What if I hold through the next release?", id: "Apa risikonya sebelum rilis berikutnya?" },
};
const WHY = {
  visitor: { en: "You have used your questions for today. The suggested questions still answer right away.", id: "Pertanyaanmu untuk hari ini sudah habis. Pertanyaan cepat tetap bisa dipakai." },
  site: { en: "HALVER has reached today's limit for typed questions. The suggested questions still work.", id: "Batas pertanyaan HALVER hari ini sudah tercapai. Pertanyaan cepat tetap bisa dipakai." },
  other: { en: "HALVER could not answer just now. Try again in a moment, or use a suggested question.", id: "HALVER belum bisa menjawab sekarang. Coba lagi sebentar, atau pakai pertanyaan cepat." },
} as const;

/** The logo in the corner opens a small chat. Suggested questions are answered on the spot; anything typed goes to the assistant. */
export default function Ask({ asset, data, context, id }: { asset: Asset; data: Data; context: string; id: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null), opener = useRef<HTMLButtonElement>(null);
  const L = id ? "id" : "en";
  useEffect(() => {
    if (!open) return;
    // Focusing on a phone would throw the keyboard over the suggestions.
    if (window.matchMedia("(hover:hover)").matches) input.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  const close = () => { setOpen(false); opener.current?.focus(); };
  // The newest question goes to the top, so its answer is read from the start.
  const show = () => requestAnimationFrame(() => { const box = list.current, last = [...(box?.querySelectorAll<HTMLElement>(".user") ?? [])].at(-1); if (box && last) box.scrollTo({ top: last.offsetTop, behavior: "smooth" }); });

  const quick = (key: QuickKey) => {
    if (busy) return;
    const answer = quickAnswer(key, { ...data, id });
    setMessages((m) => [...m, { role: "user", content: `${nameOf(asset, id)}: ${QUICK[key][L]}` }, { role: "assistant", content: answer ?? (id ? "Datanya masih dimuat. Coba lagi sebentar." : "The data is still loading. Try again in a moment."), quick: true }]);
    show();
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    const next: Message[] = [...messages, { role: "user", content: question }];
    setMessages(next); setText(""); setBusy(true); show();
    let content: string;
    try {
      const response = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.slice(-6).map(({ role, content }) => ({ role, content })), context }), signal: AbortSignal.timeout(55_000) });
      const result = await response.json();
      content = result.ok ? result.text : (WHY[result.reason as "visitor" | "site"] ?? WHY.other)[L];
    } catch { content = WHY.other[L]; }
    setMessages((m) => [...m, { role: "assistant", content }]);
    setBusy(false); show();
  };

  const keys = (Object.keys(QUICK) as QuickKey[]).filter((key) => (key === "trap" ? isCoin(asset) : key === "safe" ? ASSETS[asset].kind !== "basket" : true));
  return (
    <>
      <button type="button" ref={opener} className={`hv-ask-open${open ? " on" : ""}`} aria-expanded={open} aria-controls="hv-ask" aria-label={id ? "Tanya HALVER" : "Ask HALVER"} title={id ? "Tanya HALVER" : "Ask HALVER"} onClick={() => (open ? close() : setOpen(true))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width="56" height="56" />
      </button>
      {open && <section className="hv-ask" id="hv-ask" role="dialog" aria-label={id ? "Tanya HALVER" : "Ask HALVER"}>
        <div className="hv-ask-head"><b>{id ? "Tanya HALVER" : "Ask HALVER"}</b><span>{nameOf(asset, id)}</span><button type="button" onClick={close} aria-label={id ? "Tutup" : "Close"}>×</button></div>
        <div className="hv-talk" ref={list} role="log" aria-live="polite">
          {messages.map((m, i) => <div key={i} className={m.role}>{m.content.split("\n").filter(Boolean).map((line, n) => /^[-•*]\s/.test(line) ? <p key={n} className="li">{line.slice(2)}</p> : <p key={n}>{line.replace(/\*\*/g, "")}</p>)}</div>)}
          {busy && <div className="assistant thinking"><p>{id ? "Membaca data" : "Reading the data"}<i /><i /><i /></p></div>}
        </div>
        <div className={`hv-chips${messages.length ? " row" : ""}`}>{keys.map((key) => <button key={key} type="button" onClick={() => quick(key)} disabled={busy}>{QUICK[key][L]}</button>)}</div>
        <form onSubmit={send}>
          <label className="hv-sr" htmlFor="ask-box">{id ? "Pertanyaanmu" : "Your question"}</label>
          <input id="ask-box" ref={input} value={text} maxLength={400} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="send" placeholder={id ? "Long BTC 5x, stop 2%, aman?" : "Long BTC 5x, stop 2%, safe?"} />
          <button type="submit" disabled={busy || !text.trim()}>{id ? "Tanya" : "Ask"}</button>
        </form>
        <p className="hv-fine">{id ? "Jawaban AI bisa keliru. Bukan saran keuangan." : "AI answers can be wrong. Not financial advice."}</p>
      </section>}
    </>
  );
}
