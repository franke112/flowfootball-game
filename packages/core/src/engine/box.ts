import type {
  Allocation,
  DefenderState,
  DefenseStyle,
  FormationTag,
  IntentPossession,
  KeeperProfile,
  MatchdaySide,
  NamedUnit,
  NumberTag,
  OddsBreakdown,
  OddsParams,
  Player,
  SubPosition,
  TaggedUnit,
  Threat,
  AttackStyle,
  BoxZone,
  HouseRule,
  Weather,
} from "../types";
import {
  CHOICES,
  DEFAULT_MATCHDAY_TUNING,
  GRIND_DEPLETION,
  HALF_AT,
  KEEPER_BASE,
  KEEPER_COMMANDER_BONUS,
  KEEPER_EFF_HI,
  KEEPER_EFF_LO,
  KEEPER_PER_LEVEL,
  KEEPER_STOPPER_BONUS,
  KEEPER_TIRED_AT,
  KEEPER_TIRED_LEVEL_PENALTY,
  MAX_BREAKS,
  MAX_BREAKS_PER_HALF,
  PEAK_REFRACTORY,
  PLAYER_BASE_OFFSET,
  PLAYER_BASE_PER_LEVEL,
  SCHEDULED_POSSESSIONS,
  SPEND_STYLES,
  type SpendStyleName,
} from "./constants";
import { hashSeed, makeRng } from "../rng";
import { bigPushTag, breakTag, taggedHand, taggedShape } from "./tags";
import {
  applyDepletion,
  blendBreakdown,
  drawnPip,
  intentPosterior,
  makeOddsSequence,
  pipCount,
  possessionOdds,
} from "./odds-defence";
import {
  applyAttackDepletion,
  goalChance,
  makeAttackSequence,
  possessionAttackOdds,
} from "./odds-attack";
import { type CornerResolution, type RulesProfile, choicesLive } from "./setpiece";

export { DEFAULT_MATCHDAY_TUNING, SPEND_STYLES };
export type { SpendStyleName };

export function keeperEffect(gk: KeeperProfile): number {
  let e = KEEPER_BASE + KEEPER_PER_LEVEL * gk.level;
  if (gk.type === "STOPPER") e += KEEPER_STOPPER_BONUS;
  if (gk.type === "COMMANDER") e += KEEPER_COMMANDER_BONUS;
  return Math.max(KEEPER_EFF_LO, Math.min(KEEPER_EFF_HI, e));
}

export function keeperBend(p: number, eff: number, params: OddsParams): number {
  const span = params.clampHi - params.clampLo;
  if (span <= 1e-9) return p;
  const frac = (p - params.clampLo) / span;
  const bent = Math.max(0, Math.min(1, frac * (1 - eff)));
  return params.clampLo + span * bent;
}

export function keeperProfileOf(gk: Player): KeeperProfile {
  const tired = gk.fitness < KEEPER_TIRED_AT ? KEEPER_TIRED_LEVEL_PENALTY : 0;
  return {
    name: gk.name,
    level: Math.max(1, Math.min(5, gk.level - tired)),
    ...(gk.gkType ? { type: gk.gkType } : {}),
  };
}

export function playerBase(level: number): number {
  return Math.round(PLAYER_BASE_OFFSET + Math.max(1, Math.min(5, level)) * PLAYER_BASE_PER_LEVEL);
}

type HandSlot = { key: string; role: string; zone: string; pools: SubPosition[][] };

const DEF_SLOTS: HandSlot[] = [
  { key: "cb", role: "centre-half", zone: "CENTRE", pools: [["CB"], ["FB"], ["DM"]] },
  { key: "fb", role: "full-back", zone: "LEFT", pools: [["FB"], ["CB"]] },
  { key: "dm", role: "holding mid", zone: "EDGE", pools: [["DM"], ["CM"], ["CB"]] },
];

const ATK_SLOTS: HandSlot[] = [
  { key: "st", role: "striker", zone: "CENTRE", pools: [["ST"], ["W"]] },
  { key: "wg", role: "winger", zone: "LEFT", pools: [["W"], ["AM"]] },
  { key: "am", role: "attacking mid", zone: "EDGE", pools: [["AM"], ["CM"], ["ST"]] },
];

export const HAND_ROLE: Readonly<Record<string, string>> = Object.fromEntries(
  [...DEF_SLOTS, ...ATK_SLOTS].map((slot) => [slot.key, slot.role]),
);

const SLOT_BAND_FALLBACK: Record<string, ("DEF" | "MID" | "ATT")[]> = {
  cb: ["DEF"],
  fb: ["DEF", "MID"],
  dm: ["MID", "DEF"],
  st: ["ATT"],
  wg: ["ATT", "MID"],
  am: ["MID", "ATT"],
};

function byLevelDesc(a: Player, b: Player): number {
  return b.level - a.level;
}

function slotUnit(p: Player, slot: HandSlot): NamedUnit {
  return {
    id: slot.key,
    name: p.name,
    role: slot.role,
    zone: slot.zone,
    base: playerBase(p.level),
  };
}

export function namedHandsFromLineup(fielded: readonly Player[]): {
  def: NamedUnit[];
  atk: NamedUnit[];
} {
  const { def, atk } = pickSquad(fielded);
  return { def, atk };
}

export function benchFromLineup(
  fielded: readonly Player[],
  benchPool?: readonly Player[],
): NamedUnit[] {
  return pickSquad(fielded, benchPool).bench;
}

function pickSquad(
  fielded: readonly Player[],
  benchPool?: readonly Player[],
): { def: NamedUnit[]; atk: NamedUnit[]; bench: NamedUnit[] } {
  const outfield = [...fielded].filter((p) => p.pos !== "GK").sort(byLevelDesc);
  const all = [...fielded].sort(byLevelDesc);
  const bandPool = (band: string) => all.filter((p) => p.pos === band);
  const subPool = (subs: SubPosition[]) =>
    outfield.filter((p) => p.subPos && subs.includes(p.subPos));
  const used = new Set<string>();

  const poolsFor = (slot: HandSlot): Player[][] => [
    ...slot.pools.map(subPool),
    ...(SLOT_BAND_FALLBACK[slot.key] ?? []).map(bandPool),
  ];

  const take = (pools: Player[][], fallbackRole: string): Player => {
    for (const pool of [...pools, all]) {
      const p = pool.find((x) => !used.has(x.id));
      if (p) {
        used.add(p.id);
        return p;
      }
    }
    for (const pool of pools) if (pool[0]) return pool[0];
    return { name: fallbackRole, level: 2 } as Player;
  };

  const starters = [...DEF_SLOTS, ...ATK_SLOTS].map((slot) => ({
    slot,
    player: take(poolsFor(slot), slot.role),
  }));

  const benchAll = benchPool ? benchPool.filter((p) => p.pos !== "GK").sort(byLevelDesc) : all;
  const benchBand = (band: string) => benchAll.filter((p) => p.pos === band);
  const benchSub = (subs: SubPosition[]) =>
    benchAll.filter((p) => p.pos !== "GK" && p.subPos && subs.includes(p.subPos));
  const benchFor = (slot: HandSlot): NamedUnit | null => {
    const pools: Player[][] = [
      ...slot.pools.map(benchSub),
      ...(SLOT_BAND_FALLBACK[slot.key] ?? []).map(benchBand),
      benchAll,
    ];
    for (const pool of pools) {
      const p = pool.find((x) => x.id != null && !used.has(x.id));
      if (p) {
        used.add(p.id);
        return { ...slotUnit(p, slot), id: `sub-${slot.key}` };
      }
    }
    return null;
  };
  const bench = [...DEF_SLOTS, ...ATK_SLOTS]
    .map(benchFor)
    .filter((u): u is NamedUnit => u !== null);

  return {
    def: starters.slice(0, 3).map(({ slot, player }) => slotUnit(player, slot)),
    atk: starters.slice(3).map(({ slot, player }) => slotUnit(player, slot)),
    bench,
  };
}

export type MatchdayConfig = {
  yourName: string;
  oppName: string;
  oppShort: string;

  theirAttackStyle: DefenseStyle;

  theirDefenceStyle: AttackStyle;

  yourDefHand: NamedUnit[];
  yourAtkHand: NamedUnit[];
  theirAtkBase: number;
  theirDefBase: number;
  yourGK: KeeperProfile;
  theirGK: KeeperProfile;

  kickoff?: MatchdaySide;
  counterScale: number;
  counterMax: number;
  theirSpendStyle?: SpendStyleName;
  grindDepletion?: number;

  yourBench?: NamedUnit[];

  yourFormationTags?: readonly FormationTag[];

  weather?: Weather;

  rules?: RulesProfile;

  house?: HouseRule;
  defParams: OddsParams;
  atkParams: OddsParams;
  seed: number;
};

export function spendStyleOf(cfg: MatchdayConfig): (typeof SPEND_STYLES)[SpendStyleName] {
  return SPEND_STYLES[cfg.theirSpendStyle ?? "balanced"];
}

export type MatchdayLogEntry = {
  index: number;
  side: MatchdaySide;
  half: 1 | 2;
  scorer: string | null;
  goal: boolean;
  big: boolean;
  counterActive: boolean;
  scoreYou: number;
  scoreThem: number;
};

export type MatchdayState = {
  cfg: MatchdayConfig;
  kickoff: MatchdaySide;

  index: number;

  sched: number;

  queue: { side: MatchdaySide; extraMen: number } | null;

  refractory: number;

  bigArmed: { you: boolean; them: boolean };

  crossesTaken: { you: number; them: number };

  breaks: number;

  breaksThisHalf: number;
  scoreYou: number;
  scoreThem: number;
  yourDef: DefenderState[];
  yourAtk: DefenderState[];
  theirAtk: DefenderState[];
  theirDef: DefenderState[];

  theirAtkShape: Threat[];
  theirDefShape: Threat[];
  defenceSeq: IntentPossession[];
  attackSeq: IntentPossession[];
  halfAcked: boolean;
  log: MatchdayLogEntry[];

  read?: string;
};

function roleWord(zone: string, attackTrio: boolean): string {
  if (attackTrio) return zone === "CENTRE" ? "striker" : zone === "LEFT" ? "winger" : "midfielder";
  return zone === "CENTRE" ? "centre-half" : zone === "LEFT" ? "full-back" : "holding man";
}

function entitiesFrom(
  threats: readonly Threat[],
  oppShort: string,
  attackTrio: boolean,
  fresh: number,
): DefenderState[] {
  return threats.map((t) => ({
    id: t.id,
    role: `the ${oppShort} ${roleWord(t.zone, attackTrio)}`,
    zone: t.zone,
    base: t.strength,
    fresh,
  }));
}

function handToDefenders(hand: readonly NamedUnit[], fresh: number): DefenderState[] {
  return hand.map((u) => ({
    id: u.id,
    role: u.role,
    zone: u.zone,
    base: u.base,
    fresh,
    name: u.name,
  }));
}

export function kickoffSide(cfg: MatchdayConfig): MatchdaySide {
  if (cfg.kickoff) return cfg.kickoff;
  return makeRng(hashSeed(cfg.seed, "kickoff")).next() < 0.5 ? "you" : "them";
}

export function initMatchday(cfg: MatchdayConfig): MatchdayState {
  const defSeq = makeOddsSequence(
    cfg.theirAttackStyle,
    cfg.theirAtkBase,
    cfg.theirAtkBase,
    HALF_AT,
    cfg.defParams,
    hashSeed(cfg.seed, "defhalf"),
  );
  const atkSeq = makeAttackSequence(
    cfg.theirDefenceStyle,
    cfg.theirDefBase,
    cfg.theirDefBase,
    HALF_AT,
    cfg.atkParams,
    hashSeed(cfg.seed, "atkhalf"),
  );
  const { you = 1, them = 1 } = cfg.house?.startFresh ?? {};
  return {
    cfg,
    kickoff: kickoffSide(cfg),
    index: 0,
    sched: 0,
    queue: null,
    refractory: 0,
    bigArmed: { you: true, them: true },
    crossesTaken: { you: 0, them: 0 },
    breaks: 0,
    breaksThisHalf: 0,
    scoreYou: 0,
    scoreThem: 0,
    yourDef: handToDefenders(cfg.yourDefHand, you),
    yourAtk: handToDefenders(cfg.yourAtkHand, you),
    theirAtk: entitiesFrom(defSeq.possessions[0].threats, cfg.oppShort, true, them),
    theirDef: entitiesFrom(atkSeq.possessions[0].threats, cfg.oppShort, false, them),
    theirAtkShape: defSeq.possessions[0].threats.map((t) => ({ ...t })),
    theirDefShape: atkSeq.possessions[0].threats.map((t) => ({ ...t })),
    defenceSeq: defSeq.possessions,
    attackSeq: atkSeq.possessions,
    halfAcked: false,
    log: [],
  };
}

export function other(side: MatchdaySide): MatchdaySide {
  return side === "you" ? "them" : "you";
}

export function sideAt(state: MatchdayState, sched: number): MatchdaySide {
  return sched % 2 === 0 ? state.kickoff : other(state.kickoff);
}

export function needsHalfTime(state: MatchdayState): boolean {
  return state.sched === HALF_AT && state.queue == null && !state.halfAcked;
}

export function isFullTime(state: MatchdayState): boolean {
  return state.sched >= SCHEDULED_POSSESSIONS && state.queue == null;
}

export function scheduledLeft(state: MatchdayState): number {
  return Math.max(0, SCHEDULED_POSSESSIONS - state.sched);
}

export function ackHalfTime(state: MatchdayState): MatchdayState {
  return { ...state, halfAcked: true, breaksThisHalf: 0 };
}

const freshUnit = (u: DefenderState): DefenderState => ({ ...u, fresh: 1 });

function mostTired(...hands: readonly DefenderState[][]): DefenderState | null {
  let worst: DefenderState | null = null;
  for (const hand of hands) {
    for (const u of hand) {
      if (u.fresh < 1 && (!worst || u.fresh < worst.fresh)) worst = u;
    }
  }
  return worst;
}

export function benchManFor(
  cfg: MatchdayConfig,
  u: { id: string; zone: string },
): NamedUnit | undefined {
  const own = choicesLive(cfg) ? cfg.yourBench?.find((b) => b.id === `sub-${u.id}`) : undefined;
  return own ?? cfg.yourBench?.find((b) => b.zone === u.zone);
}

export function changeMade(
  state: MatchdayState,
): { off: NamedUnit; on: DefenderState & { name?: string } } | null {
  const { yourBench = [], yourDefHand, yourAtkHand } = state.cfg;
  const now = [...state.yourDef, ...state.yourAtk];
  const on = now.find((u) => yourBench.some((b) => b.id === u.id));
  const off = [...yourDefHand, ...yourAtkHand].find((u) => !now.some((n) => n.id === u.id));
  return on && off ? { off, on } : null;
}

function subInHand(hand: DefenderState[], id: string, cfg: MatchdayConfig): DefenderState[] {
  const i = hand.findIndex((u) => u.id === id);
  if (i < 0) return hand;
  const out = hand.slice();
  const benchMan = benchManFor(cfg, hand[i]);
  out[i] = benchMan
    ? {
        id: benchMan.id,
        role: benchMan.role,
        zone: benchMan.zone,
        base: benchMan.base,
        fresh: 1,
        name: benchMan.name,
      }
    : freshUnit(hand[i]);
  return out;
}

export function applyHalfTimeSub(state: MatchdayState, yourSubId?: string | null): MatchdayState {
  let { yourDef, yourAtk, theirAtk, theirDef } = state;

  if (yourSubId !== null) {
    const pick = yourSubId ?? mostTired(yourDef, yourAtk)?.id;
    if (pick != null) {
      yourDef = subInHand(yourDef, pick, state.cfg);
      yourAtk = subInHand(yourAtk, pick, state.cfg);
    }
  }

  const style = spendStyleOf(state.cfg);
  const theirWorst = mostTired(theirAtk, theirDef);
  if (theirWorst && theirWorst.fresh < style.subBelow) {
    theirAtk = theirAtk.map((u) => (u.id === theirWorst.id ? freshUnit(u) : u));
    theirDef = theirDef.map((u) => (u.id === theirWorst.id ? freshUnit(u) : u));
  }

  const star = state.cfg.house?.star;
  if (star) {
    theirAtk = theirAtk.map((u) =>
      u.zone === star.zone ? { ...freshUnit(u), name: star.name } : u,
    );
  }

  return { ...state, yourDef, yourAtk, theirAtk, theirDef };
}

export const STAR_TAG = "Off the bench";
export const MEMORY_TAG = "They remember";

export type MatchdayPossession = {
  index: number;
  side: MatchdaySide;
  localIndex: number;
  half: 1 | 2;

  isAttackModel: boolean;
  poss: IntentPossession;

  effThreats: Threat[];

  hand: DefenderState[];
  threatTags: Map<string, TaggedUnit>;
  handTags: Map<string, TaggedUnit>;
  params: OddsParams;
  keeper: KeeperProfile;
  keeperEff: number;
  bigMoment: boolean;
  isBreak: boolean;
  counterActive: boolean;
  counterExtra: number;
  oppForward: number;
  oppEntities: DefenderState[];
};

function theirForwardK(
  state: MatchdayState,
  big: boolean,
  style: (typeof SPEND_STYLES)[SpendStyleName],
): number {
  if (big) return 3;
  let k: number = style.baseCommit;
  if (state.scoreThem < state.scoreYou) k += 1;
  if (state.scoreThem >= state.scoreYou + 2) k -= 1;
  return Math.max(1, Math.min(3, k));
}

function dropZone<T extends { zone: string }>(units: readonly T[], zone: string): T[] {
  const i = units.findIndex((u) => u.zone === zone);
  if (i < 0) return units.slice(0, Math.max(1, units.length - 1));
  return units.filter((_, k) => k !== i);
}

function surgeThreat(shape: readonly Threat[]): Threat {
  const centre = shape.find((t) => t.zone === "CENTRE");
  const base = centre?.strength ?? shape[0]?.strength ?? 8;
  return {
    id: "surge",
    label: "Sub gambling on the last ball",
    zone: "CENTRE",
    strength: base,
    funnels: [],
  };
}

function crackedCover(shape: readonly Threat[]): Threat | null {
  let biggest: Threat | null = null;
  for (const t of shape) if (!biggest || t.strength > biggest.strength) biggest = t;
  return biggest;
}

const WANDERED: Readonly<Record<string, string>> = {
  wing: "Winger cutting inside",
  knock: "Knock-down to the runner gone wide",
  wide: "Two-on-one coming inside",
};

function wandering(cfg: MatchdayConfig, index: number, shape: readonly Threat[]): Threat[] {
  if (makeRng(hashSeed(cfg.seed, "wander", index)).next() >= CHOICES.WANDER) return [...shape];
  const [from, to]: [BoxZone, BoxZone] =
    cfg.theirAttackStyle === "DIRECT" ? ["EDGE", "LEFT"] : ["LEFT", "CENTRE"];
  return shape.map((t) =>
    t.zone === from ? { ...t, zone: to, from, label: WANDERED[t.id] ?? t.label } : t,
  );
}

const strengthOf = (shape: readonly Threat[], id: string): number =>
  shape.find((t) => t.id === id)?.strength ?? 8;

function addTag(map: Map<string, NumberTag[]>, id: string, tag: NumberTag | null): void {
  if (tag) map.set(id, [...(map.get(id) ?? []), tag]);
}

function addFormationLaneTags(
  map: Map<string, NumberTag[]>,
  hand: readonly DefenderState[],
  tags: readonly FormationTag[] | undefined,
  phase: "atk" | "def",
): void {
  if (!tags) return;
  for (const tag of tags) {
    const target = tag.target;
    if (target.kind !== "lane" || target.phase !== phase) continue;
    const unit = hand.find((u) => u.zone === target.zone);
    if (unit) addTag(map, unit.id, { name: tag.name, value: tag.value });
  }
}

function addWeatherLaneTags(
  threatExtra: Map<string, NumberTag[]>,
  handExtra: Map<string, NumberTag[]>,
  shape: readonly Threat[],
  hand: readonly DefenderState[],
  weather: Weather | undefined,
  isAttackModel: boolean,
): void {
  if (!weather) return;
  for (const lane of weather.lanes) {
    const tag: NumberTag = { name: weather.label, value: lane.value };
    if (isAttackModel) {
      for (const u of hand) if (u.zone === lane.zone) addTag(handExtra, u.id, tag);
    } else {
      for (const t of shape) if (t.zone === lane.zone) addTag(threatExtra, t.id, tag);
    }
  }
}

export function currentPossession(state: MatchdayState): MatchdayPossession | null {
  if (isFullTime(state)) return null;
  const cfg = state.cfg;
  const i = state.index;
  const half: 1 | 2 = state.halfAcked ? 2 : 1;
  const brk = state.queue;
  const side = brk ? brk.side : sideAt(state, state.sched);
  const isAttackModel = side === "you";
  const isBreak = brk != null;
  const local = brk ? -1 : Math.floor(state.sched / 2);
  const seq: IntentPossession | null = brk
    ? null
    : isAttackModel
      ? state.attackSeq[local]
      : state.defenceSeq[local];
  const isPeak = !brk && !!seq?.big && state.bigArmed[side];

  let shape: Threat[];
  let handSource: DefenderState[];
  const threatExtra = new Map<string, NumberTag[]>();
  const handExtra = new Map<string, NumberTag[]>();
  let oppEntities: DefenderState[];
  let params: OddsParams;
  let keeper: KeeperProfile;
  let oppForward: number;
  let intent = seq?.intent ?? "";
  let tell = seq?.tell ?? "";

  if (isAttackModel) {
    params = cfg.atkParams;
    keeper = cfg.theirGK;
    oppEntities = state.theirDef;
    handSource = state.yourAtk;
    oppForward = 0;
    if (isBreak) {
      shape = dropZone(state.theirDefShape, "EDGE");
      const st = state.yourAtk.find((a) => a.zone === "CENTRE") ?? state.yourAtk[0];
      if (st)
        addTag(handExtra, st.id, breakTag(st.base, brk.extraMen, cfg.counterScale, cfg.counterMax));
      intent = shape[0]?.id ?? "";
      tell = intent;
    } else if (isPeak) {
      shape = dropZone(state.theirDefShape, "CENTRE");
      const cracked = crackedCover(shape);
      if (cracked) {
        addTag(threatExtra, cracked.id, bigPushTag(cracked.strength, cfg.atkParams.bigIntensity));
      }
      intent = shape.some((t) => t.id === (seq?.intent ?? ""))
        ? (seq?.intent ?? "")
        : (shape[0]?.id ?? "");
      tell = shape.some((t) => t.id === (seq?.tell ?? "")) ? (seq?.tell ?? "") : intent;
    } else {
      shape = state.theirDefShape;
    }
  } else {
    params = cfg.defParams;
    keeper = cfg.yourGK;
    oppEntities = state.theirAtk;
    handSource = state.yourDef;
    oppForward = isBreak ? 2 : theirForwardK(state, isPeak, spendStyleOf(cfg));
    if (isBreak) {
      shape = state.theirAtkShape;
      handSource = dropZone(state.yourDef, "EDGE");
      const laneId = shape.find((t) => t.zone === "CENTRE")?.id ?? shape[0]?.id ?? "";
      addTag(
        threatExtra,
        laneId,
        breakTag(strengthOf(shape, laneId), brk.extraMen, cfg.counterScale, cfg.counterMax),
      );
      intent = laneId;
      tell = laneId;
    } else if (isPeak) {
      shape = [...state.theirAtkShape, surgeThreat(state.theirAtkShape)];
      addTag(
        threatExtra,
        intent,
        bigPushTag(strengthOf(shape, intent), cfg.defParams.bigIntensity),
      );
    } else {
      shape = choicesLive(cfg) ? wandering(cfg, i, state.theirAtkShape) : state.theirAtkShape;
    }
    const star = half === 2 ? cfg.house?.star : undefined;
    const lane = star && state.theirAtkShape.find((t) => t.zone === star.zone);
    if (star && lane) addTag(threatExtra, lane.id, { name: STAR_TAG, value: star.value });
  }
  if (isAttackModel && cfg.house?.memory && shape.some((t) => t.id === state.read)) {
    addTag(threatExtra, state.read ?? "", { name: MEMORY_TAG, value: cfg.house.memory });
  }

  addWeatherLaneTags(threatExtra, handExtra, shape, handSource, cfg.weather, isAttackModel);
  addFormationLaneTags(handExtra, handSource, cfg.yourFormationTags, isAttackModel ? "atk" : "def");

  const freshById = new Map(oppEntities.map((e) => [e.id, e.fresh]));
  const { threats: effThreats, breakdown: threatTags } = taggedShape(shape, freshById, threatExtra);
  const { units: hand, breakdown: handTags } = taggedHand(handSource, handExtra);
  const poss: IntentPossession = {
    index: i,
    threats: shape,
    intent,
    tell,
    push: seq?.push ?? 1,
    big: isPeak,
  };
  return {
    index: i,
    side,
    localIndex: local,
    half,
    isAttackModel,
    poss,
    effThreats,
    hand,
    threatTags,
    handTags,

    params: isBreak && choicesLive(cfg) ? { ...params, tellReliability: 1 } : params,
    keeper,
    keeperEff: keeperEffect(keeper),
    bigMoment: isPeak,
    isBreak,
    counterActive: isBreak,
    counterExtra: brk?.extraMen ?? 0,
    oppForward,
    oppEntities,
  };
}

export type MatchdayOdds = {
  breakdown: OddsBreakdown;

  read: number;

  perIntent: Map<string, number>;

  trueP: number;
};

export function matchdayOdds(mp: MatchdayPossession, alloc: Allocation): MatchdayOdds {
  const effPoss: IntentPossession = { ...mp.poss, threats: mp.effThreats };
  const perIntent = new Map<string, number>();
  for (const t of mp.effThreats) {
    const base = mp.isAttackModel
      ? possessionAttackOdds({ ...effPoss, intent: t.id }, mp.hand, alloc, mp.params).pGoal
      : possessionOdds({ ...effPoss, intent: t.id }, mp.hand, alloc, mp.params).pGoal;
    perIntent.set(t.id, keeperBend(base, mp.keeperEff, mp.params));
  }
  const posterior = intentPosterior(
    { threats: mp.poss.threats, tell: mp.poss.tell },
    mp.params.intentSharp,
    mp.params.tellReliability,
  );
  const breakdown = blendBreakdown(mp.poss.tell, posterior, perIntent);
  return {
    breakdown,
    read: perIntent.get(mp.poss.tell) ?? breakdown.blend,
    perIntent,
    trueP: perIntent.get(mp.poss.intent) ?? breakdown.blend,
  };
}

export function laneOdds(mp: MatchdayPossession, alloc: Allocation): Map<string, number | null> {
  if (!mp.isAttackModel) {
    const posterior = intentPosterior(
      { threats: mp.poss.threats, tell: mp.poss.tell },
      mp.params.intentSharp,
      mp.params.tellReliability,
    );
    const { perIntent } = matchdayOdds(mp, alloc);
    return new Map(
      mp.effThreats.map((t) => [
        t.id,
        (posterior.get(t.id) ?? 0) > 0 ? (perIntent.get(t.id) ?? null) : null,
      ]),
    );
  }
  const { opening } = possessionAttackOdds(
    { ...mp.poss, threats: mp.effThreats },
    mp.hand,
    alloc,
    mp.params,
  );
  const sent = new Set(Object.values(alloc));
  return new Map(
    mp.effThreats.map((t) => {
      if (!sent.has(t.id)) return [t.id, null];
      const weight = t.id === mp.poss.tell ? mp.params.sideWeight : mp.params.readLeverage;
      const chance = goalChance(weight * (opening[t.id] ?? 0), mp.params);
      return [t.id, keeperBend(chance, mp.keeperEff, mp.params)];
    }),
  );
}

export type MatchdayResult = {
  odds: MatchdayOdds;

  goal: boolean;

  drawnPip: number;
  pipCount: number;
  committed: number;
  attackerForward: number;
  counterOut: { side: MatchdaySide; extraMen: number } | null;
  scorer: string | null;

  corner: CornerResolution | null;
};

export function boxScored(r: Pick<MatchdayResult, "goal" | "corner">): boolean {
  return r.goal || (r.corner?.goal ?? false);
}

export function boxScorer(r: Pick<MatchdayResult, "goal" | "scorer" | "corner">): string | null {
  return r.goal ? r.scorer : (r.corner?.scorer ?? null);
}

export function matchdayRollSeed(seed: number, index: number): number {
  return hashSeed(seed, "mdroll", index);
}

export type CounterOut = { side: MatchdaySide; extraMen: number } | null;

export function matchdayDirector(
  state: MatchdayState,
  side: MatchdaySide,
  outcome: { goal: boolean; attackerForward: number; isBreak: boolean; bigMoment: boolean },
): {
  counterOut: CounterOut;
  refractory: number;
  bigArmed: { you: boolean; them: boolean };
  breaks: number;
  breaksThisHalf: number;
} {
  const overCommit = !outcome.goal && outcome.attackerForward >= 2;
  const canCounter =
    overCommit &&
    state.refractory === 0 &&
    state.breaks < MAX_BREAKS &&
    state.breaksThisHalf < MAX_BREAKS_PER_HALF &&
    state.queue == null;
  const counterSide = other(side);
  const counterOut: CounterOut = canCounter
    ? { side: counterSide, extraMen: outcome.attackerForward - 1 }
    : null;
  const refractory =
    outcome.isBreak || counterOut ? PEAK_REFRACTORY : Math.max(0, state.refractory - 1);
  const bigArmed = { ...state.bigArmed };
  if (outcome.bigMoment) bigArmed[side] = false;
  if (counterOut) bigArmed[counterSide] = false;
  return {
    counterOut,
    refractory,
    bigArmed,
    breaks: state.breaks + (counterOut ? 1 : 0),
    breaksThisHalf: state.breaksThisHalf + (counterOut ? 1 : 0),
  };
}

const theirRecovery = (cfg: MatchdayConfig): number =>
  spendStyleOf(cfg).recovery * (cfg.house?.legs?.rest ?? 1);

export function restLegs(
  state: MatchdayState,
): Pick<MatchdayState, "yourDef" | "yourAtk" | "theirAtk" | "theirDef"> {
  const theirRec = theirRecovery(state.cfg);
  const none: ReadonlySet<string> = new Set();
  const rest = (line: readonly DefenderState[], rec: number) => depleteMany(line, none, 0, rec, 0);
  return {
    yourDef: rest(state.yourDef, state.cfg.defParams.restRestore),
    yourAtk: rest(state.yourAtk, state.cfg.atkParams.restRestore),
    theirAtk: rest(state.theirAtk, theirRec),
    theirDef: rest(state.theirDef, theirRec),
  };
}

export type PossessionArrival = {
  handEdge: number;
  shape: NumberTag | null;

  set?: number;
};

export function withArrival(
  mp: MatchdayPossession,
  arrival: PossessionArrival,
): MatchdayPossession {
  const boost = arrival.handEdge + (arrival.shape?.value ?? 0);
  const n = mp.hand.length;
  const set = arrival.set ?? 0;
  if ((boost <= 0 && set === 0) || n === 0) return mp;
  const per = Math.floor(boost / n);
  const extra = boost - per * n;
  const hand = mp.hand.map((u, i) => {
    const add = per + (i < extra ? 1 : 0) - set;
    return add ? { ...u, base: Math.max(1, u.base + add) } : u;
  });
  return { ...mp, hand };
}

export function boxOddsPreview(
  state: MatchdayState,
  alloc: Allocation,
  arrival?: PossessionArrival,
): MatchdayOdds {
  const mp0 = currentPossession(state);
  if (!mp0) throw new Error("boxOddsPreview called at full time");
  return matchdayOdds(arrival ? withArrival(mp0, arrival) : mp0, alloc);
}

export function resolveMatchday(
  state: MatchdayState,
  alloc: Allocation,
  rollSeed: number,
  arrival?: PossessionArrival,
  corner?: CornerResolution | null,
): { state: MatchdayState; result: MatchdayResult } {
  const mp0 = currentPossession(state);
  if (!mp0) throw new Error("resolveMatchday called at full time");
  const mp = arrival ? withArrival(mp0, arrival) : mp0;
  const odds = matchdayOdds(mp, alloc);
  const shotIn = makeRng(rollSeed).next() < odds.trueP;
  const pips = pipCount(odds.trueP);
  const pip = drawnPip(odds.trueP, shotIn, hashSeed(rollSeed, "pip"));

  const cornerOut = shotIn ? null : (corner ?? null);
  const goal = shotIn || (cornerOut?.goal ?? false);

  const committed = mp.hand.filter((h) => alloc[h.id] != null).length;
  const attackerForward = mp.isAttackModel ? committed : mp.oppForward;

  const recovery = theirRecovery(state.cfg);
  let yourDef = state.yourDef;
  let yourAtk = state.yourAtk;
  let theirAtk = state.theirAtk;
  let theirDef = state.theirDef;
  if (mp.isAttackModel) {
    yourAtk = applyAttackDepletion(state.yourAtk, alloc, mp.params);

    const worked = overloadedLanes(alloc);
    const grindDep = state.cfg.grindDepletion ?? GRIND_DEPLETION;
    theirDef = depleteMany(state.theirDef, worked, grindDep, recovery, mp.params.freshMin);
  } else {
    yourDef = applyDepletion(state.yourDef, alloc, mp.params);
    const forward = theirForwardSet(mp.oppEntities, mp.poss.intent, mp.oppForward);
    theirAtk = depleteMany(
      state.theirAtk,
      forward,
      mp.params.depletion,
      recovery,
      mp.params.freshMin,
    );
  }

  let scoreYou = state.scoreYou;
  let scoreThem = state.scoreThem;

  let shotScorer: string | null = null;
  const way = wayIn(state.cfg, mp, alloc);
  if (shotIn) {
    const theirs = mp.oppEntities.find((e) => e.id === mp.poss.intent);
    shotScorer =
      mp.side === "you"
        ? scorerName(mp, alloc, way)
        : (theirs?.name ?? theirs?.role ?? state.cfg.oppShort);
  }
  const scorer = shotIn ? shotScorer : (cornerOut?.scorer ?? null);
  if (goal) {
    if (mp.side === "you") scoreYou += 1;
    else scoreThem += 1;
  }

  const { counterOut, refractory, bigArmed, breaks, breaksThisHalf } = matchdayDirector(
    state,
    mp.side,
    {
      goal,
      attackerForward,
      isBreak: mp.isBreak,
      bigMoment: mp.bigMoment,
    },
  );

  const log: MatchdayLogEntry = {
    index: mp.index,
    side: mp.side,
    half: mp.half,
    scorer,
    goal,
    big: mp.bigMoment,
    counterActive: mp.counterActive,
    scoreYou,
    scoreThem,
  };

  return {
    result: {
      odds,
      goal: shotIn,
      drawnPip: pip,
      pipCount: pips,
      committed,
      attackerForward,
      counterOut,
      scorer: shotScorer,
      corner: cornerOut,
    },
    state: {
      ...state,
      index: state.index + 1,
      sched: mp.isBreak ? state.sched : state.sched + 1,
      queue: counterOut,
      refractory,
      bigArmed,
      breaks,
      breaksThisHalf,
      scoreYou,
      scoreThem,
      yourDef,
      yourAtk,
      theirAtk,
      theirDef,
      log: [...state.log, log],
      ...(state.cfg.house?.memory && way ? { read: way } : {}),
    },
  };
}

function depleteMany(
  entities: readonly DefenderState[],
  spent: ReadonlySet<string>,
  depletion: number,
  recovery: number,
  freshMin: number,
): DefenderState[] {
  return entities.map((e) => ({
    ...e,
    fresh: spent.has(e.id)
      ? Math.max(freshMin, e.fresh - depletion)
      : Math.min(1, e.fresh + recovery),
  }));
}

function overloadedLanes(alloc: Allocation): Set<string> {
  const count = new Map<string, number>();
  for (const v of Object.values(alloc)) if (v != null) count.set(v, (count.get(v) ?? 0) + 1);
  const out = new Set<string>();
  for (const [id, c] of count) if (c >= 2) out.add(id);
  return out;
}

function theirForwardSet(trio: readonly DefenderState[], intent: string, k: number): Set<string> {
  const set = new Set<string>([intent]);
  for (const e of [...trio].filter((x) => x.id !== intent).sort((a, b) => b.fresh - a.fresh)) {
    if (set.size >= k) break;
    set.add(e.id);
  }
  return set;
}

function scorerName(mp: MatchdayPossession, alloc: Allocation, way: string | null): string {
  const committed = mp.hand.filter((h) => alloc[h.id] != null);
  const there = way === null ? [] : committed.filter((h) => alloc[h.id] === way);
  const from = there.length > 0 ? there : committed;
  const best =
    from.length === 0
      ? mp.hand[0]
      : [...from].sort((a, b) => b.base * b.fresh - a.base * a.fresh)[0];
  return best?.name ?? best?.role ?? "your striker";
}

export function wayIn(
  cfg: { rules?: RulesProfile },
  mp: MatchdayPossession,
  alloc: Allocation,
): string | null {
  if (!mp.isAttackModel || !choicesLive(cfg)) return null;
  const { opening } = possessionAttackOdds(
    { ...mp.poss, threats: mp.effThreats },
    mp.hand,
    alloc,
    mp.params,
  );
  let way: string | null = null;
  let most = 0;
  for (const t of mp.effThreats) {
    const weight = t.id === mp.poss.intent ? mp.params.sideWeight : mp.params.readLeverage;
    const danger = weight * (opening[t.id] ?? 0);
    if (danger > most) {
      most = danger;
      way = t.id;
    }
  }
  return way;
}

export function fatigueLine(unit: DefenderState): string | null {
  if (unit.fresh <= 0.4) return `${cap(unit.role)}'s legs are gone.`;
  if (unit.fresh <= 0.65) return `${cap(unit.role)} is tiring.`;
  return null;
}

export function momentumLine(state: MatchdayState): string | null {
  const recent = state.log.slice(-3);
  const yours = recent.filter((l) => l.side === "you" && l.goal).length;
  const theirs = recent.filter((l) => l.side === "them" && l.goal).length;
  if (yours >= 2) return "You've got them rocking.";
  if (theirs >= 2) return "They're all over you.";
  if (state.scoreYou > state.scoreThem) return "You're a goal to the good — see it out.";
  if (state.scoreThem > state.scoreYou) return "You're chasing it now.";
  return null;
}

function cap(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

export type HalfVerdict = {
  scoreYou: number;
  scoreThem: number;
  line: string;
};

export function halfTimeVerdict(state: MatchdayState): HalfVerdict {
  const you = state.scoreYou;
  const them = state.scoreThem;
  let line: string;
  if (you > them) line = "You take a lead into the break.";
  else if (them > you) line = "You're behind — but there's a half to play.";
  else line = "All square at the break.";
  return { scoreYou: you, scoreThem: them, line };
}

export type FullTimeSummary = {
  scoreYou: number;
  scoreThem: number;
  result: "win" | "draw" | "loss";
  headline: string;
  firstHalf: { you: number; them: number };
  secondHalf: { you: number; them: number };
  goals: MatchdayLogEntry[];
};

export function fullTimeSummary(state: MatchdayState): FullTimeSummary {
  const first = state.log.filter((l) => l.half === 1);
  const firstYou = first.filter((l) => l.side === "you" && l.goal).length;
  const firstThem = first.filter((l) => l.side === "them" && l.goal).length;
  const result: FullTimeSummary["result"] =
    state.scoreYou > state.scoreThem ? "win" : state.scoreYou < state.scoreThem ? "loss" : "draw";
  const headline =
    result === "win"
      ? `${state.cfg.yourName} win it.`
      : result === "loss"
        ? `${state.cfg.oppShort} take it.`
        : "A point apiece.";
  return {
    scoreYou: state.scoreYou,
    scoreThem: state.scoreThem,
    result,
    headline,
    firstHalf: { you: firstYou, them: firstThem },
    secondHalf: { you: state.scoreYou - firstYou, them: state.scoreThem - firstThem },
    goals: state.log.filter((l) => l.goal),
  };
}
