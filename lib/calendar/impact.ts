/**
 * How BTC behaved around past releases, measured once on Bitstamp one-minute candles (170 releases,
 * February 2023 to December 2026) and compared with 847 ordinary weekdays at the same hour.
 *   shock     largest move after the release, as a multiple of an ordinary day
 *   up        releases after which BTC was higher 24 hours later
 *   stretch   how much wider the stop-risk range must be when the release falls inside 24 hours, so that
 *             the stated chance matches what happened (rounded towards 1 for the small sample)
 * Release dates: https://www.bls.gov/bls/news-release/ and https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
 */
export const IMPACT = {
  FOMC: { n: 32, up: 16, shock: { m15: 2.0, h1: 1.7, h24: 1.4 }, stretch: 1.35 },
  CPI: { n: 46, up: 28, shock: { m15: 2.4, h1: 1.5, h24: 1.1 }, stretch: 1.2 },
  PPI: { n: 46, up: 21, shock: { m15: 1.2, h1: 0.8, h24: 1.0 }, stretch: 1.1 },
  NFP: { n: 46, up: 21, shock: { m15: 1.7, h1: 1.2, h24: 0.9 }, stretch: 1 },
} as const;
export type ImpactType = keyof typeof IMPACT;

export const releaseType = (title: string): ImpactType | null =>
  /FOMC Decision/i.test(title) ? "FOMC" : /^CPI/i.test(title) ? "CPI" : /^PPI/i.test(title) ? "PPI" : /NFP/i.test(title) ? "NFP" : null;
