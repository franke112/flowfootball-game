import type { GkType, PackTier, Player, Position, SubPosition } from "@flowfootball/core";
import {
  CLUBS,
  DEFAULT_FORMATION,
  FITNESS_MAX,
  FORMATION_NAMES,
  GK_TYPES,
  LEVEL_CAP,
  SQUAD_MAX,
  STYLES_BY_BAND,
  SUBPOS_BY_BAND,
  YOU_ID,
  isStyleForBand,
  repairLineup,
  stream,
  validateLineup,
} from "@flowfootball/core";
import { ACADEMY_STEPS } from "./academy";
import { GROUND_STEPS } from "./ground";
import { COACH_BY_ID, COACH_SLOTS } from "./coaches";
import {
  BOTTOM_DIVISION,
  CLUBS_PER_DIVISION,
  COHESION_MAX,
  DIVISIONS,
  ROUNDS_PER_SEASON,
  STARTING_COHESION,
} from "./constants";
import { DEFAULT_DIFFICULTY, type Difficulty, isDifficulty } from "./difficulty";
import type { TableRow } from "./league";
import { emptyTable } from "./league";
import type { CareerPhase, CareerState, OffseasonNews, Risen, SeasonSummary } from "./state";
import { startingDivisions } from "./state";
import { MAX_BEATS, type StoryBeat, type StoryVars } from "./story/beats";

export const CAREER_SAVE_VERSION = 1;

export const CAREER_REVIVE_AXIS = "career.revive";

export type CareerRevivalOutcome = "none" | "revived" | "repaired" | "unreadable";

export interface CareerRevival {
  readonly outcome: CareerRevivalOutcome;

  readonly state: CareerState | null;

  readonly repairs: readonly string[];
}

export const MAX_REPAIRS_REPORTED = 24;

const NONE: CareerRevival = Object.freeze({ outcome: "none", state: null, repairs: [] });
const UNREADABLE: CareerRevival = Object.freeze({
  outcome: "unreadable",
  state: null,
  repairs: [],
});

export function serializeCareer(state: CareerState): string {
  return JSON.stringify(state);
}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function isInt(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x);
}
function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}
function isPos(x: unknown): x is Position {
  return x === "DEF" || x === "MID" || x === "ATT" || x === "GK";
}
function strings(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : [];
}
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function mended(
  raw: unknown,
  lo: number,
  hi: number,
  fallback: number,
  at: string,
  rep: Repairs,
): number {
  if (!isNum(raw)) {
    rep.add(`${at}: unreadable — set to ${fallback}`);
    return fallback;
  }
  const kept = clamp(Math.round(raw), lo, hi);
  if (kept !== raw) rep.add(`${at}: ${raw} is outside ${lo}…${hi} — set to ${kept}`);
  return kept;
}

class Repairs {
  private readonly headlines: string[] = [];
  private readonly list: string[] = [];
  private overflow = 0;

  add(what: string, headline = false): void {
    if (headline) this.headlines.push(what);
    else if (this.list.length < MAX_REPAIRS_REPORTED) this.list.push(what);
    else this.overflow += 1;
  }
  get any(): boolean {
    return this.headlines.length > 0 || this.list.length > 0;
  }
  done(): readonly string[] {
    const all = [...this.headlines, ...this.list];
    return this.overflow > 0 ? [...all, `…and ${this.overflow} more`] : all;
  }
}

function revivePlayer(raw: unknown, seed: number, rep: Repairs, where: string): Player | null {
  if (!isObj(raw)) return null;
  const r = raw;
  if (typeof r.id !== "string" || r.id.length === 0) return null;
  if (typeof r.name !== "string" || r.name.length === 0) return null;
  if (!isPos(r.pos)) return null;
  const pos: Position = r.pos;

  const at = `${where}.${r.id}`;
  const level = mended(r.level, 1, LEVEL_CAP, 1, `${at}.level`, rep);
  const ceiling = mended(r.ceiling, level, LEVEL_CAP, level, `${at}.ceiling`, rep);
  const potential = mended(r.potential, 1, LEVEL_CAP, ceiling, `${at}.potential`, rep);
  const age = mended(r.age, 15, 45, 25, `${at}.age`, rep);
  const xp = mended(r.xp, 0, Number.MAX_SAFE_INTEGER, 0, `${at}.xp`, rep);
  const fitness = mended(r.fitness, 0, FITNESS_MAX, FITNESS_MAX, `${at}.fitness`, rep);

  const man: Player = { id: r.id, name: r.name, pos, level, potential, ceiling, age, xp, fitness };

  if (typeof r.faceId === "string" && r.faceId.length > 0) man.faceId = r.faceId;

  if (typeof r.subPos === "string") {
    const legal =
      pos === "GK" ? r.subPos === "GK" : SUBPOS_BY_BAND[pos].includes(r.subPos as SubPosition);
    if (legal) man.subPos = r.subPos as SubPosition;
    else rep.add(`${where}.${r.id}.subPos: not a ${pos} role — dropped`);
  }

  if (pos === "GK") {
    if (GK_TYPES.includes(r.gkType as GkType)) {
      man.gkType = r.gkType as GkType;
    } else {
      const rng = stream(seed, CAREER_REVIVE_AXIS, "gkType", r.id);
      man.gkType = GK_TYPES[rng.int(0, GK_TYPES.length - 1)];
      rep.add(`${where}.${r.id}.gkType: absent — minted from his id`);
    }
    if (r.style !== undefined) rep.add(`${where}.${r.id}.style: a keeper has none — dropped`);
  } else if (isStyleForBand(pos, r.style)) {
    man.style = r.style;
  } else {
    const pool = STYLES_BY_BAND[pos];
    const rng = stream(seed, CAREER_REVIVE_AXIS, "style", r.id);
    man.style = pool[rng.int(0, pool.length - 1)];
    rep.add(`${where}.${r.id}.style: absent — minted from his id`);
  }
  return man;
}

const KNOWN_CLUBS: ReadonlySet<string> = new Set(CLUBS.map((c) => c.id));

function reviveLadder(
  raw: unknown,
  division: number,
  rep: Repairs,
): { byDivision: Record<number, string[]>; rebuilt: boolean } {
  if (isObj(raw)) {
    const seen = new Set<string>();
    const out: Record<number, string[]> = {};
    let ok = true;
    for (const d of DIVISIONS) {
      const ids = (raw as Record<number, unknown>)[d];
      if (!Array.isArray(ids) || ids.length !== CLUBS_PER_DIVISION) {
        ok = false;
        break;
      }
      const clean: string[] = [];
      for (const id of ids) {
        if (typeof id !== "string" || !KNOWN_CLUBS.has(id) || seen.has(id)) {
          ok = false;
          break;
        }
        seen.add(id);
        clean.push(id);
      }
      if (!ok) break;
      out[d] = clean;
    }
    if (ok && seen.size === KNOWN_CLUBS.size && (out[division] ?? []).includes(YOU_ID)) {
      return { byDivision: out, rebuilt: false };
    }
  }
  const byDivision = startingDivisions();
  placeYouIn(byDivision, division);
  rep.add(
    "clubsByDivision: not a partition of the world — the ladder was rebuilt, your rank kept",
    true,
  );
  return { byDivision, rebuilt: true };
}

function placeYouIn(byDivision: Record<number, string[]>, division: number): void {
  const target = byDivision[division];
  if (!target || target.includes(YOU_ID)) return;
  for (const d of DIVISIONS) {
    const list = byDivision[d];
    const at = list?.indexOf(YOU_ID) ?? -1;
    if (at < 0) continue;
    const swap = target[target.length - 1];
    target[target.length - 1] = YOU_ID;
    list[at] = swap;
    return;
  }
}

function reviveRow(raw: unknown): TableRow | null {
  if (!isObj(raw)) return null;
  const keys = ["p", "w", "d", "l", "gf", "ga", "pts"] as const;
  for (const k of keys) if (!isNum(raw[k])) return null;
  return {
    p: raw.p as number,
    w: raw.w as number,
    d: raw.d as number,
    l: raw.l as number,
    gf: raw.gf as number,
    ga: raw.ga as number,
    pts: raw.pts as number,
  };
}

function reviveTables(
  raw: unknown,
  byDivision: Record<number, string[]>,
  rep: Repairs,
): Record<number, Record<string, TableRow>> {
  const src = isObj(raw) ? (raw as Record<number, unknown>) : {};
  const out: Record<number, Record<string, TableRow>> = {};
  let holes = 0;
  for (const d of DIVISIONS) {
    const ids = byDivision[d] ?? [];
    const table = emptyTable(ids);
    const stored = src[d];
    if (isObj(stored)) {
      for (const id of ids) {
        const row = reviveRow((stored as Record<string, unknown>)[id]);
        if (row) table[id] = row;
        else holes += 1;
      }
    } else {
      holes += ids.length;
    }
    out[d] = table;
  }
  if (holes > 0) rep.add(`tables: ${holes} standings row(s) missing or malformed — zeroed`);
  return out;
}

function reviveNews(
  raw: unknown,
  seed: number,
  onBooks: ReadonlySet<string>,
  rep: Repairs,
): OffseasonNews | null {
  if (raw === null || raw === undefined) return null;
  const keys = ["retired", "declined", "academy", "bloomed", "stayedOn"] as const;
  if (isObj(raw) && keys.every((k) => Array.isArray(raw[k]))) {
    const news = raw as unknown as OffseasonNews;
    const retired = news.retired.filter(isObj).map(({ man, bought, ...line }) => {
      const read = man === undefined ? null : revivePlayer(man, seed, rep, "offseasonNews");
      if (!read || onBooks.has(read.id)) return line;
      return { ...line, man: read, ...(bought === true ? { bought } : {}) };
    });
    return { ...news, retired };
  }
  rep.add("offseasonNews: not a summer's news — dropped");
  return null;
}

function reviveBeats(raw: unknown, most = MAX_BEATS): StoryBeat[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: StoryBeat[] = [];
  for (const b of raw) {
    if (!isObj(b) || typeof b.id !== "string") continue;
    if (!isObj(b.vars)) {
      out.push({ id: b.id });
      continue;
    }
    const vars: StoryVars = {};
    for (const [k, v] of Object.entries(b.vars)) {
      if (typeof v === "string" || isNum(v)) vars[k] = v;
    }
    out.push({ id: b.id, vars });
  }
  return out.slice(-most);
}

function reviveHistory(raw: unknown, rep: Repairs): SeasonSummary[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    rep.add("history: not a journey — dropped");
    return [];
  }
  const out: SeasonSummary[] = [];
  let dropped = 0;
  for (const h of raw) {
    if (!isObj(h) || !isInt(h.season) || !isInt(h.division) || !isInt(h.position)) {
      dropped += 1;
      continue;
    }
    out.push({
      season: h.season,
      division: h.division,
      position: h.position,
      points: isInt(h.points) ? h.points : 0,
      champion: h.champion === true,
      promoted: h.promoted === true,
      relegated: h.relegated === true,
      topScorerName: typeof h.topScorerName === "string" ? h.topScorerName : null,
      topScorerGoals: isInt(h.topScorerGoals) ? h.topScorerGoals : 0,
      ...(isInt(h.lost) && h.lost >= 0 ? { lost: h.lost } : {}),
      ...(isInt(h.grown) && h.grown >= 0 && h.grown <= 11 ? { grown: h.grown } : {}),
    });
  }
  if (dropped > 0) rep.add(`history: ${dropped} season line(s) unreadable — dropped`);
  return out;
}

function reviveePendingPack(
  raw: unknown,
  seed: number,
  rosterIds: ReadonlySet<string>,
  rep: Repairs,
): CareerState["pendingPack"] {
  if (raw === null || raw === undefined) return null;
  if (!isObj(raw)) {
    rep.add("pendingPack: not a pack — dropped");
    return null;
  }
  const bad = (why: string): null => {
    rep.add(`pendingPack: ${why} — dropped`);
    return null;
  };
  const tier = raw.tier;
  if (tier !== "SCOUTING" && tier !== "NETWORK" && tier !== "BLUECHIP") return bad("unknown tier");
  if (!Array.isArray(raw.candidates) || raw.candidates.length === 0) return bad("no candidates");
  if (!isInt(raw.packIndex) || raw.packIndex < 0) return bad("no pack index");
  if (!isInt(raw.division)) return bad("no division");
  if (!(raw.brief === null || isPos(raw.brief))) return bad("a brief that is not a position");
  const candidates: Player[] = [];
  const ids = new Set<string>();
  for (const c of raw.candidates) {
    const man = revivePlayer(c, seed, rep, "pendingPack");

    if (!man || rosterIds.has(man.id) || ids.has(man.id)) return bad("a candidate is unreadable");
    ids.add(man.id);
    candidates.push(man);
  }
  const wonderkid = Array.isArray(raw.wonderkid)
    ? candidates.map((_, i) => (raw.wonderkid as unknown[])[i] === true)
    : candidates.map(() => false);
  if (!Array.isArray(raw.wonderkid)) rep.add("pendingPack.wonderkid: absent — read as none");
  const pitySlot =
    isInt(raw.pitySlot) && raw.pitySlot >= 0 && raw.pitySlot < candidates.length
      ? raw.pitySlot
      : null;
  return {
    tier: tier as PackTier,
    brief: raw.brief as Position | null,
    packIndex: raw.packIndex,
    division: raw.division,
    candidates,
    wonderkid,
    pitySlot,
  };
}

export function reviveCareer(raw: unknown): CareerRevival {
  if (raw === undefined || raw === null) return NONE;
  if (!isObj(raw)) return UNREADABLE;
  const r = raw;
  const rep = new Repairs();

  if (r.v === undefined) rep.add("v: absent — read as version 1");
  else if (r.v !== CAREER_SAVE_VERSION) return UNREADABLE;

  if (!isInt(r.seed)) return UNREADABLE;
  const seed = r.seed;
  if (!Array.isArray(r.roster)) return UNREADABLE;
  const roster: Player[] = [];
  const rosterIds = new Set<string>();
  for (const p of r.roster) {
    const man = revivePlayer(p, seed, rep, "roster");
    if (!man || rosterIds.has(man.id)) return UNREADABLE;
    rosterIds.add(man.id);
    roster.push(man);
  }
  if (roster.length === 0 || roster.length > SQUAD_MAX) return UNREADABLE;

  let season = isInt(r.season) && r.season >= 1 ? r.season : 1;
  if (!(isInt(r.season) && r.season >= 1)) rep.add("season: unreadable — reset to 1");
  let division = isInt(r.division) && DIVISIONS.includes(r.division) ? r.division : BOTTOM_DIVISION;
  if (!(isInt(r.division) && DIVISIONS.includes(r.division)))
    rep.add(`division: unreadable — reset to ${BOTTOM_DIVISION}`);
  let round = isInt(r.round) ? clamp(r.round, 0, ROUNDS_PER_SEASON) : 0;
  if (!isInt(r.round)) rep.add("round: unreadable — reset to the first");
  let phase: CareerPhase = r.phase === "OFFSEASON" ? "OFFSEASON" : "SEASON";
  if (r.phase !== "SEASON" && r.phase !== "OFFSEASON")
    rep.add("phase: unreadable — read as season");

  if (phase === "SEASON" && round >= ROUNDS_PER_SEASON) {
    phase = "OFFSEASON";
    round = ROUNDS_PER_SEASON;
    rep.add("phase: a season with no rounds left — moved to the summer");
  }
  if (phase === "OFFSEASON" && round !== ROUNDS_PER_SEASON) {
    round = ROUNDS_PER_SEASON;
    rep.add("round: a summer mid-season — the calendar was closed out");
  }
  if (season < 1) season = 1;

  const ladder = reviveLadder(r.clubsByDivision, division, rep);
  if (ladder.rebuilt) {
    division = (DIVISIONS.find((d) => (ladder.byDivision[d] ?? []).includes(YOU_ID)) ??
      division) as number;
  }

  if (ladder.rebuilt) {
    rep.add(
      "tables: the ladder was rebuilt — this season restarts, and your squad and coins are kept",
      true,
    );
    round = 0;
    phase = "SEASON";
  }
  const tables = ladder.rebuilt
    ? (() => {
        const fresh: Record<number, Record<string, TableRow>> = {};
        for (const d of DIVISIONS) fresh[d] = emptyTable(ladder.byDivision[d] ?? []);
        return fresh;
      })()
    : reviveTables(r.tables, ladder.byDivision, rep);

  const formation = FORMATION_NAMES.includes(r.formation as (typeof FORMATION_NAMES)[number])
    ? (r.formation as CareerState["formation"])
    : DEFAULT_FORMATION;
  if (!FORMATION_NAMES.includes(r.formation as (typeof FORMATION_NAMES)[number]))
    rep.add(`formation: unreadable — reset to ${DEFAULT_FORMATION}`);
  const storedLineup = isObj(r.lineup)
    ? { gk: typeof r.lineup.gk === "string" ? r.lineup.gk : "", out: strings(r.lineup.out) }
    : { gk: "", out: [] as string[] };
  let lineup = storedLineup;
  if (validateLineup(roster, lineup, formation).length > 0) {
    lineup = repairLineup(roster, lineup, formation);
    rep.add("lineup: the team sheet was illegal — the XI was re-picked", true);

    if (validateLineup(roster, lineup, formation).length > 0) return UNREADABLE;
  }

  const coins = mended(r.coins, 0, Number.MAX_SAFE_INTEGER, 0, "coins", rep);
  const cohesion = mended(r.cohesion, 0, COHESION_MAX, STARTING_COHESION, "cohesion", rep);

  const topScorers: Record<string, number> = {};
  if (ladder.rebuilt) {
  } else if (isObj(r.topScorers)) {
    let dropped = 0;
    for (const [name, goals] of Object.entries(r.topScorers)) {
      if (isInt(goals) && goals >= 0) topScorers[name] = goals;
      else dropped += 1;
    }
    if (dropped > 0) rep.add(`topScorers: ${dropped} entr(ies) unreadable — dropped`);
  } else if (r.topScorers !== undefined) {
    rep.add("topScorers: not a ledger — dropped");
  }

  const pendingPack = reviveePendingPack(r.pendingPack, seed, rosterIds, rep);
  const packsBought = isInt(r.packsBought) && r.packsBought >= 0 ? r.packsBought : 0;
  if (!(isInt(r.packsBought) && r.packsBought >= 0)) rep.add("packsBought: unreadable — read as 0");

  const pity: Record<PackTier, number> = { SCOUTING: 0, NETWORK: 0, BLUECHIP: 0 };
  if (isObj(r.packsSinceWonderkid)) {
    for (const tier of Object.keys(pity) as PackTier[]) {
      const n = (r.packsSinceWonderkid as Record<string, unknown>)[tier];
      if (isInt(n) && n >= 0) pity[tier] = n;
      else rep.add(`packsSinceWonderkid.${tier}: unreadable — the published pity restarts`);
    }
  } else if (r.packsSinceWonderkid !== undefined) {
    rep.add("packsSinceWonderkid: not a pity ledger — the published pity restarts");
  }

  const lastPayout = ladder.rebuilt || !isNum(r.lastPayout) ? 0 : r.lastPayout;
  const derby = isObj(r.derbyRecord) ? r.derbyRecord : {};
  const cnt = (x: unknown) => (isInt(x) && x >= 0 ? x : 0);
  const derbyRecord = { w: cnt(derby.w), d: cnt(derby.d), l: cnt(derby.l) };

  const onBooks = (ids: string[], where: string): string[] => {
    const kept = ids.filter((id) => rosterIds.has(id));
    if (kept.length !== ids.length)
      rep.add(`${where}: ${ids.length - kept.length} id(s) name nobody on the books — dropped`);
    return kept;
  };
  const trainedIds = ladder.rebuilt ? [] : onBooks(strings(r.trainedIds), "trainedIds");
  const treatedIds = ladder.rebuilt ? [] : onBooks(strings(r.treatedIds), "treatedIds");
  const storedCoaches = strings(r.coaches).filter((id, i, a) => a.indexOf(id) === i);
  const coaches = storedCoaches.filter((id) => COACH_BY_ID.has(id)).slice(0, COACH_SLOTS);
  if (coaches.length !== storedCoaches.length)
    rep.add(`coaches: ${storedCoaches.length - coaches.length} unknown or over-slot — dropped`);
  const storyFlags = strings(r.storyFlags).filter((id, i, a) => a.indexOf(id) === i);

  const beats = reviveBeats(r.beats);
  const bought = Array.isArray(r.bought)
    ? strings(r.bought).filter((id, i, a) => rosterIds.has(id) && a.indexOf(id) === i)
    : undefined;

  const kept = reviveBeats(r.kept, Number.POSITIVE_INFINITY);

  const fees: NonNullable<CareerState["fees"]> = {};
  if (isObj(r.fees))
    for (const [id, f] of Object.entries(r.fees))
      if (rosterIds.has(id) && isObj(f) && isInt(f.paid) && f.paid >= 0 && isInt(f.level))
        fees[id] = { paid: f.paid, level: f.level };

  const risen =
    !ladder.rebuilt && Array.isArray(r.risen)
      ? r.risen.filter(
          (m): m is Risen =>
            isObj(m) &&
            typeof m.id === "string" &&
            rosterIds.has(m.id) &&
            typeof m.name === "string" &&
            isInt(m.from) &&
            isInt(m.to) &&
            m.to > m.from,
        )
      : [];

  const stepsBuilt = (key: "academy" | "ground", steps: number): number | undefined => {
    const v = r[key];
    if (v === undefined) return undefined;
    if (isInt(v) && v >= 0 && v <= steps) return v;
    rep.add(`${key}: unreadable — read as nothing built`);
    return undefined;
  };
  const academy = stepsBuilt("academy", ACADEMY_STEPS.length);
  const ground = stepsBuilt("ground", GROUND_STEPS.length);
  const retiredNames = strings(r.retiredNames).filter((n, i, a) => a.indexOf(n) === i);

  let difficulty: Difficulty = DEFAULT_DIFFICULTY;
  if (r.difficulty !== undefined) {
    if (isDifficulty(r.difficulty)) difficulty = r.difficulty;
    else rep.add("difficulty: unreadable — read as the world as it was authored");
  }
  let plus = 0;
  if (r.plus !== undefined) {
    if (isInt(r.plus) && r.plus >= 0) plus = r.plus;
    else rep.add("plus: unreadable — read as a first career");
  }

  const state: CareerState = {
    v: CAREER_SAVE_VERSION,
    seed,
    season,
    division,
    round,
    phase,
    coins,
    cohesion,
    formation,
    roster,
    lineup,
    clubsByDivision: ladder.byDivision,
    tables,
    topScorers,
    pendingPack,
    packsBought,
    packsSinceWonderkid: pity,
    lastPayout,
    offseasonNews: reviveNews(r.offseasonNews, seed, rosterIds, rep),
    trainedIds,
    treatedIds,
    coaches,
    ...(academy !== undefined ? { academy } : {}),
    ...(ground !== undefined ? { ground } : {}),
    storyFlags,
    ...(beats ? { beats } : {}),
    ...(bought ? { bought } : {}),
    ...(kept ? { kept } : {}),
    ...(risen.length > 0 ? { risen } : {}),
    ...(isObj(r.fees) ? { fees } : {}),
    derbyRecord,
    history: reviveHistory(r.history, rep),
    retiredNames,
    difficulty,
    plus,
  };

  return rep.any
    ? { outcome: "repaired", state, repairs: rep.done() }
    : { outcome: "revived", state, repairs: [] };
}
