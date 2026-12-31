import { quoteOf } from "../../app/lib/chart";
import { clock, day, nameOf, num, shapeName } from "../../app/lib/copy";
import { biasName } from "../../app/lib/bias";
import { setupOn, setupPast, share, sizeOf } from "../../app/lib/radar";
import { verdictName, verdictWhy } from "../../app/lib/today";
import { ASSETS, isCoin, price as priceText, type Asset } from "../assets";
import { halverSide, readyAt, right, type Guess } from "../guess";
import { getPredictions } from "../predict/predict";
import { settle } from "../predict/settle";
import { BANKS } from "../calendar/banks";
import { EVENTS, etToUtcMs, zoneToUtcMs } from "../calendar/events";
import { IMPACT, releaseType } from "../calendar/impact";
import { TOUCHES } from "../calendar/touches";
import { binanceKlines } from "../halver/binance";
import { getSpotGold } from "../market/gold";
import { getBias } from "../halver/bias";
import { getToday } from "../halver/today";
import { getMarket } from "../market/market";
import type { SavedPosition } from "../position";
import { getRadar } from "../risk/radar";
import type { Radar, RadarLevel } from "../radar";
import { track, type Shape } from "../predict/pattern";
import { basketWeights, candles } from "../risk/series";
import { appendBlob, within } from "../store";
import { settled, type Bias, type Side } from "../bias";
import { judge, type Today } from "../today";
import { allDevices, dropDevice, saveSent, send, type Note } from "./store";
import type { Device } from "./types";

const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** Price now, and how far it reached since the last check. */
type Reach = { price: number; high: number; low: number };
type Break = { asset: Asset; shape: Shape; side: 1 | -1; level: number; at: number; daily: boolean };
/** The last settled side of an asset, and when it changed. */
type Turned = Partial<Record<Asset, { side: Side; from: Side; at: number; bull: number }>>;
type Due = { key: string; note: Note; /** Seconds a phone that is off may still get it. */ ttl: number; /** Later than this the same key may be sent again. */ again?: number };

/** One-minute candles catch a touch that is already over when the check runs. */
async function reachOf(asset: Asset, price: number, since: number, positions: SavedPosition[]): Promise<(from: number) => Reach> {
  const still = () => ({ price, high: price, low: price });
  if (!isCoin(asset) || !positions.some((p) => p.asset === asset)) return still;
  const rows = await within(6000, `${asset} minutes`, binanceKlines({ symbol: `${asset}USDT`, interval: "1m", limit: Math.min(180, Math.max(3, Math.ceil((Date.now() - since) / MINUTE) + 2)) })).catch(() => []);
  // Minutes that began before the position was saved say nothing about it.
  return (from) => { const list = rows.filter((r: any[]) => Number(r[0]) >= Math.max(since - MINUTE, from)); return { price, high: Math.max(price, ...list.map((r: any[]) => Number(r[2]))), low: Math.min(price, ...list.map((r: any[]) => Number(r[3]))) }; };
}

async function breakOf(asset: Asset): Promise<Break | null> {
  const basket = asset === "TOTAL2" || asset === "TOTAL3", [bars, scale] = await Promise.all([basket ? basketWeights(asset).then((w) => candles(asset, false, w)) : candles(asset, false), asset === "GOLD" ? getSpotGold().then((g) => g.ratio) : 1]);
  const list = bars.slice(-400), state = track(list).at(-1);
  if (!state?.broke) return null;
  return { asset, shape: state.found.shape, side: state.broke, level: (state.broke > 0 ? state.found.up : state.found.down) * scale, at: list[state.when].end, daily: ASSETS[asset].kind === "session" };
}

export function aboutPosition(p: SavedPosition, r: Reach, id: boolean): Due | null {
  const long = p.side === "long", money = (v: number) => priceText(v, p.asset, id), name = `${nameOf(p.asset, id)} ${long ? "Long" : "Short"}`, url = "/#position", tag = `position-${p.key}`;
  const now = id ? `Harga sekarang ${money(r.price)}.` : `Price is now ${money(r.price)}.`;
  if (long ? r.low <= p.stop : r.high >= p.stop) return { key: `p:${p.key}:done`, ttl: 6 * 3600, note: { url, tag, title: id ? `${name} kena stop loss` : `${name} hit the stop`, body: id ? `Harga menyentuh ${money(p.stop)}. ${now}` : `Price touched ${money(p.stop)}. ${now}` } };
  if (long ? r.high >= p.target : r.low <= p.target) return { key: `p:${p.key}:done`, ttl: 6 * 3600, note: { url, tag, title: id ? `${name} sampai target` : `${name} reached the target`, body: id ? `Harga menyentuh ${money(p.target)}. ${now}` : `Price touched ${money(p.target)}. ${now}` } };
  // Three quarters of the way from the entry to the stop.
  if ((p.entry - r.price) / (p.entry - p.stop) >= 0.75) { const away = Math.abs(p.stop / r.price - 1) * 100; return { key: `p:${p.key}:near`, ttl: 1800, again: 24 * HOUR, note: { url, tag, title: id ? `${name} dekat stop loss` : `${name} is close to the stop`, body: id ? `Tinggal ${num(away, id, away < 1 ? 2 : 1)}% lagi ke ${money(p.stop)}. ${now}` : `${num(away, id, away < 1 ? 2 : 1)}% left to ${money(p.stop)}. ${now}` } }; }
  return null;
}

type Release = { id: string; name: string; utc: number; currency: string; type: keyof typeof IMPACT | null };
/** Releases that move markets hard and come out within the next hour. */
export function releasesSoon(now: number): Release[] {
  const us = EVENTS.flatMap((e): Release[] => { const type = releaseType(e.title), utc = etToUtcMs(e.date, e.timeET); return type && utc ? [{ id: e.id, name: type, utc, currency: "USD", type }] : []; });
  const banks = BANKS.flatMap((e): Release[] => { const utc = e.local ? zoneToUtcMs(e.date, e.local.time, e.local.zone) : null; return utc ? [{ id: e.id, name: e.title.replace(" Rate Decision", ""), utc, currency: e.currency, type: null }] : []; });
  return [...us, ...banks].filter((e) => e.utc > now + 2 * MINUTE && e.utc <= now + 62 * MINUTE);
}
export function aboutRelease(e: Release, device: Device, now: number, id: boolean): Due | null {
  const mine = device.positions.filter((p) => e.currency === "USD" || TOUCHES[e.currency]?.includes(p.asset)).length;
  // Decisions outside the US only matter to someone who holds that currency.
  if (e.currency !== "USD" && !mine) return null;
  const left = Math.round((e.utc - now) / MINUTE), about = left >= 55 ? (id ? "1 jam lagi" : "in 1 hour") : id ? `${left} menit lagi` : `in ${left} minutes`, what = e.type === "FOMC" || !e.type ? (id ? `Suku bunga ${e.type ?? e.name}` : `${e.type ?? e.name} rate decision`) : e.name;
  const usual = e.type ? (id ? `Volatilitas BTC biasanya ${num(IMPACT[e.type].shock.m15, id, 1)}x normal di 15 menit pertama.` : `BTC volatility is usually ${num(IMPACT[e.type].shock.m15, id, 1)}x normal in the first 15 minutes.`) : id ? "Pair-nya biasanya sangat volatil di menit pertama." : "Its pair often moves hard in the first minutes.";
  return { key: `e:${e.id}`, ttl: Math.max(60, Math.round((e.utc - now) / 1000)), note: { url: "/#event", tag: `event-${e.id}`, title: id ? `${what} ${about}` : `${what} ${about}`, body: `${clock(e.utc)}. ${usual}${mine ? (id ? ` Kamu memantau ${mine} posisi.` : ` You are watching ${mine} position${mine > 1 ? "s" : ""}.`) : ""}` } };
}
export function aboutBreak(b: Break, id: boolean): Due {
  const name = nameOf(b.asset, id), up = b.side > 0, level = priceText(b.level, b.asset, id), candle = b.daily ? "1D" : "4H";
  return { key: `b:${b.asset}:${b.shape}:${b.at}`, ttl: 4 * 3600, note: { url: `/?asset=${b.asset}#predict`, tag: `break-${b.asset}`, title: id ? `${name} ${up ? "breakout" : "breakdown"}` : `${name} ${up ? "breakout" : "breakdown"}`, body: id ? `Keluar dari ${shapeName(b.shape, id)}. Candle ${candle} ditutup ${up ? "di atas" : "di bawah"} ${level}, ${day(b.at, id)}.` : `It left the ${shapeName(b.shape, id)}. The ${candle} candle closed ${up ? "above" : "below"} ${level}, ${day(b.at, id)}.` } };
}

/** Remembers the side of every followed asset and answers with those that changed within the last hours. */
async function turnsOf(assets: Asset[], now: number): Promise<Turned> {
  const read = (await Promise.allSettled(assets.map(async (asset) => [asset, (await within(15_000, `${asset} bias`, getBias(asset))).bull.trade] as const))).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!read.length) return {};
  const saved = await appendBlob<Turned>("bias-sides-v1", (old) => {
    const next: Turned = { ...old };
    let changed = false;
    for (const [asset, bull] of read) {
      const before = old?.[asset], side = settled(bull, before?.side ?? null);
      // At most one turn in twenty hours, so an asset on the edge does not keep ringing.
      if (!before) next[asset] = { side, from: side, at: 0, bull }; else if (side !== before.side && now - before.at > 20 * HOUR) next[asset] = { side, from: before.side, at: now, bull }; else continue;
      changed = true;
    }
    return changed ? next : null;
  });
  return Object.fromEntries(Object.entries(saved ?? {}).filter(([, v]) => v!.at > now - 6 * HOUR));
}
export function aboutTurn(asset: Asset, v: NonNullable<Turned[Asset]>, id: boolean): Due {
  const name = nameOf(asset, id), word = (side: Side) => ({ bull: "Bullish", bear: "Bearish", even: id ? "Netral" : "Neutral" })[side];
  return { key: `t:${asset}:${v.at}`, ttl: 6 * 3600, note: { url: `/?asset=${asset}#plan`, tag: `turn-${asset}`, title: id ? `Bias ${name} berubah jadi ${word(v.side)}` : `${name} bias is now ${word(v.side)}`, body: id ? `Dari ${word(v.from)} ke ${biasName(v.bull, id)}. Ini bias market sekarang, bukan prediksi besok. Lihat indikator yang berubah.` : `From ${word(v.from)} to ${biasName(v.bull, id)}. This is the market bias now, not a prediction for tomorrow. See which indicators changed.` } };
}

/** The radar of every followed asset, and since when it has stood at its highest level. */
type Watched = { asset: Asset; radar: Radar; /** When it rose to that level; 0 when it has not. */ rose: number };
type Seen = Partial<Record<Asset, { level: RadarLevel; at: number }>>;
async function radarsOf(assets: Asset[], now: number): Promise<Watched[]> {
  const read = (await Promise.allSettled(assets.map((asset) => within(15_000, `${asset} radar`, getRadar(asset))))).flatMap((r) => (r.status === "fulfilled" && r.value.test.works ? [r.value] : []));
  if (!read.length) return [];
  const saved = await appendBlob<Seen>("radar-seen-v1", (old) => {
    const next: Seen = { ...old };
    let changed = false;
    for (const { asset: name, level } of read) {
      const asset = name as Asset;
      const before = old?.[asset];
      if (before?.level === level) continue;
      // One rise in twenty hours at most; the level itself is always kept up to date.
      next[asset] = { level, at: level === "high" && before && now - before.at > 20 * HOUR ? now : before?.at ?? 0 };
      changed = true;
    }
    return changed ? next : null;
  }).catch(() => null);
  return read.map((radar) => { const s = saved?.[radar.asset as Asset]; return { asset: radar.asset as Asset, radar, rose: s?.level === "high" && s.at > now - 3 * HOUR ? s.at : 0 }; });
}
export function aboutRadar({ asset, radar: r, rose }: Watched, now: number, id: boolean): Due[] {
  const name = nameOf(asset, id), size = sizeOf(r.size, id), url = `/?asset=${asset}#plan`, s = r.started, span = r.session ? (id ? "1 hari bursa ke depan" : "the next trading day") : id ? "24 jam ke depan" : "the next 24 hours";
  const on = setupOn(r.setups), up = on && on.side > 0;
  return [
    ...(on && now - on.at < 5 * HOUR ? [{ key: `c:${asset}:${on.side}:${on.at}`, ttl: 2 * 3600, note: { url, tag: `setup-${asset}`, title: id ? `${name}: setup ${up ? "naik" : "turun"} lengkap` : `${name}: setup for a ${up ? "rise" : "drop"} complete`, body: `${id ? `Candle 4H ${up ? "breakout" : "breakdown"}, CVD ${up ? "naik" : "turun"}, volume ${num(r.setups!.volume, id, 1)}x.` : `4H ${up ? "breakout" : "breakdown"}, CVD ${up ? "up" : "down"}, volume ${num(r.setups!.volume, id, 1)}x.`} ${setupPast(r, on.side, id) ?? ""}`.trim() } }] : []),
    ...(!on && s && now - s.at < 2 * HOUR ? [{ key: `s:${asset}:${s.at}`, ttl: 3600, note: { url, tag: `start-${asset}`, title: id ? `${name} ${s.side > 0 ? "naik" : "turun"} ${sizeOf(Math.abs(s.move), id)} dalam 1 jam` : `${name} ${s.side > 0 ? "up" : "down"} ${sizeOf(Math.abs(s.move), id)} within one hour`, body: id ? `Gerakan besar sudah mulai. Peluang gerak ${size} atau lebih lagi ${share(r.chance, id)}. Bisa lanjut, bisa berbalik, jadi cek stop loss kamu.` : `A big move has begun. The chance of another ${size} or more is ${share(r.chance, id)}. It can go on or turn back, so check your stop loss.` } }] : []),
    ...(rose && !s && !on ? [{ key: `r:${asset}:${rose}`, ttl: 4 * 3600, note: { url, tag: `radar-${asset}`, title: id ? `${name} siaga gerakan besar` : `${name}: big move on high alert`, body: id ? `${share(r.chance, id)} peluang gerak ${size} atau lebih dalam ${span}, biasanya ${share(r.base, id)}. Arahnya belum kebaca, siapkan dua skenario.` : `${share(r.chance, id)} chance of a ${size} move or more within ${span}, usually ${share(r.base, id)}. The direction does not show yet, so prepare both scenarios.` } }] : []),
  ];
}

export function aboutGuess(g: Guess, change: number, id: boolean): Due {
  const name = nameOf(g.asset, id), size = `${num(Math.abs(change), id, Math.abs(change) < 1 ? 2 : 1)}%`, mine = right({ ...g, change }, g.side), theirs = right({ ...g, change }, halverSide(g)), same = g.side === halverSide(g);
  const title = mine === null ? (id ? `Tebakan ${name} tidak dihitung` : `${name} guess does not count`) : id ? `Tebakan ${name} kamu ${mine ? "tepat" : "meleset"}` : `Your ${name} guess was ${mine ? "right" : "wrong"}`;
  const body = mine === null ? (id ? "Harganya sama dengan waktu kamu menebak." : "Price is where it was when you guessed.")
    : id ? `${name} ${change > 0 ? "naik" : "turun"} ${size}. HALVER ${same ? `menebak arah yang sama` : `menebak sebaliknya dan ${theirs ? "tepat" : "meleset"}`}.` : `${name} went ${change > 0 ? "up" : "down"} ${size}. HALVER ${same ? "named the same side" : `named the other side and was ${theirs ? "right" : "wrong"}`}.`;
  return { key: `g:${g.key}`, ttl: 12 * 3600, note: { url: `/?asset=${g.asset}#predict`, tag: `guess-${g.key}`, title, body } };
}

/** Jakarta runs seven hours ahead of UTC all year. */
const jakarta = (t: number) => new Date(t + 7 * HOUR);
type Morning = { asset: Asset; price: number; low: number; high: number; up: number; today?: Today | null; bias?: Bias | null };
export function aboutMorning(m: Morning, device: Pick<Device, "positions">, now: number, id: boolean): Due {
  const date = jakarta(now).toISOString().slice(0, 10), money = (v: number) => priceText(v, m.asset, id), name = nameOf(m.asset, id), held = device.positions.length;
  const today = EVENTS.flatMap((e) => { const type = releaseType(e.title), utc = etToUtcMs(e.date, e.timeET); return type && utc && utc > now && utc < now + 24 * HOUR ? [`${type} ${clock(utc)}`] : []; });
  const v = m.today && judge(m.today, now), state = m.bias ? [`${biasName(m.bias.bull.trade, id)}.`] : [], first = [...state, ...(v ? [`${verdictName(v, id)}. ${verdictWhy(v, m.today!, now, id)}`] : [])];
  const lines = id ? [...first, `Range ${ASSETS[m.asset].kind === "session" ? "sesi" : "24 jam"} ke depan ${money(m.low)} – ${money(m.high)}.`, today.length ? `Rilis: ${today.join(", ")}.` : "Tidak ada rilis besar dalam 24 jam.", ...(held ? [`${held} posisi dipantau.`] : [])]
    : [...first, `Next ${ASSETS[m.asset].kind === "session" ? "session" : "24 hours"}: ${money(m.low)} – ${money(m.high)}.`, today.length ? `Releases: ${today.join(", ")}.` : "No big release within 24 hours.", ...(held ? [`Watching ${held} position${held > 1 ? "s" : ""}.`] : [])];
  return { key: `m:${date}`, ttl: 3 * 3600, note: { url: `/?asset=${m.asset}#predict`, tag: "morning", title: `${name} ${money(m.price)}, ${id ? "brief pagi" : "morning brief"}`, body: lines.join(" ") } };
}
/** Sunday between seven and nine in the evening, Jakarta time. */
export const isWeekly = (now: number) => { const d = jakarta(now); return d.getUTCDay() === 0 && [19, 20].includes(d.getUTCHours()); };
export function aboutWeek(now: number, id: boolean): Due {
  const next = EVENTS.flatMap((e) => { const type = releaseType(e.title), at = etToUtcMs(e.date, e.timeET); return type && at && at > now && at < now + 7 * 24 * HOUR ? [{ type, at }] : []; }).sort((a, b) => a.at - b.at).map((e) => `${e.type} ${day(e.at, id)}`);
  return { key: `w:${jakarta(now).toISOString().slice(0, 10)}`, ttl: 6 * 3600, note: { url: "/#position", tag: "week", title: id ? "Review mingguanmu siap" : "Your weekly review is ready", body: `${next.length ? (id ? `Minggu depan: ${next.join(", ")}.` : `Next week: ${next.join(", ")}.`) : id ? "Minggu depan tidak ada CPI, FOMC, NFP, atau PPI." : "No CPI, FOMC, NFP or PPI next week."} ${id ? "Lihat hasil dan kebiasaanmu." : "See your results and habits."}` } };
}
/** From seven to nine; later the morning is over and it is skipped. */
export const isMorning = (now: number) => [7, 8].includes(jakarta(now).getUTCHours());
const morningAsset = (device: Device): Asset => device.choices.patterns[0] ?? "BTC";

type Turn = { at: number; /** Patterns change with the candle, so they are read less often. */ patternsAt: number };
export type Checked = { ran: boolean; devices: number; sent: number };
/**
 * Looks once at everything people asked to be told about. Runs at most once a minute however often it is asked:
 * by the schedule on the published site, and by open pages on test versions.
 */
export async function checkAlerts(): Promise<Checked> {
  const now = Date.now(), turn: { since: number; patterns: boolean } = { since: now - 6 * MINUTE, patterns: false };
  let mine = false;
  const saved = await appendBlob<Turn>("alerts-turn-v1", (old) => {
    if (old && now - old.at < 55_000) return null;
    mine = true; turn.since = Math.max(old?.at ?? 0, now - 3 * HOUR); turn.patterns = now - (old?.patternsAt ?? 0) > 15 * MINUTE;
    return { at: now, patternsAt: turn.patterns ? now : old!.patternsAt };
  });
  if (!mine || !saved) return { ran: false, devices: 0, sent: 0 };

  const devices = await allDevices();
  if (!devices.length) return { ran: true, devices: 0, sent: 0 };
  const positions = devices.flatMap((d) => d.device.positions), held = [...new Set(positions.map((p) => p.asset))], watched = [...new Set(devices.flatMap((d) => d.device.choices.patterns))];
  const over = (g: Guess) => now > readyAt(g) && now - g.until < 36 * HOUR, ended = new Map(devices.flatMap(({ device, sent }) => device.guesses.filter((g) => over(g) && !sent[`g:${g.key}`])).slice(0, 60).map((g) => [g.key, g]));
  const today = `m:${jakarta(now).toISOString().slice(0, 10)}`, early = isMorning(now) ? [...new Set(devices.filter(({ device, sent }) => device.choices.brief && !sent[today]).map(({ device }) => morningAsset(device)))] : [];
  // Together, so one slow source does not hold up the rest.
  const [market, results, mornings] = await Promise.all([
    held.length ? within(12_000, "market", getMarket()).catch(() => null) : null,
    Promise.allSettled([...ended.values()].map(async (g) => [g.key, await within(10_000, `${g.asset} result`, settle(g.asset, g.at, g.until))] as const)).then((all) => new Map(all.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])))),
    Promise.allSettled(early.map(async (asset): Promise<[Asset, Morning]> => { const [p, today, bias] = await Promise.all([within(15_000, `${asset} morning`, getPredictions(asset)), within(15_000, `${asset} day`, getToday(asset)).catch(() => null), within(15_000, `${asset} bias`, getBias(asset)).catch(() => null)]), { low, high, up } = p.spans.h24; return [asset, { asset, price: p.price, low, high, up, today, bias }]; })).then((all) => new Map(all.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])))),
  ]);
  const followed = [...new Set(devices.flatMap((d) => (d.device.choices.turns ? d.device.choices.patterns : [])))];
  const scanned = [...new Set(devices.flatMap((d) => (d.device.choices.radar ? d.device.choices.patterns : [])))];
  const [reach, breaks, turned, radars] = await Promise.all([
    Promise.all(held.map(async (asset) => { const price = quoteOf(market, asset)?.price; return [asset, price ? await reachOf(asset, price, turn.since, positions) : null] as const; })).then((list) => new Map(list)),
    turn.patterns ? Promise.allSettled(watched.map((asset) => within(12_000, `${asset} pattern`, breakOf(asset)))).then((all) => all.flatMap((r) => (r.status === "fulfilled" && r.value && now - r.value.at < 6 * HOUR ? [r.value] : []))) : [],
    turn.patterns && followed.length ? turnsOf(followed, now).catch(() => ({}) as Turned) : ({} as Turned),
    turn.patterns && scanned.length ? radarsOf(scanned, now).catch(() => [] as Watched[]) : ([] as Watched[]),
  ]);
  const soon = releasesSoon(now);
  let count = 0;
  const one = async ({ device, sent }: (typeof devices)[number]) => {
    const id = device.lang === "id", { choices } = device;
    const due = [
      ...device.positions.flatMap((p) => { const r = reach.get(p.asset)?.(p.savedAt); return r && !sent[`p:${p.key}:done`] ? [aboutPosition(p, r, id)] : []; }),
      ...(choices.events ? soon.map((e) => aboutRelease(e, device, now, id)) : []),
      ...device.guesses.flatMap((g) => (results.has(g.key) ? [aboutGuess(g, results.get(g.key)!, id)] : [])),
      ...(choices.brief && mornings.has(morningAsset(device)) ? [aboutMorning(mornings.get(morningAsset(device))!, device, now, id)] : []),
      ...(choices.weekly && isWeekly(now) ? [aboutWeek(now, id)] : []),
      ...(choices.turns ? choices.patterns.flatMap((a) => (turned[a] ? [aboutTurn(a, turned[a], id)] : [])) : []),
      ...(choices.radar ? radars.filter((w) => choices.patterns.includes(w.asset)).flatMap((w) => aboutRadar(w, now, id)) : []),
      ...breaks.filter((b) => choices.patterns.includes(b.asset)).map((b) => aboutBreak(b, id)),
    ].filter((d): d is Due => d !== null && (!sent[d.key] || (d.again !== undefined && now - sent[d.key] > d.again))).slice(0, 5);
    if (!due.length) return;
    const next = { ...sent };
    for (const d of due) {
      const result = await send(device, d.note, d.ttl);
      if (result === "gone") return void (await dropDevice(device.subscription.endpoint));
      if (result === "sent") { next[d.key] = now; count += 1; }
    }
    await saveSent(device.subscription.endpoint, next);
  };
  for (let i = 0; i < devices.length; i += 20) await Promise.allSettled(devices.slice(i, i + 20).map(one));
  return { ran: true, devices: devices.length, sent: count };
}
