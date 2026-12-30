import { NextRequest } from "next/server";
import { addResults, readResults } from "../../../../lib/account";
import { cleanResults } from "../../../../lib/result";
import { addTo, run } from "../shared";

export const dynamic = "force-dynamic";

export const GET = () => run(readResults);
export const PUT = (request: NextRequest) => addTo(request, cleanResults, addResults);
