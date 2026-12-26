import {
  CLUBS,
  type HeaderRecord,
  type MarriedPlay,
  type MarriedResult,
  type MatchdayPossession,
  type MatchdayState,
  type Player,
  SCHEMA_VERSION,
  type PossessionRecord,
  YOU_ID,
  HAND_ROLE,
  changeMade,
  clubById,
  defaultSubPos,
  calledUp,
  wayTaken,
} from "@flowfootball/core";
import {
  BOOK_7V7,
  type BoundCast,
  type Lattice,
  type ManId,
  type PatternBook,
  type PlanCtx,
  type SceneBeat,
  type ScenePlan,
  bindCast,
  bookForHeader,
  nameHash,
  openBoard,
  ownerAfter,
  planRestart,
  restartKindOf,
  wentWide,
} from "@flowfootball/broadcast";
import type { Spot } from "@flowfootball/broadcast";
import type { Friendly } from "../match/friendly";
import type { Ending } from "../match/session";
import { type ManView, bandLetter } from "./board";
import { shirtOf } from "./kit";
import { compilerSwitches } from "./ledgers";
import { compileScene } from "./setpiece";

import { laneOfTell } from "@flowfootball/broadcast";

export { laneOfTell };

export function stageable(book: PatternBook): boolean {
  return (
    book.attack.length > 0 &&
    book.bank.length > 0 &&
    book.defend.length > 0 &&
    book.turnover.length > 0
  );
}

export function bookOf(friendly: Friendly): {
  book: PatternBook;
  asked: string;
  complete: boolean;
} {
  const asked = bookForHeader(headerOf(friendly));
  const complete = stageable(asked);
  return {
    book: complete ? asked : BOOK_7V7,
    asked: asked.id,
    complete,
  };
}

export const FROZEN_BOOK = BOOK_7V7;

export function headerOf(friendly: Friendly): HeaderRecord {
  const c = friendly.cfg.matchday;
  return {
    t: "header",
    schemaVersion: SCHEMA_VERSION,
    yourName: c.yourName,
    opp: c.oppName,
    kickoff: c.kickoff ?? "you",
    seed: c.seed,
    theirAttackStyle: c.theirAttackStyle,
    theirDefenceStyle: c.theirDefenceStyle,
    theirAtkBase: c.theirAtkBase,
    theirDefBase: c.theirDefBase,
    yourGK: { name: c.yourGK.name, level: c.yourGK.level },
    theirGK: { name: c.theirGK.name, level: c.theirGK.level },
    counterScale: c.counterScale,
    counterMax: c.counterMax,
    yourKit: friendly.cfg.yourKit.name,
    theirKit: friendly.cfg.theirKit.name,

    yourFormation: friendly.formation,
    deck: friendly.deck.map((card) => ({ id: card.id, band: card.band, value: card.value })),
    ...(c.rules ? { rules: c.rules } : {}),
    build: "live",
  };
}

function residueBoxMen(
  friendly: Friendly,
  lattice: Lattice,
  taken: Set<ManId>,
  bound: ReadonlySet<string>,
): { id: string; name: string; zone: string; base: number }[] {
  const out: { id: string; name: string; zone: string; base: number }[] = [];
  const left: Player[] = friendly.fielded.filter((p) => !bound.has(p.name));
  const claim = (p: Player, slot: string): boolean => {
    const dot = lattice.slotDot[slot];
    if (!dot || taken.has(dot)) return false;
    taken.add(dot);

    out.push({ id: slot, name: p.name, zone: "CENTRE", base: 0 });
    return true;
  };

  const placed = new Set<Player>();
  for (const p of left) {
    const sub = p.subPos ?? defaultSubPos(p);
    for (const slot of [sub, `${sub}2`, `${sub}3`])
      if (claim(p, slot)) {
        placed.add(p);
        break;
      }
  }

  const bandOfPos: Record<string, string> = { GK: "G", DEF: "D", MID: "M", ATT: "A" };
  for (const dot of lattice.you) {
    if (taken.has(dot)) continue;
    const want = bandLetter(lattice.roleWord[dot] ?? "");
    const man = left.find((p) => !placed.has(p) && bandOfPos[p.pos] === want);
    if (!man) continue;
    const slot = Object.keys(lattice.slotDot).find((k) => lattice.slotDot[k] === dot);
    if (slot && claim(man, slot)) placed.add(man);
  }
  return out;
}

export function bindMatchCast(
  friendly: Friendly,
  state: MatchdayState,
  lattice: Lattice,
): BoundCast {
  const stand = boxMenOf(friendly, state, lattice) as unknown as readonly PossessionRecord[];
  return bindCast(headerOf(friendly), stand, lattice);
}

function boxMenOf(friendly: Friendly, state: MatchdayState, lattice: Lattice) {
  const asBoxMen = (hand: readonly { id: string; name?: string; role: string; zone: string }[]) =>
    hand.map((u) => ({ id: u.id, name: u.name ?? u.role, zone: u.zone, base: 0 }));
  const header = headerOf(friendly);
  const hands = [asBoxMen(state.yourAtk), asBoxMen(state.yourDef)];

  const taken = new Set<ManId>([lattice.yourGK, lattice.theirGK]);

  const bound = new Set<string>([header.yourGK.name, changeMade(state)?.off.name ?? ""]);
  for (const hand of hands)
    for (const u of hand) {
      const dot = lattice.slotDot[u.id];
      if (dot) taken.add(dot);
      bound.add(u.name);
    }
  return [
    ...hands.map((boxMen) => ({ boxMen })),
    { boxMen: residueBoxMen(friendly, lattice, taken, bound) },
  ];
}

export type Looks = Readonly<Record<ManId, { readonly faceId: string; readonly wears: string }>>;

function strangersFace(club: string, dot: ManId): string {
  const s = Math.imul(nameHash(`${club}/${dot}`) ^ 0x9e3779b9, 0x5bd1e995) >>> 0;
  const of = <T>(from: readonly T[], shift: number): T => from[(s >>> shift) % from.length] as T;
  const age = of(["YOUTH", "PRIME", "PRIME", "VETERAN"], 1);
  const skin = of(["I", "II", "II", "III", "IV", "V", "VI"], 5);
  const hair = of(["CROP", "SHORT", "MID", "MID", "LONG", "LONG", "BALD", "BEARD"], 9);
  const build = of(["LEAN", "ATHLETIC", "POWER"], 14);
  return `${age}-${skin}-${hair}-${build}-${s % 65536}`;
}

function facesByDot(friendly: Friendly, state: MatchdayState, l: Lattice): Map<ManId, string> {
  const out = new Map<ManId, string>();
  const wear = (dot: ManId | undefined, name: string) => {
    const face = friendly.roster.find((p) => p.name === name)?.faceId;
    if (dot && face && !out.has(dot)) out.set(dot, face);
  };
  for (const { boxMen } of boxMenOf(friendly, state, l))
    for (const man of boxMen) wear(l.slotDot[man.id], man.name);
  wear(l.yourGK, headerOf(friendly).yourGK.name);
  return out;
}

function looksOf(
  l: Lattice,
  names: { readonly you: string; readonly them: string },
  ours: ReadonlyMap<ManId, string>,
): Looks {
  const theirs = shirtOf(names.them);
  const look = (id: ManId, club: string, wears: string) => [
    id,
    { faceId: ours.get(id) ?? strangersFace(club, id), wears },
  ];
  return Object.fromEntries([
    ...l.you.map((id) => look(id, names.you, id === l.yourGK ? "keeper" : "home")),
    ...l.them.map((id) => look(id, names.them, id === l.theirGK ? "their-keeper" : theirs)),
  ]);
}

export function castViews(
  names: Readonly<Record<ManId, string>>,
  l: Lattice,
  looks: Looks,
): ManView[] {
  const out: ManView[] = [];

  const hand: Record<ManId, string> = {};
  for (const [slot, dot] of Object.entries(l.slotDot)) {
    const word = HAND_ROLE[slot];
    if (word) hand[dot] = word;
  }
  for (const [side, ids] of [
    [true, l.you],
    [false, l.them],
  ] as const) {
    for (const id of ids) {
      const role = l.roleWord[id] ?? id;
      const name = names[id] ?? role;
      out.push({
        id,
        ours: side,
        keeper: id === l.yourGK || id === l.theirGK,

        name: name === role ? "" : name.replace(/^their /, ""),
        role: roleCaps(hand[id] ?? role),
        ...(looks[id] as Looks[ManId]),
      });
    }
  }
  return out;
}

function roleCaps(role: string): string {
  return role
    .replace(/^the\s+/i, "")
    .replace(/^their\s+/i, "")
    .toUpperCase();
}

export function kickoffBoard(lattice: Lattice): Record<ManId, Spot> {
  return openBoard(lattice);
}

export function endingOf(plan: ScenePlan, names: Readonly<Record<ManId, string>>): Ending | null {
  const last = <K extends SceneBeat["kind"]>(kind: K) =>
    plan.beats.findLast((b): b is Extract<SceneBeat, { kind: K }> => b.kind === kind);
  const end = last("outcome");
  if (!end?.mech) return null;
  const shot = last("shot");
  const who = end.mech === "great-block" ? last("deflect")?.off : shot?.who;
  return {
    mech: end.mech,
    post: shot?.post !== undefined && shot.post !== false && shot.net !== true,
    man: (who && names[who]) || null,
  };
}

export function possessionRecord(
  mp: MatchdayPossession,
  play: MarriedPlay,
  result: MarriedResult,
  next: MatchdayState,
): PossessionRecord {
  return {
    t: "poss",
    index: mp.index,
    side: mp.side,
    half: mp.half,
    attack: mp.isAttackModel,
    big: mp.bigMoment,
    break: mp.isBreak,
    tell: mp.poss.tell,
    intent: mp.poss.intent,
    cards: result.hand.map((c) => ({ id: c.id, band: c.band, value: c.value })),
    threats: mp.effThreats.map((t) => ({
      id: t.id,
      label: t.label,
      zone: t.zone,
      strength: t.strength,
    })),
    boxMen: mp.hand.map((d) => ({
      id: d.id,
      name: d.name ?? d.role,
      zone: d.zone,
      base: d.base,
    })),
    keeperEff: mp.keeperEff,
    play,
    journey: {
      arrival: result.arrival,
      arrivalTags: result.arrivalTags.map((t) => ({ name: t.name, value: t.value })),
      duelP: result.duelP,
      duelWon: result.duelWon,
      duelPip: result.duelPip,
    },

    box: result.receipt,

    ...(result.setPiece
      ? {
          foul: result.setPiece.foul,
          ...(result.setPiece.freeKick ? { freeKick: result.setPiece.freeKick } : {}),
          ...(result.setPiece.penalty ? { penalty: result.setPiece.penalty } : {}),
        }
      : {}),

    ...(result.corner ? { corner: result.corner } : {}),
    ...wayTaken(next.cfg, mp, play, result),
    ...calledUp(next.cfg, play, result.hand),
    outcome: result.outcome,
    goal: result.goal,
    scoredP: result.scoredP,
    scorer: result.scorer,
    flagged: false,
    score: { you: next.scoreYou, them: next.scoreThem },
  };
}

export interface MatchFacts {
  readonly seed: number;

  readonly book: PatternBook;

  readonly asked: string;

  readonly complete: boolean;
  readonly cast: BoundCast;

  readonly looks: Looks;

  readonly names: { readonly you: string; readonly them: string };

  readonly venue?: { readonly club: string; readonly division: number };
}

function inHisPlace(book: PatternBook, state: MatchdayState): PatternBook {
  const change = changeMade(state);
  const dot = change && book.lattice.slotDot[change.off.id];
  if (!change || !dot) return book;
  const slotDot = { ...book.lattice.slotDot, [change.on.id]: dot };
  return { ...book, lattice: { ...book.lattice, slotDot } };
}

export function factsFromFriendly(friendly: Friendly, state: MatchdayState): MatchFacts {
  const chosen = bookOf(friendly);
  const book = inHisPlace(chosen.book, state);
  const names = { you: friendly.you.short, them: friendly.them.short };
  return {
    seed: friendly.seed,
    book,
    asked: chosen.asked,
    complete: chosen.complete,
    cast: bindMatchCast(friendly, state, book.lattice),
    names,
    looks: looksOf(book.lattice, names, facesByDot(friendly, state, book.lattice)),
    venue:
      friendly.division === undefined
        ? undefined
        : { club: friendly.home ? friendly.you.id : friendly.them.id, division: friendly.division },
  };
}

export function lookOf(
  friendly: Friendly,
  state: MatchdayState,
  name: string,
  ours: boolean,
): Looks[ManId] | undefined {
  const { cast, looks, book } = factsFromFriendly(friendly, state);
  const bare = (who: string | undefined): string | undefined => who?.replace(/^their /, "");
  const side = ours ? book.lattice.you : book.lattice.them;
  const dot = side.find((id) => bare(cast.names[id]) === bare(name));
  if (dot) return looks[dot];
  const faceId = ours ? friendly.roster.find((p) => p.name === name)?.faceId : undefined;
  return faceId ? { faceId, wears: "home" } : undefined;
}

export function factsFromRecord(
  header: HeaderRecord,
  poss: readonly PossessionRecord[],
): MatchFacts {
  const asked = bookForHeader(header);
  const complete = stageable(asked);
  const book = complete ? asked : BOOK_7V7;
  const names = shortsOf(header);
  return {
    seed: header.seed,
    book,
    asked: asked.id,
    complete,
    cast: bindCast(header, poss, book.lattice),
    names,
    looks: looksOf(book.lattice, names, new Map()),
  };
}

function shortsOf(header: HeaderRecord): { you: string; them: string } {
  const you = clubById(YOU_ID)?.short ?? header.yourKit;
  const them = CLUBS.find((club) => club.name === header.opp)?.short ?? header.theirKit;
  return { you, them };
}

export interface BroadcastThread {
  board: Record<ManId, Spot>;
  used: Readonly<Record<string, number>>;
  owner: ManId | null;

  wide?: boolean;
}

export function openThread(lattice: Lattice): BroadcastThread {
  return { board: kickoffBoard(lattice), used: {}, owner: null };
}

export function compilePossession(
  record: PossessionRecord,
  cast: BoundCast,
  thread: BroadcastThread,
  opts: {
    readonly seed: number;
    readonly kick: boolean;
    readonly book: PatternBook;
    readonly begun?: Begun;
  },
): ScenePlan {
  const ctx: PlanCtx = {
    seed: opts.seed,
    owner: thread.owner,
    kick: opts.kick,
    brk: record.break === true,
    names: cast.names,
    yourGK: cast.yourGK,
    theirGK: cast.theirGK,
    board: thread.board,
    book: opts.book,
    used: thread.used,
    off: compilerSwitches(),
    ...(opts.begun ? { pattern: opts.begun.pattern } : {}),
  };

  return compileScene(opts.begun?.way ? { ...record, way: opts.begun.way } : record, ctx);
}

export interface Begun {
  readonly way: string | undefined;
  readonly pattern: string;
}

export function compileRestart(
  record: PossessionRecord,
  cast: BoundCast,
  thread: BroadcastThread,
  opts: { readonly seed: number; readonly book: PatternBook; readonly next?: "you" | "them" },
): { readonly beats: readonly SceneBeat[]; readonly thread: BroadcastThread } {
  const used: Record<string, number> = { ...thread.used };
  const beats = planRestart(restartKindOf({ ...record, wide: thread.wide }), thread.owner, {
    book: opts.book,
    names: cast.names,
    vary: { seed: opts.seed, index: record.index, memo: used },
    ...(opts.next ? { next: opts.next } : {}),
  });
  return { beats, thread: { ...thread, used, owner: ownerAfter(beats, thread.owner) } };
}

export function advanceThread(
  thread: BroadcastThread,
  plan: ScenePlan,
  liveBoard: Record<ManId, Spot>,
): BroadcastThread {
  return {
    board: liveBoard,
    used: plan.used,
    owner: ownerAfter(plan.beats, thread.owner),
    wide: wentWide(plan.beats),
  };
}
