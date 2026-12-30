import { NextRequest, NextResponse } from "next/server";
import { cdn } from "../../../lib/store";
import { BANKS } from "../../../lib/calendar/banks";
import { EVENTS, etToUtcMs, zoneToUtcMs } from "../../../lib/calendar/events";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 35;

function zoneTime(utcMs: number | null, timeZone: string, zone: string) {
  if (utcMs === null) return "TBD";
  return `${new Date(utcMs).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone })} ${zone}`;
}

// Default: the next 35 days, used by the home page engines.
// ?range=all: the whole published schedule with the other central banks, used by the calendar page so later months are not shown as empty.
export async function GET(request: NextRequest) {
  const now = Date.now();
  const all = request.nextUrl.searchParams.get("range") === "all";
  const times = [
    ...EVENTS.map((event) => ({ event: { ...event, currency: "USD" }, utc: etToUtcMs(event.date, event.timeET) })),
    ...(all ? BANKS.map(({ local, ...event }) => ({ event, utc: local ? zoneToUtcMs(event.date, local.time, local.zone) : null })) : []),
  ];
  const events = times.map(({ event, utc }) => {
    return {
      ...event,
      timed: utc !== null,
      wib: zoneTime(utc, "Asia/Jakarta", "WIB"),
      et: zoneTime(utc, "America/New_York", "ET"),
      uk: zoneTime(utc, "Europe/London", "UK"),
      utcMs: utc ?? Date.parse(`${event.date}T00:00:00Z`),
    };
  })
    .filter((event) => all || (event.utcMs >= now - DAY && event.utcMs <= now + WINDOW_DAYS * DAY))
    .sort((a, b) => a.utcMs - b.utcMs);

  return NextResponse.json({ events, updatedAt: new Date().toISOString(), windowDays: WINDOW_DAYS }, {
    headers: cdn(600, "range"),
  });
}
