import type { Card, Player, V3MatchConfig } from "@flowfootball/core";
import {
  DIVISION_NAME,
  YOU_ID,
  benchOf,
  clubById,
  deckBandMix,
  shapeLabel,
} from "@flowfootball/core";
import type { CareerState, SeasonSummary } from "@flowfootball/career";
import {
  PROMOTED_PER_SEASON,
  RELEGATED_PER_SEASON,
  ROUNDS_PER_SEASON,
  careerMatchConfig,
  careerXI,
  derbyPreview,
  divisionStandings,
  fixturesForSeason,
  groundStep,
  homegrownInXI,
  isSallowDerby,
  lastDayLine,
  managerVoice,
  matchSeed,
  numberWord,
  opponentId,
  paperSimFixture,
  playingAtHome,
  positionOf,
  surname,
} from "@flowfootball/career";
import type { Friendly } from "./friendly";

function theirKeeperFrom(cfg: V3MatchConfig): { name: string; level: number } {
  return { name: cfg.matchday.theirGK.name, level: cfg.matchday.theirGK.level };
}

export function careerFixture(state: CareerState): Friendly | null {
  const built = careerMatchConfig(state);
  if (!built) return null;
  const you = clubById(YOU_ID);
  const oppId = opponentId(state);
  const them = oppId ? clubById(oppId) : null;
  if (!you || !them) return null;
  const { gk, all } = careerXI(state);
  if (!gk) return null;

  const cfg = built;
  const deck: Card[] = cfg.deck;
  return {
    seed: matchSeed(state),
    you,
    them,
    formation: state.formation,
    roster: state.roster,
    lineup: state.lineup,
    fielded: all,
    bench: benchOf(state.roster, state.lineup),
    yourKeeper: gk,
    theirKeeper: theirKeeperFrom(cfg),
    deck,
    bandMix: deckBandMix(deck),
    shape: shapeLabel(state.roster, state.lineup),

    formationTags: cfg.matchday.yourFormationTags ?? [],
    cfg,
    home: playingAtHome(state),
    division: state.division,
  };
}

export interface CareerFixtureRef {
  readonly season: number;
  readonly round: number;
}

export function fixtureRef(state: CareerState): CareerFixtureRef {
  return { season: state.season, round: state.round };
}

export function awaitingResult(state: CareerState | null, at: CareerFixtureRef): boolean {
  if (!state) return false;
  return state.season === at.season && state.round === at.round;
}

export function roundLine(state: CareerState): string {
  const played = Math.min(state.round, ROUNDS_PER_SEASON);
  if (played >= ROUNDS_PER_SEASON)
    return `Season ${state.season} · all ${ROUNDS_PER_SEASON} played`;
  return `Season ${state.season} · round ${played + 1} of ${ROUNDS_PER_SEASON}`;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const last = n % 10;
  return `${n}${last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th"}`;
}

export interface Riser {
  readonly name: string;
  readonly level: number;
  readonly faceId: string | null;
  readonly pos: string;
}

export interface RoundReport {
  readonly points: number;
  readonly pointsNow: number;
  readonly place: number | null;

  readonly placeBefore: number | null;
  readonly coins: number;
  readonly coinsNow: number;

  readonly prize: number;
  readonly elsewhere: readonly {
    readonly home: string;
    readonly away: string;
    readonly score: string;
  }[];

  readonly finish: SeasonSummary | null;

  readonly missed: { readonly by: number; readonly place: number } | null;

  readonly room: { readonly from: number; readonly to: number } | null;

  readonly risen: readonly Riser[];

  readonly next: { readonly club: string; readonly home: boolean } | null;
}

export function roundReport(before: CareerState, after: CareerState): RoundReport {
  const points = (s: CareerState) => s.tables[before.division]?.[YOU_ID]?.pts ?? 0;
  const over = after.round >= ROUNDS_PER_SEASON;
  const prize = over ? after.lastPayout : 0;
  const finish = over ? (after.history[after.history.length - 1] ?? null) : null;
  const rounds = fixturesForSeason(
    before.seed,
    before.season,
    before.clubsByDivision[before.division] ?? [],
  );
  const nextId = over ? null : opponentId(after);
  const next = nextId ? clubById(nextId) : null;
  return {
    points: points(after) - points(before),
    pointsNow: points(after),
    place: positionOf(after, YOU_ID),
    placeBefore: before.round === 0 ? null : positionOf(before, YOU_ID),
    coins: after.coins - before.coins - prize,
    coinsNow: after.coins,
    prize,
    elsewhere: (rounds[before.round] ?? [])
      .filter((f) => f.home !== YOU_ID && f.away !== YOU_ID)
      .map((f) => {
        const { hg, ag } = paperSimFixture(
          before.seed,
          before.season,
          before.division,
          before.round,
          f,
        );
        return {
          home: clubById(f.home)?.name ?? f.home,
          away: clubById(f.away)?.name ?? f.away,
          score: `${hg} – ${ag}`,
        };
      }),
    finish,
    missed: missedBy(after, finish),
    room:
      after.cohesion === before.cohesion || isSallowDerby(YOU_ID, opponentId(before) ?? "")
        ? null
        : { from: before.cohesion, to: after.cohesion },
    risen: risenIn(before, after),
    next: next ? { club: next.name, home: playingAtHome(after) } : null,
  };
}

function risenIn(before: CareerState, after: CareerState): RoundReport["risen"] {
  const was = new Map((before.risen ?? []).map((m) => [m.id, m.to]));
  return (after.risen ?? [])
    .filter((m) => m.to > (was.get(m.id) ?? m.from))
    .map((m) => {
      const man = after.roster.find((x) => x.id === m.id);
      return { name: m.name, level: m.to, faceId: man?.faceId ?? null, pos: man?.pos ?? "" };
    })
    .sort((a, b) => b.level - a.level);
}

export function risenLine(r: RoundReport): string | null {
  const [a, b] = r.risen;
  if (!a) return null;
  if (!b) return `${surname(a.name)} is level ${a.level} now.`;
  if (r.risen.length > RISEN_NAMED)
    return `${numberWord(r.risen.length)} of your men went up a level.`;
  const both = `${surname(a.name)} and ${surname(b.name)}`;
  return a.level === b.level ? `${both} are level ${a.level} now.` : `${both} went up a level.`;
}

export const RISEN_NAMED = 2;

function missedBy(after: CareerState, s: SeasonSummary | null): RoundReport["missed"] {
  if (!s || s.promoted || s.champion) return null;
  const table = divisionStandings(after, s.division);
  const place = s.relegated
    ? table.length - RELEGATED_PER_SEASON
    : s.division === 1
      ? 1
      : PROMOTED_PER_SEASON;
  const mine = table.find((r) => r.clubId === YOU_ID);
  const theirs = table[place - 1];
  return mine && theirs ? { by: theirs.row.pts - mine.row.pts, place } : null;
}

function finishWord(s: SeasonSummary, missed: RoundReport["missed"]): string {
  if (s.champion)
    return `, champions of the ${DIVISION_NAME[s.division]}${s.promoted ? ", and you go up" : ""}`;
  if (s.promoted) return ", and you go up";
  const down = s.relegated ? ", and you go down" : "";
  if (!missed) return down;
  if (missed.by <= 0)
    return `${down}, level with ${ordinal(missed.place)} on points and behind on goals`;
  const points = missed.by === 1 ? "a point" : `${numberWord(missed.by).toLowerCase()} points`;
  const prize = s.relegated ? "staying up" : s.division === 1 ? "the title" : "going up";
  return `${down}, ${points} short of ${prize}`;
}

export function worthLine(r: RoundReport): string {
  const won = r.points === 3 ? "Three points." : r.points === 1 ? "One point." : "No points.";
  if (r.place === null) return won;
  const now = ordinal(r.place);
  if (r.finish) return `${won} You finish ${now}${finishWord(r.finish, r.missed)}.`;
  if (r.placeBefore === null) return `${won} You are ${now}.`;
  if (r.placeBefore === r.place) return `${won} Still ${now}.`;
  return r.place < r.placeBefore
    ? `${won} Up from ${ordinal(r.placeBefore)} to ${now}.`
    : `${won} Down from ${ordinal(r.placeBefore)} to ${now}.`;
}

export function nextLine(r: RoundReport): string {
  if (!r.next) return "That was the last match of the season.";
  return r.next.home ? `Next: ${r.next.club} at home.` : `Next: away to ${r.next.club}.`;
}

export interface FixtureEve {
  readonly division: number;

  readonly place: string;

  readonly at: { readonly club: string; readonly steps: number; readonly says: string };

  readonly lastDay: string | null;

  readonly derby: string | null;

  readonly voice: {
    readonly manager: string;
    readonly quote: string;

    readonly club: string;
  } | null;
}

export function fixtureEve(state: CareerState): FixtureEve {
  const them = opponentId(state);
  const voice = them ? managerVoice(them, state.division, matchSeed(state)) : null;
  return {
    division: state.division,
    place: `The ${DIVISION_NAME[state.division]} · Division ${state.division}`,
    at: fixtureGround(state),
    lastDay: lastDayLine(state),
    derby:
      them && isSallowDerby(YOU_ID, them)
        ? derbyPreview(state.division, homegrownInXI(state))
        : null,
    voice: them && voice ? { ...voice, club: them } : null,
  };
}

export function fixtureGround(state: CareerState): FixtureEve["at"] {
  const them = opponentId(state);
  if (them === null || playingAtHome(state))
    return { club: YOU_ID, steps: groundStep(state), says: "At Holm Park" };
  return { club: them, steps: 0, says: `Away at ${clubById(them)?.name ?? them}` };
}

export function venueWord(state: CareerState): string {
  return playingAtHome(state) ? "At home" : "Away";
}

export function fixtureXI(state: CareerState): readonly Player[] {
  return careerXI(state).all;
}
