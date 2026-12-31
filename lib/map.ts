import type { Asset } from "./assets";
import type { Lens } from "./bias";
import type { Today } from "./today";

/** Everything at a glance: one line per asset. */
export type MapRow = {
  asset: Asset; /** Share of the signs pointing up, today and over the last two weeks, today last. */ bull: Record<Lens, number>; past: Record<Lens, number[]>;
  /** What the verdict on the day needs. */ day: Pick<Today, "rough" | "closes" | "releases"> | null; /** Cheap or expensive, 0 to 100; missing for rebuilt baskets. */ score: number | null;
};
export type DayMap = { at: string; rows: MapRow[] };
