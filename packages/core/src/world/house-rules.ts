import { STREAM_AXES, stream } from "../rng";
import type { HouseRule } from "../types";
import { mintName } from "./names";

export type HouseWords = {
  readonly name: string;

  readonly line: string;
};

export const HOUSE_WORDS: Readonly<Record<number, HouseWords>> = {
  5: { name: "Plain football", line: "Nothing special here. A field, two goals, eleven a side." },
  4: {
    name: "Heavy ground",
    line: "Legs go sooner and come back slower, theirs as well as yours.",
  },
  3: {
    name: "A long way to go",
    line: "The side that has travelled starts with the road in its legs.",
  },
  2: { name: "Under the lights", line: "At half-time the other club send on a star." },
  1: { name: "They remember", line: "The way you came in last time is guarded harder the next." },
};

const TRAVELLED = 0.75;

export function starOf(seed: number, clubId: string): string {
  const rng = stream(seed, STREAM_AXES.name, clubId, "star");
  let name = mintName(rng);

  while (/mid|winger/i.test(name)) name = mintName(rng);
  return name;
}

export function houseRuleFor(fixture: {
  seed: number;
  division: number;
  opponentId: string;
  home: boolean;
}): HouseRule | undefined {
  switch (fixture.division) {
    case 4:
      return { legs: { cost: 1.3, rest: 0.7 } };
    case 3:
      return { startFresh: fixture.home ? { them: TRAVELLED } : { you: TRAVELLED } };
    case 2:
      return { star: { name: starOf(fixture.seed, fixture.opponentId), zone: "CENTRE", value: 3 } };
    case 1:
      return { memory: 2 };
    default:
      return undefined;
  }
}
