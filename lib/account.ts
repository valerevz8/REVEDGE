import { getStore } from "@netlify/blobs";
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
export const deleteAccount = (user: string) => within(4000, "delete account", store().delete(keyOf(user)));
