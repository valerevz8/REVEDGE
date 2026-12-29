// Opens the forecast once a day, ten minutes after the 07:00 WIB candle closes, so the public record has an
// entry even on a day without visitors. Any visit records it too, so a missed run costs nothing.
// Scheduled functions run only on the published site, not on previews.
export default async () => {
  const response = await fetch(`${process.env.URL}/api/halver/forecast`, { signal: AbortSignal.timeout(25_000) });
  console.log("daily forecast", response.status);
};

export const config = { schedule: "10 0 * * *" };
