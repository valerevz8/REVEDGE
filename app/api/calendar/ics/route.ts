import { NextRequest, NextResponse } from "next/server";
import { BANKS } from "../../../../lib/calendar/banks";
import { EVENTS, etToUtcMs, zoneToUtcMs } from "../../../../lib/calendar/events";

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
const plain = (text: string) => text.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
/** Calendar files allow 75 bytes per line; longer ones continue on the next line after a space. */
const fold = (line: string) => line.match(/.{1,60}/g)!.join("\r\n ");

/** One event as a calendar file, with a reminder an hour before. Without a published hour it becomes an all-day entry. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const us = EVENTS.find((e) => e.id === id), other = BANKS.find((e) => e.id === id), event = us ?? other;
  if (!event) return NextResponse.json({ ok: false, error: "Unknown event" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const utc = us ? etToUtcMs(us.date, us.timeET) : other!.local ? zoneToUtcMs(other!.date, other!.local.time, other!.local.zone) : null;
  const day = event.date.replaceAll("-", ""), next = new Date(Date.parse(`${event.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HALVER//Event Calendar//EN", "BEGIN:VEVENT",
    `UID:${event.id}@halver`, `DTSTAMP:${stamp(Date.now())}`,
    ...(utc === null ? [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`] : [`DTSTART:${stamp(utc)}`, `DTEND:${stamp(utc + 30 * 60_000)}`]),
    `SUMMARY:${plain(event.title.replace(" — ", ", "))}`, `DESCRIPTION:${plain(`${event.note} (${event.source})`)}`,
    ...(utc === null ? [] : ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:HALVER", "TRIGGER:-PT1H", "END:VALARM"]),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new NextResponse(lines.map(fold).join("\r\n") + "\r\n", { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `inline; filename="${event.id}.ics"`, "Cache-Control": "no-store" } });
}
