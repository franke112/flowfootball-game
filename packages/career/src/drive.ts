import type { FormationName, Player, Rng } from "@flowfootball/core";
import {
  AGE_MAX,
  CLUBS,
  DERBY_ID,
  FITNESS_MAX,
  FORMATION_NAMES,
  LEVEL_CAP,
  MIN_KEEPERS,
  OUTFIELD_COUNT,
  SQUAD_MAX,
  SQUAD_MIN,
  YOU_ID,
  canFieldXI,
  fullTimeSummary,
  isLegalLineup,
  keepers,
  outfielders,
  referencePolicy,
  runMatch,
  stream,
} from "@flowfootball/core";
import type { CareerResult, CareerState } from "./state";
import {
  careerXI,
  divisionFixtures,
  isCareerError,
  newCareer,
  yourFixture,
  yourPosition,
} from "./state";
import type { MatchResult } from "./season";
import {
  advanceRound,
  careerMatchConfig,
  dressingRoomIsAMachine,
  resultFromSummary,
  rotateTiredLegs,
  setFormation,
  startNewSeason,
  suggestXI,
} from "./season";
import { reviveCareer, serializeCareer } from "./save";
import { buyPack, canPartWith, keepFromPack, marketOpen, sellPlayer } from "./market";
import { sessionsLeftThisRound, trainPlayer, trainable, treatPlayer } from "./training";
import { ACADEMY_STEPS, academyStep, buildAcademy } from "./academy";
import { GROUND_STEPS, buildGround, groundStep } from "./ground";
import { hireCoach } from "./staff";
import { oneMoreYear, yearPrice } from "./farewell";
import { bookRuns } from "./story";
import { COACHES } from "./coaches";
import {
  CLUBS_PER_DIVISION,
  COHESION_MAX,
  DIVISIONS,
  ROUNDS_PER_SEASON,
  TRAIN_COST,
  TREAT_COST,
} from "./constants";

export const DRIVE_AXIS = "career.drive";

export type DrivePolicyName = "DEVELOPER" | "MIXED" | "BUYER" | "PASSIVE" | "RANDOM";

export type DrivePolicy = {
  readonly name: DrivePolicyName;

  readonly trainPerRound: number;

  readonly treats: boolean;

  readonly hires: boolean;

  readonly builds: boolean;

  readonly raises: boolean;

  readonly buysPacks: boolean;

  readonly sells: boolean;

  readonly keeps: boolean;

  readonly rotates: boolean;

  readonly chaos: boolean;

  readonly reserve: number;
};

const policy = (p: DrivePolicy): DrivePolicy => Object.freeze(p);

export const DRIVE_POLICIES: Readonly<Record<DrivePolicyName, DrivePolicy>> = Object.freeze({
  DEVELOPER: policy({
    name: "DEVELOPER",
    trainPerRound: 3,
    treats: true,
    hires: true,
    builds: true,
    raises: true,
    buysPacks: false,
    sells: false,
    keeps: true,
    rotates: true,
    chaos: false,
    reserve: 0,
  }),
  MIXED: policy({
    name: "MIXED",
    trainPerRound: 1,
    treats: true,
    hires: true,
    builds: false,
    raises: true,
    buysPacks: true,
    sells: false,
    keeps: true,
    rotates: true,
    chaos: false,
    reserve: 300,
  }),
  BUYER: policy({
    name: "BUYER",
    trainPerRound: 0,
    treats: false,
    hires: true,
    builds: false,
    raises: true,
    buysPacks: true,
    sells: true,
    keeps: true,
    rotates: false,
    chaos: false,
    reserve: 0,
  }),
  PASSIVE: policy({
    name: "PASSIVE",
    trainPerRound: 0,
    treats: false,
    hires: false,
    builds: false,
    raises: false,
    buysPacks: false,
    sells: false,
    keeps: false,
    rotates: false,
    chaos: false,
    reserve: 0,
  }),
  RANDOM: policy({
    name: "RANDOM",
    trainPerRound: 3,
    treats: true,
    hires: true,
    builds: false,
    raises: true,
    buysPacks: true,
    sells: true,
    keeps: true,
    rotates: true,
    chaos: true,
    reserve: 0,
  }),
});

export const DRIVE_POLICY_NAMES: readonly DrivePolicyName[] = Object.freeze([
  "DEVELOPER",
  "MIXED",
  "BUYER",
  "PASSIVE",
  "RANDOM",
] as const);

export function drivePolicy(p: DrivePolicy | DrivePolicyName): DrivePolicy {
  return typeof p === "string" ? DRIVE_POLICIES[p] : p;
}

function settle<E extends string>(state: CareerState, r: CareerResult<E>): CareerState {
  return isCareerError(r) ? state : r;
}

export function playFixture(state: CareerState): MatchResult {
  const cfg = careerMatchConfig(state);
  if (!cfg) throw new Error("driver: there is no fixture to play");
  return resultFromSummary(fullTimeSummary(runMatch(cfg, referencePolicy).state));
}

function pickSheet(state: CareerState, p: DrivePolicy): CareerState {
  const rotate = p.chaos
    ? stream(state.seed, DRIVE_AXIS, "rotate", state.season, state.round).next() < 0.5
    : p.rotates && state.round > 0;
  return rotate ? rotateTiredLegs(state) : suggestXI(state);
}

function runTrainingGround(state: CareerState, p: DrivePolicy): CareerState {
  let s = state;
  const rng = p.chaos ? stream(s.seed, DRIVE_AXIS, "train", s.season, s.round) : null;
  const want = rng ? rng.int(0, p.trainPerRound) : p.trainPerRound;

  if (p.treats) {
    const weary = s.roster
      .filter((m) => m.fitness < FITNESS_MAX)
      .sort((a, b) => a.fitness - b.fitness || (a.id < b.id ? -1 : 1));
    for (const man of weary) {
      if (s.coins - TREAT_COST < p.reserve) break;
      s = settle(s, treatPlayer(s, man.id));
    }
  }

  let bought = 0;
  const pupils = s.roster
    .filter(trainable)
    .sort(
      (a, b) =>
        b.ceiling - b.level - (a.ceiling - a.level) || a.age - b.age || (a.id < b.id ? -1 : 1),
    );
  for (const pupil of pupils) {
    if (bought >= want || sessionsLeftThisRound(s) <= 0) break;
    if (s.coins - TRAIN_COST < p.reserve) break;
    const next = settle(s, trainPlayer(s, pupil.id));
    if (next !== s) bought += 1;
    s = next;
  }
  return s;
}

type WindowLog = { state: CareerState; signed: number; sold: number };

function askThemToStay(state: CareerState, p: DrivePolicy, rng: Rng | null): CareerState {
  let s = state;
  const men = (s.offseasonNews?.retired ?? [])
    .flatMap((r) => (r.man ? [r.man] : []))
    .sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  for (const man of men) {
    const playing = careerXI(s).all.filter((m) => m.pos === man.pos);
    const wanted = rng ? rng.next() < 0.5 : playing.some((m) => m.level < man.level);
    if (wanted && s.coins - yearPrice(man) >= p.reserve) s = settle(s, oneMoreYear(s, man.id));
  }
  return s;
}

function runWindow(state: CareerState, p: DrivePolicy, label: string): WindowLog {
  if (!marketOpen(state)) return { state, signed: 0, sold: 0 };
  let signed = 0;
  let sold = 0;
  let s = state;
  const rng = p.chaos ? stream(s.seed, DRIVE_AXIS, "window", s.season, label) : null;

  if (p.hires) {
    const affordable = COACHES.filter(
      (c) => !s.coaches.includes(c.id) && s.coins - c.price >= p.reserve,
    );
    const wanted = rng
      ? affordable.length > 0 && rng.next() < 0.5
        ? [rng.pick(affordable)]
        : []
      : affordable.slice(0, 1);
    for (const c of wanted) s = settle(s, hireCoach(s, c.id));
  }

  if (p.builds) {
    const step = ACADEMY_STEPS[academyStep(s)];
    if (step && s.coins - step.price >= p.reserve) s = settle(s, buildAcademy(s));
  }

  if (p.sells) {
    const spare = s.roster
      .filter((m) => !s.lineup.out.includes(m.id) && m.id !== s.lineup.gk)
      .filter((m) => canPartWith(s.roster, m.id))
      .sort((a, b) => a.level - b.level || a.potential - b.potential || (a.id < b.id ? -1 : 1))[0];
    if (spare) {
      const after = settle(s, sellPlayer(s, spare.id));
      if (after !== s) sold += 1;
      s = after;
    }
  }

  if (p.keeps) s = askThemToStay(s, p, rng);

  if (p.buysPacks) {
    const tier = rng ? rng.pick(["SCOUTING", "NETWORK", "BLUECHIP"] as const) : "NETWORK";
    const opened = settle(s, buyPack(s, tier));
    if (opened !== s && opened.pendingPack) {
      const candidates = opened.pendingPack.candidates;
      const pick = rng
        ? rng.pick(candidates)
        : candidates
            .slice()
            .sort(
              (a, b) => b.potential - a.potential || b.level - a.level || (a.id < b.id ? -1 : 1),
            )[0];
      const kept = pick ? settle(opened, keepFromPack(opened, pick.id)) : opened;
      if (kept.roster.length > opened.roster.length) signed += 1;
      s = kept;
    }
  }

  if (p.raises) {
    const step = GROUND_STEPS[groundStep(s)];
    const wants = !rng || rng.next() < 0.5;
    if (step && wants && s.coins - step.price >= p.reserve) s = settle(s, buildGround(s));
  }
  return { state: s, signed, sold };
}

type RoundLog = { state: CareerState; signed: number; sold: number };

function driveRoundLogged(state: CareerState, p: DrivePolicy, label: string): RoundLog {
  const window = runWindow(state, p, label);
  let s = pickSheet(window.state, p);
  s = runTrainingGround(s, p);
  return {
    state: advanceRound(s, playFixture(s)),
    signed: window.signed,
    sold: window.sold,
  };
}

export function driveRound(state: CareerState, p: DrivePolicy): CareerState {
  return driveRoundLogged(state, p, `r${state.round}`).state;
}

export function driveSummer(state: CareerState, p: DrivePolicy): CareerState {
  return driveSummerLogged(state, p).state;
}

function driveSummerLogged(state: CareerState, p: DrivePolicy): RoundLog {
  const window = runWindow(state, p, "summer");
  let s = window.state;
  if (p.chaos) {
    const shape = stream(s.seed, DRIVE_AXIS, "shape", s.season).pick(
      FORMATION_NAMES as readonly FormationName[],
    );
    s = setFormation(s, shape);
  }
  return { state: startNewSeason(s), signed: window.signed, sold: window.sold };
}

export type CareerViolation = { readonly law: string; readonly detail: string };

const WORLD_CLUB_IDS: readonly string[] = CLUBS.map((c) => c.id);

function tableLaws(state: CareerState, out: CareerViolation[]): void {
  for (const d of DIVISIONS) {
    const ids = state.clubsByDivision[d] ?? [];
    const table = state.tables[d] ?? {};
    const keys = Object.keys(table).sort();
    const want = ids.slice().sort();
    if (keys.length !== want.length || keys.some((k, i) => k !== want[i])) {
      out.push({
        law: "table.keys",
        detail: `division ${d}: the table holds ${keys.length} rows for ${want.length} clubs`,
      });
      continue;
    }
    let p = 0;
    let w = 0;
    let dr = 0;
    let l = 0;
    let gf = 0;
    let ga = 0;
    let pts = 0;
    for (const id of ids) {
      const row = table[id];
      if (!row) continue;
      if (row.p !== row.w + row.d + row.l) {
        out.push({
          law: "table.row",
          detail: `division ${d} ${id}: played ${row.p} but won ${row.w} drew ${row.d} lost ${row.l}`,
        });
      }
      if (row.pts !== row.w * 3 + row.d) {
        out.push({
          law: "table.row",
          detail: `division ${d} ${id}: ${row.pts} points off ${row.w}W ${row.d}D`,
        });
      }
      if (row.p > ROUNDS_PER_SEASON || row.p < 0 || row.gf < 0 || row.ga < 0) {
        out.push({
          law: "table.row",
          detail: `division ${d} ${id}: an impossible row ${JSON.stringify(row)}`,
        });
      }
      p += row.p;
      w += row.w;
      dr += row.d;
      l += row.l;
      gf += row.gf;
      ga += row.ga;
      pts += row.pts;
    }
    if (gf !== ga) {
      out.push({ law: "table.division", detail: `division ${d}: ${gf} scored against ${ga}` });
    }
    if (w !== l)
      out.push({ law: "table.division", detail: `division ${d}: ${w} wins, ${l} losses` });
    if (p % 2 !== 0) out.push({ law: "table.division", detail: `division ${d}: ${p} appearances` });
    if (dr % 2 !== 0) out.push({ law: "table.division", detail: `division ${d}: ${dr} draws` });
    if (pts !== w * 3 + dr) {
      out.push({ law: "table.division", detail: `division ${d}: ${pts} points off ${w}W ${dr}D` });
    }
  }
}

function calendarLaws(state: CareerState, out: CareerViolation[]): void {
  for (const d of DIVISIONS) {
    const ids = state.clubsByDivision[d] ?? [];
    const rounds = divisionFixtures(state, d);
    if (rounds.length !== ROUNDS_PER_SEASON) {
      out.push({
        law: "calendar.length",
        detail: `division ${d}: ${rounds.length} rounds of calendar for a ${ROUNDS_PER_SEASON}-round season`,
      });
      continue;
    }
    const met = new Map<string, number>();
    const home = new Map<string, number>();
    const away = new Map<string, number>();
    const played = new Map<string, number>();
    for (let r = 0; r < rounds.length; r++) {
      const round = rounds[r] ?? [];
      const seen = new Set<string>();
      for (const fx of round) {
        if (fx.home === fx.away) {
          out.push({
            law: "calendar.round",
            detail: `division ${d} round ${r}: ${fx.home} plays itself`,
          });
        }
        for (const id of [fx.home, fx.away]) {
          if (seen.has(id)) {
            out.push({
              law: "calendar.round",
              detail: `division ${d} round ${r}: ${id} appears twice`,
            });
          }
          seen.add(id);
          if (r < state.round) played.set(id, (played.get(id) ?? 0) + 1);
        }
        home.set(fx.home, (home.get(fx.home) ?? 0) + 1);
        away.set(fx.away, (away.get(fx.away) ?? 0) + 1);
        const pair = fx.home < fx.away ? `${fx.home}|${fx.away}` : `${fx.away}|${fx.home}`;
        met.set(pair, (met.get(pair) ?? 0) + 1);
      }
      if (round.length * 2 !== ids.length) {
        out.push({
          law: "calendar.round",
          detail: `division ${d} round ${r}: ${round.length} fixtures for ${ids.length} clubs`,
        });
      }
    }
    for (const [pair, n] of met) {
      if (n !== 1) {
        out.push({ law: "calendar.pairs", detail: `division ${d}: ${pair} meet ${n} times` });
      }
    }
    for (const id of ids) {
      const h = home.get(id) ?? 0;
      const a = away.get(id) ?? 0;
      if (Math.abs(h - a) > 1) {
        out.push({
          law: "calendar.balance",
          detail: `division ${d} season ${state.season} ${id}: ${h} home, ${a} away`,
        });
      }
      const row = state.tables[d]?.[id];
      const want = played.get(id) ?? 0;
      if (row && row.p !== want) {
        out.push({
          law: "table.cursor",
          detail: `division ${d} ${id}: the table says ${row.p} played, the calendar says ${want} by round ${state.round}`,
        });
      }
    }
  }
}

function ladderLaws(state: CareerState, out: CareerViolation[]): void {
  const everywhere = new Map<string, number[]>();
  for (const d of DIVISIONS) {
    const ids = state.clubsByDivision[d] ?? [];
    if (ids.length !== CLUBS_PER_DIVISION) {
      out.push({ law: "ladder.size", detail: `division ${d} holds ${ids.length} clubs` });
    }
    if (new Set(ids).size !== ids.length) {
      out.push({ law: "ladder.size", detail: `division ${d} holds a club twice` });
    }
    for (const id of ids) everywhere.set(id, [...(everywhere.get(id) ?? []), d]);
  }
  for (const [id, ds] of everywhere) {
    if (ds.length > 1) {
      out.push({ law: "ladder.unique", detail: `${id} is in divisions ${ds.join(" and ")}` });
    }
  }
  for (const id of WORLD_CLUB_IDS) {
    if (!everywhere.has(id)) out.push({ law: "ladder.unique", detail: `${id} has vanished` });
  }
  if (!(state.clubsByDivision[state.division] ?? []).includes(YOU_ID)) {
    out.push({
      law: "ladder.you",
      detail: `you are not in your own division ${state.division}`,
    });
  }
  const pos = yourPosition(state);
  const size = (state.clubsByDivision[state.division] ?? []).length;
  if (pos < 1 || pos > size) {
    out.push({ law: "position", detail: `your position reads ${pos} in a division of ${size}` });
  }
}

function squadLaws(state: CareerState, out: CareerViolation[]): void {
  const r = state.roster;
  if (r.length < SQUAD_MIN || r.length > SQUAD_MAX) {
    out.push({ law: "squad.size", detail: `${r.length} men on the books` });
  }
  if (!canFieldXI(r)) out.push({ law: "squad.legal", detail: "the squad cannot field an eleven" });
  if (keepers(r).length < MIN_KEEPERS) {
    out.push({ law: "squad.legal", detail: `${keepers(r).length} keepers on the books` });
  }
  if (outfielders(r).length < OUTFIELD_COUNT) {
    out.push({ law: "squad.legal", detail: `${outfielders(r).length} outfielders on the books` });
  }
  if (!isLegalLineup(r, state.lineup, state.formation)) {
    out.push({ law: "squad.legal", detail: `the sheet is illegal against ${state.formation}` });
  }
  const ids = new Set(r.map((m) => m.id));
  if (ids.size !== r.length) out.push({ law: "squad.ids", detail: "two men share an id" });
  const names = new Set(r.map((m) => m.name));
  if (names.size !== r.length) out.push({ law: "squad.ids", detail: "two men share a name" });
  for (const id of [...state.lineup.out, state.lineup.gk]) {
    if (!ids.has(id)) out.push({ law: "squad.ids", detail: "the sheet names a man who has left" });
  }
  if (state.lineup.out.includes(state.lineup.gk)) {
    out.push({ law: "squad.ids", detail: "the keeper is also an outfielder" });
  }
  for (const m of r) manLaws(m, out);
  const gone = new Set(state.retiredNames);
  for (const m of r) {
    if (gone.has(m.name)) {
      out.push({
        law: "register",
        detail: `${m.name} is on the books and in the departed register`,
      });
    }
  }
  if (gone.size !== state.retiredNames.length) {
    out.push({ law: "register", detail: "the departed register holds a name twice" });
  }
}

function manLaws(m: Player, out: CareerViolation[]): void {
  if (m.level < 1 || m.level > LEVEL_CAP) {
    out.push({ law: "squad.man", detail: `${m.name} is level ${m.level}` });
  }
  if (m.level > m.ceiling) {
    out.push({
      law: "squad.man",
      detail: `${m.name} is level ${m.level} above a ceiling of ${m.ceiling}`,
    });
  }
  if (m.ceiling > LEVEL_CAP) {
    out.push({ law: "squad.man", detail: `${m.name} has a ceiling of ${m.ceiling}` });
  }
  if (m.fitness < 0 || m.fitness > FITNESS_MAX) {
    out.push({ law: "squad.man", detail: `${m.name} is at ${m.fitness} fitness` });
  }
  if (m.age > AGE_MAX) out.push({ law: "squad.man", detail: `${m.name} is ${m.age}` });
  if (m.xp < 0 || !Number.isFinite(m.xp)) {
    out.push({ law: "squad.man", detail: `${m.name} carries ${m.xp} xp` });
  }
}

function ledgerLaws(state: CareerState, out: CareerViolation[]): void {
  if (state.season < 1) out.push({ law: "clock", detail: `season ${state.season}` });
  if (state.round < 0 || state.round > ROUNDS_PER_SEASON) {
    out.push({ law: "clock", detail: `round ${state.round}` });
  }
  if (state.phase === "SEASON" && state.round === ROUNDS_PER_SEASON) {
    out.push({ law: "clock", detail: "the season is over and the phase still says SEASON" });
  }
  if (state.coins < 0 || !Number.isFinite(state.coins)) {
    out.push({ law: "coins", detail: `${state.coins} coins` });
  }
  if (state.cohesion < 0 || state.cohesion > COHESION_MAX) {
    out.push({ law: "cohesion", detail: `${state.cohesion} cohesion` });
  }
  const scored = Object.values(state.topScorers).reduce((a, b) => a + b, 0);
  const gf = state.tables[state.division]?.[YOU_ID]?.gf ?? 0;
  if (scored !== gf) {
    out.push({
      law: "scorers",
      detail: `the golden-boot ledger holds ${scored} goals, the table credits you with ${gf}`,
    });
  }

  const runs = bookRuns(state.history);
  const want = state.phase === "OFFSEASON" ? state.season : state.season - 1;
  const written = runs[state.plus ?? 0]?.length ?? 0;
  if (written !== want) {
    out.push({
      law: "history",
      detail: `${written} seasons in the book at season ${state.season} (${state.phase})`,
    });
  }
  const order = runs.flatMap((run) => run.map((_, i) => i + 1));
  state.history.forEach((line, i) => {
    if (line.season !== order[i]) {
      out.push({ law: "history", detail: `book line ${i} says season ${line.season}` });
    }
    if (line.position < 1 || line.position > CLUBS_PER_DIVISION) {
      out.push({ law: "history", detail: `season ${line.season} finished ${line.position}` });
    }
    if (line.promoted && line.relegated) {
      out.push({
        law: "history",
        detail: `season ${line.season} was promoted and relegated at once`,
      });
    }
  });
}

export function careerViolations(state: CareerState): CareerViolation[] {
  const out: CareerViolation[] = [];
  ladderLaws(state, out);
  tableLaws(state, out);
  calendarLaws(state, out);
  squadLaws(state, out);
  ledgerLaws(state, out);
  return out;
}

export function firstDifference(a: unknown, b: unknown, path = "state"): string | null {
  if (a === b) return null;
  if (typeof a !== typeof b) return `${path}: ${typeof a} became ${typeof b}`;
  if (a === null || b === null) return `${path}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`;
  if (typeof a !== "object") return `${path}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: array-ness changed`;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return `${path}: ${a.length} entries became ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const d = firstDifference(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
  for (const k of [...keys].sort()) {
    const d = firstDifference(ao[k], bo[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}

export function saveViolations(state: CareerState): CareerViolation[] {
  const revival = reviveCareer(JSON.parse(serializeCareer(state)) as unknown);
  if (revival.outcome !== "revived" || !revival.state) {
    return [
      {
        law: "save.outcome",
        detail: `a clean career read back as "${revival.outcome}"${
          revival.repairs.length ? ` — ${revival.repairs.slice(0, 3).join("; ")}` : ""
        }`,
      },
    ];
  }
  const diff = firstDifference(state, revival.state);
  return diff ? [{ law: "save.identity", detail: `the reviver moved ${diff}` }] : [];
}

export type DriveFinding = CareerViolation & {
  readonly seed: number;
  readonly policy: DrivePolicyName;
  readonly season: number;
  readonly round: number;
};

export type DriveTally = {
  readonly matches: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
  readonly goalsFor: number;
  readonly goalsAgainst: number;

  readonly unattributedGoals: number;

  readonly gelledMatches: number;
  readonly derbyMatches: number;
  readonly titles: number;
  readonly promotions: number;
  readonly relegations: number;
  readonly retirements: number;
  readonly academyIntake: number;
  readonly declines: number;
  readonly signings: number;
  readonly sales: number;
  readonly endCoins: number;
  readonly endCohesion: number;
  readonly endSquadSize: number;
  readonly endDivision: number;
  readonly bestDivision: number;
  readonly divisionBySeason: readonly number[];
};

export type DriveResult = {
  readonly seed: number;
  readonly policy: DrivePolicyName;
  readonly seasons: number;
  readonly state: CareerState;
  readonly findings: readonly DriveFinding[];
  readonly tally: DriveTally;
  readonly ms: number;
};

export type DriveOptions = {
  readonly seed: number;
  readonly policy: DrivePolicy | DrivePolicyName;
  readonly seasons: number;

  readonly checkRounds?: boolean;

  readonly saveProbeRound?: number;

  readonly stopOnFirst?: boolean;
};

export function driveCareer(opts: DriveOptions): DriveResult {
  const p = drivePolicy(opts.policy);
  const checkRounds = opts.checkRounds ?? true;
  const probeRound = opts.saveProbeRound ?? 3;
  const t0 = Date.now();
  const findings: DriveFinding[] = [];
  let s = newCareer(opts.seed);

  const record = (vs: readonly CareerViolation[]): boolean => {
    for (const v of vs) {
      findings.push({ ...v, seed: opts.seed, policy: p.name, season: s.season, round: s.round });
    }
    return vs.length > 0;
  };

  let matches = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let unattributedGoals = 0;
  let gelledMatches = 0;
  let derbyMatches = 0;
  let retirements = 0;
  let academyIntake = 0;
  let declines = 0;
  let signings = 0;
  let sales = 0;
  const divisionBySeason: number[] = [];
  let bestDivision = s.division;

  record(careerViolations(s));

  for (let season = 1; season <= opts.seasons; season++) {
    divisionBySeason.push(s.division);
    if (s.division < bestDivision) bestDivision = s.division;

    while (s.phase === "SEASON" && s.round < ROUNDS_PER_SEASON) {
      const fx = yourFixture(s);
      const before = s;
      const label = `r${s.round}`;

      if (probeRound >= 0 && s.round === probeRound) {
        if (record(saveViolations(s)) && opts.stopOnFirst) break;
        const revived = reviveCareer(JSON.parse(serializeCareer(s)) as unknown).state;
        if (revived) {
          const echo = driveRoundLogged(revived, p, label).state;
          const live = driveRoundLogged(s, p, label);
          const diff = firstDifference(live.state, echo);
          if (diff)
            record([{ law: "save.plays-on", detail: `a revived career diverged at ${diff}` }]);
          s = live.state;
          signings += live.signed;
          sales += live.sold;
        } else {
          const step = driveRoundLogged(s, p, label);
          s = step.state;
          signings += step.signed;
          sales += step.sold;
        }
      } else {
        const step = driveRoundLogged(s, p, label);
        s = step.state;
        signings += step.signed;
        sales += step.sold;
      }

      matches += 1;
      if (fx && (fx.home === DERBY_ID || fx.away === DERBY_ID)) derbyMatches += 1;
      if (dressingRoomIsAMachine(before)) gelledMatches += 1;

      if (checkRounds && record(careerViolations(s)) && opts.stopOnFirst) break;
    }

    const line = s.history[s.history.length - 1];
    if (line) {
      const row = s.tables[line.division]?.[YOU_ID];
      if (row) {
        wins += row.w;
        draws += row.d;
        losses += row.l;
        goalsFor += row.gf;
        goalsAgainst += row.ga;
        const named = Object.values(s.topScorers).reduce((a, b) => a + b, 0);
        unattributedGoals += Math.max(0, row.gf - named);
      }
    }
    const news = s.offseasonNews;
    if (news) {
      retirements += news.retired.filter((r) => !r.stays).length;
      academyIntake += news.academy.length;
      declines += news.declined.length;
    }
    if (record(careerViolations(s)) && opts.stopOnFirst) break;
    if (season < opts.seasons) {
      const summer = driveSummerLogged(s, p);
      s = summer.state;
      signings += summer.signed;
      sales += summer.sold;
      if (record(careerViolations(s)) && opts.stopOnFirst) break;
    }
  }
  if (s.division < bestDivision) bestDivision = s.division;

  const titles = s.history.filter((h) => h.champion).length;
  const promotions = s.history.filter((h) => h.promoted).length;
  const relegations = s.history.filter((h) => h.relegated).length;

  return {
    seed: opts.seed,
    policy: p.name,
    seasons: opts.seasons,
    state: s,
    findings,
    ms: Date.now() - t0,
    tally: {
      matches,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      unattributedGoals,
      gelledMatches,
      derbyMatches,
      titles,
      promotions,
      relegations,
      retirements,
      academyIntake,
      declines,
      signings,
      sales,
      endCoins: s.coins,
      endCohesion: s.cohesion,
      endSquadSize: s.roster.length,
      endDivision: s.division,
      bestDivision,
      divisionBySeason,
    },
  };
}
