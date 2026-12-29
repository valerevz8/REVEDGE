import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import { isAsset, isCoin, price as priceText } from "../../../lib/assets";
import { getForecast } from "../../../lib/forecast/forecast";
import { getMarket } from "../../../lib/market/market";
import { cutsFor, type HorizonKey } from "../../../lib/risk/math";
import { getRisk } from "../../../lib/risk/risk";
import { cdn } from "../../../lib/store";
import { capsules, pastOf, quoteOf, smooth, upOf, type Span } from "../../lib/chart";
import { clock, day, nameOf, num, reasonText, spanOf } from "../../lib/copy";
import { LOGO, MANROPE_600, MANROPE_800 } from "./assets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SIZES = { story: [1080, 1920], post: [1080, 1350], wide: [1600, 900] } as const;
const C = { ground: "#0b0907", ink: "#f5f2ea", muted: "#a79f92", gold: "#c9a977", line: "#342e26", up: "#75d79a", down: "#c04a4a", word: "#cd4a47" };
const font = (data: string) => Uint8Array.from(Buffer.from(data, "base64")).buffer;
const fonts = [{ name: "Manrope", data: font(MANROPE_600), weight: 600 as const }, { name: "Manrope", data: font(MANROPE_800), weight: 800 as const }];
const oneOf = <T extends string>(value: string | null, list: readonly T[], other: T) => list.find((v) => v === value) ?? other;

/** The odds on the reader's screen, same asset, holding time and history, as an image ready to post. */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams, wanted = query.get("asset"), asset = isAsset(wanted) ? wanted : "BTC";
  const size = oneOf(query.get("size"), ["story", "post", "wide"] as const, "post"), [width, height] = SIZES[size];
  const wide = size === "wide", story = size === "story", id = query.get("lang") === "id";
  try {
    const [risk, forecast, market] = await Promise.all([getRisk(asset), isCoin(asset) ? getForecast().catch(() => null) : null, getMarket().catch(() => null)]);
    const asked = oneOf<HorizonKey>(query.get("hold"), ["h4", "h24", "h72", "d7"], "h24"), key = risk.horizons[asked] ? asked : "h24", h = risk.horizons[key]!;
    const past = pastOf(risk, oneOf<Span>(query.get("span"), ["1", "3", "7", "30"], "3"));
    const data = forecast?.assets.find((a) => a.asset === asset) ?? null, now = quoteOf(market, asset)?.price ?? risk.price;
    const up = upOf(data, risk, key), rise = Math.round(up * 100), money = (v: number) => priceText(v, asset, id), pct = (v: number) => `${num(v * 100, id, 0)}%`;
    const low = now * Math.exp(-h.range), high = now * Math.exp(h.range), hold = spanOf(asset, key, id);

    /* chart: past candles, then the capsules, drawn like the page draws them */
    const pad = wide ? 72 : 80, w = wide ? 850 : width - pad * 2, tall = wide ? 540 : story ? 640 : 400, right = asset.startsWith("TOTAL") || now >= 1000 ? 236 : 206;
    const nowX = Math.round((w - right) * 0.52), endX = w - right, reach = h.sigma * 1.75;
    const lo = Math.min(now * Math.exp(-reach), ...past.map((b) => b[2])), hi = Math.max(now * Math.exp(reach), ...past.map((b) => b[1]));
    const y = (v: number) => 44 + (1 - (v - lo) / (hi - lo)) * (tall - 88), slot = nowX / (past.length + 0.5), x = (i: number) => slot * (i + 0.5), body = Math.max(3, slot * 0.58);
    const line = smooth([...past.map((b, i): [number, number] => [x(i), y(b[0])]), [nowX, y(now)]]);
    const candles = past.length > 90 ? `<path d="${line}" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` : past.map((b, i) => {
      const open = i ? past[i - 1][0] : b[0], c = b[0] >= open ? C.up : C.down, top = y(Math.max(open, b[0])), bottom = y(Math.min(open, b[0]));
      return `<path d="M${x(i)} ${y(b[1])}V${y(b[2])}" stroke="${c}" stroke-width="2" opacity=".75"/><rect x="${x(i) - body / 2}" y="${top}" width="${body}" height="${Math.max(2, bottom - top)}" rx="${Math.min(2, body / 4)}" fill="${c}"/>`;
    }).join("");
    const list = capsules({ h, up, price: now, nowX, endX, y, n: wide ? 7 : 6, widest: 44 }), end = list[list.length - 1], turn = y(now) / tall;
    const bars = list.map(({ x: cx, width: cw, top, low: bottom, one, tall: t }) => `<rect x="${cx - cw / 2}" y="${top}" width="${cw}" height="${bottom - top}" rx="${cw / 2}" fill="url(#t)" fill-opacity=".3"/><rect x="${cx - cw / 2}" y="${one}" width="${cw}" height="${t}" rx="${Math.min(cw, t) / 2}" fill="url(#t)"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}"><defs><linearGradient id="t" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${tall}"><stop offset="${turn}" stop-color="${C.up}"/><stop offset="${turn}" stop-color="${C.down}"/></linearGradient></defs>${candles}${bars}<path d="M${nowX} 10V${tall - 10}" stroke="${C.muted}" stroke-width="2" stroke-dasharray="3 9" opacity=".6"/><circle cx="${nowX}" cy="${y(now)}" r="9" fill="${C.ink}"/></svg>`;
    // Largest steps first; a smaller one is left out where the two prices would touch.
    const steps = cutsFor(h.sigma).filter((c, i, all) => all.slice(i + 1).every((far) => y(now * (1 + c)) - y(now * (1 + far)) > 27)).flatMap((c) => [c, -c]).filter((c) => y(now * (1 + c)) > 16 && y(now * (1 + c)) < tall - 16);
    const step = (c: number) => `${c > 0 ? "+" : "−"}${num(Math.abs(c) * 100, id, 2).replace(/[.,]?0+$/, "")}%`;
    const word = (text: string, color: string, top: number) => <div style={{ position: "absolute", right: w - end.x - end.width / 2, top, fontSize: 27, fontWeight: 800, color }}>{text}</div>;

    /* the same reasons the page gives, most telling first */
    const notes: Array<[string, string]> = data && key === "h24" ? data.reasons.filter((r) => Math.abs(r.points) >= 0.05).map((r) => [r.points >= 0 ? C.up : C.down, reasonText(r, asset, id)]) : [];
    const last = h.turn;
    if (last?.tested) notes.push([(last.last < 0) === (last.back >= 0.5) ? C.up : C.down, id ? `${last.last >= 0 ? "Naik" : "Turun"} ${num(Math.abs(last.last), id, 2)}% dalam 4 jam terakhir, ${pct(last.back)} gerakan begini berbalik` : `${last.last >= 0 ? "Up" : "Down"} ${num(Math.abs(last.last), id, 2)}% in the last 4 hours, ${pct(last.back)} of such moves turned`]);
    for (const type of new Set(h.events.map((e) => e.type))) notes.push([C.gold, id ? `${type} rilis di dalam waktu ini` : `${type} comes out within this time`]);
    notes.push([C.gold, id ? `Volatilitas ${num(risk.pace, id, 2)}x dari normal setahun` : `Volatility is ${num(risk.pace, id, 2)}x its one-year normal`]);

    const head = (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO} alt="" width={wide ? 200 : 230} height={wide ? 57 : 65} />
        <div style={{ fontSize: 28, color: C.muted }}>{`${day(Date.now(), id, true)}, ${clock(Date.now())}`}</div>
      </div>
    );
    const big = wide ? 96 : story ? 148 : 124, side = (name: string, value: number, color: string) => (
      <div style={{ display: "flex", flexDirection: "column", width: "50%" }}><div style={{ fontSize: wide ? 28 : 34, color: C.muted }}>{name}</div><div style={{ fontSize: big, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1.05, color }}>{`${value}%`}</div></div>
    );
    const odds = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", flexDirection: wide ? "column" : "row", alignItems: wide ? "flex-start" : "baseline", marginBottom: wide ? 18 : 24 }}><div style={{ fontSize: wide ? 48 : 58, fontWeight: 800, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>{nameOf(asset, id)}</div><div style={{ marginLeft: wide ? 0 : 20, fontSize: wide ? 28 : 36, color: C.muted, whiteSpace: "nowrap" }}>{`${money(now)}, ${id ? `${hold} ke depan` : `next ${hold.replace(/^1 /, "")}`}`}</div></div>
        <div style={{ display: "flex" }}>{side(id ? "Naik" : "Up", rise, C.up)}{side(id ? "Turun" : "Down", 100 - rise, C.word)}</div>
        <div style={{ display: "flex", marginTop: wide ? 16 : 24, height: 20, width: "100%" }}>
          <div style={{ width: `${up * 100}%`, height: 20, background: C.up, borderRadius: "10px 0 0 10px" }} /><div style={{ width: 5 }} /><div style={{ flex: 1, height: 20, background: C.down, borderRadius: "0 10px 10px 0" }} />
        </div>
      </div>
    );
    const chart = (
      <div style={{ display: "flex", position: "relative", width: w, height: tall }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" width={w} height={tall} />
        {word(`${id ? "Naik" : "Up"} ${rise}%`, C.up, end.top - 42)}{word(`${id ? "Turun" : "Down"} ${100 - rise}%`, C.word, end.low + 6)}
        {steps.map((c) => <div key={c} style={{ position: "absolute", left: endX + 16, top: y(now * (1 + c)) - 18, display: "flex", fontSize: 25 }}><div style={{ fontWeight: 800, color: c > 0 ? C.up : C.word }}>{step(c)}</div><div style={{ marginLeft: 10, color: C.muted }}>{money(now * (1 + c))}</div></div>)}
      </div>
    );
    const range = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: wide ? 26 : 32, color: C.muted }}>{id ? "8 dari 10 kali berakhir di" : "Ends here 8 times in 10"}</div>
        <div style={{ fontSize: wide ? 46 : 62, fontWeight: 800, letterSpacing: "-0.03em", color: C.gold }}>{`${money(low)} – ${money(high)}`}</div>
        {!wide && <div style={{ display: "flex", flexDirection: "column", marginTop: 18, fontSize: 30, lineHeight: 1.5, color: C.muted }}>{notes.slice(0, story ? 3 : 1).map(([color, text]) => <div key={text} style={{ display: "flex", alignItems: "center" }}><div style={{ width: 8, height: 30, borderRadius: 4, marginRight: 18, background: color }} />{text}</div>)}</div>}
      </div>
    );
    const gap = num(h.report.error * 100, id);
    const foot = (
      <div style={{ display: "flex", flexDirection: "column", borderTop: `2px solid ${C.line}`, paddingTop: 24, fontSize: 24, lineHeight: 1.5, color: C.muted }}>
        <div>{id ? "Pudar: 8 dari 10 kejadian berakhir di sini. Pekat: condong arahnya, diperbesar." : "Pale: 8 in 10 outcomes end here. Solid: the lean, enlarged."}</div>
        {size !== "post" && <div>{id ? `Waktu diuji, peluang kena stop meleset rata-rata ${gap} poin.` : `In testing, the chance of hitting a stop was off by ${gap} points on average.`}</div>}
        <div style={{ display: "flex", justifyContent: "space-between" }}><div>{id ? "Informasi market, bukan saran keuangan." : "Market information, not financial advice."}</div><div style={{ color: C.gold, fontWeight: 800 }}>halver.netlify.app</div></div>
      </div>
    );
    const image = new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: story ? "150px 80px 170px" : `${pad - 12}px ${pad}px`, background: C.ground, color: C.ink, fontFamily: "Manrope", fontWeight: 600 }}>
        {head}
        {wide ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", width: 540 }}>{odds}<div style={{ display: "flex", marginTop: 40 }}>{range}</div></div>
            {chart}
          </div>
        ) : odds}
        {!wide && chart}
        {!wide && range}
        {foot}
      </div>,
      { width, height, fonts },
    );
    // Rendered in full first, so a drawing error becomes an error answer and not a cached broken image.
    const png = await image.arrayBuffer();
    return new NextResponse(png, { headers: { ...cdn(120, "asset|size|lang|hold|span"), "Content-Type": "image/png" } });
  } catch (error) {
    console.error("HALVER card error", error);
    return NextResponse.json({ ok: false, error: "Image temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
