import {
  type Allocation,
  type Card,
  type CardBand,
  type FreeKickChoice,
  type FullTimeSummary,
  type MarriedAttackPlay,
  type MarriedDefendPlay,
  type MarriedPlay,
  type MarriedResult,
  type DuelRule,
  type MatchdayLogEntry,
  type MatchdayPossession,
  type MatchdayState,
  type FormationTag,
  type NumberTag,
  type PossessionArrival,
  type PhaseName,
  type Player,
  type PushGoalOdds,
  type RulesProfile,
  type TaggedUnit,
  type Threat,
  CHOICES,
  DEFAULT_ALLOC_PARAMS,
  HALF_AT,
  HOUSE_WORDS,
  MAX_BREAKS,
  MAX_BREAKS_PER_HALF,
  MEMORY_TAG,
  SCHEDULED_POSSESSIONS,
  STAR_TAG,
  TAG,
  V3,
  ackHalfTime,
  allocAsPlayed,
  allocParamsOf,
  allocByZone,
  arriveOdds,
  applyHalfTimeSub,
  benchManFor,
  atHome,
  bankIsEvCorrect,
  bankOdds,
  bestPushGoal,
  boxEdge,
  breakDuelP,
  buildArrival,
  combo,
  commitValue,
  currentPossession,
  dealHand,
  deckInPlay,
  drawnBy,
  duelRule,
  CLUB_CARD_NAME,
  effValue,
  effectiveValue,
  fullTimeSummary,
  halfTimeVerdict,
  initMatchday,
  intentPosterior,
  isFullTime,
  isLegalPlay,
  matchdayDirector,
  laneOdds,
  matchdayOdds,
  matchdayRollSeed,
  needsHalfTime,
  pressCost,
  pressMan,
  pushCeiling,
  resolveAllocation,
  resolveMarriedPossession,
  rivalLead,
  savedCards,
  scheduledLeft,
  theirMan,
  withArrival,
  zoneValue,
  wayTaken,
  YOU_ID,
} from "@flowfootball/core";
import { type FullTimeLine, fullTimeLine, isSallowDerby } from "@flowfootball/career";
import { lookOf } from "../broadcast/plan";
import { type TheirWay, theirWay } from "./their-way";
import { ordinal } from "./career";
import { type Friendly, buildFriendly } from "./friendly";

export type Rung =
  | "pre-kickoff"
  | "build"
  | "break"
  | "box"
  | "defend"
  | "verdict"
  | "half-time"
  | "full-time";

export interface Session {
  readonly friendly: Friendly;
  state: MatchdayState;
  rung: Rung;

  hand: Card[];

  selected: string[];

  build: string[];

  alloc: Allocation;

  press: boolean;
  plays: MarriedPlay[];
  results: MarriedResult[];

  last: {
    mp: MatchdayPossession;
    play: MarriedPlay;
    result: MarriedResult;
    minute: number;

    ending?: Ending | null;
  } | null;

  reads: { right: number; total: number };

  xg: { you: number; them: number };

  halfTimeSub: { off: string; on: string } | null;

  halfTimeChoices: HalfTimeChoice[];

  halfTimeDecided: boolean;

  halfTimeChoice: string | null;

  minutes: Map<number, number>;

  told: Map<number, string>;

  sentAt?: number;
}

export interface HalfTimeChoice {
  id: string;
  off: string;
  on: string;
  fresh: number;

  base: number;

  onBase: number;
}

export function halfEndMinute(half: 1 | 2): number {
  return half === 1 ? Math.round((HALF_AT * 90) / SCHEDULED_POSSESSIONS) : 90;
}

export function minuteOf(sched: number, isBreak: boolean, half: 1 | 2): number {
  const base = Math.round(((sched + 1) * 90) / SCHEDULED_POSSESSIONS);
  return Math.max(1, Math.min(halfEndMinute(half), isBreak ? base - 1 : base));
}

export function startSession(seed: number, roster?: readonly Player[]): Session {
  return sessionFrom(buildFriendly(seed, undefined, roster));
}

export function sessionFrom(friendly: Friendly): Session {
  return {
    friendly,
    state: initMatchday(friendly.cfg.matchday),
    rung: "pre-kickoff",
    hand: [],
    selected: [],
    build: [],
    alloc: {},
    press: false,
    plays: [],
    results: [],
    last: null,
    reads: { right: 0, total: 0 },
    xg: { you: 0, them: 0 },
    halfTimeSub: null,
    halfTimeChoices: [],
    halfTimeDecided: false,
    halfTimeChoice: null,
    minutes: new Map(),
    told: new Map(),
  };
}

export function nextSeed(seed: number): number {
  return seed + 1;
}

function enterNext(s: Session): void {
  s.selected = [];
  s.build = [];
  s.press = false;
  s.hand = [];
  s.alloc = {};

  if (isFullTime(s.state)) {
    s.rung = "full-time";
    return;
  }
  if (needsHalfTime(s.state)) {
    s.state = ackHalfTime(s.state);
    s.halfTimeSub = null;
    s.halfTimeDecided = false;
    s.halfTimeChoices = halfTimeChoicesOf(s.state);
    s.rung = "half-time";
    return;
  }
  const mp = currentPossession(s.state);
  if (!mp) {
    s.rung = "full-time";
    return;
  }
  s.minutes.set(mp.index, minuteOf(s.state.sched, mp.isBreak, mp.half));

  s.alloc = Object.fromEntries(mp.hand.map((u) => [u.id, null]));
  if (mp.isAttackModel) {
    s.hand = dealHand(deckInPlay(s.friendly.cfg, s.state), s.friendly.seed, mp.index);
    s.rung = "build";
  } else {
    s.rung = "defend";
  }
}

function subDiff(
  before: readonly { id: string; name?: string; role: string; fresh: number }[],
  after: readonly { id: string; name?: string; role: string; fresh: number }[],
): { off: string; on: string } | null {
  for (let i = 0; i < before.length; i++) {
    const b = before[i];
    const a = after[i];
    if (!b || !a) continue;
    const name = b.name ?? b.role;
    if (b.id !== a.id) return { off: name, on: a.name ?? a.role };
    if (a.fresh > b.fresh + 1e-9) return { off: name, on: `${name}, legs back` };
  }
  return null;
}

function resolve(s: Session, play: MarriedPlay): void {
  const mp = currentPossession(s.state);
  if (!mp) throw new Error("a play was committed at full time");
  if (!isLegalPlay(play, s.hand)) throw new Error("the session built an illegal play");
  s.reads.total += 1;
  if (mp.poss.tell === mp.poss.intent) s.reads.right += 1;
  const { result, state } = resolveMarriedPossession(
    s.state,
    deckInPlay(s.friendly.cfg, s.state),
    play,
    matchdayRollSeed(s.friendly.seed, mp.index),
  );
  if (mp.side === "you") s.xg.you += result.scoredP;
  else s.xg.them += result.scoredP;
  s.plays.push(play);
  s.results.push(result);
  s.last = { mp, play, result, minute: s.minutes.get(mp.index) ?? 0 };
  s.state = state;
  s.told.set(mp.index, choiceLine(s, s.last));
  s.rung = "verdict";
}

export function kickOff(s: Session): void {
  if (s.rung !== "pre-kickoff") return;
  enterNext(s);
}

export function toggleCard(s: Session, id: string): void {
  if (s.rung !== "build" && s.rung !== "break") return;
  if (s.build.includes(id)) return;
  if (!s.hand.some((c) => c.id === id)) return;
  const at = s.selected.indexOf(id);
  if (at >= 0) {
    s.selected.splice(at, 1);
    return;
  }
  if (s.selected.length >= V3.MAX_COMMIT) return;
  s.selected.push(id);
}

export function commitBuild(s: Session): void {
  if (s.rung !== "build") return;
  s.build = [...s.selected];
  s.selected = [];
  s.rung = "break";
}

export interface Built {
  readonly mp: MatchdayPossession;
  readonly play: MarriedAttackPlay;
  readonly result: MarriedResult;
  readonly state: MatchdayState;
}

const bankPlay = (s: Session): MarriedAttackPlay => ({
  kind: "attack",
  build: [...s.build],
  breakChoice: "bank",
  push: [],
  boxAlloc: {},
});

export function builtSoFar(s: Session): Built | null {
  const mp = s.rung === "break" || s.rung === "box" ? currentPossession(s.state) : null;
  if (!mp) return null;
  const play = bankPlay(s);
  const seed = matchdayRollSeed(s.friendly.seed, mp.index);
  const { result, state } = resolveMarriedPossession(
    s.state,
    deckInPlay(s.friendly.cfg, s.state),
    play,
    seed,
  );
  return { mp, play, result, state };
}

export function buildLine(s: Session): string {
  const men = s.build.flatMap((id) => s.hand.find((c) => c.id === id)?.playerName ?? []);
  const names = [...new Set(men)].map(callsOf(s));
  if (s.build.length === 0) return "Your call: no card up the pitch.";
  if (names.length === 0) return "Your call: the club goes up the pitch.";
  const all = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `Your call: ${all} up the pitch.`;
}

export function recycle(s: Session): void {
  if (s.rung !== "build") return;
  const play: MarriedAttackPlay = {
    kind: "attack",
    build: [],
    breakChoice: "bank",
    push: [],
    boxAlloc: {},
    fold: true,
  };
  resolve(s, play);
}

export function bank(s: Session): void {
  if (s.rung !== "break") return;
  resolve(s, bankPlay(s));
}

export function push(s: Session): void {
  if (s.rung !== "break") return;
  s.rung = "box";
}

export function setAlloc(s: Session, unitId: string, threatId: string | null): void {
  if (s.rung !== "box" && s.rung !== "defend") return;
  s.alloc = { ...s.alloc, [unitId]: threatId };
}

export function placeOwnLanes(s: Session): void {
  const mp = currentPossession(s.state);
  if (mp && (s.rung === "box" || s.rung === "defend")) s.alloc = allocByZone(mp);
}

export function togglePress(s: Session): void {
  if (s.rung !== "defend") return;
  s.press = !s.press;
}

function boxPlay(s: Session, freeKick?: FreeKickChoice): MarriedAttackPlay {
  return {
    kind: "attack",
    build: [...s.build],
    breakChoice: "push",
    push: [...s.selected],
    boxAlloc: s.alloc,
    ...(freeKick ? { freeKick } : {}),
  };
}

export function freeKickFork(s: Session): FreeKickFork | null {
  if (s.rung !== "box") return null;
  const mp = currentPossession(s.state);
  if (!mp) return null;
  const seed = matchdayRollSeed(s.friendly.seed, mp.index);
  const probe = (choice?: FreeKickChoice): MarriedResult =>
    resolveMarriedPossession(s.state, deckInPlay(s.friendly.cfg, s.state), boxPlay(s, choice), seed)
      .result;
  const base = probe();
  const fk = base.setPiece?.freeKick;
  if (!fk) return null;

  const strikeP = base.freeKickStrikeP;
  if (strikeP === null) return null;

  const offers = (choice: FreeKickStrike): boolean =>
    probe(choice).setPiece?.freeKick?.choice === choice;
  const strike: FreeKickStrike | null = offers("direct")
    ? "direct"
    : offers("delivery")
      ? "delivery"
      : null;
  if (strike === null) return null;

  const play = boxPlay(s, "short");
  const { result, state } = resolveMarriedPossession(
    s.state,
    deckInPlay(s.friendly.cfg, s.state),
    play,
    seed,
  );
  if (result.setPiece?.freeKick?.choice !== "short") return null;
  const short = result.receipt;
  if (!short) return null;
  return {
    strike,
    strikeP,
    short: short.shownBlend,
    wall: fk.wall,
    fouled: { mp, play, result, state },
  };
}

export function commitBox(s: Session, freeKick?: FreeKickChoice): void {
  if (s.rung !== "box") return;
  resolve(s, boxPlay(s, freeKick));
}

export function commitDefend(s: Session): void {
  if (s.rung !== "defend") return;
  const play: MarriedDefendPlay = { kind: "defend", press: s.press, boxAlloc: s.alloc };
  resolve(s, play);
}

function halfTimeChoicesOf(state: MatchdayState): HalfTimeChoice[] {
  const out: HalfTimeChoice[] = [];
  for (const u of [...state.yourDef, ...state.yourAtk]) {
    if (out.some((c) => c.id === u.id)) continue;
    const name = u.name ?? u.role;
    const b = benchManFor(state.cfg, u);
    out.push({
      id: u.id,
      off: name,
      on: b ? (b.name ?? b.role) : `${name}, legs back`,
      fresh: u.fresh,
      base: u.base,

      onBase: b ? b.base : u.base,
    });
  }
  return out;
}

export function chooseHalfTimeSub(s: Session, id: string | null): void {
  if (s.rung !== "half-time" || s.halfTimeDecided) return;
  const before = [...s.state.yourDef, ...s.state.yourAtk];
  s.state = applyHalfTimeSub(s.state, id);
  const after = [...s.state.yourDef, ...s.state.yourAtk];
  s.halfTimeSub = subDiff(before, after);
  s.halfTimeDecided = true;
  s.halfTimeChoice = id;
}

export function next(s: Session): void {
  if (s.rung !== "verdict" && s.rung !== "half-time") return;

  if (s.rung === "half-time" && !s.halfTimeDecided) chooseHalfTimeSub(s, null);
  enterNext(s);
}

export interface HeaderView {
  badge: string;
  side: "you" | "them";
  isBreak: boolean;
  minute: string;
  half: 1 | 2;
  you: string;
  them: string;
  scoreYou: number;
  scoreThem: number;

  last: boolean;

  lastBut: boolean;
}

export interface LaneView {
  id: string;
  label: string;
  zone: string;

  head: string;
  strength: number;
  tags: NumberTag[];
}

export interface ScoutView {
  lane: string;
  label: string;
  holdsInTen: number;
  line: string;
}

export interface PlanLane {
  id: string;
  zone: string;
  label: string;

  head: string;

  called: string;

  from: string | null;

  yours: number;

  men: number;

  together: number;

  theirs: number;

  moved: number;

  crowd: number;

  fromInTen: number | null;

  scouted: boolean;
}

export interface PlanView {
  lanes: PlanLane[];

  house: string | null;

  worth: Record<string, Record<string, number>>;

  rightInTen: number;
  wrongInTen: number | null;

  flat: number | null;
}

export interface CardChipView {
  id: string;
  band: CardBand;
  value: number;
  effective: number;
  offPhase: boolean;

  playerName: string;

  shortName: string;
  selected: boolean;
  spent: boolean;
}

export interface ManView {
  id: string;
  name: string;

  called: string;
  faceId?: string;
  role: string;
  zone: string;
  base: number;

  tired: { from: number; to: number } | null;

  spends: number;
  tags: NumberTag[];
  assigned: string | null;
}

export interface CommitView {
  count: number;
  max: number;
  value: number;
  comboKind: "LINK" | "RUN" | "NONE";
  comboBonus: number;
}

export interface PreKickoffView {
  rung: "pre-kickoff";
  youId: string;
  themId: string;
  you: string;
  yourShort: string;
  them: string;
  theirShort: string;
  division: string;
  blurb: string;

  way: TheirWay;
  seed: number;
  formation: string;
  shape: string;
  formationTags: readonly FormationTag[];
  xi: { name: string; band: string; level: number; role: string }[];
  keeper: { name: string; level: number };
  theirKeeper: { name: string; level: number };
  deckSize: number;
  bandMix: Record<CardBand, number>;
  kickoff: "you" | "them";

  attacksEach: number;

  house: { name: string; line: string } | null;
}

export interface BuildView {
  rung: "build";
  header: HeaderView;
  lanes: LaneView[];
  scout: ScoutView;
  hand: CardChipView[];
  commit: CommitView;
  pressure: number;
  arrival: number;
  arrivalTags: NumberTag[];
  arrivalFloor: number;
  arrivalCeiling: number;

  keptCount: number;

  pushBareInTen: number;

  pushInTen: number;

  crossInTen: number;
}

export interface CounterView {
  forward: number;

  armed: boolean;

  extraMen: number;

  line: string;
}

export interface OddsPairView {
  bankP: number;
  bankInTen: number;

  bankTags: NumberTag[];

  crossesSeen: number;

  pushP: number;
  pushInTen: number;

  pushDuelP: number;
  pushDuelInTen: number;

  pushBoxP: number;
  pushBoxInTen: number;

  bestPushP: number;
  bestPushInTen: number;

  counter: CounterView;

  bankIsCorrect: boolean;

  stake: string;
}

export interface BreakView {
  rung: "break";
  header: HeaderView;
  lanes: LaneView[];
  scout: ScoutView;
  hand: CardChipView[];
  commit: CommitView;
  arrival: number;
  arrivalTags: NumberTag[];
  odds: OddsPairView;
  savedValue: number;
  savedCount: number;
}

export interface BoxView {
  rung: "box";
  header: HeaderView;
  lanes: LaneView[];
  scout: ScoutView;
  men: ManView[];
  arrival: number;
  arrivalTags: NumberTag[];
  edge: number;
  edgeCap: number;
  shapeTag: NumberTag | null;
  savedCount: number;
  savedValue: number;
  keeper: { name: string; effInTen: number };

  duelInTen: number;
  plan: PlanView;

  exposed: { armed: boolean; extraMen: number; forward: number };
}

export interface DefendView {
  rung: "defend";
  header: HeaderView;
  plan: PlanView;
  lanes: LaneView[];
  scout: ScoutView;
  men: ManView[];
  press: boolean;

  presser: { id: string; called: string } | null;

  pressLine: string;
  holdReachInTen: number;
  pressReachInTen: number;
  pressCostLine: string;
  keeper: { name: string; effInTen: number };
}

export type ReceiptRow =
  | {
      kind: "duel";
      label: string;
      p: number;
      inTen: number;
      drawn: number;
      won: boolean;

      fouled?: true;
    }
  | {
      kind: "box";
      label: string;
      p: number;
      shown: number;
      inTen: number;
      drawn: number;
      goal: boolean;
    }
  | { kind: "flat"; label: string; p: number; inTen: number; hit: boolean; note: string };

export function crossNote(goal: boolean, arrival: number): string {
  if (goal) return arrival < 0 ? "From deep, and it went in." : "It went in.";
  return arrival < 0 ? "From deep, and they dealt with it." : "They dealt with it.";
}

export function wayUpRow(
  cfg: { rules?: RulesProfile },
  press: boolean,
  got: boolean,
  box: boolean,
): ReceiptRow {
  const p = arriveOdds(cfg, press);
  return {
    kind: "flat",
    label: "Their way up",
    p,
    inTen: inTen(p),
    hit: got || box,
    note: got
      ? "They reached the box."
      : box
        ? "You fouled to stop it, and the free kick took them in."
        : "You won it back.",
  };
}

export type FreeKickStrike = "direct" | "delivery";

export interface FreeKickFork {
  readonly strike: FreeKickStrike;

  readonly strikeP: number;

  readonly short: number;

  readonly wall: number;

  readonly fouled: Built;
}

export interface VerdictView {
  rung: "verdict";
  header: HeaderView;
  outcome: "box" | "turnover" | "bank" | "fold";
  headline: string;
  line: string;

  why: string;
  scout: { said: string; truth: string; right: boolean };
  receipt: ReceiptRow[];
  goal: boolean;

  mine: boolean;
  scorer: string | null;
  atFullTime: boolean;
}

export interface HalfTimeView {
  rung: "half-time";
  header: HeaderView;
  headline: string;
  line: string;
  yourSub: { off: string; on: string } | null;

  choices: HalfTimeChoice[];

  star: string | null;

  decided: boolean;
  reads: { right: number; total: number };
  xg: { you: number; them: number };
}

export interface GoalLineView {
  minute: string;
  side: "you" | "them";
  scorer: string;
  tag: string;
  score: string;

  look?: { readonly faceId: string; readonly wears: string };
}

export interface FullTimeView {
  rung: "full-time";
  youId: string;
  themId: string;
  you: string;
  them: string;
  headline: string;

  paper: FullTimeLine;
  result: "win" | "draw" | "loss";
  scoreYou: number;
  scoreThem: number;
  firstHalf: { you: number; them: number };
  secondHalf: { you: number; them: number };
  goals: MatchdayLogEntry[];
  goalLines: GoalLineView[];

  scorers: { you: string[]; them: string[] };

  turn: string | null;
  reads: { right: number; total: number };
  xg: { you: number; them: number };
  possessions: number;
  seed: number;
  nextSeed: number;
}

export type MatchView =
  | PreKickoffView
  | BuildView
  | BreakView
  | BoxView
  | DefendView
  | VerdictView
  | HalfTimeView
  | FullTimeView;

export const inTen = (p: number): number => Math.round(p * 10 + 1e-9);
const pct = (p: number): number => Math.round(p * 100);

function header(s: Session, mp: MatchdayPossession): HeaderView {
  const you = s.friendly.you.short;
  const them = s.friendly.them.short;
  const attack = mp.side === "you";
  const last = scheduledLeft(s.state) === (mp.isBreak ? 0 : 1);
  const badge = mp.isBreak
    ? attack
      ? "Fast break — you go"
      : "Fast break — they come"
    : `Possession ${mp.index + 1}/${SCHEDULED_POSSESSIONS + MAX_BREAKS} — ${attack ? "you attack" : "they attack"}`;
  return {
    badge,
    side: mp.side,
    isBreak: mp.isBreak,
    minute: `${s.minutes.get(mp.index) ?? minuteOf(s.state.sched, mp.isBreak, mp.half)}'`,
    half: mp.half,
    you,
    them,
    scoreYou: s.state.scoreYou,
    scoreThem: s.state.scoreThem,
    last,
    lastBut:
      last &&
      !mp.isBreak &&
      s.state.breaks < MAX_BREAKS &&
      s.state.breaksThisHalf < MAX_BREAKS_PER_HALF,
  };
}

const WHO_STANDS_THERE: Readonly<Record<string, string>> = {
  "Left channel left exposed": "Full-back guarding the channel",
  "Space in the pocket at the edge": "Midfielder back in the pocket",
};
const laneName = (t: { readonly label: string }): string => WHO_STANDS_THERE[t.label] ?? t.label;
const nameIn = (mp: MatchdayPossession, id: string): string => {
  const t = mp.effThreats.find((x) => x.id === id);
  return t ? laneName(t) : id;
};

function lanes(mp: MatchdayPossession): LaneView[] {
  return mp.effThreats.map((t) => ({
    id: t.id,
    label: laneName(t),
    zone: t.zone,
    head: headOf(t).head,
    strength: t.strength,
    tags: mp.threatTags.get(t.id)?.tags ?? [],
  }));
}

function scout(mp: MatchdayPossession): ScoutView {
  const posterior = intentPosterior(
    { threats: mp.poss.threats, tell: mp.poss.tell },
    mp.params.intentSharp,
    mp.params.tellReliability,
  );
  const holds = inTen(posterior.get(mp.poss.tell) ?? 0);
  const label = nameIn(mp, mp.poss.tell);
  const sure = mp.isBreak && holds === 10;
  const verb = mp.isAttackModel ? "They brace for" : "They are coming through";
  return {
    lane: mp.poss.tell,
    label,
    holdsInTen: holds,

    line: sure
      ? `In plain sight: ${label}.`
      : `${verb}: ${label}. The scout has that read holding ${holds} in 10.`,
  };
}

function tiredness(unit: TaggedUnit | undefined, now: number): ManView["tired"] {
  const drop = unit?.tags.find((t) => t.name === TAG.tired)?.value;
  return drop ? { from: now - drop, to: now } : null;
}

function spendsOf(line: MatchdayState["yourAtk"], id: string, legs: number, floor: number): number {
  const unit = line.find((u) => u.id === id);
  if (!unit) return 0;
  const after = { ...unit, fresh: Math.max(floor, unit.fresh - legs) };
  return Math.max(0, effValue(unit) - effValue(after));
}

function men(
  s: Session,
  mp: MatchdayPossession,
  alloc: Allocation,
  { arrival }: { arrival: PossessionArrival },
  calls: (full: string) => string,
  presser: string | null = null,
): ManView[] {
  const there = new Map(withArrival(mp, arrival).hand.map((u) => [u.id, effValue(u)]));
  const line = mp.isAttackModel ? s.state.yourAtk : s.state.yourDef;
  const { depletion, freshMin } = mp.params;
  return mp.hand.map((u) => ({
    id: u.id,
    name: u.name ?? u.role,
    called: calls(u.name ?? u.role),
    faceId: s.friendly.roster.find((p) => p.name === u.name)?.faceId,
    role: u.role,
    zone: u.zone,
    base: u.base,
    tired: tiredness(mp.handTags.get(u.id), there.get(u.id) ?? u.base),
    spends:
      u.id === presser
        ? spendsOf(line, u.id, pressCost(s.state.cfg), 0)
        : spendsOf(line, u.id, depletion, freshMin),
    tags: mp.handTags.get(u.id)?.tags ?? [],
    assigned: alloc[u.id] ?? null,
  }));
}

const tenths = (p: number | null): number | null => (p === null ? null : inTen(p));

const ZONE_ORDER: readonly string[] = ["LEFT", "CENTRE", "EDGE"];

function headOf(t: Threat): { head: string; called: string } {
  if (t.id === "surge") return { head: "LATE RUN", called: "late run" };
  if (!t.from) return { head: t.zone, called: t.zone.toLowerCase() };
  return t.zone === "CENTRE"
    ? { head: "INSIDE", called: "inside run" }
    : { head: "WIDE", called: "wide run" };
}

function houseLine(s: Session, mp: MatchdayPossession): string | null {
  for (const t of mp.effThreats) {
    const where = headOf(t).called;
    for (const tag of mp.threatTags.get(t.id)?.tags ?? []) {
      if (tag.name === MEMORY_TAG)
        return `You came in by the ${where} last time: they stand ${tag.value} firmer there.`;
      if (tag.name === STAR_TAG && s.state.cfg.house?.star)
        return `${lastName(s.state.cfg.house.star.name)} is on for them: ${tag.value} more in the ${where}.`;
    }
  }
  return null;
}

function flatOf(at: MatchdayPossession): number | null {
  const lanes = [null, ...at.effThreats.map((t) => t.id)];
  let said: number | null = null;
  for (let n = 0; n < lanes.length ** at.hand.length; n++) {
    const alloc: Allocation = {};
    let rest = n;
    for (const u of at.hand) {
      alloc[u.id] = lanes[rest % lanes.length] ?? null;
      rest = Math.floor(rest / lanes.length);
    }
    const { holds, wrongFooted } = matchdayOdds(at, alloc).breakdown;
    const right = inTen(holds.odds);
    said ??= right;
    if (right !== said || (wrongFooted.p > 0 && inTen(wrongFooted.odds) !== said)) return null;
  }
  return said;
}

function planOf(
  s: Session,
  mp: MatchdayPossession,
  alloc: Allocation,
  { arrival }: { arrival: PossessionArrival },
): PlanView {
  const at = withArrival(mp, arrival);
  const answers = at.hand.map((u) => ({
    id: u.id,
    label: u.role,
    zone: u.zone,
    value: effValue(u),
  }));

  const rules = mp.isAttackModel ? allocParamsOf(mp.params) : DEFAULT_ALLOC_PARAMS;
  const lands = resolveAllocation(at.effThreats, answers, alloc, rules).threats;
  const { holds, wrongFooted } = matchdayOdds(at, alloc).breakdown;
  const from = laneOdds(at, alloc);

  const inOrder = [...at.effThreats].sort(
    (a, b) => ZONE_ORDER.indexOf(a.zone) - ZONE_ORDER.indexOf(b.zone),
  );
  const sent = (t: Threat) => answers.filter((a) => alloc[a.id] === t.id);
  const alone = (t: Threat) => sent(t).reduce((sum, a) => sum + zoneValue(a, t, rules), 0);
  return {
    house: houseLine(s, mp),
    lanes: inOrder.map((t) => {
      const l = lands.find((o) => o.id === t.id);
      return {
        id: t.id,
        zone: t.zone,
        label: laneName(t),
        ...headOf(t),
        from: t.from ?? null,
        men: sent(t).length,
        yours: l?.coverage ?? 0,
        together: Math.round(l?.coverage ?? 0) - alone(t),
        theirs: Math.max(0, l?.effectiveStrength ?? t.strength),
        moved: Math.round(l?.effectiveStrength ?? t.strength) - Math.round(t.strength),
        crowd: drawnBy(sent(t).length, rules),
        fromInTen: tenths(from.get(t.id) ?? null),
        scouted: t.id === mp.poss.tell,
      };
    }),
    worth: Object.fromEntries(
      answers.map((a) => [
        a.id,
        Object.fromEntries(at.effThreats.map((t) => [t.id, zoneValue(a, t, rules)])),
      ]),
    ),
    rightInTen: inTen(holds.odds),
    wrongInTen: mp.isBreak && wrongFooted.p === 0 ? null : inTen(wrongFooted.odds),
    flat: flatOf(at),
  };
}

export const CLUB_CARD = CLUB_CARD_NAME;

function chips(s: Session, phase: PhaseName): CardChipView[] {
  const calls = callsOf(s);
  return s.hand.map((c) => {
    const full = c.playerName ?? CLUB_CARD;
    return {
      id: c.id,
      band: c.band,
      value: c.value,
      effective: effectiveValue(c, phase, "attack", 0),
      offPhase: !atHome(c.band, phase, "attack"),
      playerName: full,
      shortName: c.playerName ? calls(full) : "The club",
      selected: s.selected.includes(c.id),
      spent: s.build.includes(c.id),
    };
  });
}

function commitOf(cards: readonly Card[], phase: PhaseName): CommitView {
  const c = combo(cards);
  return {
    count: cards.length,
    max: V3.MAX_COMMIT,
    value: commitValue(cards, phase, "attack", 0),
    comboKind: c.kind,
    comboBonus: c.bonus,
  };
}

const pick = (hand: readonly Card[], ids: readonly string[]): Card[] =>
  hand.filter((c) => ids.includes(c.id));

function arrivalOf(s: Session, ids: readonly string[]): number {
  return buildArrival(
    pick(s.hand, ids),
    s.friendly.cfg.matchday.theirDefBase,
    0,
    s.friendly.cfg.matchday.yourFormationTags,
    duelRule(s.friendly.cfg.matchday),
  );
}

export function arrivalNow(s: Session): number {
  return arrivalOf(s, s.build);
}

function arrivalTagsOf(s: Session): NumberTag[] {
  const tags = s.friendly.cfg.matchday.yourFormationTags ?? [];
  return tags
    .filter((t) => t.target.kind === "build" || t.target.kind === "arrival")
    .map((t) => ({ name: t.name, value: t.value }));
}

function pushPrice(
  s: Session,
  pushIds: readonly string[],
): { odds: PushGoalOdds; alloc: Allocation } {
  return pushCeiling(s.state, { hand: s.hand, build: s.build, push: pushIds });
}

function pushAhead(s: Session, build: readonly string[]): { bare: number; best: number } {
  const from = { hand: s.hand, build };
  const open = pushCeiling(s.state, { ...from, push: [] });
  const duel = bestPushGoal(s.state, { ...from, boxAlloc: open.alloc });
  return {
    bare: open.odds.goalP,
    best: pushCeiling(s.state, { ...from, push: duel.ids }).odds.goalP,
  };
}

function counterExposure(
  s: Session,
  mp: MatchdayPossession,
  pushIds: readonly string[],
): CounterView {
  const forward = s.build.length + pushIds.length;
  const out = matchdayDirector(s.state, mp.side, {
    goal: false,
    attackerForward: forward,
    isBreak: mp.isBreak,
    bigMoment: mp.bigMoment,
  }).counterOut;

  if (out) {
    const men = out.extraMen === 1 ? "an extra man" : `${out.extraMen} extra men`;
    return {
      forward,
      armed: true,
      extraMen: out.extraMen,
      line: `Lose the duel and they break at once with ${men}.`,
    };
  }

  const why =
    forward < 2
      ? forward === 1
        ? "only one man is upfield"
        : "nobody is upfield"
      : mp.isBreak
        ? "this is already the break"
        : s.state.refractory > 0
          ? "one came just now"
          : s.state.breaks >= MAX_BREAKS
            ? "both breaks are spent"
            : "they are not set for it";
  return {
    forward,
    armed: false,
    extraMen: 0,
    line: `Lose the duel, and no break comes: ${why}.`,
  };
}

function pressGives(s: Session, mp: MatchdayPossession): string {
  const forward = pressMan(s.state, mp)
    ? Math.max(mp.oppForward, CHOICES.PRESS_BREAK)
    : mp.oppForward;
  const out = matchdayDirector(s.state, mp.side, {
    goal: false,
    attackerForward: forward,
    isBreak: mp.isBreak,
    bigMoment: mp.bigMoment,
  }).counterOut;
  return out
    ? "Win it up there and you break at once."
    : "Win it up there and their attack is over.";
}

export function bestPush(
  remaining: readonly Card[],
  arrival: number,
  theirDefBase: number,
  rule?: DuelRule,
): { p: number; ids: string[] } {
  let best = { p: breakDuelP([], arrival, theirDefBase, 0, rule), ids: [] as string[] };
  const walk = (start: number, chosen: Card[]): void => {
    if (chosen.length > 0) {
      const p = breakDuelP(chosen, arrival, theirDefBase, 0, rule);
      if (p > best.p) best = { p, ids: chosen.map((c) => c.id) };
    }
    if (chosen.length === V3.MAX_COMMIT) return;
    for (let i = start; i < remaining.length; i++) walk(i + 1, [...chosen, remaining[i]]);
  };
  walk(0, []);
  return best;
}

export function view(s: Session): MatchView {
  switch (s.rung) {
    case "pre-kickoff":
      return preKickoff(s);
    case "full-time":
      return fullTime(s);
    case "half-time":
      return halfTime(s);
    case "verdict":
      return verdict(s);
    default:
      return rungView(s);
  }
}

function houseToday(s: Session): PreKickoffView["house"] {
  const rule = s.state.cfg.house;
  const words = HOUSE_WORDS[s.friendly.division ?? 0];
  if (!rule || !words) return null;
  const { startFresh, star } = rule;
  const line = startFresh
    ? startFresh.you
      ? "You have travelled: your men start with the road in their legs."
      : "They have travelled: their men start with the road in their legs."
    : star
      ? `At half-time they send on ${star.name}: ${star.value} more in the ${star.zone.toLowerCase()}.`
      : words.line;
  return { name: words.name, line };
}

function preKickoff(s: Session): PreKickoffView {
  const f = s.friendly;
  const roleWord = (band: string): string =>
    band === "GK" ? "keeper" : band === "DEF" ? "back" : band === "MID" ? "midfield" : "forward";
  return {
    rung: "pre-kickoff",
    youId: f.you.id,
    themId: f.them.id,
    you: f.you.name,
    yourShort: f.you.short,
    them: f.them.name,
    theirShort: f.them.short,
    division: `Division ${f.you.division}`,
    blurb: f.them.blurb,
    way: theirWay(f.cfg.matchday),
    seed: f.seed,
    formation: f.formation,
    shape: f.shape,
    formationTags: f.formationTags,
    xi: f.fielded.map((p) => ({
      name: p.name,
      band: p.pos,
      level: p.level,
      role: roleWord(p.pos),
    })),
    keeper: { name: f.yourKeeper.name, level: f.yourKeeper.level },
    theirKeeper: { name: f.theirKeeper.name, level: f.theirKeeper.level },
    deckSize: f.deck.length,
    bandMix: f.bandMix,
    kickoff: s.state.kickoff,
    attacksEach: SCHEDULED_POSSESSIONS / 2,
    house: houseToday(s),
  };
}

function rungView(s: Session): BuildView | BreakView | BoxView | DefendView {
  const mp = currentPossession(s.state);
  if (!mp) throw new Error("a rung was asked for at full time");
  const head = header(s, mp);
  const lane = lanes(mp);
  const read = scout(mp);
  const keeper = {
    name: mp.keeper.name,
    effInTen: inTen(mp.keeperEff),
  };

  const calls = callsOf(s);

  if (s.rung === "defend") {
    const { rules } = s.state.cfg;
    const pressed = arriveOdds({ rules }, true);
    const held = arriveOdds({ rules }, false);

    const standing = allocAsPlayed(s.state, mp, {
      kind: "defend",
      press: s.press,
      boxAlloc: s.alloc,
    });
    const goes = pressMan(s.state, mp);
    const presser = goes ? { id: goes.id, called: calls(goes.name ?? goes.role) } : null;

    const settled: PossessionArrival = {
      handEdge: 0,
      shape: mp.bigMoment ? { name: "Settled build-up", value: 1 } : null,
    };
    return {
      rung: "defend",
      header: head,
      plan: planOf(s, mp, standing, { arrival: settled }),
      lanes: lane,
      scout: read,
      men: men(s, mp, standing, { arrival: settled }, calls, presser?.id ?? null),
      press: s.press,
      presser,
      pressLine: pressGives(s, mp),
      holdReachInTen: inTen(held),
      pressReachInTen: inTen(pressed),
      pressCostLine: presser
        ? `${presser.called} leaves the box to do it, and it takes ${pct(pressCost(s.state.cfg))}% off his legs. A press fouls more often, in the box too.`
        : `Pressing takes ${pct(V3.PRESS_FATIGUE)}% off your back line's legs.`,
      keeper,
    };
  }

  if (s.rung === "build") {
    const selected = pick(s.hand, s.selected);
    const push = pushAhead(s, s.selected);
    return {
      rung: "build",
      header: head,
      lanes: lane,
      scout: read,
      hand: chips(s, "BUILD"),
      commit: commitOf(selected, "BUILD"),
      pressure: V3.buildPressure(s.friendly.cfg.matchday.theirDefBase),
      arrival: arrivalOf(s, s.selected),
      arrivalTags: arrivalTagsOf(s),
      arrivalFloor: V3.ARR_LO,
      arrivalCeiling: duelRule(s.friendly.cfg.matchday).top,
      keptCount: savedCards(s.hand, new Set(s.selected)).length,
      pushBareInTen: inTen(push.bare),
      pushInTen: inTen(push.best),
      crossInTen: inTen(
        bankOdds(s.state, savedCards(s.hand, new Set(s.selected)), arrivalOf(s, s.selected)).p,
      ),
    };
  }

  const arrival = arrivalOf(s, s.build);
  const committed = new Set(s.build);
  const remaining = savedCards(s.hand, committed);
  const selected = pick(s.hand, s.selected);

  if (s.rung === "break") {
    const saved = savedCards(s.hand, new Set([...s.build, ...s.selected]));

    const cross = bankOdds(s.state, remaining, arrival);
    const bankChance = cross.p;
    const { odds: price, alloc } = pushPrice(s, s.selected);

    const best = bestPushGoal(s.state, { hand: s.hand, build: s.build, boxAlloc: alloc });
    return {
      rung: "break",
      header: head,
      lanes: lane,
      scout: read,
      hand: chips(s, "BREAK"),
      commit: commitOf(selected, "BREAK"),
      arrival,
      arrivalTags: arrivalTagsOf(s),
      odds: {
        bankP: bankChance,
        bankInTen: inTen(bankChance),
        bankTags: cross.tags,
        crossesSeen: cross.timesCrossed,
        pushP: price.goalP,
        pushInTen: inTen(price.goalP),
        pushDuelP: price.duelP,
        pushDuelInTen: inTen(price.duelP),
        pushBoxP: price.boxP,
        pushBoxInTen: inTen(price.boxP),
        bestPushP: best.odds.goalP,
        bestPushInTen: inTen(best.odds.goalP),
        counter: counterExposure(s, mp, s.selected),
        bankIsCorrect: bankIsEvCorrect(bankChance, best.odds.goalP),
        stake: stakeLine(s),
      },
      savedValue: saved.reduce((t, c) => t + c.value, 0),
      savedCount: saved.length,
    };
  }

  const saved = savedCards(s.hand, new Set([...s.build, ...s.selected]));
  const edge = boxEdge(saved, arrival);
  const forward = mp.hand.filter((u) => s.alloc[u.id] != null).length;
  const back = matchdayDirector(s.state, mp.side, {
    goal: false,
    attackerForward: forward,
    isBreak: mp.isBreak,
    bigMoment: mp.bigMoment,
  }).counterOut;
  return {
    rung: "box",
    header: head,
    duelInTen: inTen(pushPrice(s, s.selected).odds.duelP),
    plan: planOf(s, mp, s.alloc, { arrival: edge }),
    exposed: { armed: back !== null, extraMen: back?.extraMen ?? 0, forward },
    lanes: lane,
    scout: read,
    men: men(s, mp, s.alloc, { arrival: edge }, calls),
    arrival,
    arrivalTags: arrivalTagsOf(s),
    edge: edge.handEdge,
    edgeCap: V3.EDGE_CAP,
    shapeTag: edge.shape,
    savedCount: saved.length,
    savedValue: saved.reduce((t, c) => t + c.value, 0),
    keeper,
  };
}

const OUTCOME_HEADLINE: Record<MarriedResult["outcome"], string> = {
  box: "No goal",
  turnover: "Turned over",
  bank: "The cross, no goal",
  fold: "Recycled",
};

function theirScorer(s: Session, scorer: string | null, before = ""): string {
  const { name, short } = s.friendly.them;
  if (!scorer || !rivalLead(scorer)) return scorer ?? (before ? "Their man" : short);
  return before + theirMan(name, scorer);
}

function verdictLine(
  s: Session,
  mp: MatchdayPossession,
  result: MarriedResult,
  ending: Ending | null = null,
): string {
  const sp = result.setPiece;
  if (result.goal) {
    const named =
      mp.side === "you" ? (result.scorer ?? "Your man") : theirScorer(s, result.scorer, "their ");
    const who = named.charAt(0).toUpperCase() + named.slice(1);
    if (sp?.penalty) return `${who} scores from the spot.`;
    if (sp?.freeKick?.choice === "direct") return `${who} scores direct from the free kick.`;

    if (sp?.freeKick?.choice === "delivery") {
      return `${who} scores, from the free kick swung in.`;
    }
    if (sp?.foul.restart === "quick") {
      return `${who} scores off the quick free kick.`;
    }
    if (sp?.freeKick?.choice === "short") return `${who} scores, worked short off the free kick.`;
    if (fromTheFlag(result)) return `${who} scores from the corner.`;
    return `${who} scores.`;
  }
  if (sp?.penalty) {
    if (!sp.penalty.read)
      return `${mp.isAttackModel ? "Your" : "Their"} penalty goes wide of the post.`;
    return mp.isAttackModel
      ? "Your penalty is saved. Their keeper went the right way."
      : "Your keeper went the right way, and saves the penalty.";
  }
  if (sp?.freeKick?.choice === "direct") {
    return "The free kick clears the wall and goes past the post.";
  }
  if (sp?.freeKick?.choice === "delivery") {
    return "The free kick is swung in and headed away.";
  }
  if (sp?.foul.restart === "quick" || sp?.freeKick?.choice === "short") {
    const short = sp.freeKick?.choice === "short" ? "The free kick is worked short. " : "";
    return `${short}${endingLine(mp.isAttackModel, result, ending)}`;
  }
  if (sp && sp.foul.restart === null) {
    if (!sp.foul.offensive) return "The foul stops it, and the ball goes back the other way.";
    return mp.isAttackModel
      ? "You give a free kick away, and the move is over."
      : "They foul your man, and the move is over.";
  }
  if (result.outcome === "fold") return "You recycle it and reset the shape.";
  if (result.outcome === "bank") return "The cross comes to nothing.";
  if (result.duelWon === false) {
    if (mp.isAttackModel) return "You lose the duel, and they come away with it.";
    return ending?.mech === "press-strip"
      ? "You win the ball back high."
      : "You win the ball back before they reach the box.";
  }
  return endingLine(mp.isAttackModel, result, ending);
}

export interface Ending {
  readonly mech: string;

  readonly post: boolean;
  readonly man: string | null;
}

function endingLine(mine: boolean, result: MarriedResult, ending: Ending | null): string {
  const keeper = mine ? "Their keeper" : "Your keeper";
  if (fromTheFlag(result)) {
    const dealt =
      ending?.mech === "claim"
        ? `${keeper} takes the corner out of the air.`
        : ending?.mech === "punch"
          ? `${keeper} punches the corner away.`
          : "The corner is headed clear.";
    return `The shot goes behind for a corner. ${dealt}`;
  }
  const man = ending?.man ?? null;
  switch (ending?.mech) {
    case "save":
      return `${keeper} saves it.`;
    case "tip-wide":
      return `${keeper} tips it past the post.`;
    case "block":
      return man ? `${man} shoots, and it is blocked.` : "The shot is blocked.";
    case "great-block":
      return man ? `${man} blocks the shot.` : "Your line blocks the shot.";
    case "off-target":
    case "miss": {
      const who = mine ? (man ?? "Your man") : null;
      if (ending.post) return who ? `${who} hits the post.` : "They hit your post.";
      return who ? `${who} shoots wide.` : "They shoot wide.";
    }
    default:
      return mine ? "The chance is gone." : "Your line holds.";
  }
}

function fromTheFlag(result: MarriedResult): MarriedResult["corner"] {
  return result.corner?.from === "corner" ? result.corner : null;
}

export function callLine(
  s: Session,
  made: (Pick<Built, "mp"> & { readonly play: MarriedPlay }) | null = s.last,
): string | null {
  if (!made) return null;
  const { mp, play } = made;
  const among = callsOf(s);
  const nameOf = (m: { name?: string; role: string }): string => among(m.name ?? m.role);
  const placed = (alloc: Readonly<Record<string, string | null | undefined>>): string =>
    mp.hand
      .filter((m) => alloc[m.id] != null)
      .map((m) => {
        return `${nameOf(m)} ${wayWord(mp, alloc[m.id])}`;
      })
      .join(", ");
  if (play.kind === "defend") {
    const men = placed(allocAsPlayed(s.state, mp, play)) || "nobody in the box";
    const went = play.press ? pressMan(s.state, mp) : null;
    return `Your call: ${men}.${went ? ` ${nameOf(went)} goes to press.` : ""}`;
  }
  if (play.breakChoice === "bank") return "Your call: bank the cross, your best card kept for it.";
  const cards = (n: number): string => (n === 0 ? "no card" : n === 1 ? "one card" : `${n} cards`);
  const men = placed(play.boxAlloc) || "nobody in the box";
  return `Your call: ${cards(play.build.length)} up the pitch, ${cards(play.push.length)} in the duel. ${men.charAt(0).toUpperCase()}${men.slice(1)}.`;
}

function whyLine(s: Session, last: NonNullable<Session["last"]>): string {
  const { mp, play } = last;
  const next = isFullTime(s.state) ? null : currentPossession(s.state);
  const breaks = next?.isBreak === true && next.side !== mp.side && last.result.outcome !== "fold";
  if (!breaks || last.result.outcome === "bank") return choiceLine(s, last);
  return `${choiceLine(s, last)}${play.kind === "attack" ? " Now they break." : " Now you break."}`;
}

const CORNER_CLEARED = " Then a corner, cleared.";

function choiceLine(s: Session, last: NonNullable<Session["last"]>): string {
  const { mp, play, result } = last;
  const among = callsOf(s);

  const quick = result.setPiece?.foul.restart === "quick" && !result.setPiece.penalty;
  const short = result.setPiece?.freeKick?.choice === "short" && !result.setPiece.penalty;
  const runsOn = quick || short;
  if (result.setPiece && !runsOn) return whistleLine(last, result.setPiece);
  if (result.outcome === "fold")
    return "You recycled it. No shot, and your men got their breath back.";
  if (result.outcome === "bank") {
    return "One ball in, no duel, and nobody to place. Your men got their breath back.";
  }
  if (play.kind === "attack") {
    if (result.duelWon === false && !runsOn) {
      const sent = mp.hand.filter((m) => play.boxAlloc[m.id] != null).length;
      return sent === 0
        ? "You lost the duel, and it ended there."
        : `You lost the duel, so ${sent === 1 ? "the man" : "the men"} you sent never got ${sent === 1 ? "a" : "their"} chance.`;
    }
  } else if (result.duelWon === false && !runsOn) {
    const went = play.press ? pressMan(s.state, mp) : null;
    const who = went ? among(went.name ?? went.role) : "Your line";
    return `${who} won it back before they reached the box.`;
  }
  const alloc = play.kind === "defend" ? allocAsPlayed(s.state, mp, play) : play.boxAlloc;
  const zoneOf = (id: string) => wayWord(mp, id);
  const sentTo = (id: string) => {
    const men = mp.hand.filter((m) => alloc[m.id] === id).map((m) => among(m.name ?? m.role));
    return men.length === 3 ? "all three" : men.join(" and ");
  };
  const zone = zoneOf(mp.poss.intent);
  const read = mp.poss.tell === mp.poss.intent;
  const flag = fromTheFlag(result);

  const after = flag?.goal ? " Then the corner went in." : flag ? CORNER_CLEARED : "";
  if (play.kind === "attack") {
    const foul = quick
      ? "Fouled in the duel, you took it quickly. "
      : short
        ? "Fouled, you worked it short. "
        : "";
    const lead = `${foul}${
      read
        ? `They guarded the ${zone}, as scouted`
        : `The scout was wrong: they guarded the ${zone}`
    }`;

    const { way } = wayTaken(s.state.cfg, mp, play, result);
    if (!way) {
      const sent = mp.hand.some((m) => alloc[m.id] != null);
      return `${lead}. ${sent ? "Nobody you sent got free." : "You sent nobody in."}${after}`;
    }
    const men = sentTo(way);
    if (way === mp.poss.intent) {
      return `${lead}, and you came that way too, with ${men}.${after}`;
    }
    return `${lead}. You came in by the ${zoneOf(way)}, with ${men}.${after}`;
  }
  const lead = read
    ? `The shot came from the ${zone}, as scouted.`
    : `The scout was wrong: the shot came from the ${zone}.`;
  const there = sentTo(mp.poss.intent);
  const went = play.press ? pressMan(s.state, mp) : null;
  const who = went ? among(went.name ?? went.role) : "You";
  const how = runsOn ? ` ${who} gave a free kick away.` : went ? ` They played round ${who}.` : "";
  if (there === "") {
    const late = sentTo("surge");
    return `${lead} ${late ? `You had ${late} on the late run.` : "You had nobody placed there."}${how}${after}`;
  }
  return `${lead} You had ${there} there.${how}${after}`;
}

function whistleLine(
  last: NonNullable<Session["last"]>,
  sp: NonNullable<MarriedResult["setPiece"]>,
): string {
  const { mp, play } = last;
  const mine = play.kind === "attack";
  if (sp.penalty) {
    return mine
      ? "You got into the box, and they brought your man down."
      : "They got into the box, and your line brought their man down.";
  }
  if (sp.freeKick) {
    const direct = sp.freeKick.choice === "direct";
    if (mine)
      return `Fouled in the duel, you ${direct ? "went for goal from the free kick" : "swung the free kick in"}.`;
    return `You fouled them on the way up, and they ${direct ? "went for goal from it" : "swung the free kick in"}.`;
  }
  const whose = sp.foul.offensive === mine ? "Your man" : "Their man";
  if (!mine) return `${whose} fouled before they reached the box, and it ended there.`;
  const sent = mp.hand.filter((m) => play.boxAlloc[m.id] != null).length;
  if (sent === 0) return `${whose} fouled in the duel, and it ended there.`;
  return `${whose} fouled in the duel, so ${sent === 1 ? "the man" : "the men"} you sent never got ${sent === 1 ? "a" : "their"} chance.`;
}

function wayWord(mp: MatchdayPossession, id: string | null | undefined): string {
  if (id === "surge") return "late run";
  const threat = mp.effThreats.find((t) => t.id === id);
  return threat ? headOf(threat).called : "centre";
}

function lastName(full: string): string {
  return full.trim().split(/\s+/).pop() ?? full;
}

function callsOf(s: Session): (full: string) => string {
  return namedAmong(deckInPlay(s.friendly.cfg, s.state).flatMap((c) => c.playerName ?? []));
}

export function namedAmong(men: readonly string[]): (full: string) => string {
  const all = [...new Set(men.map((m) => m.trim()))];
  return (full) => {
    const own = full.trim();
    const last = lastName(own);
    const kin = all.filter((m) => m !== own && lastName(m) === last);
    if (kin.length === 0 || own === last) return last;
    const initial = own.charAt(0);
    return kin.some((m) => m.charAt(0) === initial)
      ? `${own.split(/\s+/)[0]} ${last}`
      : `${initial}. ${last}`;
  };
}

function verdict(s: Session): VerdictView {
  const last = s.last;
  if (!last) throw new Error("a verdict was asked for before a possession was played");
  const { mp, result } = last;
  const truth = nameIn(mp, mp.poss.intent);
  const said = nameIn(mp, mp.poss.tell);
  const right = mp.poss.tell === mp.poss.intent;
  const receipt: ReceiptRow[] = [];

  if (mp.isAttackModel && result.duelP !== null && result.duelPip !== null) {
    receipt.push({
      kind: "duel",
      label: "The duel",
      p: result.duelP,
      inTen: inTen(result.duelP),
      drawn: result.duelPip,
      won: result.duelWon === true,
      ...(result.setPiece && !result.setPiece.foul.offensive ? { fouled: true as const } : {}),
    });
  }
  if (!mp.isAttackModel && result.duelP !== null) {
    const press = last.play.kind === "defend" && last.play.press;
    receipt.push(wayUpRow(s.state.cfg, press, result.duelWon === true, result.outcome === "box"));
  }
  if (result.outcome === "bank") {
    receipt.push({
      kind: "flat",
      label: "The cross",
      p: result.scoredP,
      inTen: inTen(result.scoredP),
      hit: result.goal,
      note: crossNote(result.goal, result.arrival),
    });
  }

  if (result.receipt) {
    const sp = result.setPiece;
    receipt.push({
      kind: "box",

      label: sp?.penalty
        ? "The spot kick"
        : sp?.freeKick?.choice === "direct"
          ? "The free kick"
          : sp?.freeKick?.choice === "delivery"
            ? "The free kick, swung in"
            : "The shot",
      p: result.receipt.trueP,
      shown: result.receipt.shownBlend,
      inTen: result.receipt.pipCount,
      drawn: result.receipt.drawnPip,
      goal: result.receipt.goal,
    });
  }

  const flag = fromTheFlag(result);
  if (flag) {
    const beat = flag.second ?? flag.first;
    const keeper = mp.isAttackModel ? "Their keeper" : "Your keeper";
    receipt.push({
      kind: "flat",
      label: "The corner",
      p: beat.trueP,
      inTen: beat.pipCount,
      hit: flag.goal,
      note: flag.goal
        ? `${mp.isAttackModel ? (flag.scorer ?? CLUB_CARD) : theirScorer(s, flag.scorer)} headed it in.`
        : beat.outcome === "claim"
          ? `${keeper} claimed it.`
          : beat.outcome === "punch"
            ? `${keeper} punched it clear.`
            : "Headed clear.",
    });
  }

  return {
    rung: "verdict",
    header: { ...header(s, mp), minute: `${last.minute}'` },
    outcome: result.outcome,
    headline: OUTCOME_HEADLINE[result.outcome],
    line: verdictLine(s, mp, result, last.ending),
    why: whyLine(s, last),
    scout: { said, truth, right },
    receipt,
    goal: result.goal,
    mine: mp.isAttackModel,
    scorer: result.scorer,
    atFullTime: isFullTime(s.state),
  };
}

function starComesOn(s: Session): string | null {
  const star = s.state.cfg.house?.star;
  return star
    ? `They send on ${lastName(star.name)}: ${star.value} more in the ${star.zone.toLowerCase()}.`
    : null;
}

function halfTime(s: Session): HalfTimeView {
  const v = halfTimeVerdict(s.state);
  return {
    rung: "half-time",
    header: {
      badge: "Half time",
      side: "you",
      isBreak: false,

      minute: `${halfEndMinute(1)}'`,
      half: 1,
      you: s.friendly.you.short,
      them: s.friendly.them.short,
      scoreYou: v.scoreYou,
      scoreThem: v.scoreThem,
      last: false,
      lastBut: false,
    },
    headline: "Half time",
    line: v.line,
    yourSub: s.halfTimeSub,
    choices: s.halfTimeDecided ? [] : s.halfTimeChoices.map((c) => ({ ...c })),
    star: starComesOn(s),
    decided: s.halfTimeDecided,
    reads: { ...s.reads },
    xg: { ...s.xg },
  };
}

export function goalTag(entry: MatchdayLogEntry): string {
  if (entry.counterActive) return "(on the break)";
  if (entry.big) return "(the big push)";
  return "";
}

function stakeLine(s: Session): string {
  const left = scheduledLeft(s.state);
  const you = s.state.scoreYou;
  const them = s.state.scoreThem;

  const remaining =
    left === 0 ? "Last of it." : left === 1 ? "One scheduled left." : `${left} scheduled left.`;

  const asItStands =
    you > them
      ? them === 0 && you >= 3
        ? "As it stands, you are out of sight."
        : "As it stands, the win."
      : you < them
        ? "As it stands, nothing."
        : "As it stands, a point.";

  return `${remaining} ${asItStands}`;
}

function scorersOf(goals: readonly GoalLineView[], side: "you" | "them"): string[] {
  const minutes = new Map<string, string[]>();
  for (const g of goals)
    if (g.side === side) minutes.set(g.scorer, [...(minutes.get(g.scorer) ?? []), g.minute]);

  const short = (who: string): string =>
    who === CLUB_CARD
      ? who
      : who.replace(/^the /, "").replace(/^(\p{Lu})\p{Ll}\S* /u, side === "you" ? "$1. " : "$&");
  return [...minutes].map(([who, at]) => `${short(who)} ${at.join(", ")}`);
}

function turnLine(s: Session, ft: FullTimeSummary): string | null {
  const end = Math.sign(ft.scoreYou - ft.scoreThem);

  const theirs = ft.goals.filter((g) => g.side === (end > 0 ? "you" : "them"));
  const goal =
    end === 0 ? ft.goals[ft.goals.length - 1] : theirs[Math.min(ft.scoreYou, ft.scoreThem)];

  const tell = (index: number, what: string) =>
    `${what} in the ${ordinal(s.minutes.get(index) ?? 0)}. ${(s.told.get(index) ?? "").replace(CORNER_CLEARED, "")}`.trim();
  if (goal) {
    return tell(goal.index, end > 0 ? "You won it" : end < 0 ? "They won it" : "It was levelled");
  }
  const best = s.results.reduce(
    (at, r, i) => (r.scoredP > (s.results[at]?.scoredP ?? -1) ? i : at),
    0,
  );
  const chance = s.results[best];
  if (!chance || inTen(chance.scoredP) === 0) return null;
  const whose =
    s.plays[best]?.kind === "attack" ? "Your best chance came" : "Their best chance came";
  return tell(best, whose);
}

function fullTime(s: Session): FullTimeView {
  const ft: FullTimeSummary = fullTimeSummary(s.state);
  const goalLines = ft.goals.map((g) => {
    const scorer = g.side === "you" ? (g.scorer ?? CLUB_CARD) : theirScorer(s, g.scorer);
    return {
      minute: `${s.minutes.get(g.index) ?? 0}'`,
      side: g.side,
      scorer,
      tag: goalTag(g),
      score: `${g.scoreYou}–${g.scoreThem}`,
      look: lookOf(s.friendly, s.state, scorer, g.side === "you"),
    };
  });
  return {
    rung: "full-time",
    youId: s.friendly.you.id,
    themId: s.friendly.them.id,
    you: s.friendly.you.name,
    them: s.friendly.them.name,
    headline: ft.headline,
    paper: fullTimeLine({
      scoreYou: ft.scoreYou,
      scoreOpp: ft.scoreThem,
      goals: ft.goals.map((g) => ({
        side: g.side,
        scorer: g.scorer,
        minute: s.minutes.get(g.index) ?? 0,
        counter: g.counterActive,
      })),
      youName: s.friendly.you.id === YOU_ID ? "The Wick" : s.friendly.you.name,
      oppName: s.friendly.them.name,
      derby: isSallowDerby(s.friendly.you.id, s.friendly.them.id),
      division: s.friendly.division ?? s.friendly.you.division,
      home: s.friendly.home ?? null,
      seed: s.friendly.seed,
    }),
    result: ft.result,
    scoreYou: ft.scoreYou,
    scoreThem: ft.scoreThem,
    firstHalf: ft.firstHalf,
    secondHalf: ft.secondHalf,
    goals: ft.goals,
    goalLines,
    scorers: { you: scorersOf(goalLines, "you"), them: scorersOf(goalLines, "them") },
    turn: turnLine(s, ft),
    reads: { ...s.reads },
    xg: { ...s.xg },
    possessions: s.plays.length,
    seed: s.friendly.seed,
    nextSeed: nextSeed(s.friendly.seed),
  };
}
