import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import { cdn } from "../../../../lib/store";
import { day } from "../../../lib/copy";
import { LOGO } from "../assets";
import { C, SIZES, fonts, oneOf } from "../style";

export const dynamic = "force-dynamic";

/** Someone's own week next to HALVER's. Counts only: an image can be made with any number in it, so it never shows money. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, size = oneOf(q.get("size"), ["story", "post", "wide"] as const, "post"), [width, height] = SIZES[size], wide = size === "wide", story = size === "story", id = q.get("lang") === "id";
  const count = (key: string, most = 999) => { const v = Number(q.get(key)); return Number.isInteger(v) && v >= 0 ? Math.min(most, v) : 0; };
  const guesses = count("guesses"), you = count("you", guesses), halver = count("halver", guesses), closed = count("closed"), won = count("won", closed), now = Date.now(), t = (a: string, b: string) => (id ? a : b);
  if (!guesses && !closed) return NextResponse.json({ ok: false, reason: "empty" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const score = (name: string, value: number, of: number, color: string) => <div style={{ display: "flex", flexDirection: "column", marginRight: wide ? 90 : 70 }}><div style={{ fontSize: wide ? 34 : 40, color: C.muted }}>{name}</div><div style={{ display: "flex", alignItems: "baseline", color }}><div style={{ fontSize: wide ? 150 : story ? 210 : 180, fontWeight: 800, letterSpacing: "-0.055em", lineHeight: 1.05 }}>{String(value)}</div><div style={{ fontSize: wide ? 48 : 58, marginLeft: 12, color: C.muted }}>{`/${of}`}</div></div></div>;
  const verdict = you === halver ? t("Seri minggu ini.", "A draw this week.") : you > halver ? t("Aku lebih sering tepat dari HALVER.", "I was right more often than HALVER.") : t("HALVER lebih sering tepat dariku.", "HALVER was right more often than me.");
  try {
    const image = new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: story ? "150px 80px 170px" : wide ? "60px 72px" : "68px 80px", background: C.ground, color: C.ink, fontFamily: "Manrope", fontWeight: 600 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="" width={wide ? 200 : 230} height={wide ? 57 : 65} />
          <div style={{ fontSize: 28, color: C.muted }}>{`${day(now - 6 * 86_400_000, id)} – ${day(now, id, true)}`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: wide ? 52 : 62, fontWeight: 800, letterSpacing: "-0.04em" }}>{t("Mingguku di market", "My week in the market")}</div>
          {guesses > 0 && <div style={{ display: "flex", marginTop: wide ? 26 : 50 }}>{score(t("Tebakanku tepat", "My guesses right"), you, guesses, C.ink)}{score(t("HALVER tepat", "HALVER right"), halver, guesses, C.gold)}</div>}
          {guesses > 0 && <div style={{ fontSize: wide ? 34 : 42, marginTop: wide ? 14 : 30 }}>{verdict}</div>}
          {closed > 0 && <div style={{ display: "flex", alignItems: "baseline", marginTop: guesses ? (wide ? 24 : 56) : 50, paddingTop: guesses ? (wide ? 24 : 44) : 0, borderTop: guesses ? `2px solid ${C.line}` : "none", fontSize: wide ? 34 : 42, color: C.muted }}><div style={{ fontSize: guesses ? (wide ? 60 : 78) : wide ? 190 : 230, fontWeight: 800, letterSpacing: "-0.045em", color: C.ink, marginRight: 22 }}>{`${won}/${closed}`}</div>{t("posisi ditutup untung", "positions closed in profit")}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${C.line}`, paddingTop: 22, fontSize: 24, color: C.muted }}><div>{t("Dicatat sendiri oleh pengguna. Bukan saran keuangan.", "Recorded by the user. Not financial advice.")}</div><div style={{ color: C.gold, fontWeight: 800 }}>halver.netlify.app</div></div>
      </div>, { width, height, fonts });
    return new NextResponse(await image.arrayBuffer(), { headers: { ...cdn(300, "size|lang|you|halver|guesses|won|closed"), "Content-Type": "image/png" } });
  } catch (error) {
    console.error("HALVER week card error", error);
    return NextResponse.json({ ok: false, error: "Image temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
