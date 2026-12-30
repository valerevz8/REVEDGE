"use client";

import { cleanResults, mergeResults, type Result } from "../../lib/result";
import { keptList } from "./kept";

const results = keptList<Result>("results", cleanResults, mergeResults);
/** Finished positions, newest first. */
export const useResults = () => results.use().filter((r) => !r.gone);
export const addResult = results.add;
export const dropResult = (r: Result) => results.add({ ...r, gone: true });
