import { MANROPE_600, MANROPE_800 } from "./assets";

/** Shared by every image HALVER hands out. */
export const SIZES = { story: [1080, 1920], post: [1080, 1350], wide: [1600, 900] } as const;
export const C = { ground: "#0b0907", ink: "#f5f2ea", muted: "#a79f92", gold: "#c9a977", line: "#342e26", up: "#75d79a", down: "#c04a4a", word: "#cd4a47" };
const font = (data: string) => Uint8Array.from(Buffer.from(data, "base64")).buffer;
export const fonts = [{ name: "Manrope", data: font(MANROPE_600), weight: 600 as const }, { name: "Manrope", data: font(MANROPE_800), weight: 800 as const }];
export const oneOf = <T extends string>(value: string | null, list: readonly T[], other: T) => list.find((v) => v === value) ?? other;
