import { NextRequest } from "next/server";
import { addGuesses, readGuesses } from "../../../../lib/account";
import { cleanGuesses } from "../../../../lib/guess";
import { addTo, run } from "../shared";

export const dynamic = "force-dynamic";

export const GET = () => run(readGuesses);
export const PUT = (request: NextRequest) => addTo(request, cleanGuesses, addGuesses);
