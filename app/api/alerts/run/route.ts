import { checkAlerts } from "../../../../lib/alerts/check";
import { attempt } from "../shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Anyone may ask; it still runs at most once a minute and answers with counts only. */
export const POST = () => attempt(checkAlerts);
