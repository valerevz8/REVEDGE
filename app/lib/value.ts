import { stepOf, type Step } from "../../lib/value";

export const STEP_NAMES: ReadonlyArray<[id: string, en: string]> = [["Murah banget", "Very cheap"], ["Murah", "Cheap"], ["Wajar", "Fair"], ["Mahal", "Expensive"], ["Mahal banget", "Very expensive"]];
// No green or red on purpose: for some assets cheap days were not followed by better years.
export const stepName = (step: Step, id: boolean) => STEP_NAMES[step][id ? 0 : 1];
export const scoreName = (score: number, id: boolean) => stepName(stepOf(score), id);
