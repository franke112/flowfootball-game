import type { FormationTag } from "@flowfootball/core";
import { type CareerResult, type CareerState, cloneState } from "./state";
import { tell } from "./story/beats";

export type GroundStep = {
  readonly name: string;

  readonly effect: string;
  readonly price: number;
  readonly tags: readonly FormationTag[];
};

const inTheBox = (name: string, phase: "atk" | "def"): FormationTag[] =>
  (["LEFT", "CENTRE", "EDGE"] as const).map((zone) => ({
    name,
    value: 1,
    target: { kind: "lane", phase, zone },
  }));

export const GROUND_STEPS: readonly GroundStep[] = Object.freeze([
  {
    name: "The home end, rebuilt",
    effect: "+1 to every defending lane at Holm Park.",
    price: 800,
    tags: inTheBox("The home end", "def"),
  },
  {
    name: "New floodlights",
    effect: "+1 on every arrival and to every BUILD commit at Holm Park.",
    price: 1800,
    tags: [
      { name: "The new floodlights", value: 1, target: { kind: "arrival" } },
      { name: "The new floodlights", value: 1, target: { kind: "build" } },
    ],
  },
  {
    name: "A river stand",
    effect: "+1 to every attacking lane in the box at Holm Park.",
    price: 3500,
    tags: inTheBox("The river stand", "atk"),
  },
]);

export type GroundError = "GROUND_DONE" | "NOT_ENOUGH_COINS";

export function groundStep(state: Pick<CareerState, "ground">): number {
  return state.ground ?? 0;
}

export function buildGround(state: CareerState): CareerResult<GroundError> {
  const built = groundStep(state);
  const step = GROUND_STEPS[built];
  if (!step) return { error: "GROUND_DONE" };
  if (state.coins < step.price) return { error: "NOT_ENOUGH_COINS" };
  const next = cloneState(state);
  next.coins -= step.price;
  next.ground = built + 1;
  tell(next, `town.ground${next.ground}`, { effect: step.effect });
  return next;
}

export function groundTags(built: number): FormationTag[] {
  return GROUND_STEPS.slice(0, built).flatMap((s) => s.tags);
}
