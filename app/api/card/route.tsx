import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import { getForecast } from "../../../lib/forecast/forecast";
import { clock, day, leanText, money, num, reasonText } from "../../lib/copy";
import { coneChart } from "../../lib/cone";
import { cdn } from "../../../lib/store";
import { LOGO, MANROPE_600, MANROPE_800 } from "./assets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SIZES = { story: [1080, 1920], post: [1080, 1350], wide: [1600, 900] } as const;
const C = { ground: "#0b0907", ink: "#f5f2ea", muted: "#a79f92", gold: "#c9a977", line: "#342e26", up: "#75d79a", down: "#c04a4a", flat: "#d9bd73" };
const font = (data: string) => Uint8Array.from(Buffer.from(data, "base64")).buffer;
const fonts = [{ name: "Manrope", data: font(MANROPE_600), weight: 600 as const }, { name: "Manrope", data: font(MANROPE_800), weight: 800 as const }];

/** Today's forecast as an image ready to post. */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const size = query.get("size") as keyof typeof SIZES;
  const [width, height] = SIZES[size] ?? SIZES.post;
  const wide = size === "wide", story = size === "story", id = query.get("lang") === "id";
  try {
    const forecast = await getForecast();
    const a = forecast.assets.find((item) => item.asset === query.get("asset")) ?? forecast.assets[0];
    const tone = a.lean === "BULLISH" ? C.up : a.lean === "BEARISH" ? C.down : C.flat;
    const up = Math.round(a.up * 100);
    const pad = wide ? 72 : 80;
    const w = wide ? 820 : width - pad * 2, h = wide ? 500 : story ? 640 : 430;
    const right = 170;
    const g = coneChart(a.history, 42, a.price, a.low, a.high, { width: w, height: h, right, top: 24, bottom: 24 });
    const body = Math.max(3, g.slot * 0.55);
    const candles = g.bars.map((bar, i) => {
      const open = i ? g.bars[i - 1][0] : bar[0], rise = bar[0] >= open, x = g.x(i);
      const top = g.y(Math.max(open, bar[0])), bottom = g.y(Math.min(open, bar[0]));
      return `<path d="M${x} ${g.y(bar[1])}V${g.y(bar[2])}" stroke="${rise ? C.up : C.down}" stroke-width="2" opacity=".75"/><rect x="${x - body / 2}" y="${top}" width="${body}" height="${Math.max(2, bottom - top)}" fill="${rise ? C.up : C.down}"/>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${candles}<path d="${g.cone}" fill="${C.gold}" fill-opacity=".2"/><path d="${g.upper}" fill="none" stroke="${C.gold}" stroke-width="3"/><path d="${g.lower}" fill="none" stroke="${C.gold}" stroke-width="3"/><path d="M${g.now} 10V${h - 10}" stroke="${C.muted}" stroke-width="2" stroke-dasharray="4 8" opacity=".6"/><circle cx="${g.now}" cy="${g.y(a.price)}" r="9" fill="${C.ink}"/></svg>`;
    const label = (value: number) => ({ position: "absolute" as const, left: g.end + 14, top: g.y(value) - 20, fontSize: 30, fontWeight: 800, color: C.gold });
    const reasons = a.reasons.filter((r) => Math.abs(r.points) >= 0.05).slice(0, story ? 3 : 2);

    const head = (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO} alt="" width={wide ? 200 : 230} height={wide ? 57 : 65} />
        <div style={{ fontSize: 28, color: C.muted }}>{`${day(forecast.candleClosedAt, id, true)}, ${clock(forecast.candleClosedAt)}`}</div>
      </div>
    );
    const verdict = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: wide ? 34 : 40, color: C.muted }}>{id ? `${a.asset}, 24 jam ke depan` : `${a.asset}, next 24 hours`}</div>
        <div style={{ fontSize: wide ? 76 : story ? 116 : 104, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1, color: tone }}>{leanText(a.lean, id)}</div>
        <div style={{ display: "flex", marginTop: wide ? 20 : 26, height: 18, width: "100%" }}>
          <div style={{ width: `${a.up * 100}%`, height: 18, background: C.up, borderRadius: "9px 0 0 9px" }} />
          <div style={{ width: `${a.down * 100}%`, height: 18, background: C.down, borderRadius: "0 9px 9px 0" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 32, fontWeight: 800 }}>
          <div style={{ color: C.up }}>{`${up}% bullish`}</div><div style={{ color: C.down }}>{`${100 - up}% bearish`}</div>
        </div>
      </div>
    );
    const chart = (
      <div style={{ display: "flex", position: "relative", width: w, height: h }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" width={w} height={h} />
        <div style={label(a.high)}>{money(a.high, id)}</div><div style={label(a.low)}>{money(a.low, id)}</div>
      </div>
    );
    const range = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: wide ? 26 : 32, color: C.muted }}>{id ? "Perkiraan rentang harga" : "Expected price range"}</div>
        <div style={{ fontSize: wide ? 44 : 60, fontWeight: 800, letterSpacing: "-0.03em" }}>{`${money(a.low, id)} – ${money(a.high, id)}`}</div>
        {!wide && <div style={{ display: "flex", flexDirection: "column", marginTop: 18, fontSize: 30, lineHeight: 1.5, color: C.muted }}>{reasons.map((r) => <div key={r.key} style={{ display: "flex", alignItems: "center" }}><div style={{ width: 8, height: 30, borderRadius: 4, marginRight: 18, background: r.points >= 0 ? C.up : C.down }} />{reasonText(r, a.asset, id)}</div>)}</div>}
      </div>
    );
    const foot = (
      <div style={{ display: "flex", flexDirection: "column", borderTop: `2px solid ${C.line}`, paddingTop: 26, fontSize: 25, lineHeight: 1.5, color: C.muted }}>
        <div>{id ? `Diuji di ${num(a.test.independent, id, 0)} hari: rentangnya tepat ${Math.round(a.test.range.covered * 100)}%, arahnya ${Math.round(a.test.hitRate * 100)}%.` : `Tested on ${num(a.test.independent, id, 0)} days: range right ${Math.round(a.test.range.covered * 100)}%, direction ${Math.round(a.test.hitRate * 100)}%.`}</div>
        <div style={{ display: "flex", justifyContent: "space-between" }}><div>{id ? "Informasi market, bukan saran keuangan." : "Market information, not financial advice."}</div><div style={{ color: C.gold, fontWeight: 800 }}>halver.netlify.app</div></div>
      </div>
    );
    const image = new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: story ? "150px 80px 170px" : `${pad - 8}px ${pad}px`, background: C.ground, color: C.ink, fontFamily: "Manrope", fontWeight: 600 }}>
        {head}
        {wide ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", width: 560 }}>{verdict}<div style={{ display: "flex", marginTop: 44 }}>{range}</div></div>
            {chart}
          </div>
        ) : verdict}
        {!wide && chart}
        {!wide && range}
        {foot}
      </div>,
      { width, height, fonts },
    );
    // Rendered in full first, so a drawing error becomes an error answer and not a cached broken image.
    const png = await image.arrayBuffer();
    return new NextResponse(png, { headers: { ...cdn(300, "asset|size|lang"), "Content-Type": "image/png" } });
  } catch (error) {
    console.error("HALVER card error", error);
    return NextResponse.json({ ok: false, error: "Image temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
