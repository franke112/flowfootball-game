import type { Player, SubPosition } from "@flowfootball/core";
import {
  AGE_MAX,
  FITNESS_MAX,
  FORMATIONS,
  LEVEL_CAP,
  MIN_KEEPERS,
  SQUAD_MAX,
  SQUAD_MIN,
  SQUAD_SIZE,
  SUBPOS_BY_BAND,
  XP_THRESHOLDS,
  canFieldXI,
  keepers,
  mintPlayer,
  outfielders,
  stream,
} from "@flowfootball/core";
import type { Rng } from "@flowfootball/core";
import {
  ACADEMY_BASE_INTAKE,
  ACADEMY_EXTRA_CHANCE,
  ACADEMY_MAX_INTAKE,
  CAREER_AXES,
} from "./constants";
import type { OffseasonNews } from "./state";

export const DECLINE_AGE = 30;
export const DECLINE_P_PER_YEAR = 0.15;
export const DECLINE_P_MAX = 0.5;

export const RETIRE_AGE = AGE_MAX;
export const RETIRE_EARLY_AGE = 31;
export const RETIRE_EARLY_CHANCE = 0.5;

export const ACADEMY_MIN_AGE = 17;
export const ACADEMY_MAX_AGE = 19;

export const WONDERKID_RATE = 0.08;

export const ACADEMY_CEILINGS: readonly number[] = [0, 0, 0.35, 0.35, 0.3];

export const OUTFIELD_MINIMUM = 16;

const BANDS = ["DEF", "MID", "ATT"] as const;
type Band = (typeof BANDS)[number];

export const BAND_MINIMUM: Readonly<Record<Band, number>> = Object.freeze(
  FORMATIONS.reduce(
    (a, f) => ({
      DEF: Math.max(a.DEF, f.split.def),
      MID: Math.max(a.MID, f.split.mid),
      ATT: Math.max(a.ATT, f.split.att),
    }),
    { DEF: 0, MID: 0, ATT: 0 },
  ),
);

function bandCounts(roster: readonly Player[]): Record<Band, number> {
  const counts: Record<Band, number> = { DEF: 0, MID: 0, ATT: 0 };
  for (const p of roster) {
    if (p.pos === "DEF") counts.DEF += 1;
    else if (p.pos === "MID") counts.MID += 1;
    else if (p.pos === "ATT") counts.ATT += 1;
  }
  return counts;
}

function shortBands(roster: readonly Player[]): Band[] {
  const counts = bandCounts(roster);
  return BANDS.filter((b) => counts[b] < BAND_MINIMUM[b]).sort((a, b) => counts[a] - counts[b]);
}

export function squadIsWhole(roster: readonly Player[]): boolean {
  return (
    canFieldXI(roster) && keepers(roster).length >= MIN_KEEPERS && shortBands(roster).length === 0
  );
}

export function thinnestNeed(roster: readonly Player[], rng: Rng): SubPosition {
  if (keepers(roster).length < MIN_KEEPERS) return "GK";
  const short = shortBands(roster);
  if (short[0]) return rng.pick(SUBPOS_BY_BAND[short[0]]);
  const counts = bandCounts(roster);
  const thin = BANDS.reduce((a, b) => (counts[a] <= counts[b] ? a : b));
  return rng.pick(SUBPOS_BY_BAND[thin]);
}

export type OffseasonOutcome = {
  roster: Player[];
  news: OffseasonNews;

  retiredNames: string[];
};

export function runOffseason(
  roster: readonly Player[],
  seed: number,
  season: number,
  taken: ReadonlySet<string>,

  reservedSlots = 0,

  academy = 0,
): OffseasonOutcome {
  const news: OffseasonNews = {
    retired: [],
    declined: [],
    academy: [],
    bloomed: [],
    stayedOn: [],
  };
  const register = new Set<string>(taken);

  let squad: Player[] = roster.map((p) => {
    const aged: Player = { ...p, age: p.age + 1, fitness: FITNESS_MAX };
    if (aged.level > aged.potential) {
      news.bloomed.push({ name: aged.name, level: aged.level });
      aged.potential = aged.level;
    }
    return aged;
  });

  squad = squad.map((p) => {
    if (p.age < DECLINE_AGE || p.level <= 1) return p;
    const rng = stream(seed, CAREER_AXES.decline, season, p.id);
    const chance = Math.min(DECLINE_P_MAX, DECLINE_P_PER_YEAR * (p.age - (DECLINE_AGE - 1)));
    if (rng.next() >= chance) return p;
    const level = p.level - 1;
    news.declined.push({ name: p.name, level });
    return { ...p, level, xp: XP_THRESHOLDS[level] ?? 0 };
  });

  const retiring = new Set<string>();
  for (const p of squad) {
    if (p.age >= RETIRE_AGE) {
      retiring.add(p.id);
      continue;
    }
    if (p.age < RETIRE_EARLY_AGE || p.level > 1) continue;
    const rng = stream(seed, CAREER_AXES.retire, season, p.id);
    if (rng.next() < RETIRE_EARLY_CHANCE) retiring.add(p.id);
  }
  let remaining = squad.filter((p) => !retiring.has(p.id));

  const intakeRng = stream(seed, CAREER_AXES.academy, season);
  let intake = 0;

  const giftRng = stream(seed, CAREER_AXES.academy, season, "ceiling");
  const giftedTo = (): number => {
    let left = giftRng.next();
    for (let level = 1; level < ACADEMY_CEILINGS.length; level++) {
      left -= ACADEMY_CEILINGS[level] ?? 0;
      if (left < 0) return level;
    }
    return ACADEMY_CEILINGS.length - 1;
  };
  const builtFloor = academy >= 3 ? 4 : academy >= 2 ? 3 : 1;
  const mintLad = (): void => {
    const wonderkid = intakeRng.next() < WONDERKID_RATE;
    const minted = mintPlayer(
      seed,
      `academy/${season}/${intake}`,
      {
        subPos: thinnestNeed(remaining, intakeRng),
        minLevel: academy >= 3 ? 2 : 1,
        maxLevel: academy >= 3 ? 2 : 1,
        minAge: ACADEMY_MIN_AGE,
        maxAge: ACADEMY_MAX_AGE,
        minCeiling: wonderkid ? LEVEL_CAP : Math.max(giftedTo(), builtFloor),
      },
      register,
    );

    const lad = { ...minted, potential: Math.max(minted.potential, builtFloor) };
    register.add(lad.name);
    remaining = [...remaining, lad];
    news.academy.push({
      name: lad.name,
      subPos: lad.subPos ?? "CM",
      potential: lad.potential,
      ...(lad.level > 1 ? { level: lad.level } : {}),
    });
    intake += 1;
  };

  const starving = (): boolean =>
    !squadIsWhole(remaining) ||
    remaining.length < SQUAD_MIN ||
    outfielders(remaining).length < OUTFIELD_MINIMUM;
  while (intake < ACADEMY_MAX_INTAKE && remaining.length < SQUAD_MAX && starving()) mintLad();

  const headroom = (): boolean => remaining.length < SQUAD_SIZE - reservedSlots;
  while (intake < ACADEMY_BASE_INTAKE && headroom()) mintLad();
  if (intake === ACADEMY_BASE_INTAKE && headroom() && intakeRng.next() < ACADEMY_EXTRA_CHANCE) {
    mintLad();
  }
  if (academy >= 1 && remaining.length < SQUAD_MAX - reservedSlots) mintLad();

  const heldBack = squad
    .filter((p) => retiring.has(p.id))
    .sort((a, b) => a.age - b.age || (a.id < b.id ? -1 : 1));
  while (!squadIsWhole(remaining) && heldBack.length > 0) {
    const stay = heldBack.shift();
    if (!stay) break;
    retiring.delete(stay.id);
    remaining = [stay, ...remaining];
    news.stayedOn.push(stay.name);
  }
  const retiredNames: string[] = [];
  for (const p of squad) {
    if (!retiring.has(p.id)) continue;
    news.retired.push({ name: p.name, age: p.age, pos: p.pos, man: { ...p } });
    retiredNames.push(p.name);
  }

  while (remaining.length > SQUAD_MAX) {
    const cheapestFirst = [...remaining].sort(
      (a, b) => a.level - b.level || (a.id < b.id ? -1 : 1),
    );
    const survives = (p: Player, test: (squad: Player[]) => boolean): boolean =>
      test(remaining.filter((x) => x.id !== p.id));
    const expendable =
      cheapestFirst.find((p) => survives(p, squadIsWhole)) ??
      cheapestFirst.find((p) => survives(p, canFieldXI));
    if (!expendable) break;
    remaining = remaining.filter((x) => x.id !== expendable.id);
    retiredNames.push(expendable.name);
  }

  return { roster: remaining, news, retiredNames };
}
