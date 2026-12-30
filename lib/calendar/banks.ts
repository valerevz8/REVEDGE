import type { CalendarSeed } from "./events";

// Rate decisions of the other central banks behind HALVER's currency pairs. Official 2027 dates, checked on 2026-12-30:
//   ECB https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html
//   BoE https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates
//   BoJ https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm
//   BI  https://www.bi.go.id (Rapat Dewan Gubernur, second day)
// The BoJ and BI publish no fixed hour, so those carry no time instead of an invented one.
export type BankSeed = Omit<CalendarSeed, "timeET" | "category"> & { category: "BANK"; currency: "EUR" | "GBP" | "JPY" | "IDR"; local: { time: string; zone: string } | null };

const bank = (key: string, currency: BankSeed["currency"], source: string, title: string, note: string, local: BankSeed["local"], days: string): BankSeed[] =>
  days.split(" ").map((day) => ({ id: `${key}-2027-${day}`, date: `2027-${day}`, title, category: "BANK", impact: "HIGH", source, note, currency, local }));

export const BANKS: BankSeed[] = [
  ...bank("ecb", "EUR", "ECB", "ECB Rate Decision", "Euro-area rate decision, press conference 30 minutes later. Mostly moves EUR/USD and the dollar index.", { time: "14:15", zone: "Europe/Berlin" }, "02-04 03-18 04-29 06-10 07-22 09-09 10-28 12-16"),
  ...bank("boe", "GBP", "Bank of England", "BoE Rate Decision", "UK rate decision with the vote split. Mostly moves GBP/USD.", { time: "12:00", zone: "Europe/London" }, "02-04 03-18 04-29 06-17 07-29 09-16 11-04 12-16"),
  ...bank("boj", "JPY", "Bank of Japan", "BoJ Rate Decision", "Japan's rate decision. No fixed hour, usually around midday in Tokyo. Moves USD/JPY, and at times Nasdaq and BTC with it.", null, "01-22 03-18 04-28 06-11 07-22 09-22 10-29 12-17"),
  ...bank("bi", "IDR", "Bank Indonesia", "BI Rate Decision", "Bank Indonesia's rate decision, announced after the meeting ends. Mostly moves USD/IDR.", null, "01-20 02-17 03-24 04-21 05-26 06-23 07-21 08-19 09-22 10-20 11-17 12-15"),
];
