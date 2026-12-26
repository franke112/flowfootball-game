import type { CareerResult, CareerState } from "./state";
import { cloneState } from "./state";

export type AcademyStep = {
  readonly name: string;

  readonly effect: string;
  readonly price: number;
};

export const ACADEMY_STEPS: readonly AcademyStep[] = Object.freeze([
  Object.freeze({
    name: "A scout in the valley",
    effect: "One more lad comes through every summer, even into a full squad.",
    price: 150,
  }),
  Object.freeze({
    name: "A pitch of their own",
    effect: "Every lad who comes through can reach level 3 or higher.",
    price: 350,
  }),
  Object.freeze({
    name: "The Elderwick school",
    effect: "Every lad who comes through can reach level 4 or 5, and starts at level 2.",
    price: 700,
  }),
]);

export type AcademyError = "ACADEMY_DONE" | "NOT_ENOUGH_COINS";

export function academyStep(state: Pick<CareerState, "academy">): number {
  return state.academy ?? 0;
}

export function buildAcademy(state: CareerState): CareerResult<AcademyError> {
  const built = academyStep(state);
  const step = ACADEMY_STEPS[built];
  if (!step) return { error: "ACADEMY_DONE" };
  if (state.coins < step.price) return { error: "NOT_ENOUGH_COINS" };
  const next = cloneState(state);
  next.coins -= step.price;
  next.academy = built + 1;
  return next;
}
