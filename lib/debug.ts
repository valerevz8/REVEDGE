export async function timed<T>(label: string, work: Promise<T>): Promise<T> {
  const t = Date.now();
  try { return await work; } finally { console.log("HALVER timing", label, Date.now() - t); }
}
