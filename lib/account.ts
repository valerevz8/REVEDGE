import { getStore } from "@netlify/blobs";
import { cleanGuesses, mergeGuesses, type Guess } from "./guess";
import { cleanPositions, type SavedPosition } from "./position";
import { cleanResults, mergeResults, type Result } from "./result";
import { within } from "./store";

export type Saved = { positions: SavedPosition[]; /** When it was saved, so a stale copy can be recognised. */ at: number };
const store = () => getStore({ name: "halver-accounts", consistency: "strong" }), keyOf = (user: string) => `user/${user}`;
/** Reading a key that does not exist hung in local tests, so a new account is recognised from the list of keys. */
export async function readAccount(user: string): Promise<Saved> {
  const { blobs } = await within(4000, "list account", store().list({ prefix: keyOf(user) }));
  if (!blobs.some((b) => b.key === keyOf(user))) return { positions: [], at: 0 };
  const saved = (await within(4000, "read account", store().get(keyOf(user), { type: "json" }))) as Saved | null;
  return { positions: cleanPositions(saved?.positions), at: Number(saved?.at) || 0 };
}
export async function writeAccount(user: string, positions: SavedPosition[]): Promise<Saved> {
  const next = { positions, at: Date.now() };
  await within(4000, "write account", store().setJSON(keyOf(user), next));
  return next;
}
export const deleteAccount = (user: string) => within(4000, "delete account", Promise.all([keyOf(user), guessKey(user), resultKey(user)].map((key) => store().delete(key))));

/** Guesses and results are kept apart from positions: they only ever add up, so two devices can save at the same time without losing one. */
const guessKey = (user: string) => `guesses/${user}`, resultKey = (user: string) => `results/${user}`;
async function readList<T>(key: string, clean: (value: unknown) => T[]): Promise<T[]> {
  const { blobs } = await within(4000, `list ${key.split("/")[0]}`, store().list({ prefix: key }));
  return blobs.some((b) => b.key === key) ? clean(await within(4000, `read ${key.split("/")[0]}`, store().get(key, { type: "json" }))) : [];
}
async function addList<T>(key: string, more: T[], clean: (value: unknown) => T[], merge: (a: T[], b: T[]) => T[]): Promise<T[]> {
  const list = merge(await readList(key, clean), more);
  await within(4000, `write ${key.split("/")[0]}`, store().setJSON(key, list));
  return list;
}
export const readGuesses = async (user: string) => ({ list: await readList(guessKey(user), cleanGuesses) });
export const addGuesses = async (user: string, more: Guess[]) => ({ list: await addList(guessKey(user), more, cleanGuesses, mergeGuesses) });
export const readResults = async (user: string) => ({ list: await readList(resultKey(user), cleanResults) });
export const addResults = async (user: string, more: Result[]) => ({ list: await addList(resultKey(user), more, cleanResults, mergeResults) });
