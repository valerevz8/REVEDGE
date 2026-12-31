"use client";

import { useState } from "react";
import { clock, day, num, say } from "../../lib/copy";
import type { News, Position, Story } from "./types";
import { Choice, Term, Waiting } from "./ui";

export const fresh = (news: News | null) => (news?.events ?? []).filter((s) => Date.now() - Date.parse(s.publishedAt) < 36 * 3600_000).slice(0, 5);
export function ago(iso: string, id: boolean) {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000)), h = Math.floor(m / 60);
  return m < 60 ? (id ? `${m} menit lalu` : `${m} min ago`) : h < 24 ? (id ? `${h} jam lalu` : `${h}h ago`) : id ? `${Math.floor(h / 24)} hari lalu` : `${Math.floor(h / 24)}d ago`;
}
const tone = (s: Story) => (s.direction === "Risk-on" ? "up" : s.direction === "Risk-off" ? "down" : "flat");
const ADVICE = {
  "Risk-off": { flat: "Stay flat until BTC stabilizes and breadth confirms.", long: "Protect the long: tighten SL / reduce size if BTC loses support or breadth contracts.", short: "Keep the short only while BTC stays below the key level and SOL/ALT weakness persists; avoid chasing a flush." },
  "Risk-on": { flat: "Prepare, but wait for BTC → ETH → SOL confirmation before entering.", long: "Hold if BTC keeps the reclaim and breadth expands; trail risk under the invalidation level.", short: "Reduce the short if BTC reclaims and ETH/SOL confirm; a squeeze can accelerate." },
  Neutral: { flat: "Wait for price confirmation; the headline alone is not a setup.", long: "Keep risk controlled and move SL only after price confirms continuation.", short: "Do not add size until the downside is confirmed by BTC and breadth." },
};
const session = (iso: string, id: boolean) => { const h = new Date(iso).getUTCHours(); return h < 7 || h >= 21 ? (id ? "Sesi Asia" : "Asia session") : h < 12 ? (id ? "Sesi London" : "London session") : id ? "Sesi AS" : "US session"; };

function Detail({ story, id }: { story: Story; id: boolean }) {
  const [position, setPosition] = useState<Position>("flat");
  return (
    <div className="hv-story">
      <p className="hv-lead">{story.why[0]}</p>
      <dl className="hv-facts">
        <div><dt><Term k="riskon">{id ? "Efek ke market" : "Market effect"}</Term></dt><dd className={tone(story)}>{say(story.direction, id)}</dd></div>
        <div><dt>{id ? "Arah berita" : "News leans"}</dt><dd>{say(story.bias, id)}</dd></div>
        <div><dt>{id ? "Terdampak dulu" : "Hits first"}</dt><dd>{story.affected.join(", ")}</dd></div>
        <div><dt>{id ? "Terasa selama" : "Matters for"}</dt><dd>{say(story.window, id)}</dd></div>
        <div><dt>{id ? "Dilaporkan" : "Reported by"}</dt><dd>{id ? `${story.sourceCount ?? 1} sumber` : `${story.sourceCount ?? 1} source${(story.sourceCount ?? 1) > 1 ? "s" : ""}`}</dd></div>
        <div><dt>{id ? "Terbit" : "Published"}</dt><dd>{day(story.publishedAt, id)}, {clock(story.publishedAt)}, {session(story.publishedAt, id)}</dd></div>
      </dl>
      <section><h4>{id ? "Kenapa penting" : "Why it matters"}</h4><p>{say(story.why[1], id)} {story.why[2] ? say(story.why[2], id) : ""}</p></section>
      <section>
        <div className="hv-block-head"><h4>{id ? "Posisimu sekarang" : "Your position now"}</h4>
          <Choice<Position> label={id ? "Posisi" : "Position"} value={position} onChange={setPosition} options={[{ value: "flat", label: id ? "Kosong" : "None" }, { value: "long", label: "Long" }, { value: "short", label: "Short" }]} /></div>
        <p className="hv-advice" aria-live="polite">{say(ADVICE[story.direction]?.[position] ?? ADVICE.Neutral[position], id)}</p>
      </section>
      <section><h4><Term k="reclaim">{id ? "Yang perlu dipantau" : "What to watch"}</Term></h4>
        <table className="hv-table text"><thead><tr><th scope="col">{id ? "Aset" : "Asset"}</th><th scope="col">{id ? "Lanjut kalau" : "Goes ahead if"}</th><th scope="col">{id ? "Invalidasi" : "Cancelled if"}</th></tr></thead>
          <tbody>{story.triggerRows.map((row) => <tr key={row.watch}><th scope="row">{say(row.watch, id)}</th><td>{say(row.trigger, id)}</td><td>{say(row.invalidation, id)}</td></tr>)}</tbody></table></section>
      <section className="hv-pair"><div><h4 className="up">{id ? "Skenario naik" : "Bullish case"}</h4><p>{say(story.bullCase, id)}</p></div><div><h4 className="down">{id ? "Skenario turun" : "Bearish case"}</h4><p>{say(story.bearCase, id)}</p></div></section>
      <p className="hv-final"><b>{say(story.finalAction, id)}</b>{say(story.tradableSetup, id) !== say(story.finalAction, id) ? <span>{say(story.tradableSetup, id)}</span> : null}</p>
      <a className="hv-link" href={story.link} target="_blank" rel="noopener noreferrer">{id ? `Baca di ${story.source}` : `Read on ${story.source}`}</a>
    </div>
  );
}

export default function NewsPanel({ news, failed, id }: { news: News | null; failed: boolean; id: boolean }) {
  const stories = fresh(news);
  const [picked, setPicked] = useState<string | null>(null);
  if (!news) return <Waiting failed={failed} id={id} lines={6} />;
  if (!stories.length) return <p className="hv-empty">{id ? "Belum ada berita berdampak besar dalam 36 jam terakhir. HALVER hanya menampilkan yang skornya 7 ke atas." : "No high-impact news in the last 36 hours. HALVER only shows stories scoring 7 or more."}</p>;
  const open = stories.find((s) => s.eventId === picked) ?? stories[0];
  return (
    <><div className="hv-news">
      {stories.map((story, i) => {
        const on = story === open;
        return [
          <button key={story.eventId} type="button" className="hv-headline" aria-expanded={on} style={{ gridRow: i + 1 }} onClick={() => setPicked(story.eventId)}>
            <span className={`hv-score ${tone(story)}`} aria-label={id ? `Dampak ${num(story.impact, id)} dari 10` : `Impact ${num(story.impact, id)} out of 10`}>{num(story.impact, id)}<i><i style={{ width: `${story.impact * 10}%` }} /></i></span>
            <span><b>{story.title}</b><em>{story.source}, {ago(story.publishedAt, id)}</em></span>
          </button>,
          on ? <Detail key={`${story.eventId}-detail`} story={story} id={id} /> : null,
        ];
      })}
    </div>
    <p className="hv-fine">{id ? "Skor dampak dan arah berita dibaca dari kata kunci dan sumbernya, belum di-backtest." : "Impact and direction are read from key words and the source. They are not backtested."}</p></>
  );
}
