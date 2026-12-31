import { ASSETS, type Asset } from "../assets";
import { sd } from "../forecast/model";
import { getSpotGold } from "../market/gold";
import { above, below, join, type Plan } from "../plan";
import { outline } from "../predict/pattern";
import { getBrief } from "../risk/risk";
import { basketWeights, candles, type Candle } from "../risk/series";
import { memo, readBlob, within, writeBlob } from "../store";

const LOOK = 120, MAX_AGE = 7 * 86_400_000;
const load = async (asset: Asset, long: boolean) => candles(asset, long, ASSETS[asset].kind === "basket" ? await basketWeights(asset as "TOTAL2" | "TOTAL3") : undefined);
/** A quarter of an ordinary day: closer together than that, two levels are one. */
function gapOf(bars: Candle[], perDay: number) { const c = bars.slice(-60 * perDay).map((b) => b.c); return 0.25 * sd(c.slice(1).map((v, i) => Math.log(v / c[i]))) * Math.sqrt(perDay); }
function levelsOf(bars: Candle[], perDay: number) { const { turns } = outline(bars), gap = gapOf(bars, perDay); return { gap, levels: join([...turns.highs, ...turns.lows], gap) }; }

/** Every past day: the nearest level on each side, whether a candle closed beyond it within a day, and where price was a day after that. */
const getTest = (asset: Asset) => memo(`plan-test-${asset}`, 60 * 60_000, async (): Promise<NonNullable<Plan["test"]>> => {
  const key = `plan-test-v1-${asset}`, saved = await readBlob<NonNullable<Plan["test"]> & { at: number }>(key);
  if (saved && Date.now() - saved.at < MAX_AGE) return saved;
  const bars = await load(asset, true), perDay = ASSETS[asset].kind === "session" ? 1 : 6, first = Math.max(LOOK, 60 * perDay), test = { from: bars[first].end, up: { n: 0, held: 0 }, down: { n: 0, held: 0 }, at: Date.now() };
  for (let i = first; i + 2 * perDay < bars.length; i += perDay) {
    const { gap, levels } = levelsOf(bars.slice(Math.max(0, i + 1 - Math.max(LOOK, 60 * perDay)), i + 1), perDay), up = above(levels, bars[i].c, gap)[0], down = below(levels, bars[i].c, gap)[0];
    for (let k = i + 1; k <= i + perDay; k += 1) {
      const side = up && bars[k].c > up ? 1 : down && bars[k].c < down ? -1 : 0;
      if (!side) continue;
      const box = side > 0 ? test.up : test.down, later = bars[k + perDay].c;
      box.n += 1; if (side > 0 ? later > up : later < down) box.held += 1;
      break;
    }
  }
  await writeBlob(key, test);
  return test;
});

export const getPlan = (asset: Asset) => memo(`plan-${asset}`, 5 * 60_000, async (): Promise<Plan> => {
  const session = ASSETS[asset].kind === "session", perDay = session ? 1 : 6;
  const [bars, scale, brief, test] = await Promise.all([
    load(asset, false), asset === "GOLD" ? getSpotGold().then((g) => g.ratio) : 1, getBrief(asset).catch(() => null),
    within(20_000, `${asset} plan test`, getTest(asset)).catch((error) => { console.error("HALVER plan test missing", asset, error instanceof Error ? error.message : error); return null; }),
  ]);
  const { gap, levels } = levelsOf(bars, perDay);
  return { asset, at: bars[bars.length - 1].end, daily: session, gap: Number(gap.toFixed(5)), levels: levels.map((v) => Number((v * scale).toPrecision(7))), test: test && { from: test.from, up: test.up, down: test.down }, ...(brief?.clock ? { clock: brief.clock } : {}) };
});
