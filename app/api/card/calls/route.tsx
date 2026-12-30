import { ImageResponse } from "next/og";
import { named } from "../../../../lib/predict/side";
import { NextRequest, NextResponse } from "next/server";
import { isAsset, price as priceText } from "../../../../lib/assets";
import { getMarket } from "../../../../lib/market/market";
import { SPANS } from "../../../../lib/predict/direction";
import { getPredictions } from "../../../../lib/predict/predict";
import { cdn } from "../../../../lib/store";
import { quoteOf } from "../../../lib/chart";
import { clock, day, nameOf, num, reasonText, shapeName, spanOf } from "../../../lib/copy";
import { C, SIZES, fonts, oneOf } from "../style";
import { LOGO } from "../assets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Past predictions against what happened, as an image ready to post. The misses are on it as well. */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams, wanted = query.get("asset"), asset = isAsset(wanted) ? wanted : "BTC", key = oneOf(query.get("hold"), SPANS, "h24");
  const size = oneOf(query.get("size"), ["story", "post", "wide"] as const, "post"), [width, height] = SIZES[size], wide = size === "wide", story = size === "story", id = query.get("lang") === "id";
  try {
    const [all, market] = await Promise.all([getPredictions(asset), getMarket().catch(() => null)]), p = all.spans[key], scale = (quoteOf(market, asset)?.price ?? all.price) / all.price;
    const done = p.calls.filter((c) => c.end !== undefined), inside = done.filter((c) => c.inside).length, leaned = done.filter((c) => c.leans), hits = leaned.filter((c) => c.hit).length, clear = named(p.up, p.tested.picked), live = done.filter((c) => c.recorded).length, hold = spanOf(asset, key, id), since = new Date(p.tested.from).getFullYear();
    const money = (v: number) => priceText(v, asset, id), pct = (v: number) => `${num(v * 100, id, 0)}%`, odds = Math.max(p.up, 1 - p.up) * 100, rises = p.up >= 0.5;

    /* the same drawing as on the page */
    const pad = wide ? 72 : 80, w = wide ? 880 : width - pad * 2, tall = wide ? 540 : story ? 700 : 480, floor = tall - 46, last = Math.max(p.line.length - 1, ...p.calls.map((c) => c.to));
    const values = [...p.line.map((l) => l[0]), ...p.calls.flatMap((c) => [c.low, c.high])], lo = Math.min(...values), hi = Math.max(...values), x = (i: number) => 6 + (i / Math.max(1, last)) * (w - 12), y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (floor - 16);
    const boxes = p.calls.map((c) => { const left = x(c.at) + 3, wd = Math.max(4, x(c.to) - x(c.at) - 6), mid = (x(c.at) + x(c.to)) / 2, r = Math.min(11, wd / 2.4), up = c.up >= 0.5;
      const look = c.end === undefined ? `fill="none" stroke="${C.gold}" stroke-width="3" stroke-dasharray="8 8"` : c.inside ? `fill="${C.gold}" fill-opacity=".3"` : `fill="${C.down}" fill-opacity=".48"`;
      return `<rect x="${left}" y="${y(c.high)}" width="${wd}" height="${Math.max(3, y(c.low) - y(c.high))}" rx="${Math.min(12, wd / 3)}" ${look}/><path d="M${mid} ${up ? tall - 28 : tall - 8}l${r} ${up ? 20 : -20}h${-2 * r}z" fill="${c.end === undefined || !c.leans ? C.muted : c.hit ? C.up : C.down}"/>`; }).join("");
    const dots = p.calls.map((c) => (c.end === undefined ? "" : `<circle cx="${x(c.to)}" cy="${y(c.end)}" r="6" fill="${c.inside ? C.ink : C.word}"/>`)).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}">${boxes}<polyline points="${p.line.map(([v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg>`;

    const why = [...p.why].filter((r) => Math.abs(r.points) >= 0.05).sort((a, b) => Math.abs(b.points) - Math.abs(a.points))[0], shape = all.structure?.found;
    const notes: Array<[string, string]> = [...(why ? [[why.points > 0 ? C.up : C.down, reasonText(why, asset, id)] as [string, string]] : []), ...(shape && why?.key !== "structure" ? [[C.gold, id ? `Pola di chart: ${shapeName(shape.shape, id)}` : `Chart pattern: ${shapeName(shape.shape, id)}`] as [string, string]] : [])];
    const headline = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "baseline", fontSize: wide ? 34 : 40, color: C.muted }}><div style={{ fontWeight: 800, color: C.ink, fontSize: wide ? 48 : 58, letterSpacing: "-0.03em", marginRight: 18 }}>{nameOf(asset, id)}</div>{id ? `prediksi ${hold}` : `${hold} predictions`}</div>
        <div style={{ display: "flex", alignItems: "baseline", marginTop: wide ? 18 : 22, color: C.gold }}><div style={{ fontSize: wide ? 104 : story ? 164 : 136, fontWeight: 800, letterSpacing: "-0.055em", lineHeight: 1 }}>{`${inside} ${id ? "dari" : "of"} ${done.length}`}</div></div>
        <div style={{ fontSize: wide ? 30 : 38, marginTop: 10, lineHeight: 1.35 }}>{id ? "berakhir di dalam rentang HALVER" : "ended inside HALVER's range"}</div>
      </div>
    );
    const next = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: wide ? 26 : 32, color: C.muted }}>{id ? `Prediksi sekarang, sampai ${day(p.until, id)}` : `Prediction now, until ${day(p.until, id)}`}</div>
        <div style={{ display: "flex", flexDirection: wide ? "column" : "row", alignItems: wide ? "flex-start" : "baseline", fontSize: wide ? 38 : 48, fontWeight: 800, letterSpacing: "-0.03em" }}><div style={{ color: !clear ? C.ink : rises ? C.up : C.word, marginRight: 22 }}>{!clear ? (id ? "Belum ada arah" : "No clear side") : `${rises ? (id ? "Naik" : "Up") : id ? "Turun" : "Down"} ${num(odds, id, odds < 52 ? 1 : 0)}%`}</div><div>{`${money(p.low * scale)} – ${money(p.high * scale)}`}</div></div>
        {story && notes.map(([color, text]) => <div key={text} style={{ display: "flex", alignItems: "center", marginTop: 12, fontSize: 30, color: C.muted }}><div style={{ width: 8, height: 30, borderRadius: 4, marginRight: 18, background: color }} />{text}</div>)}
      </div>
    );
    // eslint-disable-next-line @next/next/no-img-element
    const chart = <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" width={w} height={tall} />;
    const foot = (
      <div style={{ display: "flex", flexDirection: "column", borderTop: `2px solid ${C.line}`, paddingTop: 22, fontSize: 24, lineHeight: 1.5, color: C.muted }}>
        <div>{id ? `Emas: masuk rentang. Merah: keluar. Segitiga: arah${leaned.length ? `, tepat ${hits} dari ${leaned.length}` : ""}, abu-abu seimbang.` : `Gold: inside the range. Red: outside. Triangle: direction${leaned.length ? `, right ${hits} of ${leaned.length}` : ""}, grey is balanced.`}</div>
        <div>{id ? `Uji sejak ${since}: rentang ${pct(p.covered)}, arah ${pct(p.tested.hit)}. ${live ? `${live} dicatat langsung.` : "Dihitung ulang dari data lama."}` : `Tested since ${since}: range ${pct(p.covered)}, direction ${pct(p.tested.hit)}. ${live ? `${live} recorded live.` : "Worked out from past data."}`}</div>
        <div style={{ display: "flex", justifyContent: "space-between" }}><div>{id ? "Informasi market, bukan saran keuangan." : "Market information, not financial advice."}</div><div style={{ color: C.gold, fontWeight: 800 }}>halver.netlify.app</div></div>
      </div>
    );
    const image = new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: story ? "150px 80px 170px" : `${pad - 12}px ${pad}px`, background: C.ground, color: C.ink, fontFamily: "Manrope", fontWeight: 600 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="" width={wide ? 200 : 230} height={wide ? 57 : 65} />
          <div style={{ fontSize: 28, color: C.muted }}>{`${day(Date.now(), id, true)}, ${clock(Date.now())}`}</div>
        </div>
        {wide ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><div style={{ display: "flex", flexDirection: "column", width: 510 }}>{headline}<div style={{ display: "flex", marginTop: 40 }}>{next}</div></div>{chart}</div> : headline}
        {!wide && chart}
        {!wide && next}
        {foot}
      </div>,
      { width, height, fonts },
    );
    const png = await image.arrayBuffer();
    return new NextResponse(png, { headers: { ...cdn(120, "asset|size|lang|hold"), "Content-Type": "image/png" } });
  } catch (error) {
    console.error("HALVER calls card error", error);
    return NextResponse.json({ ok: false, error: "Image temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
