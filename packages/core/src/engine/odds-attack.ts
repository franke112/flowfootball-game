import type {
  Allocation,
  Answer,
  AttackOdds,
  AttackStyle,
  DefenderState,
  IntentPossession,
  OddsBreakdown,
  OddsParams,
} from "../types";
import { DEFAULT_ATTACK_PARAMS } from "./constants";
import { hashSeed, makeRng } from "../rng";
import { allocParamsOf, resolveAllocation } from "./allocation";
import { ATTACKER_ROLES, attackCover, roleValue } from "./threats";
import {
  blendBreakdown,
  effValue,
  intentPosterior,
  pickIntent,
  pickIntentTell,
} from "./odds-defence";

export { DEFAULT_ATTACK_PARAMS };

export type AttackSequence = {
  possessions: IntentPossession[];
  attackers: DefenderState[];
};

export function makeAttackSequence(
  style: AttackStyle,
  coverBase: number,
  atkBase: number,
  length: number,
  params: OddsParams,
  seed: number,
): AttackSequence {
  const attackers: DefenderState[] = ATTACKER_ROLES.map((r, i) => ({
    id: r.key,
    role: r.role,
    zone: r.zone,
    base: roleValue(r, atkBase, seed * 31 + i),
    fresh: 1,
  }));
  const bigIndex =
    length <= 1
      ? 0
      : Math.floor(length / 2) +
        Math.floor(makeRng(hashSeed(seed, "abig")).next() * Math.ceil(length / 2));
  const possessions: IntentPossession[] = [];
  for (let i = 0; i < length; i++) {
    const big = i === bigIndex;
    const pseed = hashSeed(seed, "apos", i);
    const intensity = big
      ? 1
      : params.ordLo +
        makeRng(hashSeed(seed, "aintensity", i)).next() * (params.ordHi - params.ordLo);
    const possBase = Math.max(3, Math.round(coverBase * intensity));
    const cover = attackCover(style, possBase, pseed);
    if (big) {
      const centre = cover.find((c) => c.zone === "CENTRE");
      if (centre) centre.strength = Math.max(2, Math.round(centre.strength * params.bigIntensity));
    }
    const flanks = cover.filter((c) => c.zone !== "CENTRE");
    const intent =
      big && flanks.length
        ? pickIntent(flanks, params.intentSharp, pseed)
        : pickIntent(cover, params.intentSharp, pseed);
    const tell = pickIntentTell(cover, intent, params.tellReliability, pseed);
    possessions.push({ index: i, threats: cover, intent, tell, push: intensity, big });
  }
  return { possessions, attackers };
}

export function possessionAttackOdds(
  poss: IntentPossession,
  attackers: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ATTACK_PARAMS,
): AttackOdds {
  const answers: Answer[] = attackers.map((a) => ({
    id: a.id,
    label: a.role,
    zone: a.zone,
    value: effValue(a),
  }));
  const outcome = resolveAllocation(poss.threats, answers, alloc, allocParamsOf(params));
  const opening: Record<string, number> = {};
  for (const o of outcome.threats) {
    opening[o.id] = Math.max(0, o.coverage - Math.max(0, o.effectiveStrength));
  }
  const intentOpening = opening[poss.intent] ?? 0;
  let softOpening = 0;
  let nextOpening = 0;
  for (const o of outcome.threats) {
    if (o.id === poss.intent) continue;
    const open = opening[o.id] ?? 0;
    if (open > softOpening) {
      nextOpening = softOpening;
      softOpening = open;
    } else if (open > nextOpening) nextOpening = open;
  }

  const chanceStrength =
    params.readLeverage * (softOpening + (params.second ?? 0) * nextOpening) +
    params.sideWeight * intentOpening;
  const pGoal = goalChance(chanceStrength, params);
  return { pGoal, chanceStrength, softOpening, intentOpening, opening };
}

export function goalChance(chanceStrength: number, params: OddsParams): number {
  const raw = Math.min(1, Math.max(0, chanceStrength / params.dangerScale));
  return params.clampLo + (params.clampHi - params.clampLo) * raw ** params.psychCurve;
}

export function applyAttackDepletion(
  attackers: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ATTACK_PARAMS,
): DefenderState[] {
  return attackers.map((a) => {
    const committed = alloc[a.id] != null;
    const fresh = committed
      ? Math.max(params.freshMin, a.fresh - params.depletion)
      : Math.min(1, a.fresh + params.restRestore);
    return { ...a, fresh };
  });
}

export function readAttackOdds(
  poss: IntentPossession,
  attackers: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ATTACK_PARAMS,
): number {
  return possessionAttackOdds({ ...poss, intent: poss.tell }, attackers, alloc, params).pGoal;
}

export function blendedAttackOdds(
  poss: IntentPossession,
  attackers: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ATTACK_PARAMS,
): OddsBreakdown {
  const posterior = intentPosterior(poss, params.intentSharp, params.tellReliability);
  const pGoalByIntent = new Map<string, number>();
  for (const t of poss.threats) {
    pGoalByIntent.set(
      t.id,
      possessionAttackOdds({ ...poss, intent: t.id }, attackers, alloc, params).pGoal,
    );
  }
  return blendBreakdown(poss.tell, posterior, pGoalByIntent);
}
