import type { FormationTag, PlayStyle, Player } from "../types";

export const STYLE_PAIR = 2;

export const NEUTRAL_STYLES: readonly PlayStyle[] = [
  "ANCHOR",
  "HONEST_PRO",
  "METRONOME",
  "FORWARD",
];

export const STYLE_PAIR_TAGS: Readonly<Partial<Record<PlayStyle, readonly FormationTag[]>>> = {
  BALL_PLAYER: [{ name: "Ball-Players", value: 1, target: { kind: "build" } }],
  WARHORSE: [{ name: "Warhorses", value: 1, target: { kind: "lane", phase: "def", zone: "LEFT" } }],
  ENFORCER: [
    { name: "Enforcers", value: 1, target: { kind: "lane", phase: "def", zone: "CENTRE" } },
    { name: "Enforcers", value: -1, target: { kind: "build" } },
  ],
  ENGINE: [{ name: "Engines", value: 1, target: { kind: "arrival" } }],
  MAVERICK: [
    { name: "Mavericks", value: 1, target: { kind: "lane", phase: "atk", zone: "EDGE" } },
    { name: "Mavericks", value: -1, target: { kind: "lane", phase: "def", zone: "EDGE" } },
  ],
  DESTROYER: [
    { name: "Destroyers", value: 1, target: { kind: "lane", phase: "def", zone: "EDGE" } },
  ],
  POACHER: [
    { name: "Poachers", value: 1, target: { kind: "lane", phase: "atk", zone: "CENTRE" } },
    { name: "Poachers", value: -1, target: { kind: "build" } },
  ],
  TARGET_MAN: [
    { name: "Target Men", value: 1, target: { kind: "lane", phase: "atk", zone: "EDGE" } },
  ],
  FLYER: [{ name: "Flyers", value: 1, target: { kind: "lane", phase: "atk", zone: "LEFT" } }],
};

export interface StylePair {
  readonly style: PlayStyle;
  readonly men: readonly Player[];
  readonly tags: readonly FormationTag[];
}

export function stylePairs(fielded: readonly Player[]): StylePair[] {
  const pairs: StylePair[] = [];
  for (const [style, tags] of Object.entries(STYLE_PAIR_TAGS) as [PlayStyle, FormationTag[]][]) {
    const men = fielded.filter((p) => p.pos !== "GK" && p.style === style);
    if (men.length >= STYLE_PAIR) pairs.push({ style, men, tags });
  }
  return pairs;
}

export function styleTags(fielded: readonly Player[]): FormationTag[] {
  return stylePairs(fielded).flatMap((pair) => [...pair.tags]);
}
