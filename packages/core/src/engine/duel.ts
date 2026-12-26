import type { Card, FormationTag, NumberTag } from "../types";
import { commitValue } from "../cards/cards";
import { CHOICES, V3 } from "./constants";
import { drawnPip } from "./odds-defence";
import { type RulesProfile, choicesLive } from "./setpiece";

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

export const cardTotal = (cards: readonly Card[]): number => cards.reduce((t, c) => t + c.value, 0);

export function journeyTags(
  tags: readonly FormationTag[] | undefined,
  kind: "build" | "arrival",
): NumberTag[] {
  if (!tags) return [];
  return tags.filter((t) => t.target.kind === kind).map((t) => ({ name: t.name, value: t.value }));
}

function tagTotal(tags: readonly NumberTag[]): number {
  return tags.reduce((s, t) => s + t.value, 0);
}

export interface DuelRule {
  readonly top: number;

  readonly carry: (arrival: number) => number;
}

const SHARED: DuelRule = {
  top: V3.ARR_HI,
  carry: (arrival) => V3.ARR_CARRY * Math.max(0, arrival),
};

const WHOLE: DuelRule = {
  top: CHOICES.BUILD_TOP,
  carry: (arrival) => CHOICES.BUILD_CARRY * arrival - CHOICES.DUEL_HOLD,
};

export function duelRule(cfg: { rules?: RulesProfile }): DuelRule {
  return choicesLive(cfg) ? WHOLE : SHARED;
}

export function buildArrival(
  buildCards: readonly Card[],
  theirDefBase: number,
  fatigue = 0,
  formationTags?: readonly FormationTag[],
  rule: DuelRule = SHARED,
): number {
  const s =
    commitValue(buildCards, "BUILD", "attack", fatigue) +
    tagTotal(journeyTags(formationTags, "build"));
  const margin =
    s - V3.buildPressure(theirDefBase) + tagTotal(journeyTags(formationTags, "arrival"));
  return clamp(margin, V3.ARR_LO, rule.top);
}

export function breakDuelP(
  pushCards: readonly Card[],
  arrival: number,
  theirDefBase: number,
  fatigue = 0,
  rule: DuelRule = SHARED,
): number {
  const s = commitValue(pushCards, "BREAK", "attack", fatigue) + rule.carry(arrival);
  return clamp(
    V3.DUEL_MID + V3.DUEL_K * (s - V3.breakResist(theirDefBase)),
    V3.DUEL_LO,
    V3.DUEL_HI,
  );
}

export function boxEdge(
  savedCards: readonly Card[],
  arrival: number,
): { handEdge: number; shape: NumberTag | null } {
  const handEdge = clamp(Math.round(cardTotal(savedCards) * V3.EDGE_SCALE), 0, V3.EDGE_CAP);
  const shape: NumberTag | null =
    arrival >= V3.SHAPE_AT ? { name: "Clean arrival", value: V3.SHAPE_TAG } : null;
  return { handEdge, shape };
}

export function savedCards(hand: readonly Card[], committedIds: ReadonlySet<string>): Card[] {
  return hand.filter((c) => !committedIds.has(c.id));
}

export function duelPipOf(duelP: number, duelWon: boolean, seed: number): number {
  return drawnPip(duelP, duelWon, seed);
}
