"use client";

import { price as priceText, type Asset } from "../../../lib/assets";
import { sideOfBull, type Bias } from "../../../lib/bias";
import { above, below, type Plan } from "../../../lib/plan";
import { touchChance } from "../../../lib/risk/math";
import type { AssetRisk } from "../../../lib/risk/risk";
import type { SavedPosition } from "../../../lib/position";
import { judge, type Today } from "../../../lib/today";
import { biasName } from "../../lib/bias";
import { clock, day, nameOf, num, signed } from "../../lib/copy";
import { verdictWhy } from "../../lib/today";
import { useOver } from "./Today";
import type { Draft } from "./Positions";
import { Waiting } from "./ui";
import { useLive } from "./use-live";

type Mark = { price: number; kind: "level" | "edge" };

/** The levels of today drawn to scale: price in the middle, where it usually ends the day as a band, and the chance that each level is touched. */
function Ladder({ marks, price, low, high, touched, asset, id }: { marks: Mark[]; price: number; low: number; high: number; touched: (level: number) => number; asset: Asset; id: boolean }) {
  const all = [...marks.map((m) => m.price), low, high], top = Math.log(Math.max(...all)), bottom = Math.log(Math.min(...all)), tall = 380, pad = 26, y = (v: number) => pad + ((top - Math.log(v)) / (top - bottom)) * (tall - pad * 2);
  // Words need room: a level too close to the price or to another one is pushed a little, its line stays where it is.
  const rows = [...marks.map((m) => ({ ...m, at: y(m.price), now: false })), { price, kind: "level" as const, at: y(price), now: true }].sort((a, b) => a.at - b.at), spots = rows.map((r) => r.at);
  for (let round = 0; round < 40; round += 1) for (let i = 1; i < spots.length; i += 1) { const lack = 40 - (spots[i] - spots[i - 1]); if (lack > 0) { spots[i] += lack / 2; spots[i - 1] -= lack / 2; } }
  const over = Math.max(0, pad - 8 - spots[0]), under = Math.max(0, spots[spots.length - 1] - (tall - pad + 8));
  return (
    <div className="hv-levels" style={{ height: tall }}>
      <i className="band" style={{ top: y(high), height: y(low) - y(high) }} aria-hidden="true" />
      {rows.map((r, i) => {
        const chance = r.now ? 0 : touched(r.price), up = r.price > price, spot = spots[i] + over - under;
        return <div key={`${r.now}-${r.price}`} className={r.now ? "now" : up ? "up" : "down"}>
          <i style={{ top: r.at }} aria-hidden="true" />
          <p style={{ top: spot }}><b>{priceText(r.price, asset, id)}</b><span>{r.now ? (id ? "harga sekarang" : "price now") : `${signed((r.price / price - 1) * 100, id, Math.abs(r.price / price - 1) < 0.01 ? 2 : 1)}${r.kind === "edge" ? (id ? ", batas rentang" : ", edge of the range") : ""}`}</span></p>
          {!r.now && <p className="chance" style={{ top: spot }}><b>{num(chance * 100, id, 0)}%</b><span>{id ? "kesentuh" : "touched"}</span></p>}
        </div>;
      })}
    </div>
  );
}

/** What to wait for today, written down before it happens. */
export default function PlanPanel({ asset, live, risk, today, bias, list, rate, now, onSize, id }: { asset: Asset; live?: number; risk: AssetRisk | null; today: Today | null; bias: Bias | null; list: SavedPosition[]; rate: number | null; now: number; onSize: (draft: Draft) => void; id: boolean }) {
  const { data: plan, failed } = useLive<Plan>(`/api/halver/plan?asset=${asset}`, 5 * 60_000), over = useOver(list, rate, now), t = (a: string, b: string) => (id ? a : b);
  if (!plan || !risk || risk.asset !== asset || !today || !now) return <Waiting failed={failed} id={id} lines={8} />;
  const price = live ?? risk.price, h = risk.horizons.h24, far = risk.horizons.h72, v = judge(today, now, over), money = (x: number) => priceText(x, asset, id), pct = (x: number) => `${num(x * 100, id, 0)}%`, basket = asset === "TOTAL2" || asset === "TOTAL3";
  const low = price * Math.exp(-h.range), high = price * Math.exp(h.range), reach = 1.8 * h.range, near = (l: number) => Math.abs(Math.log(l / price)) <= reach;
  // Without a turning point close by, the edge of the day's usual range takes its place.
  const ups = above(plan.levels, price, plan.gap).filter(near).slice(0, 2), downs = below(plan.levels, price, plan.gap).filter(near).slice(0, 2);
  const up: Mark = ups.length ? { price: ups[0], kind: "level" } : { price: high, kind: "edge" }, down: Mark = downs.length ? { price: downs[0], kind: "level" } : { price: low, kind: "edge" };
  const marks: Mark[] = [up, down, ...[...ups.slice(1), ...downs.slice(1)].map((p): Mark => ({ price: p, kind: "level" }))];
  const touched = (l: number) => touchChance(h, Math.abs(l / price - 1), l < price), candle = plan.daily ? "1D" : "4H", releases = today.releases.filter((r) => r.utc > now).sort((a, b) => a.utc - b.utc), next = releases[0], held = v.level === "wait" || v.level === "closed" || v.level === "done";
  const side = bias ? sideOfBull(bias.bull.trade) : "even";
  const scenario = (long: boolean) => {
    const entry = (long ? up : down).price, room = today.stop[long ? 0 : 1], stop = entry * (long ? 1 - room : 1 + room);
    // The first level far enough away to be worth the risk, else where three days usually end at most.
    const beyond = (long ? above(plan.levels, entry, plan.gap) : below(plan.levels, entry, plan.gap)), edge = price * Math.exp((long ? 1 : -1) * far.range), worth = beyond.find((l) => Math.abs(l / entry - 1) >= room), target = worth && (long ? worth <= edge : worth >= edge) ? worth : long ? Math.max(edge, entry * (1 + room * 0.5)) : Math.min(edge, entry * (1 - room * 0.5));
    const pays = Math.abs(target / entry - 1) / room, past = plan.test?.[long ? "up" : "down"], known = past && past.n >= 40, with_ = side !== "even" && (side === "bull") === long;
    return (
      <section className="hv-if-then" key={String(long)}>
        <h3 className={long ? "up" : "down"}>{long ? t(`Kalau tembus ke atas ${money(entry)}`, `If it breaks above ${money(entry)}`) : t(`Kalau tembus ke bawah ${money(entry)}`, `If it breaks below ${money(entry)}`)}</h3>
        <p>{t(`Tunggu candle ${candle} ditutup di ${long ? "atasnya" : "bawahnya"}, jangan kejar saat baru nyentuh.`, `Wait for a ${candle} candle to close ${long ? "above" : "below"} it; do not chase the first touch.`)} {side === "even" ? "" : with_ ? t("Ini searah keadaan hari ini.", "This goes with the state of the day.") : t("Ini melawan keadaan hari ini.", "This goes against the state of the day.")}</p>
        <dl className="hv-rows">
          <div><dt>{t("Sasaran", "Aim")}</dt><dd>{money(target)}</dd></div>
          <div><dt>{t("Batal kalau balik ke", "Wrong if it returns to")}</dt><dd>{money(stop)}</dd></div>
          <div><dt>{t("Hasil dibanding risiko", "Reward against risk")}</dt><dd className={pays >= 1.5 ? "up" : pays >= 1 ? "flat" : "down"}>{num(pays, id)}x{pays < 1 ? t(", belum sepadan", ", not worth it") : ""}</dd></div>
          {known && <div><dt>{t("Masih di luar sehari kemudian", "Still beyond it a day later")}</dt><dd>{pct(past.held / past.n)} {t("dari", "of")} {num(past.n, id, 0)}</dd></div>}
        </dl>
        {!basket && !held && <button type="button" className="hv-btn" onClick={() => onSize({ asset, side: long ? "long" : "short", entry, stop, target, leverage: 5 })}>{t("Hitung ukurannya", "Work out the size")}</button>}
      </section>
    );
  };
  const lead = held ? verdictWhy(v, today, now, id) : side === "even" ? t(`Belum ada sisi yang unggul. Tunggu harga keluar dari ${money(down.price)} – ${money(up.price)}.`, `Neither side leads. Wait for price to leave ${money(down.price)} – ${money(up.price)}.`)
    : t(`Keadaannya ${biasName(bias!.bull.trade, id)}, jadi skenario ${side === "bull" ? "atas" : "bawah"} yang searah. Di antara dua level, belum ada alasan masuk.`, `The state is ${biasName(bias!.bull.trade, id)}, so the ${side === "bull" ? "upper" : "lower"} case goes with it. Between the two levels there is no reason to enter.`);
  const d = new Date(now), weekend = [0, 6].includes(d.getUTCDay()), slots = plan.clock?.slice(weekend ? 6 : 0, weekend ? 12 : 6), hours = (i: number) => `${String((i * 4 + 7) % 24).padStart(2, "0")}:00 – ${String((i * 4 + 11) % 24).padStart(2, "0")}:00 WIB`;
  const differs = slots && Math.max(...slots) / Math.min(...slots) > 1.15, most = slots ? slots.indexOf(Math.max(...slots)) : 0, least = slots ? slots.indexOf(Math.min(...slots)) : 0;
  return (
    <div className="hv-plan">
      <h2 className="hv-plan-lead">{held ? t("Hari ini nunggu dulu", "Today, wait") : t(`Rencana ${nameOf(asset, id)} hari ini`, `${nameOf(asset, id)} plan for today`)}</h2>
      <p className="hv-say">{lead}{!held && next ? t(` Berlaku sampai ${next.name}, ${day(next.utc, id)} ${clock(next.utc)}.`, ` Good until ${next.name}, ${day(next.utc, id)} ${clock(next.utc)}.`) : ""}</p>
      <div className="hv-plan-body">
        <Ladder marks={marks} price={price} low={low} high={high} touched={touched} asset={asset} id={id} />
        <div className="hv-plan-cases">{side === "bear" ? <>{scenario(false)}{scenario(true)}</> : <>{scenario(true)}{scenario(false)}</>}</div>
      </div>
      <dl className="hv-stats hv-plan-foot">
        <div><dt>{t("Jam yang dihindari", "Hours to avoid")}</dt><dd>{releases.length ? releases.slice(0, 2).map((r) => `${r.name}, ${clock(r.utc - 3 * 3600_000).slice(0, 5)} – ${clock(r.utc + 3600_000)}`).join("; ") : t("Tidak ada rilis besar", "No big release")}</dd></div>
        {differs && <div><dt>{t("Biasanya paling ramai", "Usually busiest")}</dt><dd>{hours(most)}</dd></div>}
        {differs && <div><dt>{t("Biasanya paling sepi", "Usually quietest")}</dt><dd>{hours(least)}</dd></div>}
        <div><dt>{t("Ukuran paling besar", "Largest size")}</dt><dd>{v.size >= 1 ? t("Seperti biasa", "As usual") : `${num(v.size, id)}x ${t("biasanya", "your usual")}`}</dd></div>
      </dl>
      <p className="hv-fine">{t("Pita emas: 8 dari 10 hari berakhir di dalamnya. Kesentuh: peluang harga menyentuh level itu dalam 24 jam. Levelnya dari titik balik harga terakhir, bukan tebakan arah.", "Gold band: 8 in 10 days end inside it. Touched: the chance that price touches the level within 24 hours. Levels are the latest turning points of price, not a guess of the direction.")}</p>
    </div>
  );
}
