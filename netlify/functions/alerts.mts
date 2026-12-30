// Asks the site to check every alert people switched on, every five minutes.
// Scheduled functions run only on the published site; on test versions open pages ask instead.
export default async () => {
  const answer = await fetch(`${process.env.URL}/api/alerts/run`, { method: "POST", signal: AbortSignal.timeout(28_000) }).then((r) => r.text()).catch((error) => String(error));
  console.log("alerts", answer.slice(0, 200));
};

export const config = { schedule: "*/5 * * * *" };
