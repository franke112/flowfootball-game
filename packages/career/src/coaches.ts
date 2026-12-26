import type { FormationTag } from "@flowfootball/core";

export type CoachType = "TACTICAL" | "BACKROOM";

export type Coach = {
  id: string;
  name: string;
  nickname: string;
  type: CoachType;
  price: number;

  effect: string;
};

export const COACH_SLOTS = 3;

export const COACHES: readonly Coach[] = [
  {
    id: "drillmaster",
    name: "Douglas Brand",
    nickname: "the Drillmaster",
    type: "TACTICAL",
    price: 220,
    effect: "+1 to every defending lane — the back line drilled until it dreams in lines.",
  },
  {
    id: "chalkboard",
    name: "Sid Parkes",
    nickname: "the Chalkboard",
    type: "TACTICAL",
    price: 200,
    effect: "+1 to every BUILD commit going forward — the move starts right or not at all.",
  },
  {
    id: "fox",
    name: "Roy Candlish",
    nickname: "the Fox",
    type: "TACTICAL",
    price: 240,
    effect:
      "+1 to every attacking lane in the box — six yards out, he has already told you where it goes.",
  },
  {
    id: "sprints",
    name: "Tommy Grier",
    nickname: "Two-Lap Tommy",
    type: "TACTICAL",
    price: 200,
    effect: "+1 on every arrival — the first three steps win the race.",
  },
  {
    id: "doc",
    name: "Doc Halliwell",
    nickname: "the Doc",
    type: "BACKROOM",
    price: 240,
    effect: "Outfield legs drain 5 less per match — ice baths and no arguments.",
  },
  {
    id: "youthman",
    name: "Bill Nayler",
    nickname: "the Youth Man",
    type: "BACKROOM",
    price: 180,
    effect: "Fielded lads under 21 learn +1 extra xp per match — he sees what they will become.",
  },
  {
    id: "dealer",
    name: "Ernie Cobb",
    nickname: "the Wheeler-Dealer",
    type: "BACKROOM",
    price: 160,
    effect: "Sales fetch 25% more — he knows a chairman in every county.",
  },
];

export const COACH_BY_ID: ReadonlyMap<string, Coach> = new Map(COACHES.map((c) => [c.id, c]));

export function coachById(id: string): Coach | null {
  return COACH_BY_ID.get(id) ?? null;
}

export function hasCoach(coachIds: readonly string[], id: string): boolean {
  return coachIds.includes(id);
}

export const DOC_DRAIN_RELIEF = 5;

export const YOUTH_XP_BONUS = 1;
export const YOUTH_AGE = 21;

const BOX_LANES = ["LEFT", "CENTRE", "EDGE"] as const;

export function coachTags(coachIds: readonly string[]): FormationTag[] {
  const tags: FormationTag[] = [];
  if (hasCoach(coachIds, "drillmaster")) {
    for (const zone of BOX_LANES) {
      tags.push({ name: "Drilled line", value: 1, target: { kind: "lane", phase: "def", zone } });
    }
  }
  if (hasCoach(coachIds, "chalkboard")) {
    tags.push({ name: "Off the board", value: 1, target: { kind: "build" } });
  }
  if (hasCoach(coachIds, "fox")) {
    for (const zone of BOX_LANES) {
      tags.push({ name: "Six yards out", value: 1, target: { kind: "lane", phase: "atk", zone } });
    }
  }
  if (hasCoach(coachIds, "sprints")) {
    tags.push({ name: "First three steps", value: 1, target: { kind: "arrival" } });
  }
  return tags;
}
