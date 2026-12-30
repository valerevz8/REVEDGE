export type CalendarSeed = {
  id: string;
  date: string;
  timeET: string;
  title: string;
  category: "MACRO" | "FED" | "LABOR";
  impact: "HIGH" | "MEDIUM";
  source: string;
  note: string;
};

// Official 2027 schedules, checked on 2026-12-29:
//   FOMC            https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
//   NFP/CPI/PPI/JOLTS https://www.bls.gov/schedule/2027/home.htm
//   PCE/Trade       https://www.bea.gov/news/schedule/next-year
// Each list is [release date, reference month]. HALVER prefers a missing event over an invented one:
// add the 2028 dates only once the agencies publish them.
type Dated = [date: string, period: string];

const NFP: Dated[] = [["2027-01-08", "December"], ["2027-02-05", "January"], ["2027-03-05", "February"], ["2027-04-02", "March"], ["2027-05-07", "April"], ["2027-06-04", "May"], ["2027-07-02", "June"], ["2027-08-06", "July"], ["2027-09-03", "August"], ["2027-10-08", "September"], ["2027-11-05", "October"], ["2027-12-03", "November"]];
const CPI: Dated[] = [["2027-01-13", "December"], ["2027-02-11", "January"], ["2027-03-10", "February"], ["2027-04-13", "March"], ["2027-05-12", "April"], ["2027-06-10", "May"], ["2027-07-14", "June"], ["2027-08-11", "July"], ["2027-09-14", "August"], ["2027-10-14", "September"], ["2027-11-10", "October"], ["2027-12-10", "November"]];
const PPI: Dated[] = [["2027-01-14", "December"], ["2027-02-12", "January"], ["2027-03-12", "February"], ["2027-04-14", "March"], ["2027-05-13", "April"], ["2027-06-11", "May"], ["2027-07-15", "June"], ["2027-08-10", "July"], ["2027-09-10", "August"], ["2027-10-15", "September"], ["2027-11-12", "October"], ["2027-12-15", "November"]];
const JOLTS: Dated[] = [["2027-01-05", "November"], ["2027-02-02", "December"], ["2027-03-09", "January"], ["2027-03-30", "February"], ["2027-05-04", "March"], ["2027-06-02", "April"], ["2027-06-29", "May"], ["2027-08-03", "June"], ["2027-08-31", "July"], ["2027-10-05", "August"], ["2027-11-02", "September"], ["2027-12-01", "October"]];
const PCE: Dated[] = [["2027-01-28", "December"], ["2027-02-25", "January"], ["2027-03-31", "February"], ["2027-04-29", "March"], ["2027-05-27", "April"], ["2027-06-25", "May"], ["2027-07-29", "June"], ["2027-08-25", "July"], ["2027-09-30", "August"], ["2027-10-28", "September"], ["2027-11-24", "October"], ["2027-12-22", "November"]];
const TRADE: Dated[] = [["2027-01-07", "November"], ["2027-02-04", "December"], ["2027-03-09", "January"], ["2027-04-06", "February"], ["2027-05-05", "March"], ["2027-06-09", "April"], ["2027-07-07", "May"], ["2027-08-05", "June"], ["2027-09-08", "July"], ["2027-10-06", "August"], ["2027-11-04", "September"], ["2027-12-07", "October"]];
const FOMC: Array<[dayOne: string, decision: string]> = [["2027-01-26", "2027-01-27"], ["2027-03-16", "2027-03-17"], ["2027-04-27", "2027-04-28"], ["2027-06-08", "2027-06-09"], ["2027-07-27", "2027-07-28"], ["2027-09-14", "2027-09-15"], ["2027-10-26", "2027-10-27"], ["2027-11-16", "2027-11-17"]];

const releases = (key: string, list: Dated[], base: Omit<CalendarSeed, "id" | "date" | "title">, title: string): CalendarSeed[] =>
  list.map(([date, period]) => ({ ...base, id: `${key}-${date}`, date, title: `${title} — ${period}` }));

export const EVENTS: CalendarSeed[] = [
  ...releases("jolts", JOLTS, { timeET: "10:00", category: "LABOR", impact: "MEDIUM", source: "BLS", note: "Labor-demand signal; can shift rate expectations if materially surprising." }, "JOLTS Job Openings"),
  ...releases("nfp", NFP, { timeET: "08:30", category: "LABOR", impact: "HIGH", source: "BLS", note: "Major labor-market catalyst. Expect volatility in USD, yields and crypto around the print." }, "Employment Situation / NFP"),
  ...releases("cpi", CPI, { timeET: "08:30", category: "MACRO", impact: "HIGH", source: "BLS", note: "Primary inflation catalyst. Hot/cold surprise can rapidly reprice Fed expectations." }, "CPI"),
  ...releases("ppi", PPI, { timeET: "08:30", category: "MACRO", impact: "HIGH", source: "BLS", note: "Producer-side inflation input; watch USD/yields and BTC reaction." }, "PPI"),
  ...releases("pce", PCE, { timeET: "08:30", category: "MACRO", impact: "HIGH", source: "BEA", note: "Core PCE is a major Fed-sensitive inflation signal. Watch USD/yields first, then BTC breadth." }, "PCE / Personal Income & Outlays"),
  ...releases("trade", TRADE, { timeET: "08:30", category: "MACRO", impact: "MEDIUM", source: "BEA", note: "Macro flow data; secondary crypto impact unless the surprise is large." }, "U.S. Trade Balance"),
  ...FOMC.flatMap(([dayOne, decision]): CalendarSeed[] => [
    { id: `fomc-${dayOne}`, date: dayOne, timeET: "—", title: "FOMC Meeting — Day 1", category: "FED", impact: "HIGH", source: "Federal Reserve", note: "Policy meeting begins. Treat the surrounding session as elevated-risk." },
    { id: `fomc-${decision}`, date: decision, timeET: "14:00", title: "FOMC Decision + Press Conference", category: "FED", impact: "HIGH", source: "Federal Reserve", note: "Rate decision and press conference. Key reaction window for BTC, USD and yields." },
  ]),
];

/** Wall time in a zone to UTC, following daylight saving instead of assuming a fixed offset. */
export function zoneToUtcMs(date: string, time: string, timeZone: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const wanted = Date.parse(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(wanted));
  const p = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return wanted + (wanted - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`));
}
export const etToUtcMs = (date: string, timeET: string) => zoneToUtcMs(date, timeET, "America/New_York");
