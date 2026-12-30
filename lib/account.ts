import { getStore } from "@netlify/blobs";
import { cleanGuesses, mergeGuesses, type Guess } from "./guess";
import { cleanPositions, type SavedPosition } from "./position";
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
export const deleteAccount = (user: string) => within(4000, "delete account", Promise.all([store().delete(keyOf(user)), store().delete(guessKey(user))]));

/** Guesses are kept apart from positions: they only ever add up, so two devices can save at the same time without losing one. */
const guessKey = (user: string) => `guesses/${user}`;
export async function readGuesses(user: string): Promise<{ guesses: Guess[] }> {
  const { blobs } = await within(4000, "list guesses", store().list({ prefix: guessKey(user) }));
  return { guesses: blobs.some((b) => b.key === guessKey(user)) ? cleanGuesses(await within(4000, "read guesses", store().get(guessKey(user), { type: "json" }))) : [] };
}
export async function addGuesses(user: string, more: Guess[]): Promise<{ guesses: Guess[] }> {
  const guesses = mergeGuesses((await readGuesses(user)).guesses, more);
  await within(4000, "write guesses", store().setJSON(guessKey(user), guesses));
  return { guesses };
}
