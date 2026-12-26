import type { FormationName, Lineup, PackTier, PendingPack, Player } from "@flowfootball/core";
import {
  CLUBS,
  DEFAULT_FORMATION,
  YOU_ID,
  autoLineup,
  fieldedPlayers,
  freshPity,
  mintSquad,
} from "@flowfootball/core";
import type { Fixture, TableRow } from "./league";
import { emptyTable, fixturesForSeason, tableOrder } from "./league";
import {
  BOTTOM_DIVISION,
  DIVISIONS,
  ROUNDS_PER_SEASON,
  STARTING_COHESION,
  STARTING_COINS,
  TOP_DIVISION,
} from "./constants";
import { DEFAULT_DIFFICULTY, type Difficulty } from "./difficulty";
import { type StoryBeat, tellOpening, VOSS_NAME, withVoss } from "./story/beats";

export type CareerPhase = "SEASON" | "OFFSEASON";

export type SeasonSummary = {
  season: number;
  division: number;
  position: number;
  points: number;
  champion: boolean;
  promoted: boolean;
  relegated: boolean;
  topScorerName: string | null;
  topScorerGoals: number;

  lost?: number;

  grown?: number;
};

export type OffseasonNews = {
  retired: {
    name: string;
    age: number;
    pos: Player["pos"];
    man?: Player;
    bought?: true;
    stays?: true;
  }[];
  declined: { name: string; level: number }[];

  academy: { name: string; subPos: string; potential: number; level?: number }[];

  bloomed: { name: string; level: number }[];

  stayedOn: string[];
};

export type Risen = { id: string; name: string; from: number; to: number };

export function noteRisen(before: readonly Player[], next: CareerState): void {
  const was = new Map(before.map((p) => [p.id, p.level]));
  for (const p of next.roster) {
    const from = was.get(p.id);
    if (from === undefined || p.level <= from) continue;
    const already = next.risen?.find((r) => r.id === p.id);
    if (already) already.to = p.level;
    else next.risen = [...(next.risen ?? []), { id: p.id, name: p.name, from, to: p.level }];
  }
}

export type CareerState = {
  v: 1;
  seed: number;

  season: number;

  division: number;

  round: number;
  phase: CareerPhase;
  coins: number;

  cohesion: number;
  formation: FormationName;
  roster: Player[];
  lineup: Lineup;

  clubsByDivision: Record<number, string[]>;
  tables: Record<number, Record<string, TableRow>>;

  topScorers: Record<string, number>;
  pendingPack: PendingPack | null;

  packsBought: number;
  packsSinceWonderkid: Record<PackTier, number>;

  lastPayout: number;
  offseasonNews: OffseasonNews | null;

  trainedIds: string[];
  treatedIds: string[];
  coaches: string[];

  academy?: number;

  ground?: number;

  storyFlags: string[];

  beats?: StoryBeat[];

  kept?: StoryBeat[];

  risen?: Risen[];

  bought?: string[];

  fees?: Record<string, { paid: number; level: number }>;

  derbyRecord: { w: number; d: number; l: number };

  history: SeasonSummary[];

  retiredNames: string[];

  difficulty?: Difficulty;

  plus?: number;
};

export type CareerResult<E extends string> = CareerState | { error: E };

export function isCareerError<E extends string>(r: CareerResult<E>): r is { error: E } {
  return (r as { error?: E }).error !== undefined;
}

export type NewCareerOptions = {
  formation?: FormationName;

  division?: number;

  difficulty?: Difficulty;

  plus?: number;

  history?: readonly SeasonSummary[];

  roster?: readonly Player[];

  retiredNames?: readonly string[];

  storyFlags?: readonly string[];

  bought?: readonly string[];

  fees?: CareerState["fees"];

  kept?: readonly StoryBeat[];

  ground?: number;
  academy?: number;
};

export function startingDivisions(): Record<number, string[]> {
  const byDivision: Record<number, string[]> = {};
  for (const d of DIVISIONS) byDivision[d] = [];

  for (const club of CLUBS) {
    if (!byDivision[club.division]) byDivision[club.division] = [];
    byDivision[club.division].push(club.id);
  }
  return byDivision;
}

export function newCareer(seed: number, opts: NewCareerOptions = {}): CareerState {
  const clubsByDivision = startingDivisions();
  const tables: CareerState["tables"] = {};
  for (const d of DIVISIONS) tables[d] = emptyTable(clubsByDivision[d] ?? []);

  const formation = opts.formation ?? DEFAULT_FORMATION;
  let roster: Player[];
  let lineup: Lineup;
  if (opts.roster) {
    roster = opts.roster.map((p) => ({ ...p }));
    lineup = autoLineup(roster, formation);
  } else {
    const taken = new Set<string>([VOSS_NAME, ...(opts.retiredNames ?? [])]);
    const minted = mintSquad(seed, { club: YOU_ID, taken });

    lineup = autoLineup(minted, formation);
    roster = withVoss(minted, new Set([...lineup.out, lineup.gk]), seed);
  }
  const state: CareerState = {
    v: 1,
    seed,
    season: 1,
    division: opts.division ?? BOTTOM_DIVISION,
    round: 0,
    phase: "SEASON",
    coins: STARTING_COINS,
    cohesion: STARTING_COHESION,
    formation,
    roster,
    lineup,
    clubsByDivision,
    tables,
    topScorers: {},
    pendingPack: null,
    packsBought: 0,
    packsSinceWonderkid: freshPity(),
    lastPayout: 0,
    offseasonNews: null,
    trainedIds: [],
    treatedIds: [],
    coaches: [],
    storyFlags: [...(opts.storyFlags ?? [])],
    beats: [],
    derbyRecord: { w: 0, d: 0, l: 0 },
    history: [...(opts.history ?? [])],
    retiredNames: [...(opts.retiredNames ?? [])],
    difficulty: opts.difficulty ?? DEFAULT_DIFFICULTY,
    plus: opts.plus ?? 0,
  };

  if (!opts.roster) state.bought = [];
  else if (opts.bought) state.bought = [...opts.bought];
  if (opts.fees) state.fees = structuredClone(opts.fees);
  if (opts.kept) state.kept = structuredClone([...opts.kept]);

  if (opts.ground) state.ground = opts.ground;
  if (opts.academy) state.academy = opts.academy;
  tellOpening(state);
  return state;
}

export function careerIsComplete(state: CareerState): boolean {
  return runSeasons(state).some(isTopTitle);
}

export const isTopTitle = (s: SeasonSummary): boolean => s.champion && s.division === TOP_DIVISION;

export function runSeasons(state: CareerState): SeasonSummary[] {
  if (!state.plus) return state.history;
  const played = state.phase === "OFFSEASON" ? state.season : state.season - 1;
  return state.history.slice(Math.max(0, state.history.length - played));
}

export function titlesRunning(state: CareerState): number {
  const seasons = runSeasons(state);
  let n = 0;
  while (n < seasons.length && isTopTitle(seasons[seasons.length - 1 - n])) n++;
  return n;
}

export function newGamePlus(
  state: CareerState,
  seed: number,
  difficulty?: Difficulty,
): CareerState {
  return newCareer(seed, {
    formation: state.formation,
    difficulty: difficulty ?? state.difficulty ?? DEFAULT_DIFFICULTY,
    plus: (state.plus ?? 0) + 1,
    history: state.history,
    roster: state.roster,
    retiredNames: state.retiredNames,
    storyFlags: state.storyFlags,
    bought: state.bought,
    fees: state.fees,
    kept: state.kept,
    ground: state.ground,
    academy: state.academy,
  });
}

export function divisionFixtures(state: CareerState, division: number): Fixture[][] {
  return fixturesForSeason(state.seed, state.season, state.clubsByDivision[division] ?? []);
}

export function yourFixture(state: CareerState): Fixture | null {
  if (state.phase !== "SEASON" || state.round >= ROUNDS_PER_SEASON) return null;
  const rounds = divisionFixtures(state, state.division);
  const round = rounds[state.round];
  if (!round) return null;
  return round.find((f) => f.home === YOU_ID || f.away === YOU_ID) ?? null;
}

export function opponentId(state: CareerState): string | null {
  const fx = yourFixture(state);
  if (!fx) return null;
  return fx.home === YOU_ID ? fx.away : fx.home;
}

export function playingAtHome(state: CareerState): boolean {
  const fx = yourFixture(state);
  return fx ? fx.home === YOU_ID : true;
}

export function careerXI(state: CareerState): {
  gk: Player | null;
  out: Player[];
  all: Player[];
} {
  return fieldedPlayers(state.roster, state.lineup);
}

export function positionOf(state: CareerState, clubId: string): number | null {
  const ids = state.clubsByDivision[state.division] ?? [];
  const i = tableOrder(state.tables[state.division] ?? {}, ids).indexOf(clubId);
  return i < 0 ? null : i + 1;
}

export function yourPosition(state: CareerState): number {
  return positionOf(state, YOU_ID) ?? 0;
}

export function divisionStandings(
  state: CareerState,
  division: number = state.division,
): { clubId: string; row: TableRow }[] {
  const ids = state.clubsByDivision[division] ?? [];
  const table = state.tables[division] ?? {};
  return tableOrder(table, ids).map((clubId) => ({
    clubId,
    row: table[clubId] ?? { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
  }));
}

export function goldenBoot(
  state: CareerState,
): { name: string; goals: number; player: Player | null } | null {
  const entries = Object.entries(state.topScorers).sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  );
  const top = entries[0];
  if (!top) return null;
  return {
    name: top[0],
    goals: top[1],
    player: state.roster.find((p) => p.name === top[0]) ?? null,
  };
}

export function takenNames(state: CareerState): Set<string> {
  const taken = new Set<string>(state.retiredNames);
  for (const p of state.roster) taken.add(p.name);
  for (const c of state.pendingPack?.candidates ?? []) taken.add(c.name);
  return taken;
}

export function cloneState(state: CareerState): CareerState {
  return structuredClone(state);
}
