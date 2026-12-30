import { upOf } from "./chart";
import type { AssetForecast } from "../../lib/forecast/forecast";
import type { AssetBreakout, BreakoutReason, BreakoutReport } from "../../lib/risk/breakout";
import { distanceFor, touchChance } from "../../lib/risk/math";
import type { AssetRisk } from "../../lib/risk/risk";
import { IMPACT, releaseType } from "../../lib/calendar/impact";
import type { CalendarEvent } from "../components/home/types";
import { price as priceText, type Asset } from "../../lib/assets";
import { day, money, nameOf, num, reasonText, signed, spanOf } from "./copy";

const p0 = (v: number, id: boolean) => (v > 0 && v < 0.005 ? "<1%" : `${num(v * 100, id, 0)}%`);

export function breakoutReason({ key, value }: BreakoutReason, up: boolean, id: boolean) {
  const v = num(value, id, key === "volume" ? 1 : key === "over" ? 2 : 0);
  switch (key) {
    case "over": return id ? `Menembus ${v}% melewati level` : `Went ${v}% past the level`;
    case "volume": return id ? `Volume ${v}x dari biasanya` : `Volume ${v}x normal`;
    case "takers": return id ? `${v}% volume dari ${up ? "pembeli" : "penjual"} agresif` : `${v}% of volume from aggressive ${up ? "buyers" : "sellers"}`;
    case "close": return id ? `Candle ditutup di ${v}% rentangnya` : `The candle closed at ${v}% of its range`;
    case "run": return id ? `Sudah bergerak ${v}% dalam 24 jam` : `Already moved ${v}% in 24 hours`;
  }
}

/** What the last 24 hours look like when no level has broken. */
export function moveRead(a: AssetBreakout, id: boolean, live?: number): { title: string; tone: "up" | "down" | "flat"; lines: string[]; rows: Array<[name: string, value: string, tone: string]> } {
  const { volume, takers } = a.now, change = live ?? a.now.change, up = change >= 0, small = Math.abs(change) < 0.7;
  const thin = volume < 0.85, busy = volume > 1.2, backed = up ? takers > 50.5 : takers < 49.5;
  const title = small ? (id ? "Belum ada gerakan berarti" : "No real move yet")
    : busy && backed ? (id ? `${up ? "Naiknya" : "Turunnya"} didukung volume` : `The ${up ? "rise" : "drop"} has volume behind it`)
    : thin ? (id ? `${up ? "Naiknya" : "Turunnya"} tipis, hati-hati jebakan` : `The ${up ? "rise" : "drop"} is thin, beware of a trap`)
    : id ? `${up ? "Naiknya" : "Turunnya"} biasa saja` : `An ordinary ${up ? "rise" : "drop"}`;
  return { title, tone: small || !(busy && backed) ? "flat" : up ? "up" : "down", rows: [
    [id ? "Perubahan 24 jam" : "24h change", signed(change, id), up ? "up" : "down"],
    [id ? "Volume dibanding 20 hari" : "Volume against 20 days", `${num(volume, id, 2)}x`, busy ? "up" : thin ? "flat" : ""],
    [id ? "Pembeli agresif" : "Taker buys", `${num(takers, id)}%`, takers > 50.5 ? "up" : takers < 49.5 ? "down" : ""],
  ], lines: [
    id ? `${a.asset} ${signed(change, id)} dalam 24 jam.` : `${a.asset} ${signed(change, id)} over 24 hours.`,
    id ? `Volume ${num(volume, id, 2)}x dari rata-rata 20 hari, ${thin ? "di bawah biasa" : busy ? "di atas biasa" : "normal"}.` : `Volume is ${num(volume, id, 2)}x its 20-day average, ${thin ? "below normal" : busy ? "above normal" : "normal"}.`,
    id ? `Pembeli agresif ${num(takers, id)}% dari volume, ${Math.abs(takers - 50) < 0.5 ? "seimbang" : takers > 50 ? "lebih banyak yang mengejar beli" : "lebih banyak yang mengejar jual"}.` : `Aggressive buyers are ${num(takers, id)}% of volume, ${Math.abs(takers - 50) < 0.5 ? "balanced" : takers > 50 ? "more people chasing buys" : "more people chasing sells"}.`,
  ] };
}

type Data = { asset: Asset; forecast?: AssetForecast; risk?: AssetRisk; breakout?: AssetBreakout; report?: BreakoutReport; events: CalendarEvent[]; price?: number; change?: number; id: boolean };
export type QuickKey = "direction" | "trap" | "safe" | "event";

/** Instant answers for the suggested questions. Same data as the assistant, without spending a question. */
export function quickAnswer(key: QuickKey, { asset, forecast: f, risk: r, breakout: b, report, events, price, change, id }: Data): string | null {
  if (key === "direction") {
    if (!f) {
      if (!r) return null;
      const h = r.horizons.h24, at = price ?? r.price, name = nameOf(asset, id), within = spanOf(asset, "h24", id), low = priceText(at * Math.exp(-h.range), asset, id), high = priceText(at * Math.exp(h.range), asset, id);
      const up = upOf(null, r, "h24"), tested = h.lean?.tested, side = Math.abs(up - 0.5) < 0.015 ? (id ? "hampir seimbang" : "is almost even") : up > 0.5 ? (id ? "condong naik" : "leans up") : id ? "condong turun" : "leans down";
      const why = [...(h.lean?.why ?? [])].filter((x) => Math.abs(x.points) >= 0.05).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3).map((x) => `- ${reasonText(x, asset, id)} (${x.points >= 0 ? (id ? "dorong naik" : "pushes up") : id ? "dorong turun" : "pushes down"})`).join("\n");
      return id
        ? `Untuk ${within} ke depan, ${name} ${side}: ${p0(up, id)} naik, ${p0(1 - up, id)} turun.\n${why || `- Belum ada bacaan yang terbukti menggeser arahnya, angkanya dari seberapa sering ${name} naik di masa lalu`}\n- Volatilitas sekarang ${num(r.pace, id, 2)}x dari normal setahun\nYang lebih bisa dipegang adalah rentangnya: 8 dari 10 kali harga berakhir di antara ${low} dan ${high}.${tested ? ` Arah saja benar ${num(tested.hit * 100, id)}% waktu diuji, jadi pakai sebagai konteks.` : ""}`
        : `Over the next ${within}, ${name} ${side}: ${p0(up, id)} up, ${p0(1 - up, id)} down.\n${why || `- No reading has proven to move its direction; the odds come from how often ${name} rose in the past`}\n- Volatility is ${num(r.pace, id, 2)}x its one-year normal\nThe range is the dependable part: 8 times out of 10 price ends between ${low} and ${high}.${tested ? ` Direction alone was right ${num(tested.hit * 100, id)}% of the time in testing, so treat it as context.` : ""}`;
    }
    const why = f.reasons.filter((x) => Math.abs(x.points) >= 0.05).slice(0, 3).map((x) => `- ${reasonText(x, f.asset, id)} (${x.points >= 0 ? (id ? "dorong naik" : "pushes up") : id ? "dorong turun" : "pushes down"})`).join("\n");
    const side = f.lean === "NEUTRAL" ? (id ? "belum condong ke mana-mana" : "leans to neither side") : f.lean === "BULLISH" ? (id ? "sedikit condong naik" : "leans slightly up") : id ? "sedikit condong turun" : "leans slightly down";
    return id
      ? `Untuk 24 jam ke depan, ${f.asset} ${side}: ${p0(f.up, id)} naik, ${p0(f.down, id)} turun.\n${why}\nYang lebih bisa dipegang adalah rentangnya: 8 dari 10 kali harga berakhir di antara ${money(f.low, id)} dan ${money(f.high, id)}. Arah saja cuma benar ${num(f.test.hitRate * 100, id)}% waktu diuji, jadi pakai sebagai konteks.`
      : `Over the next 24 hours ${f.asset} ${side}: ${p0(f.up, id)} up, ${p0(f.down, id)} down.\n${why}\nThe range is the dependable part: 8 times out of 10 price ends between ${money(f.low, id)} and ${money(f.high, id)}. Direction alone was right ${num(f.test.hitRate * 100, id)}% of the time in testing, so treat it as context.`;
  }
  if (key === "trap") {
    if (!b || !report) return null;
    if (b.active) {
      const up = b.active.side === "up", why = b.active.reasons.slice(0, 3).map((x) => `- ${breakoutReason(x, up, id)} (${x.points >= 0 ? (id ? "memperkuat" : "supports it") : id ? "melemahkan" : "weakens it"})`).join("\n");
      return id ? `${b.asset} menembus ${up ? "ke atas" : "ke bawah"} ${money(b.active.level, id)}. Peluang tembusan ini bertahan 24 jam: ${p0(b.active.chance, id)}.\n${why}\nWaktu diuji, tembusan yang dinilai kuat bertahan ${p0(report.strong.held, id)}, yang lemah ${p0(report.weak.held, id)}.`
        : `${b.asset} broke ${up ? "above" : "below"} ${money(b.active.level, id)}. Chance the break holds for 24 hours: ${p0(b.active.chance, id)}.\n${why}\nIn testing, breaks rated strong held ${p0(report.strong.held, id)} of the time, weak ones ${p0(report.weak.held, id)}.`;
    }
    const m = moveRead(b, id, change);
    return `${m.title}.\n${m.lines.map((l) => `- ${l}`).join("\n")}\n${id ? `Belum ada tembusan: harga masih di antara ${money(b.low, id)} dan ${money(b.high, id)}. Kalau salah satunya ditembus, HALVER langsung menilai asli atau jebakan.` : `No breakout: price is still between ${money(b.low, id)} and ${money(b.high, id)}. Once either breaks, HALVER rates it as real or a trap.`}`;
  }
  if (key === "safe") {
    if (!r) return null;
    const h = r.horizons.h24, now = price ?? r.price, chance = touchChance(h, 0.095, true), one = touchChance(h, 0.02, true), stop = distanceFor(h, 0.2, true), cash = (v: number) => priceText(v, asset, id);
    return id
      ? `Long ${nameOf(asset, id)} 10x di ${cash(now)} terlikuidasi sekitar ${cash(now * 0.905)}. Peluang tersentuh dalam ${spanOf(asset, "h24", id)}: ${p0(chance, id)}.\n- Stop 2% di bawah harga: peluang kena ${p0(one, id)}\n- Supaya peluangnya turun ke 20%, stop perlu ${num(stop * 100, id)}% (${cash(now * (1 - stop))})\n- Volatilitas sekarang ${num(r.pace, id, 2)}x dari normal setahun`
      : `A 10x ${nameOf(asset, id)} long at ${cash(now)} is liquidated near ${cash(now * 0.905)}. Chance of touching it within ${spanOf(asset, "h24", id)}: ${p0(chance, id)}.\n- A stop 2% below price: ${p0(one, id)} chance of being hit\n- To bring that down to 20%, the stop needs ${num(stop * 100, id)}% (${cash(now * (1 - stop))})\n- Volatility is ${num(r.pace, id, 2)}x its one-year normal`;
  }
  const next = events.find((e) => e.utcMs > Date.now() && releaseType(e.title));
  if (!next) return null;
  const type = releaseType(next.title)!, i = IMPACT[type];
  return id
    ? `Berikutnya ${type}, ${next.wib}.\n- 15 menit pertama biasanya ${num(i.shock.m15, id)}x lebih kencang dari biasa\n- 24 jam setelah ${i.n} rilis terakhir, BTC naik ${i.up} kali dan turun ${i.n - i.up} kali\n- Tren sebelum rilis tidak bisa menebak arah setelahnya\nJadi yang disiapkan jaraknya, bukan tebakan arahnya. Stop yang aman di hari biasa bisa terlalu dekat di hari rilis.`
    : `Next is ${type}, ${next.wib}.\n- The first 15 minutes usually move ${num(i.shock.m15, id)}x harder than normal\n- 24 hours after the last ${i.n} releases, BTC was up ${i.up} times and down ${i.n - i.up} times\n- The trend before a release did not predict the direction after it\nSo prepare the distance, not a guess. A stop that is safe on an ordinary day can be too close on a release day.`;
}
