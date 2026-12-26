import type { FormationName, FullTimeSummary, V3MatchConfig } from "@flowfootball/core";
import {
  COHESION_FOURTH_CLUB_CARD,
  DEFAULT_ATTACK_PARAMS,
  DEFAULT_MATCHDAY_TUNING,
  DEFAULT_ODDS_PARAMS,
  DERBY_ID,
  PRODUCT_RULES,
  YOU_ID,
  applyMatchFitness,
  applyMatchXp,
  strongestLineup,
  benchOf,
  buildMatchConfig,
  clubById,
  derive,
  houseRuleFor,
  levelForXp,
  matchDeck,
  mintPlayer,
  repairLineup,
  restedLineup,
  SQUAD_MAX,
  validateLineup,
  weatherFor,
  XP_THRESHOLDS,
} from "@flowfootball/core";
import type { CareerState, SeasonSummary } from "./state";
import type { CareerResult } from "./state";
import {
  careerXI,
  cloneState,
  noteRisen,
  divisionFixtures,
  isCareerError,
  isTopTitle,
  positionOf,
  runSeasons,
  takenNames,
  yourFixture,
} from "./state";
import { numberWord } from "./story/select";
import { applyResult, emptyTable, fixturesForSeason, paperSimFixture, tableOrder } from "./league";
import { kitOf, opponentFor } from "./opponent";
import { academyStep } from "./academy";
import { groundStep, groundTags } from "./ground";
import { coachTags, DOC_DRAIN_RELIEF, hasCoach, YOUTH_AGE, YOUTH_XP_BONUS } from "./coaches";
import { runOffseason } from "./offseason";
import {
  BOTTOM_DIVISION,
  CAREER_AXES,
  COHESION_DERBY_HIDING,
  COHESION_DERBY_LOSS,
  COHESION_DERBY_WIN,
  COHESION_PER_MATCH,
  DERBY_HIDING,
  DIVISIONS,
  OLD_BOY_AFTER,
  PROMOTED_PER_SEASON,
  RELEGATED_PER_SEASON,
  ROUNDS_PER_SEASON,
  TOP_DIVISION,
  TOWN_MEETING_AFTER,
  TOWN_WHIP_ROUND,
  VOSS_BOOT_GOALS,
  clampCohesion,
  matchPurse,
  seasonPurse,
} from "./constants";
import {
  homegrownInXI,
  tell,
  tellDerby,
  tellMatch,
  tellNewSeason,
  tellSeason,
  VOSS_ID,
  VOSS_NAME,
} from "./story/beats";

export type MatchResult = {
  scoreYou: number;
  scoreOpp: number;
  result: "win" | "draw" | "loss";

  scorers: string[];
};

export function resultFromSummary(ft: FullTimeSummary): MatchResult {
  const scorers: string[] = [];
  for (const g of ft.goals) {
    if (g.side === "you" && g.scorer) scorers.push(g.scorer);
  }
  return { scoreYou: ft.scoreYou, scoreOpp: ft.scoreThem, result: ft.result, scorers };
}

export function matchSeed(state: CareerState): number {
  return derive(state.seed, CAREER_AXES.match, state.season, state.round);
}

export function careerMatchConfig(state: CareerState): V3MatchConfig | null {
  const fx = yourFixture(state);
  if (!fx) return null;
  const oppId = fx.home === YOU_ID ? fx.away : fx.home;
  const opp = clubById(oppId);
  const you = clubById(YOU_ID);
  if (!opp || !you) return null;
  const { all } = careerXI(state);
  const cfg = buildMatchConfig({
    seed: matchSeed(state),
    yourName: you.name,
    fielded: all,
    bench: benchOf(state.roster, state.lineup),
    formation: state.formation,
    cohesion: state.cohesion,
    yourKit: kitOf(you),
    opponent: opponentFor(state.seed, opp, state.division, state.difficulty),
    division: state.division,
    house: houseRuleFor({
      seed: state.seed,
      division: state.division,
      opponentId: oppId,
      home: fx.home === YOU_ID,
    }),
    kickoff: fx.home === YOU_ID ? "you" : "them",

    weather: weatherFor({
      seed: state.seed,
      season: state.season,
      round: state.round + 1,
      home: fx.home,
      away: fx.away,
      roundsInSeason: ROUNDS_PER_SEASON,
      division: state.division,
    }),
    defParams: DEFAULT_ODDS_PARAMS,
    atkParams: DEFAULT_ATTACK_PARAMS,
    counterScale: DEFAULT_MATCHDAY_TUNING.counterScale,
    counterMax: DEFAULT_MATCHDAY_TUNING.counterMax,
    rules: PRODUCT_RULES,
  });
  const staff = [
    ...coachTags(state.coaches),
    ...(fx.home === YOU_ID ? groundTags(groundStep(state)) : []),
  ];
  if (staff.length === 0) return cfg;
  return {
    ...cfg,
    matchday: {
      ...cfg.matchday,
      yourFormationTags: [...(cfg.matchday.yourFormationTags ?? []), ...staff],
    },
  };
}

export function careerDeck(state: CareerState) {
  return matchDeck(careerXI(state).all, state.cohesion);
}

export function dressingRoomIsAMachine(state: CareerState): boolean {
  return state.cohesion >= COHESION_FOURTH_CLUB_CARD;
}

export function canFieldFormation(state: CareerState, formation: FormationName): boolean {
  return (
    validateLineup(state.roster, repairLineup(state.roster, state.lineup, formation), formation)
      .length === 0
  );
}

export type FormationError = "SQUAD_CANNOT_FIELD_SHAPE";

export function trySetFormation(
  state: CareerState,
  formation: FormationName,
): CareerResult<FormationError> {
  if (!canFieldFormation(state, formation)) return { error: "SQUAD_CANNOT_FIELD_SHAPE" };
  const next = cloneState(state);
  next.formation = formation;
  next.lineup = repairLineup(next.roster, next.lineup, formation);
  return next;
}

export function setFormation(state: CareerState, formation: FormationName): CareerState {
  const answer = trySetFormation(state, formation);
  return isCareerError(answer) ? cloneState(state) : answer;
}

export function suggestXI(state: CareerState): CareerState {
  const next = cloneState(state);
  next.lineup = strongestLineup(next.roster, next.formation);
  return next;
}

export function rotateTiredLegs(state: CareerState): CareerState {
  const next = cloneState(state);
  next.lineup = restedLineup(next.roster, next.formation);
  return next;
}

export type SheetError =
  | "SAME_MAN"
  | "NOT_ON_ROSTER"
  | "BOTH_PLAYING"
  | "NEITHER_PLAYING"
  | "KEEPER_SLOT"
  | "BAND_MISMATCH";

export function isFielded(state: CareerState, id: string): boolean {
  return state.lineup.gk === id || state.lineup.out.includes(id);
}

export function swapMen(state: CareerState, aId: string, bId: string): CareerResult<SheetError> {
  if (aId === bId) return { error: "SAME_MAN" };
  const byId = new Map(state.roster.map((p) => [p.id, p]));
  const a = byId.get(aId);
  const b = byId.get(bId);
  if (!a || !b) return { error: "NOT_ON_ROSTER" };

  const aPlays = isFielded(state, aId);
  const bPlays = isFielded(state, bId);
  if (aPlays && bPlays) return { error: "BOTH_PLAYING" };
  if (!aPlays && !bPlays) return { error: "NEITHER_PLAYING" };

  const off = aPlays ? a : b;
  const on = aPlays ? b : a;

  if (state.lineup.gk === off.id || on.pos === "GK") {
    if (state.lineup.gk !== off.id || on.pos !== "GK") return { error: "KEEPER_SLOT" };
    const next = cloneState(state);
    next.lineup = { gk: on.id, out: [...state.lineup.out] };
    return next;
  }

  if (on.pos !== off.pos) return { error: "BAND_MISMATCH" };

  const i = state.lineup.out.indexOf(off.id);
  const out = [...state.lineup.out];
  out[i] = on.id;
  const next = cloneState(state);
  next.lineup = { gk: state.lineup.gk, out };
  return next;
}

export function advanceRound(state: CareerState, result: MatchResult): CareerState {
  const next = cloneState(state);
  const fx = yourFixture(next);
  if (!fx) return next;

  const youHome = fx.home === YOU_ID;
  applyResult(
    next.tables[next.division],
    fx.home,
    fx.away,
    youHome ? result.scoreYou : result.scoreOpp,
    youHome ? result.scoreOpp : result.scoreYou,
  );

  for (const d of DIVISIONS) {
    const rounds = fixturesForSeason(next.seed, next.season, next.clubsByDivision[d] ?? []);
    for (const f of rounds[next.round] ?? []) {
      if (d === next.division && (f.home === YOU_ID || f.away === YOU_ID)) continue;
      const { hg, ag } = paperSimFixture(next.seed, next.season, d, next.round, f);
      applyResult(next.tables[d], f.home, f.away, hg, ag);
    }
  }

  let derby: ReturnType<typeof derbyFelt> | null = null;

  if (fx.home === DERBY_ID || fx.away === DERBY_ID) {
    if (result.result === "win") next.derbyRecord.w += 1;
    else if (result.result === "draw") next.derbyRecord.d += 1;
    else next.derbyRecord.l += 1;
    derby = derbyFelt(result);
  }

  next.coins += matchPurse(result.result);
  const fielded = new Set<string>([...next.lineup.out, next.lineup.gk]);
  next.roster = applyMatchXp(next.roster, fielded, result.result === "win");
  if (hasCoach(next.coaches, "youthman")) {
    next.roster = next.roster.map((p) => {
      if (!fielded.has(p.id) || p.age >= YOUTH_AGE) return p;
      const xp = p.xp + YOUTH_XP_BONUS;
      return { ...p, xp, level: Math.min(p.ceiling, Math.max(p.level, levelForXp(xp))) };
    });
  }
  noteRisen(state.roster, next);
  next.roster = applyMatchFitness(
    next.roster,
    fielded,
    hasCoach(next.coaches, "doc") ? DOC_DRAIN_RELIEF : 0,
  );
  next.trainedIds = [];
  next.treatedIds = [];
  const room = next.cohesion;
  next.cohesion = clampCohesion(room + COHESION_PER_MATCH + (derby?.moved ?? 0));
  for (const name of result.scorers) {
    next.topScorers[name] = (next.topScorers[name] ?? 0) + 1;
  }

  const rival = clubById(youHome ? fx.away : fx.home);
  tellMatch(next, {
    fielded,
    scorers: result.scorers,
    margin: Math.abs(result.scoreYou - result.scoreOpp),
    won: result.result === "win",
    oppName: rival?.name ?? "the visitors",
  });
  if (derby)
    tellDerby(next, {
      said: derby.said,
      high: Math.max(result.scoreYou, result.scoreOpp),
      low: Math.min(result.scoreYou, result.scoreOpp),
      from: room,
    });

  next.round += 1;
  if (next.round >= ROUNDS_PER_SEASON) closeSeason(next);
  return next;
}

export function derbyFelt(r: MatchResult): {
  said: "win" | "draw" | "loss" | "hiding";
  moved: number;
} {
  if (r.result === "win") return { said: "win", moved: COHESION_DERBY_WIN };
  if (r.result === "draw") return { said: "draw", moved: 0 };
  return r.scoreOpp - r.scoreYou >= DERBY_HIDING
    ? { said: "hiding", moved: -COHESION_DERBY_HIDING }
    : { said: "loss", moved: -COHESION_DERBY_LOSS };
}

function seasonsStuck(state: CareerState): number {
  const latestFirst = [...runSeasons(state)].reverse();
  const n = latestFirst.findIndex((s) => s.promoted || s.champion);
  return n < 0 ? latestFirst.length : n;
}

function tellTown(next: CareerState): void {
  const years = seasonsStuck(next);
  if (years < TOWN_MEETING_AFTER || next.storyFlags.includes("town.meeting")) return;
  next.coins += TOWN_WHIP_ROUND;
  tell(next, "town.meeting", { years: numberWord(years), coins: TOWN_WHIP_ROUND });
}

const OLD_BOY = { id: "p-walt", name: "Walt Sallowby", age: 32, level: 4 } as const;

function oldBoyComesHome(next: CareerState): void {
  if (seasonsStuck(next) < OLD_BOY_AFTER || next.storyFlags.includes("town.oldboy")) return;
  if (next.roster.length >= SQUAD_MAX || takenNames(next).has(OLD_BOY.name)) return;
  const { id, name, age, level } = OLD_BOY;
  const man = mintPlayer(next.seed, `${YOU_ID}/walt`, {
    subPos: "CM",
    minAge: age,
    maxAge: age,
    minLevel: level,
    maxLevel: level,
  });
  next.roster.push({ ...man, id, name, ceiling: level, potential: level });
  tell(next, "town.oldboy", { name, level, playerId: id });
}

function vossSummer(next: CareerState, summary: SeasonSummary): void {
  const lad = next.roster.find((p) => p.id === VOSS_ID);
  if (!lad || summary.topScorerName !== VOSS_NAME) return;
  if (summary.topScorerGoals < VOSS_BOOT_GOALS || next.storyFlags.includes("voss.boot")) return;
  const level = Math.min(lad.ceiling, lad.level + 1);
  next.roster = next.roster.map((p) =>
    p.id === VOSS_ID ? { ...p, level, xp: Math.max(p.xp, XP_THRESHOLDS[level] ?? 0) } : p,
  );
  tell(next, "voss.boot", { goals: summary.topScorerGoals, from: lad.level, to: level });
}

function closeSeason(next: CareerState): void {
  next.phase = "OFFSEASON";
  const place = positionOf(next, YOU_ID);
  const pos = place ?? 0;
  next.lastPayout = place === null ? 0 : seasonPurse(place, next.division);
  next.coins += next.lastPayout;

  const scorer = Object.entries(next.topScorers).sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  )[0];
  const summary: SeasonSummary = {
    season: next.season,
    division: next.division,
    position: pos,
    points: next.tables[next.division]?.[YOU_ID]?.pts ?? 0,
    champion: place === 1,
    promoted: place !== null && place <= PROMOTED_PER_SEASON && next.division > TOP_DIVISION,
    relegated:
      place !== null &&
      place > (next.clubsByDivision[next.division]?.length ?? 8) - RELEGATED_PER_SEASON &&
      next.division < BOTTOM_DIVISION,
    topScorerName: scorer ? scorer[0] : null,
    topScorerGoals: scorer ? scorer[1] : 0,
    lost: next.tables[next.division]?.[YOU_ID]?.l ?? 0,
  };
  if (isTopTitle(summary)) {
    const grown = homegrownInXI(next);
    if (grown !== null) summary.grown = grown;
  }
  next.history.push(summary);
  vossSummer(next, summary);
  tellSeason(next, summary);
  tellTown(next);

  const summer = runOffseason(
    next.roster,
    next.seed,
    next.season,
    takenNames(next),
    next.pendingPack ? 1 : 0,
    academyStep(next),
  );
  next.roster = summer.roster;
  for (const r of summer.news.retired)
    if (r.man && next.bought?.includes(r.man.id)) r.bought = true;
  const still = new Set(next.roster.map((p) => p.id));
  if (next.bought) next.bought = next.bought.filter((id) => still.has(id));
  if (next.fees)
    next.fees = Object.fromEntries(Object.entries(next.fees).filter(([id]) => still.has(id)));
  next.offseasonNews = summer.news;
  next.retiredNames = [...next.retiredNames, ...summer.retiredNames];
  next.lineup = repairLineup(next.roster, next.lineup, next.formation);
}

export function startNewSeason(state: CareerState): CareerState {
  if (state.phase !== "OFFSEASON" || state.round < ROUNDS_PER_SEASON) return cloneState(state);
  const next = cloneState(state);
  const place = positionOf(next, YOU_ID);
  const oldDiv = next.division;
  const oldList = next.clubsByDivision[oldDiv] ?? [];
  const size = oldList.length;

  let newDiv = oldDiv;
  if (place !== null) {
    if (place <= PROMOTED_PER_SEASON && oldDiv > TOP_DIVISION) newDiv = oldDiv - 1;
    else if (place > size - RELEGATED_PER_SEASON && oldDiv < BOTTOM_DIVISION) newDiv = oldDiv + 1;
  }

  if (newDiv !== oldDiv) {
    const dest = next.clubsByDivision[newDiv] ?? [];

    const movingIn = [YOU_ID, DERBY_ID].filter((id) => oldList.includes(id));
    const destOrder = tableOrder(next.tables[newDiv] ?? {}, dest);

    const candidates = newDiv < oldDiv ? destOrder.slice().reverse() : destOrder.slice();
    const moversOut = candidates
      .filter((id) => id !== YOU_ID && id !== DERBY_ID)
      .slice(0, movingIn.length);
    next.clubsByDivision[oldDiv] = oldList.filter((id) => !movingIn.includes(id)).concat(moversOut);
    next.clubsByDivision[newDiv] = dest.filter((id) => !moversOut.includes(id)).concat(movingIn);
    next.division = newDiv;
  }

  next.season += 1;
  next.round = 0;
  next.phase = "SEASON";
  next.trainedIds = [];
  next.treatedIds = [];
  next.offseasonNews = null;
  if (next.risen) delete next.risen;
  next.topScorers = {};
  next.lastPayout = 0;
  for (const d of DIVISIONS) next.tables[d] = emptyTable(next.clubsByDivision[d] ?? []);

  next.lineup = repairLineup(next.roster, next.lineup, next.formation);
  tellNewSeason(next);
  oldBoyComesHome(next);
  return next;
}

export function seasonCalendar(state: CareerState) {
  return divisionFixtures(state, state.division);
}
