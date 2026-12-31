import { ASSETS, isCoin, type Asset } from "../assets";
import { getSpotGold } from "../market/gold";
import { memo, readBlob, writeBlob } from "../store";
import { TILT, stepOf, type Tilt, type Value, type Year } from "../value";
import { daily } from "./hold";

const HOUR = 3600_000, short = (v: number) => Number(v.toFixed(4)), at = (list: number[], q: number) => list[Math.min(list.length - 1, Math.floor(q * list.length))];

/** Rank of every value among itself and all earlier ones, 0 to 1. */
function ranks(values: number[]): number[] {
  const seen: number[] = [];
  return values.map((v) => {
    let lo = 0, hi = seen.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (seen[mid] < v) lo = mid + 1; else hi = mid; }
    seen.splice(lo, 0, v);
    return seen.length > 1 ? lo / (seen.length - 1) : 0.5;
  });
}

/** Days in the same state follow each other, so the number of separate years behind a result is counted too. */
function yearOf(found: Array<{ i: number; move: number }>, ahead: number): Year | null {
  if (found.length < 60) return null;
  let apart = 0, last = -Infinity;
  for (const { i } of found) if (i - last >= ahead) { apart += 1; last = i; }
  const list = found.map((f) => f.move).sort((a, b) => a - b);
  return { n: list.length, apart, up: short(list.filter((v) => v > 0).length / list.length), q50: short(at(list, 0.5)), q10: short(at(list, 0.1)) };
}

export const getValue = (asset: Asset) => memo(`value-${asset}`, HOUR, async (): Promise<Value> => {
  if (ASSETS[asset].kind === "basket") throw new Error("a rebuilt basket holds only the coins that survived");
  const key = `value-v1-${asset}`, saved = await readBlob<Value & { made: number }>(key);
  if (saved && Date.now() - saved.made < 6 * HOUR) return saved;
  const days = await daily(asset), coin = isCoin(asset), month = coin ? 365 / 12 : 21, year = Math.round(month * 12), half = 200, long = year * 2, c = days.map((d) => d.c), n = c.length;
  if (n < long + year * 2) throw new Error(`not enough ${asset} days`);
  const sum = [0]; for (const v of c) sum.push(sum[sum.length - 1] + v);
  let peak = 0; const peaks = c.map((v) => (peak = Math.max(peak, v))), avg = (i: number, len: number) => (sum[i + 1] - sum[i + 1 - len]) / len;
  // Everything is counted from the first day that has a two-year average.
  const index = Array.from({ length: n - long + 1 }, (_, k) => k + long - 1), a = index.map((i) => c[i] / avg(i, half)), b = index.map((i) => c[i] / avg(i, long)), p = index.map((i) => c[i] / peaks[i]);
  const ra = ranks(a), rb = ranks(b), rp = ranks(p), score = index.map((_, k) => ((ra[k] + rb[k] + rp[k]) / 3) * 100), last = index.length - 1, warm = year; // a rank needs a year of others to mean something
  const steps: Array<Array<{ i: number; move: number }>> = [[], [], [], [], []], all: Array<{ i: number; move: number }> = [];
  for (let k = warm; k + year <= last; k += 1) { const one = { i: index[k], move: c[index[k] + year] / c[index[k]] - 1 }; steps[stepOf(score[k])].push(one); all.push(one); }
  const tilt = [12, 24, 36].flatMap((months): Tilt[] => {
    const ahead = Math.round(months * month), even: number[] = [], tilted: number[] = [], cost: number[] = []; let better = 0;
    for (let k = warm; k + ahead <= last; k += 1) {
      let units = 0, more = 0, spent = 0;
      for (let m = 0; m < months; m += 1) { const j = k + Math.round(m * month), w = TILT[stepOf(score[j])], price = c[index[j]]; units += 1 / price; more += w / price; spent += w; }
      const end = c[index[k] + ahead], x = (units * end) / months - 1, y = (more * end) / spent - 1;
      even.push(x); tilted.push(y); cost.push(spent / more / (months / units) - 1); if (y > x) better += 1;
    }
    const mid = (l: number[]) => short(at([...l].sort((q, r) => q - r), 0.5));
    return even.length >= 200 ? [{ months, n: even.length, apart: Math.max(1, Math.floor((last - warm) / ahead)), even: mid(even), tilted: mid(tilted), better: short(better / even.length), cost: mid(cost) }] : [];
  });
  const scale = asset === "GOLD" ? (await getSpotGold()).ratio : 1, every = coin ? 7 : 5, back = Math.max(0, last - year * 5);
  const value: Value = {
    asset, at: days[n - 1].t, price: c[n - 1] * scale, since: days[index[0]].t, score: Math.round(score[last]),
    parts: { half: [short(a[last] - 1), short(ra[last])], long: [short(b[last] - 1), short(rb[last])], peak: [short(p[last] - 1), short(rp[last])] },
    history: index.slice(back).flatMap((i, m): Array<[number, number, number]> => ((last - back - m) % every === 0 ? [[Number((c[i] * scale).toPrecision(6)), days[i].t, Math.round(score[back + m])]] : [])),
    years: steps.map((s) => yearOf(s, year)), all: yearOf(all, year)!, tilt,
  };
  await writeBlob(key, { ...value, made: Date.now() });
  return value;
});
