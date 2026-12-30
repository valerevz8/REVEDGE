import { MANROPE_600, MANROPE_800 } from "./assets";

/** Shared by every image HALVER hands out. */
export const SIZES = { story: [1080, 1920], post: [1080, 1350], wide: [1600, 900] } as const;
export const C = { ground: "#000000", ink: "#f5f3ee", muted: "#a19e97", gold: "#c6a877", line: "#292825", up: "#37b77f", down: "#b0101a", word: "#dc1f29" };
const font = (data: string) => Uint8Array.from(Buffer.from(data, "base64")).buffer;
export const fonts = [{ name: "Manrope", data: font(MANROPE_600), weight: 600 as const }, { name: "Manrope", data: font(MANROPE_800), weight: 800 as const }];
export const oneOf = <T extends string>(value: string | null, list: readonly T[], other: T) => list.find((v) => v === value) ?? other;
