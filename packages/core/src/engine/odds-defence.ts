import type {
  Allocation,
  Answer,
  DefenderState,
  DefenseStyle,
  IntentPossession,
  OddsBreakdown,
  OddsParams,
  PossessionOdds,
  Threat,
} from "../types";
import { DEFAULT_ALLOC_PARAMS, DEFAULT_ODDS_PARAMS } from "./constants";
import { hashSeed, makeRng } from "../rng";
import { resolveAllocation } from "./allocation";
import { DEFENDER_ROLES, defenseThreats, roleValue } from "./threats";

export { DEFAULT_ODDS_PARAMS };

export type OddsSequence = {
  possessions: IntentPossession[];
  defenders: DefenderState[];
};

export function effValue(d: DefenderState): number {
  return Math.max(1, Math.round(d.base * d.fresh));
}

export function pickIntent(threats: readonly Threat[], sharp: number, seed: number): string {
  const maxS = Math.max(...threats.map((t) => t.strength), 1);
  const weights = threats.map((t) => 1 + sharp * (t.strength / maxS));
  const total = weights.reduce((s, w) => s + w, 0);
  let r = makeRng(hashSeed(seed, "intent")).next() * total;
  for (let i = 0; i < threats.length; i++) {
    r -= weights[i];
    if (r <= 0) return threats[i].id;
  }
  return threats[threats.length - 1].id;
}

export function pickIntentTell(
  threats: readonly Threat[],
  intent: string,
  reliability: number,
  seed: number,
): string {
  const rng = makeRng(hashSeed(seed, "tell"));
  if (rng.next() < reliability) return intent;
  const others = threats.filter((t) => t.id !== intent);
  if (others.length === 0) return intent;
  return others[Math.floor(rng.next() * others.length)].id;
}

export function makeOddsSequence(
  style: DefenseStyle,
  base: number,
  defBase: number,
  length: number,
  params: OddsParams,
  seed: number,
): OddsSequence {
  const defenders: DefenderState[] = DEFENDER_ROLES.map((r, i) => ({
    id: r.key,
    role: r.role,
    zone: r.zone,
    base: roleValue(r, defBase, seed * 31 + i),
    fresh: 1,
  }));
  const bigIndex =
    length <= 1
      ? 0
      : Math.floor(length / 2) +
        Math.floor(makeRng(hashSeed(seed, "big")).next() * Math.ceil(length / 2));
  const possessions: IntentPossession[] = [];
  for (let i = 0; i < length; i++) {
    const big = i === bigIndex;
    const pseed = hashSeed(seed, "poss", i);
    const intensity = big
      ? params.bigIntensity
      : params.ordLo +
        makeRng(hashSeed(seed, "intensity", i)).next() * (params.ordHi - params.ordLo);
    const possBase = Math.max(3, Math.round(base * intensity));
    const threats = defenseThreats(style, possBase, 0, pseed);

    const central = threats.find((t) => t.zone === "CENTRE");
    const intent = big && central ? central.id : pickIntent(threats, params.intentSharp, pseed);
    const tell = pickIntentTell(threats, intent, params.tellReliability, pseed);
    possessions.push({ index: i, threats, intent, tell, push: intensity, big });
  }
  return { possessions, defenders };
}

export function possessionOdds(
  poss: IntentPossession,
  defenders: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ODDS_PARAMS,
): PossessionOdds {
  const answers: Answer[] = defenders.map((d) => ({
    id: d.id,
    label: d.role,
    zone: d.zone,
    value: effValue(d),
  }));
  const outcome = resolveAllocation(poss.threats, answers, alloc, DEFAULT_ALLOC_PARAMS);
  const residual: Record<string, number> = {};
  for (const t of outcome.threats) residual[t.id] = t.margin;
  const intentResidual = residual[poss.intent] ?? 0;
  let sideResidual = 0;
  for (const t of outcome.threats) {
    if (t.id !== poss.intent && t.margin > sideResidual) sideResidual = t.margin;
  }
  const chanceStrength = params.readLeverage * intentResidual + params.sideWeight * sideResidual;
  const raw = Math.min(1, Math.max(0, chanceStrength / params.dangerScale));

  const frac = raw ** params.psychCurve;
  const pGoal = params.clampLo + (params.clampHi - params.clampLo) * frac;
  return { pGoal, chanceStrength, intentResidual, sideResidual, residual };
}

export function applyDepletion(
  defenders: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ODDS_PARAMS,
): DefenderState[] {
  return defenders.map((d) => {
    const committed = alloc[d.id] != null;
    const fresh = committed
      ? Math.max(params.freshMin, d.fresh - params.depletion)
      : Math.min(1, d.fresh + params.restRestore);
    return { ...d, fresh };
  });
}

export function readOdds(
  poss: IntentPossession,
  defenders: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ODDS_PARAMS,
): number {
  return possessionOdds({ ...poss, intent: poss.tell }, defenders, alloc, params).pGoal;
}

export function intentPrior(threats: readonly Threat[], sharp: number): Map<string, number> {
  const maxS = Math.max(...threats.map((t) => t.strength), 1);
  const weights = threats.map((t) => 1 + sharp * (t.strength / maxS));
  const total = weights.reduce((s, w) => s + w, 0);
  return new Map(threats.map((t, i) => [t.id, weights[i] / total]));
}

export function intentPosterior(
  poss: { threats: readonly Threat[]; tell: string },
  sharp: number,
  rel: number,
): Map<string, number> {
  const prior = intentPrior(poss.threats, sharp);
  const m = poss.threats.length;
  const post = new Map<string, number>();
  let total = 0;
  for (const t of poss.threats) {
    const like = t.id === poss.tell ? rel : (1 - rel) / Math.max(1, m - 1);
    const w = (prior.get(t.id) ?? 0) * like;
    post.set(t.id, w);
    total += w;
  }
  if (total > 0) for (const [k, v] of post) post.set(k, v / total);
  return post;
}

export function blendBreakdown(
  tell: string,
  posterior: Map<string, number>,
  pGoalByIntent: Map<string, number>,
): OddsBreakdown {
  let blend = 0;
  for (const [id, p] of posterior) blend += p * (pGoalByIntent.get(id) ?? 0);
  const pHolds = posterior.get(tell) ?? 0;
  const oddsHolds = pGoalByIntent.get(tell) ?? 0;
  const pWrong = Math.max(0, 1 - pHolds);
  let wrongNum = 0;
  for (const [id, p] of posterior) if (id !== tell) wrongNum += p * (pGoalByIntent.get(id) ?? 0);
  const oddsWrong = pWrong > 1e-9 ? wrongNum / pWrong : 0;
  const post: Record<string, number> = {};
  for (const [id, p] of posterior) post[id] = p;
  return {
    blend,
    posterior: post,
    holds: { p: pHolds, odds: oddsHolds },
    wrongFooted: { p: pWrong, odds: oddsWrong },
  };
}

export function blendedOdds(
  poss: IntentPossession,
  defenders: readonly DefenderState[],
  alloc: Allocation,
  params: OddsParams = DEFAULT_ODDS_PARAMS,
): OddsBreakdown {
  const posterior = intentPosterior(poss, params.intentSharp, params.tellReliability);
  const pGoalByIntent = new Map<string, number>();
  for (const t of poss.threats) {
    pGoalByIntent.set(
      t.id,
      possessionOdds({ ...poss, intent: t.id }, defenders, alloc, params).pGoal,
    );
  }
  return blendBreakdown(poss.tell, posterior, pGoalByIntent);
}

export function pipCount(pGoal: number): number {
  return Math.min(9, Math.max(1, Math.round(pGoal * 10)));
}

export function drawnPip(pGoal: number, goal: boolean, seed: number): number {
  const pips = pipCount(pGoal);
  const r = makeRng(seed).next();
  if (goal) return Math.min(pips - 1, Math.floor(r * pips));
  const empties = 10 - pips;
  return pips + Math.min(empties - 1, Math.floor(r * empties));
}
