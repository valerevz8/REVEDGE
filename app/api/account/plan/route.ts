import { getUser } from "@netlify/identity";
import { hasPro } from "../../../../lib/pro";
import { reply } from "../shared";

export const dynamic = "force-dynamic";

/** Which plan the signed-in person has. Only used to draw the page; the assistant checks again by itself. */
export async function GET() {
  const user = await getUser().catch(() => null);
  return user?.id ? reply(200, { ok: true, pro: hasPro(user) }) : reply(401, { ok: false, reason: "signed-out" });
}
