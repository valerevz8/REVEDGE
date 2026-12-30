"use client";

import { useEffect, useRef, useState } from "react";
import { MOST_POSITIONS, cleanPositions, type SavedPosition } from "../../../lib/position";
import { ASSETS, LOT, digitsOf, groupOf, isPair, pipsIn, price as priceText, type Asset } from "../../../lib/assets";
import { distanceFor, liquidationDistance, touchChance } from "../../../lib/risk/math";
import type { AssetRisk } from "../../../lib/risk/risk";
import { clock, day, nameOf, num, signed } from "../../lib/copy";
import { openAccount, useAccount } from "../../lib/account";
import { quoteOf } from "../../lib/chart";
import { openAlerts } from "../../lib/push";
import { isToday, useLimits } from "../../lib/limits";
import { addResult, useResults } from "../../lib/results";
import { togetherness, type Held } from "../../../lib/risk/book";
import type { Days } from "../../../lib/risk/days";
import { tally } from "../../../lib/result";
import { BookPanel, Brake, Week, type DayState } from "./Discipline";
import type { Market } from "./types";
import { Choice } from "./ui";
import { useLive } from "./use-live";

export type Draft = Pick<SavedPosition, "asset" | "side" | "entry" | "stop" | "target" | "leverage">;
export type Position = SavedPosition;
export type Status = { tone: "up" | "flat" | "down"; text: string; price: number; chance: number; /** The level that ended it, once touched. */ ended?: "stop" | "target" };
const STORE = "halver:positions", OWNER = "halver:positions-owner", UNSENT = "halver:positions-unsent", PURSE = "halver:purse", MOST = MOST_POSITIONS;
const keep = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* storage is off: kept for this visit only */ } };
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const local = () => { try { return cleanPositions(JSON.parse(kept(STORE) ?? "[]")); } catch { return []; } };

/**
 * Watched positions. Signed out they stay in this browser and are sent nowhere. Signed in the account holds them and
 * this browser keeps a copy, so the page still works when the account cannot be reached.
 */
export function usePositions() {
  const { ready, person } = useAccount(), user = person?.id ?? null;
  const [list, setList] = useState<Position[]>([]);
  const latest = useRef(0), line = useRef<Promise<unknown>>(Promise.resolve());
  const show = (next: Position[]) => { setList(next); keep(STORE, JSON.stringify(next)); };
  /** One save after another, so an older list can never land on top of a newer one. */
  const send = (next: Position[]) => {
    keep(UNSENT, "1");
    line.current = line.current.then(async () => {
      const answer = await fetch("/api/account", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ positions: next }), signal: AbortSignal.timeout(12_000) });
      if (!answer.ok) throw new Error("save");
      latest.current = Math.max(latest.current, (await answer.json()).at ?? 0);
      if (kept(STORE) === JSON.stringify(next)) keep(UNSENT, null);
    }).catch(() => undefined);
  };
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      // Signing out clears the copy, so the next person at this browser does not see it.
      if (kept(OWNER)) { keep(STORE, null); keep(OWNER, null); keep(UNSENT, null); }
      latest.current = 0; setList(local());
      return;
    }
    let active = true;
    const load = async () => {
      const answer = await fetch("/api/account", { cache: "no-store", signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!active) return;
      const owner = kept(OWNER), mine = owner && owner !== user ? [] : local();
      if (!answer) return setList(mine);
      if (answer.at < latest.current) return; // older than what this page already saved
      latest.current = answer.at;
      const saved = cleanPositions(answer.positions), waiting = kept(UNSENT) && owner === user;
      // First sign-in here: what was saved without an account joins it. Afterwards the account decides.
      const next = waiting ? mine : owner === user ? saved : [...mine.filter((p) => !saved.some((s) => s.key === p.key)), ...saved].sort((a, b) => b.savedAt - a.savedAt).slice(0, MOST);
      keep(OWNER, user); show(next);
      if (JSON.stringify(next) !== JSON.stringify(saved)) send(next);
    };
    void load();
    const back = () => { if (document.visibilityState === "visible") void line.current.then(load); };
    document.addEventListener("visibilitychange", back);
    return () => { active = false; document.removeEventListener("visibilitychange", back); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user]);
  const save = (next: Position[]) => { show(next); if (user) send(next); };
  return { list, signedIn: Boolean(user), add: (p: Position) => save([p, ...list].slice(0, MOST)), remove: (key: string) => save(list.filter((p) => p.key !== key)) };
}

/** Recalculates one saved position on every refresh, also while another tab is open. Draws nothing. */
export function Watch({ position: p, market, id, onStatus }: { position: Position; market: Market | null; id: boolean; onStatus: (key: string, status: Status) => void }) {
  const { data: risk } = useLive<AssetRisk>(`/api/halver/risk?asset=${p.asset}`, 3 * 60_000);
  const price = quoteOf(market, p.asset)?.price ?? risk?.price, saved = JSON.stringify(p);
  useEffect(() => {
    if (!risk || !price) return;
    const long = p.side === "long", h = risk.horizons.h24, money = (v: number) => priceText(v, p.asset, id), pct = (v: number) => `${num(v * 100, id, 0)}%`;
    const chance = (long ? price <= p.stop : price >= p.stop) ? 1 : touchChance(h, Math.abs(p.stop / price - 1), long), liq = p.entry * (long ? 1 - liquidationDistance(p.leverage) : 1 + liquidationDistance(p.leverage));
    // Only candles that opened after saving count, so a touch from before the entry is never blamed on the position.
    const since = [...risk.history, ...(risk.hours ?? [])].filter((b) => b[3] >= p.savedAt).sort((a, b) => a[3] - b[3]);
    const hit = (level: number, below: boolean) => since.find((b) => (below ? b[2] <= level : b[1] >= level))?.[3] ?? ((below ? price <= level : price >= level) ? Date.now() : null);
    const stopped = hit(p.stop, long), won = hit(p.target, !long), nearLiq = p.leverage > 1 && !isPair(p.asset) ? touchChance(h, Math.abs(liq / price - 1), long) : 0, soon = h.events[0];
    const when = (t: number) => `${day(t, id)}, ${clock(t)}`;
    const [tone, text]: [Status["tone"], string] =
      stopped !== null && (won === null || stopped <= won) ? ["down", id ? `Harga sudah menyentuh stop, sekitar ${when(stopped)}.` : `Price has touched the stop, around ${when(stopped)}.`]
      : won !== null ? ["up", id ? `Target tersentuh, sekitar ${when(won)}.` : `Target reached, around ${when(won)}.`]
      : nearLiq >= 0.08 ? ["down", id ? `Peluang likuidasi ${pct(nearLiq)} dalam 24 jam. Likuidasi di sekitar ${money(liq)}.` : `${pct(nearLiq)} chance of liquidation within 24 hours, near ${money(liq)}.`]
      : chance - p.chance >= 0.1 ? ["down", id ? `Peluang kena stop naik dari ${pct(p.chance)} ke ${pct(chance)}.` : `Chance of the stop rose from ${pct(p.chance)} to ${pct(chance)}.`]
      : soon ? ["flat", id ? `${soon.type} rilis ${when(soon.utcMs)}. Harga bisa bergerak lebih keras.` : `${soon.type} is out ${when(soon.utcMs)}. Moves can be harder.`]
      : p.chance - chance >= 0.1 ? ["up", id ? `Lebih aman. Peluang kena stop turun dari ${pct(p.chance)} ke ${pct(chance)}.` : `Safer. Chance of the stop fell from ${pct(p.chance)} to ${pct(chance)}.`]
      : ["up", id ? "Belum ada yang berubah." : "Nothing has changed."];
    onStatus(p.key, { tone, text, price, chance, ...(stopped !== null && (won === null || stopped <= won) ? { ended: "stop" as const } : won !== null ? { ended: "target" as const } : {}) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [risk, price, saved, id]);
  return null;
}

/** Reads what people type: 48.165,5 and 48,165.5 and 48165.5 are the same number. */
export function readNumber(text: string): number | null {
  let t = text.replace(/[^\d.,]/g, "");
  const dot = t.lastIndexOf("."), comma = t.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) t = dot > comma ? t.replace(/,/g, "") : t.replace(/\./g, "").replace(",", ".");
  else if (dot >= 0 || comma >= 0) { const mark = dot >= 0 ? "." : ",", parts = t.split(mark); t = parts.length > 2 || (parts[1].length === 3 && parts[0] !== "0" && parts[0].length <= 3) ? parts.join("") : parts.join("."); }
  const v = Number(t);
  return t && Number.isFinite(v) && v > 0 ? v : null;
}

export default function Positions({ asset, draft, risk, market, list, status, onAdd, onRemove, onShare, id }: { asset: Asset; /** Levels carried over from the chart. */ draft: Draft | null; risk: AssetRisk | null; market: Market | null; list: Position[]; status: Record<string, Status>; onAdd: (p: Position) => void; onRemove: (key: string) => void; onShare: (numbers: Parameters<Parameters<typeof Week>[0]["onShare"]>[0]) => void; id: boolean }) {
  const now = quoteOf(market, asset)?.price ?? risk?.price ?? null, h = risk?.horizons.h24 ?? null, basket = ASSETS[asset].kind === "basket", mine = draft?.asset === asset ? draft : null;
  const { person } = useAccount();
  const [side, setSide] = useState<"long" | "short">("long");
  const [text, setText] = useState({ entry: "", stop: "", target: "", leverage: "5" });
  const [purse, setPurse] = useState({ capital: "1000", risk: "1", unit: "$" as "$" | "Rp" });
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem(PURSE) ?? "null"); if (saved?.capital && saved?.risk) setPurse({ capital: String(saved.capital), risk: String(saved.risk), unit: saved.unit === "Rp" ? "Rp" : "$" }); } catch { /* start from the example */ } }, []);
  const fund = (next: typeof purse) => { setPurse(next); try { localStorage.setItem(PURSE, JSON.stringify(next)); } catch { /* not remembered */ } };
  const digits = digitsOf(asset, now ?? 0), pair = isPair(asset) ? asset : null, write = (v: number) => (digits ? num(v, id, digits) : String(Math.round(v)));
  const fill = (to: "long" | "short", at: number) => { if (!h) return; const away = distanceFor(h, 0.2, to === "long"), sign = to === "long" ? 1 : -1; setText((t) => ({ ...t, leverage: pair ? "100" : t.leverage === "100" ? "5" : t.leverage, entry: write(at), stop: write(at * (1 - sign * away)), target: write(at * (1 + sign * away * 2)) })); };
  // A new asset, or levels sent from the chart, replace the form; price ticks do not.
  const loaded = Boolean(h && now);
  useEffect(() => {
    if (mine) { setSide(mine.side); setText({ entry: write(mine.entry), stop: write(mine.stop), target: write(mine.target), leverage: String(mine.leverage) }); }
    else if (now) fill(side, now);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, draft, loaded]);

  const pct = (v: number) => (v > 0 && v < 0.005 ? "<1%" : `${num(v * 100, id, 0)}%`), money = (v: number) => priceText(v, asset, id);
  const cash = (v: number, unit = purse.unit) => `${unit}${num(v, id, unit === "$" && v < 1000 ? 2 : 0)}`;
  const entry = readNumber(text.entry), stop = readNumber(text.stop), target = readNumber(text.target), leverage = Math.min(200, Math.max(1, readNumber(text.leverage) ?? 1)), capital = readNumber(purse.capital), risked = readNumber(purse.risk);
  const long = side === "long", wrong = entry && stop && (long ? stop >= entry : stop <= entry), wrongTarget = entry && target && (long ? target <= entry : target >= entry);
  const away = entry && stop && !wrong ? Math.abs(stop / entry - 1) : null, gain = entry && target && !wrongTarget ? Math.abs(target / entry - 1) : null;
  const loss = capital && risked ? (capital * Math.min(100, risked)) / 100 : null, size = loss && away ? loss / away : null, margin = size ? size / leverage : null, rr = away && gain ? gain / away : null;
  const rate = market?.quotes?.USDIDR.value ?? null, inDollars = size === null ? null : purse.unit === "$" ? size : rate ? size / rate : null;
  const units = inDollars && entry && asset !== "USDIDR" ? (asset === "USDJPY" ? inDollars : inDollars / entry) : null, lot = LOT[asset], lots = units && lot ? units / lot : null, pips = (level: number | null) => (pair && entry && level ? `, ${num(pipsIn(pair, Math.abs(level - entry)), id, 0)} ${id ? "pip" : "pips"}` : ""), need = size && capital ? size / capital : null;
  const chance = h && now && stop && !wrong ? touchChance(h, Math.abs(stop / now - 1), stop < now) : null, liq = liquidationDistance(leverage);
  const notes: Array<[string, string]> = [];
  if (wrong) notes.push(["down", id ? `Stop ${long ? "Long harus di bawah" : "Short harus di atas"} entry.` : `A ${long ? "Long stop goes below" : "Short stop goes above"} the entry.`]);
  if (wrongTarget) notes.push(["down", id ? `Target ${long ? "Long harus di atas" : "Short harus di bawah"} entry.` : `A ${long ? "Long target goes above" : "Short target goes below"} the entry.`]);
  if (lots && lots < 0.01) notes.push(["flat", id ? "Ukurannya di bawah 0,01 lot, minimum di kebanyakan broker. Tambah modal, naikkan batas rugi, atau dekatkan stop." : "This is below 0.01 lot, the minimum at most brokers. It takes more capital, a larger max loss or a closer stop."]);
  if (!pair && away && leverage > 1 && liq <= away) notes.push(["down", id ? "Likuidasi datang lebih dulu dari stop. Turunkan leverage." : "Liquidation comes before the stop. Lower the leverage."]);
  if (need && margin && capital && margin > capital) notes.push(["down", id ? `Modalnya hanya cukup dengan leverage ${num(Math.ceil(need), id, 0)}x. Lebih aman: jauhkan stop atau kecilkan batas rugi.` : `The capital only covers this at ${num(Math.ceil(need), id, 0)}x leverage. Safer: a wider stop or a smaller max loss.`]);
  if (rr && rr < 1) notes.push(["flat", id ? "Targetnya lebih dekat dari stop, jadi untungnya lebih kecil dari ruginya." : "The target is closer than the stop, so a win pays less than a loss costs."]);
  if (chance && chance > 0.5) notes.push(["flat", id ? "Stop ini lebih sering kena daripada tidak dalam 24 jam." : "Within 24 hours this stop is hit more often than not."]);
  if (risked && risked > 5) notes.push(["flat", id ? `Rugi ${num(risked, id, 0)}% sekali kena itu besar. Lima kali beruntun menghabiskan sekitar ${num((1 - (1 - Math.min(99, risked) / 100) ** 5) * 100, id, 0)}% modal.` : `Losing ${num(risked, id, 0)}% at once is a lot. Five in a row take about ${num((1 - (1 - Math.min(99, risked) / 100) ** 5) * 100, id, 0)}% of the capital.`]);
  // Everything about the whole book is counted in dollars and shown in the currency of the calculator.
  const inUsd = (v: number | null) => (v === null ? null : purse.unit === "$" ? v : rate ? v / rate : null), wealth = inUsd(capital), show = (v: number) => cash(purse.unit === "$" ? v : v * (rate ?? 0));
  const worth = (p: Position) => { if (p.dollars) return p.dollars; const v = p.size ? readNumber(p.size) : null; return v === null ? null : p.size!.startsWith("Rp") ? (rate ? v / rate : null) : v; };
  const held = list.flatMap((p): Held[] => { const dollars = worth(p), at = status[p.key]?.price ?? p.entry, room = (at / p.stop - 1) * (p.side === "long" ? 1 : -1); return dollars && room > 0 && !status[p.key]?.ended ? [{ key: p.key, asset: p.asset, long: p.side === "long", dollars, room: Math.abs(p.stop / at - 1) }] : []; });
  const { data: days, failed: noDays } = useLive<Days>(list.length ? "/api/halver/days" : null, 30 * 60_000), planned = held.reduce((s, h) => { const p = list.find((x) => x.key === h.key)!; return s + h.dollars * Math.abs(p.stop / p.entry - 1); }, 0);
  const twin = days && entry && stop && !wrong ? list.map((p) => ({ p, together: togetherness({ asset, long }, { asset: p.asset, long: p.side === "long" }, days.moves) })).sort((a, b) => b.together - a.together)[0] : undefined;
  if (twin && twin.together >= 0.7) notes.push(["flat", id ? `Posisi ini untung dan rugi bareng ${nameOf(twin.p.asset, id)} ${twin.p.side === "long" ? "Long" : "Short"} kamu di ${num(twin.together * 100, id, 0)}% hari. Risikonya bertambah, bukan tersebar.` : `This wins and loses together with your ${nameOf(twin.p.asset, id)} ${twin.p.side === "long" ? "Long" : "Short"} on ${num(twin.together * 100, id, 0)}% of days. It adds risk instead of spreading it.`]);
  const results = useResults(), limits = useLimits(), today = tally(results.filter((r) => isToday(r.closedAt))), trades = list.filter((p) => isToday(p.savedAt)).length + results.filter((r) => isToday(r.openedAt)).length, used = wealth ? (Math.max(0, -today.dollars) / wealth) * 100 : 0;
  const brake: DayState = { net: today.dollars, trades, used, over: used >= limits.loss || trades >= limits.trades }, [sure, setSure] = useState(false), held0 = limits.on && brake.over;
  const [closing, setClosing] = useState<{ key: string; exit: string } | null>(null);
  const close = (p: Position) => { if (!closing) return; const ended = status[p.key]?.ended, hit = ended && closing.exit === typed(p[ended], p.asset), exit = hit ? p[ended] : readNumber(closing.exit); if (!exit) return; const dollars = worth(p); addResult({ key: p.key, asset: p.asset, side: p.side, entry: p.entry, exit, stop: p.stop, target: p.target, leverage: p.leverage, ...(dollars ? { dollars } : {}), openedAt: p.savedAt, closedAt: Date.now(), how: hit ? ended! : "manual" }); setClosing(null); onRemove(p.key); };
  const typed = (v: number, a: Asset) => { const d = digitsOf(a, v); return d ? num(v, id, d) : String(Math.round(v)); };
  const field = (key: string, label: string, value: string, set: (v: string) => void, unit?: string) => <label key={key} className="hv-field"><span>{label}</span><span>{unit && <i>{unit}</i>}<input id={`hv-${key}`} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => set(e.target.value)} /></span></label>;
  type Fact = [string, string, string?];
  const out: Fact[] = [
    [id ? "Modal yang dipakai" : "Margin used", margin ? cash(margin) : "—"], ...(lots ? [[id ? "Ukuran lot" : "Lot size", `${num(lots, id, lots < 0.1 ? 3 : 2)} lot`] as Fact] : []), ...(units && !pair ? [[id ? "Jumlah" : "Amount", `${num(units, id, units < 1 ? 5 : 3)} ${asset === "GOLD" ? "oz" : groupOf(asset) === "index" ? "unit" : asset}`] as Fact] : []),
    [id ? "Kalau kena stop" : "If the stop is hit", loss && size ? `−${cash(loss)}${pips(stop)}` : "—", "down"], [id ? "Kalau kena target" : "If the target is hit", size && gain ? `+${cash(size * gain)}${pips(target)}` : "—", "up"],
    [id ? "Untung banding rugi" : "Reward to risk", rr ? `${num(rr, id)} : 1` : "—", rr && rr >= 2 ? "up" : ""], [id ? "Peluang kena stop, 24 jam" : "Chance of the stop, 24 hours", chance === null ? "—" : pct(chance), chance && chance > 0.5 ? "down" : ""],
  ];
  const ready = entry && stop && target && !wrong && !wrongTarget && chance !== null;

  return (
    <div className="hv-book">
    <Brake limits={limits} state={brake} capital={wealth} cash={show} id={id} />
    <div className="hv-cols hv-pos">
      <section className="hv-block">
        <div className="hv-block-head"><h3>{id ? "Ukuran posisi" : "Position size"}, {nameOf(asset, id)}</h3>{!basket && <Choice<"long" | "short"> label={id ? "Arah posisi" : "Side"} value={side} onChange={(v) => { setSide(v); if (entry) fill(v, entry); }} options={[{ value: "long", label: "Long", tone: "up" }, { value: "short", label: "Short", tone: "down" }]} />}</div>
        {basket ? <p className="hv-empty">{id ? `${asset} tidak bisa ditradingkan langsung. Pilih aset lain di baris harga.` : `${asset} cannot be traded directly. Pick another asset in the price row.`}</p> : <>
          <div className="hv-fields">
            {field("capital", id ? "Modal" : "Capital", purse.capital, (v) => fund({ ...purse, capital: v }))}
            <div className="hv-field"><span>{id ? "Mata uang" : "Currency"}</span><Choice<"$" | "Rp"> label={id ? "Mata uang" : "Currency"} value={purse.unit} onChange={(unit) => fund({ ...purse, unit })} options={[{ value: "$", label: "$" }, { value: "Rp", label: "Rp" }]} /></div>
            {field("risk", id ? "Batas rugi (%)" : "Max loss (%)", purse.risk, (v) => fund({ ...purse, risk: v }))}
            {field("leverage", "Leverage (x)", text.leverage, (v) => setText({ ...text, leverage: v }))}
            {field("entry", "Entry", text.entry, (v) => setText({ ...text, entry: v }))}{field("stop", "Stop", text.stop, (v) => setText({ ...text, stop: v }))}{field("target", "Target", text.target, (v) => setText({ ...text, target: v }))}
          </div>
          <div className="hv-size" aria-live="polite"><span>{id ? "Besar posisi" : "Position size"}</span><b>{size ? cash(size) : "—"}</b></div>
          {notes.length > 0 && <ul className="hv-warn">{notes.map(([tone, note]) => <li key={note} className={tone}>{note}</li>)}</ul>}
          <dl className="hv-rows">{out.map(([label, value, tone]) => <div key={label}><dt>{label}</dt><dd className={tone}>{value}</dd></div>)}</dl>
          <button type="button" className="hv-btn solid" disabled={!ready || list.length >= MOST} onClick={() => { if (!ready) return; if (held0 && !sure) return setSure(true); setSure(false); onAdd({ key: `${Date.now()}`, asset, side, entry, stop, target, leverage, savedAt: Date.now(), chance, ...(size ? { size: cash(size) } : {}), ...(inDollars ? { dollars: inDollars } : {}) }); }}>{list.length >= MOST ? (id ? "Sudah 10 posisi" : "10 positions saved") : held0 && sure ? (id ? "Batas hari ini tercapai. Tetap pantau?" : "Past today's limit. Watch it anyway?") : id ? "Pantau posisi ini" : "Watch this position"}</button>
          <p className="hv-fine">{pair ? (id ? "Belum termasuk spread dan swap. Lot dihitung untuk lot standar 100.000." : "Spread and swap are not included. One lot is the standard 100,000.") : id ? "Belum termasuk fee dan funding." : "Fees and funding are not included."}</p>
        </>}
      </section>
      <section className="hv-block">
        <h3>{id ? "Yang dipantau" : "Being watched"}{list.length > 0 && <em>{list.length}</em>}</h3>
        {!list.length && <p className="hv-empty">{id ? "Belum ada. Simpan posisimu dari hitungan ini, dan HALVER mengecek ulang risikonya setiap kali halaman dibuka." : "Nothing yet. Save a position from this calculator and HALVER rechecks its risk whenever the page is open."}</p>}
        <ul className="hv-watched">{list.map((p) => {
          const s = status[p.key], up = p.side === "long", cost = (v: number) => priceText(v, p.asset, id), place = (v: number) => Math.max(0, Math.min(100, ((v - p.stop) / (p.target - p.stop)) * 100)), result = s ? (isPair(p.asset) ? pipsIn(p.asset, s.price - p.entry) * (up ? 1 : -1) : (s.price / p.entry - 1) * (up ? 1 : -1) * p.leverage * 100) : null;
          return <li key={p.key}>
            <div className="hv-w-head"><b>{nameOf(p.asset, id)}</b><span className={up ? "up" : "down"}>{up ? "Long" : "Short"} {num(p.leverage, id, 0)}x</span>{p.size && <span>{p.size}</span>}<em className={result === null || Math.abs(result) < 0.05 ? "" : result > 0 ? "up" : "down"}>{result === null ? "—" : isPair(p.asset) ? `${result >= 0 ? "+" : "−"}${num(Math.abs(result), id, 0)} ${id ? "pip" : "pips"}` : signed(result, id)}</em>
              <button type="button" onClick={() => onRemove(p.key)} aria-label={`${id ? "Hapus" : "Remove"} ${p.asset} ${p.side}`}>×</button></div>
            <div className="hv-track" role="img" aria-label={`Stop ${cost(p.stop)}, entry ${cost(p.entry)}, target ${cost(p.target)}${s ? `, ${id ? "harga" : "price"} ${cost(s.price)}` : ""}`}><i style={{ width: `${place(p.entry)}%` }} />{s && <b style={{ left: `${place(s.price)}%` }} />}</div>
            <p className="hv-w-ends"><span>Stop {cost(p.stop)}</span><span>Entry {cost(p.entry)}</span><span>Target {cost(p.target)}</span></p>
            <p className={`hv-w-say ${s?.tone ?? ""}`}>{s?.text ?? (id ? "Menghitung" : "Checking")}</p>
            {s && s.chance < 1 && <p className="hv-fine">{id ? `Peluang kena stop dalam 24 jam: ${pct(s.chance)}. Waktu disimpan: ${pct(p.chance)}.` : `Chance of the stop within 24 hours: ${pct(s.chance)}. When saved: ${pct(p.chance)}.`}</p>}
            {closing?.key === p.key ? <form className="hv-close" onSubmit={(e) => { e.preventDefault(); close(p); }}><label className="hv-field"><span>{id ? "Ditutup di harga" : "Closed at"}</span><span><input inputMode="decimal" autoComplete="off" autoFocus value={closing.exit} onChange={(e) => setClosing({ key: p.key, exit: e.target.value })} /></span></label><div className="hv-share-do"><button type="submit" className="hv-btn solid" disabled={!readNumber(closing.exit)}>{id ? "Catat hasilnya" : "Write it down"}</button><button type="button" className="hv-btn" onClick={() => setClosing(null)}>{id ? "Batal" : "Cancel"}</button></div></form>
              : <button type="button" className="hv-link hv-close-open" onClick={() => setClosing({ key: p.key, exit: typed(s?.ended ? p[s.ended] : s?.price ?? p.entry, p.asset) })}>{s?.ended ? (id ? `Catat dan selesaikan, kena ${s.ended}` : `Write it down, ${s.ended} hit`) : id ? "Tutup posisi" : "Close position"}</button>}
          </li>;
        })}</ul>
        {list.length > 0 && <p className="hv-fine">{id ? <>{person ? "Tersimpan di akunmu." : <>Tersimpan di browser ini saja. <button type="button" className="hv-link" onClick={() => openAccount("login")}>Masuk</button> supaya muncul di semua perangkat.</>} <button type="button" className="hv-link" onClick={() => openAlerts(true)}>Nyalakan notifikasi</button> supaya tetap dapat kabar saat halaman ditutup.</> : <>{person ? "Kept in your account." : <>Kept in this browser only. <button type="button" className="hv-link" onClick={() => openAccount("login")}>Sign in</button> to see them on every device.</>} <button type="button" className="hv-link" onClick={() => openAlerts(true)}>Switch alerts on</button> to hear about them while the page is closed.</>}</p>}
      </section>
      <BookPanel held={held} list={list} planned={planned} capital={wealth} days={days} failed={noDays} cash={show} id={id} />
    </div>
    <Week results={results} cash={show} onShare={onShare} now={Date.now()} id={id} />
    </div>
  );
}
