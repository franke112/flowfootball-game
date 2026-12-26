import type { Formation, FormationName, FormationTag, SubPosition } from "../types";

const TAGS: Record<FormationName, FormationTag[]> = {
  "4-4-2": [
    { name: "Second striker", value: 1, target: { kind: "lane", phase: "atk", zone: "CENTRE" } },
  ],

  "4-3-3": [
    { name: "Wide raid", value: 1, target: { kind: "lane", phase: "atk", zone: "LEFT" } },
    { name: "Light pivot", value: -1, target: { kind: "lane", phase: "def", zone: "EDGE" } },
  ],

  "3-5-2": [
    { name: "Engine room", value: 1, target: { kind: "build" } },
    { name: "Exposed flank", value: -1, target: { kind: "lane", phase: "def", zone: "LEFT" } },
  ],

  "4-2-3-1": [
    { name: "Double pivot", value: 1, target: { kind: "lane", phase: "def", zone: "EDGE" } },
    { name: "The No. 10", value: 1, target: { kind: "lane", phase: "atk", zone: "EDGE" } },
  ],

  "5-3-2": [
    { name: "Low block", value: 1, target: { kind: "lane", phase: "def", zone: "CENTRE" } },
    { name: "Deep line", value: -1, target: { kind: "arrival" } },
  ],
};

const shape = (
  name: FormationName,
  slots: SubPosition[],
  def: number,
  mid: number,
  att: number,
): Formation => ({ name, split: { def, mid, att }, slots, tags: TAGS[name] });

export const FORMATIONS: readonly Formation[] = [
  shape("4-4-2", ["CB", "CB", "FB", "FB", "DM", "CM", "CM", "AM", "ST", "ST"], 4, 4, 2),
  shape("4-3-3", ["CB", "CB", "FB", "FB", "DM", "CM", "CM", "W", "ST", "W"], 4, 3, 3),
  shape("3-5-2", ["CB", "CB", "CB", "DM", "DM", "CM", "CM", "AM", "ST", "ST"], 3, 5, 2),
  shape("4-2-3-1", ["CB", "CB", "FB", "FB", "DM", "DM", "AM", "CM", "AM", "ST"], 4, 5, 1),
  shape("5-3-2", ["CB", "CB", "CB", "FB", "FB", "DM", "CM", "CM", "ST", "ST"], 5, 3, 2),
];

export const FORMATION_NAMES: readonly FormationName[] = FORMATIONS.map((f) => f.name);

export const DEFAULT_FORMATION: FormationName = "4-4-2";

const BY_NAME = new Map(FORMATIONS.map((f) => [f.name, f]));

export function formationByName(name: FormationName): Formation {
  const f = BY_NAME.get(name);
  if (!f) throw new Error(`unknown formation: ${name}`);
  return f;
}

export const OUTFIELD_COUNT = 10;

export const XI_COUNT = OUTFIELD_COUNT + 1;

export const BENCH_COUNT = 7;

export const SUBS_PER_MATCH = 1;
