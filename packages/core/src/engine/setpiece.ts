import type { Card } from "../types";
import { hashSeed, makeRng } from "../rng";
import { CHOICES, SP, V3 } from "./constants";
import { drawnPip, pipCount } from "./odds-defence";

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

export const RULES_PROFILES = ["v3", "phase3", "choices"] as const;
export type RulesProfile = (typeof RULES_PROFILES)[number];

export function rulesOf(cfg: { rules?: RulesProfile }): RulesProfile {
  return cfg.rules ?? "v3";
}

export function setPiecesLive(cfg: { rules?: RulesProfile }): boolean {
  return rulesOf(cfg) !== "v3";
}

export function choicesLive(cfg: { rules?: RulesProfile }): boolean {
  return rulesOf(cfg) === "choices";
}

export function setPieceBands(cfg: { rules?: RulesProfile }): { penalty: number; corner: number } {
  return choicesLive(cfg)
    ? { penalty: CHOICES.PEN_BAND, corner: CHOICES.CORNER_BAND }
    : { penalty: SP.PEN_BAND, corner: SP.CORNER_BAND };
}

export type FoulZone = "midfield" | "edge" | "box";

export type FoulRestart = "quick" | "freekick" | "penalty";

export type FoulAward = {
  zone: FoulZone;

  offensive: boolean;
  restart: FoulRestart | null;
};

export const SPOT_LANES = ["left", "centre", "right"] as const;
export type SpotLane = (typeof SPOT_LANES)[number];

export type FreeKickChoice = "direct" | "short" | "delivery";

export type FreeKickResolution = {
  choice: FreeKickChoice;

  wall: number;

  quality: number | null;
  trueP: number | null;
  drawnPip: number | null;
  pipCount: number | null;
  goal: boolean;
  scorer: string | null;
};

export type PenaltyResolution = {
  quality: number;

  placement: SpotLane;

  dive: SpotLane;

  read: boolean;
  trueP: number;
  drawnPip: number;
  pipCount: number;
  goal: boolean;
  scorer: string | null;
};

export function foulChance(contestP: number, lunge = false): number {
  const over = Math.max(0, contestP - V3.DUEL_MID);
  const base = SP.FOUL_BASE + SP.FOUL_LUNGE_K * over + (lunge ? SP.FOUL_BASE : 0);
  return clamp(base, SP.FOUL_LO, SP.FOUL_HI);
}

export function foulZoneOf(arrival: number, inBox = false): FoulZone {
  if (inBox) return "box";
  return arrival >= SP.EDGE_AT ? "edge" : "midfield";
}

export function restartOf(zone: FoulZone): FoulRestart {
  if (zone === "box") return "penalty";
  return zone === "edge" ? "freekick" : "quick";
}

export function drawFoul(
  rollSeed: number,
  opts: { contestP: number; arrival: number; lunge?: boolean; inBox?: boolean },
): FoulAward | null {
  const roll = makeRng(hashSeed(rollSeed, "v3foul")).next();
  const zone = foulZoneOf(opts.arrival, opts.inBox);
  const defensive = foulChance(opts.contestP, opts.lunge);
  if (roll < defensive) return { zone, offensive: false, restart: restartOf(zone) };
  if (roll >= 1 - SP.OFF_FOUL) return { zone, offensive: true, restart: null };
  return null;
}

export function drawBoxFoul(
  rollSeed: number,
  lunge = false,
  base: number = SP.PEN_BAND,
): FoulAward | null {
  const roll = makeRng(hashSeed(rollSeed, "v3boxfoul")).next();
  const band = clamp(base + (lunge ? base : 0), 0, 1);
  return roll < band ? { zone: "box", offensive: false, restart: "penalty" } : null;
}

export function takerCard(saved: readonly Card[]): Card | null {
  return [...saved].sort((a, b) => b.value - a.value)[0] ?? null;
}

export function takerName(saved: readonly Card[]): string | null {
  return takerCard(saved)?.playerName ?? null;
}

export function wallSize(rollSeed: number): number {
  const r = makeRng(hashSeed(rollSeed, "v3wall")).next();
  return SP.WALL_MIN + Math.floor(r * (SP.WALL_MAX - SP.WALL_MIN + 1));
}

export function freeKickP(quality: number, keeperLevel: number, live = false): number {
  const { FK_QUALITY_K, FK_HI } = live ? CHOICES : SP;
  const p = SP.FK_BASE + FK_QUALITY_K * quality - SP.FK_KEEPER_K * Math.max(0, keeperLevel - 1);
  return clamp(p, SP.FK_LO, FK_HI);
}

export function chooseFreeKick(directP: number, shortBoxP: number): FreeKickChoice {
  return directP >= shortBoxP ? "direct" : "short";
}

export function chooseWideFreeKick(deliveryP: number, shortBoxP: number): FreeKickChoice {
  return deliveryP >= shortBoxP ? "delivery" : "short";
}

export function resolveDirectFreeKick(
  rollSeed: number,
  input: { saved: readonly Card[]; keeperLevel: number; live?: boolean },
): FreeKickResolution {
  const card = takerCard(input.saved);
  const quality = card?.value ?? 0;
  const trueP = freeKickP(quality, input.keeperLevel, input.live);
  const goal = makeRng(hashSeed(rollSeed, "v3fk")).next() < trueP;
  return {
    choice: "direct",
    wall: wallSize(rollSeed),
    quality,
    trueP,
    drawnPip: drawnPip(trueP, goal, hashSeed(rollSeed, "v3fkpip")),
    pipCount: pipCount(trueP),
    goal,
    scorer: goal ? takerName(input.saved) : null,
  };
}

export function shortFreeKick(rollSeed: number): FreeKickResolution {
  return {
    choice: "short",
    wall: wallSize(rollSeed),
    quality: null,
    trueP: null,
    drawnPip: null,
    pipCount: null,
    goal: false,
    scorer: null,
  };
}

export function spotLane(rollSeed: number, label: string): SpotLane {
  const r = makeRng(hashSeed(rollSeed, label)).next();
  return SPOT_LANES[Math.min(SPOT_LANES.length - 1, Math.floor(r * SPOT_LANES.length))];
}

export function penaltyP(quality: number, keeperLevel: number, read: boolean): number {
  const p =
    SP.PEN_BASE +
    SP.PEN_QUALITY_K * (quality - SP.PEN_NEUTRAL_QUALITY) -
    SP.PEN_KEEPER_K * Math.max(0, keeperLevel - 1) -
    (read ? SP.PEN_DIVE_READ : 0);
  return clamp(p, SP.PEN_LO, SP.PEN_HI);
}

export function resolvePenalty(
  rollSeed: number,
  input: {
    saved: readonly Card[];
    keeperLevel: number;
    scorer?: string | null;

    quality?: number;
  },
): PenaltyResolution {
  const card = takerCard(input.saved);
  const quality = input.quality ?? card?.value ?? 0;
  const placement = spotLane(rollSeed, "v3penspot");
  const dive = spotLane(rollSeed, "v3pendive");
  const read = placement === dive;
  const trueP = penaltyP(quality, input.keeperLevel, read);
  const goal = makeRng(hashSeed(rollSeed, "v3pen")).next() < trueP;
  const name = input.scorer === undefined ? takerName(input.saved) : input.scorer;
  return {
    quality,
    placement,
    dive,
    read,
    trueP,
    drawnPip: drawnPip(trueP, goal, hashSeed(rollSeed, "v3penpip")),
    pipCount: pipCount(trueP),
    goal,
    scorer: goal ? name : null,
  };
}

export const CORNER_LANES = ["near", "centre", "far"] as const;
export type CornerLane = (typeof CORNER_LANES)[number];

export const CORNER_DELIVERIES = ["inswing", "outswing", "short"] as const;
export type CornerDelivery = (typeof CORNER_DELIVERIES)[number];

export const CORNER_BEAT_OUTCOMES = ["goal", "claim", "punch", "clearance", "second"] as const;
export type CornerBeatOutcome = (typeof CORNER_BEAT_OUTCOMES)[number];

export const CORNER_SOURCES = ["corner", "wide"] as const;
export type CornerSource = (typeof CORNER_SOURCES)[number];

export type CornerBeat = {
  target: CornerLane;

  arriver: string | null;

  quality: number;

  claimed: boolean;
  trueP: number;
  drawnPip: number;
  pipCount: number;
  outcome: CornerBeatOutcome;
};

export type CornerResolution = {
  from: CornerSource;

  delivery: CornerDelivery;

  taker: string | null;

  quality: number;

  claimRange: CornerLane;
  first: CornerBeat;

  second: CornerBeat | null;
  goal: boolean;
  scorer: string | null;
};

function bestIn(cards: readonly Card[], bands: readonly string[]): Card | null {
  return (
    [...cards].filter((c) => bands.includes(c.band)).sort((a, b) => b.value - a.value)[0] ?? null
  );
}

export function deliveryCard(saved: readonly Card[]): Card | null {
  return bestIn(saved, ["MID", "CLUB"]) ?? takerCard(saved);
}

export function targetCards(saved: readonly Card[]): [Card | null, Card | null] {
  const taker = deliveryCard(saved);
  const rest = saved.filter((c) => c.id !== taker?.id);
  const first = bestIn(rest, ["DEF", "CLUB"]) ?? takerCard(rest);
  const rest2 = rest.filter((c) => c.id !== first?.id);
  const second = bestIn(rest2, ["DEF", "CLUB"]) ?? takerCard(rest2);
  return [first, second];
}

export function cornerLane(rollSeed: number, label: string): CornerLane {
  const r = makeRng(hashSeed(rollSeed, label)).next();
  return CORNER_LANES[Math.min(CORNER_LANES.length - 1, Math.floor(r * CORNER_LANES.length))];
}

export function cornerDelivery(rollSeed: number): CornerDelivery {
  const r = makeRng(hashSeed(rollSeed, "v3cornerdel")).next();
  return CORNER_DELIVERIES[
    Math.min(CORNER_DELIVERIES.length - 1, Math.floor(r * CORNER_DELIVERIES.length))
  ];
}

export function drawCorner(rollSeed: number, band: number = SP.CORNER_BAND): boolean {
  return makeRng(hashSeed(rollSeed, "v3corner")).next() < band;
}

export function cornerHeaderP(input: {
  delivery: number;
  target: number;
  keeperLevel: number;
  claimed: boolean;
  from?: CornerSource;
  live?: boolean;
}): number {
  const swung = input.from === "wide" && input.live;
  const wide = swung ? CHOICES.WIDE_BONUS : SP.WIDE_DELIVERY_BONUS;
  const p =
    SP.CORNER_BASE +
    SP.CORNER_DELIVERY_K * input.delivery +
    SP.CORNER_TARGET_K * input.target -
    SP.CORNER_KEEPER_K * Math.max(0, input.keeperLevel - 1) -
    (input.claimed ? SP.CORNER_CLAIM_READ : 0) +
    (input.from === "wide" ? wide : 0);
  return clamp(p, SP.CORNER_LO, swung ? CHOICES.WIDE_HI : SP.CORNER_HI);
}

export function deliveryPreviewP(input: {
  delivery: number;
  target: number;
  keeperLevel: number;
  from?: CornerSource;
  live?: boolean;
}): number {
  const open = cornerHeaderP({ ...input, claimed: false });
  const covered = cornerHeaderP({ ...input, claimed: true });
  return (open * (CORNER_LANES.length - 1) + covered) / CORNER_LANES.length;
}

export function resolvingBeat(c: CornerResolution): CornerBeat {
  return c.second ?? c.first;
}

export function resolveCornerBeat(
  rollSeed: number,
  label: string,
  input: {
    target: CornerLane;
    arriver: string | null;
    quality: number;
    delivery: number;
    keeperLevel: number;
    claimed: boolean;
    from: CornerSource;
    live?: boolean;

    knockDown?: boolean;
  },
): CornerBeat {
  const base = cornerHeaderP({
    delivery: input.delivery,
    target: input.quality,
    keeperLevel: input.keeperLevel,
    claimed: input.claimed,
    from: input.from,
    live: input.live,
  });
  const trueP = input.knockDown
    ? clamp(
        base * SP.CORNER_SECOND_DECAY,
        SP.CORNER_LO,
        input.live ? CHOICES.WIDE_HI : SP.CORNER_HI,
      )
    : base;
  const u = makeRng(hashSeed(rollSeed, label)).next();
  const rem = 1 - trueP;
  const claim = SP.CORNER_CLAIM + (input.claimed ? SP.CORNER_READ_SHIFT : 0);
  const punch = SP.CORNER_PUNCH - (input.claimed ? SP.CORNER_READ_SHIFT : 0);

  const second = input.knockDown ? 0 : SP.CORNER_SECOND;
  const goal = u < trueP;
  const c1 = trueP + claim * rem;
  const c2 = c1 + punch * rem;
  const c3 = c2 + second * rem;
  const outcome: CornerBeatOutcome = goal
    ? "goal"
    : u < c1
      ? "claim"
      : u < c2
        ? "punch"
        : u < c3
          ? "second"
          : "clearance";
  return {
    target: input.target,
    arriver: input.arriver,
    quality: input.quality,
    claimed: input.claimed,
    trueP,
    drawnPip: drawnPip(trueP, goal, hashSeed(rollSeed, `${label}pip`)),
    pipCount: pipCount(trueP),
    outcome,
  };
}

export function resolveCorner(
  rollSeed: number,
  input: {
    saved: readonly Card[];
    keeperLevel: number;
    from?: CornerSource;

    live?: boolean;

    cast?: readonly string[];

    quality?: number;
  },
): CornerResolution {
  const from: CornerSource = input.from ?? "corner";
  const del = deliveryCard(input.saved);
  const [t1, t2] = targetCards(input.saved);
  const castAt = (i: number): string | null =>
    input.cast && input.cast.length > 0 ? (input.cast[i % input.cast.length] ?? null) : null;
  const taker = input.cast ? castAt(0) : (del?.playerName ?? null);
  const quality = input.quality ?? del?.value ?? 0;
  const q1 = input.quality ?? t1?.value ?? 0;
  const q2 = input.quality ?? t2?.value ?? 0;
  const a1 = input.cast ? castAt(1) : (t1?.playerName ?? null);
  const a2 = input.cast ? castAt(2) : (t2?.playerName ?? null);

  const claimRange = cornerLane(rollSeed, "v3cornerclaim");
  const lane1 = cornerLane(rollSeed, "v3cornerlane1");
  const lane2 = cornerLane(rollSeed, "v3cornerlane2");

  const first = resolveCornerBeat(rollSeed, "v3cornerbeat1", {
    target: lane1,
    arriver: a1,
    quality: q1,
    delivery: quality,
    keeperLevel: input.keeperLevel,
    claimed: claimRange === lane1,
    from,
    live: input.live,
  });
  const second =
    first.outcome === "second"
      ? resolveCornerBeat(rollSeed, "v3cornerbeat2", {
          target: lane2,
          arriver: a2,
          quality: q2,
          delivery: quality,
          keeperLevel: input.keeperLevel,
          claimed: claimRange === lane2,
          from,
          live: input.live,
          knockDown: true,
        })
      : null;
  const scoredBeat = first.outcome === "goal" ? first : second?.outcome === "goal" ? second : null;
  return {
    from,
    delivery: cornerDelivery(rollSeed),
    taker,
    quality,
    claimRange,
    first,
    second,
    goal: scoredBeat !== null,
    scorer: scoredBeat?.arriver ?? null,
  };
}

export function cornerGoalP(c: CornerResolution): number {
  return 1 - (1 - c.first.trueP) * (1 - (c.second?.trueP ?? 0));
}
