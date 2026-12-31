import type { Asset } from "../../lib/assets";
import type { Today, Verdict } from "../../lib/today";
import { clock, day, nameOf, num } from "./copy";

/** The verdict on today in a few words, the same on the page and in the morning brief. */
export const verdictName = (v: Verdict, id: boolean) => ({
  go: id ? "Boleh" : "Yes", care: id ? "Boleh, hati-hati" : "Yes, with care", wait: id ? "Jangan dulu" : "Not now", closed: id ? "Pasar tutup" : "Market closed", done: id ? "Cukup untuk hari ini" : "Enough for today",
})[v.level];
export const verdictTone = (v: Verdict) => ({ go: "up", care: "flat", wait: "down", closed: "", done: "down" })[v.level];
const today = (utc: number, now: number, id: boolean) => (day(utc, id) === day(now, id) ? "" : `${day(utc, id)}, `);

export function verdictWhy(v: Verdict, t: Today, now: number, id: boolean): string {
  const x = `${num(t.rough, id)}x`, r = v.release;
  if (v.level === "done") return id ? "Daily limit kamu sudah tercapai. Lanjut besok." : "The daily limit you set has been reached. Carry on tomorrow.";
  if (v.level === "closed") return id ? `${nameOf(t.asset as Asset, id)} buka lagi ${day(v.until!, id)}.` : `${nameOf(t.asset as Asset, id)} opens again on ${day(v.until!, id)}.`;
  if (v.level === "wait" && v.until && r) return r.utc > now ? (id ? `${r.name} rilis ${clock(r.utc)}. Tunggu sampai ${clock(v.until)}.` : `${r.name} is out at ${clock(r.utc)}. Wait until ${clock(v.until)}.`) : id ? `${r.name} baru rilis. Tunggu sampai ${clock(v.until)}.` : `${r.name} just came out. Wait until ${clock(v.until)}.`;
  if (v.level === "wait") return id ? `Volatilitas diperkirakan ${x} normal. Stop loss biasa gampang kena.` : `Volatility is expected at ${x} normal. A usual stop loss is easily hit.`;
  if (v.level === "care" && r) return id ? `${r.name} rilis ${today(r.utc, now, id)}${clock(r.utc)}. Kurangi exposure sebelum rilis.` : `${r.name} is out ${day(r.utc, id) === day(now, id) ? "" : `on ${day(r.utc, id)} `}at ${clock(r.utc)}. Reduce exposure before then.`;
  if (v.level === "care" && v.size >= 1) return id ? "Volatilitas sedikit di atas normal. Jangan tambah position size." : "Volatility is slightly above normal. Do not size up.";
  if (v.level === "care") return id ? `Volatilitas diperkirakan ${x} normal. Kecilkan position size.` : `Volatility is expected at ${x} normal. Reduce position size.`;
  return t.rough < 0.8 ? (id ? `Volatilitas rendah, sekitar ${x} normal. Pasang target yang dekat.` : `Low volatility, about ${x} normal. Keep targets close.`) : id ? "Volatilitas normal dan tidak ada high impact news dalam 24 jam." : "Volatility is normal, with no high-impact news within 24 hours.";
}
