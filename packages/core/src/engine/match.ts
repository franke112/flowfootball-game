import type {
  Allocation,
  Card,
  FormationName,
  HouseRule,
  OddsParams,
  Player,
  Weather,
} from "../types";
import {
  type MatchdayConfig,
  type MatchdayPossession,
  type MatchdayState,
  ackHalfTime,
  applyHalfTimeSub,
  benchFromLineup,
  currentPossession,
  fullTimeSummary,
  initMatchday,
  isFullTime,
  keeperProfileOf,
  matchdayRollSeed,
  namedHandsFromLineup,
  needsHalfTime,
} from "./box";
import {
  type MarriedPlay,
  type MarriedResult,
  type V3Kit,
  type V3MatchConfig,
  dealHand,
  deckInPlay,
  resolveMarriedPossession,
  v3Formation,
  v3OpponentFormation,
} from "./married";
import { CHOICES, V3 } from "./constants";
import { choicesLive } from "./setpiece";
import { matchDeck } from "../cards/cards";
import { formationByName } from "../squad/formations";
import { styleTags } from "../squad/styles";
import { COHESION_NEUTRAL } from "../cards/cards";

export type PolicyContext = {
  state: MatchdayState;
  mp: MatchdayPossession;

  hand: Card[];
  deck: readonly Card[];
};

export type MatchPolicy = (ctx: PolicyContext) => MarriedPlay;

export type RunMatchOptions = {
  yourSub?: string | null;
};

export type RunMatchOutcome = {
  state: MatchdayState;
  plays: MarriedPlay[];
  results: MarriedResult[];

  possessions: number;
};

export function runMatch(
  cfg: V3MatchConfig,
  policy: MatchPolicy,
  opts: RunMatchOptions = {},
): RunMatchOutcome {
  let state = initMatchday(cfg.matchday);
  const plays: MarriedPlay[] = [];
  const results: MarriedResult[] = [];

  let guard = 0;
  while (!isFullTime(state)) {
    if (guard++ > 64) throw new Error("match frame failed to terminate");
    if (needsHalfTime(state)) {
      state = applyHalfTimeSub(ackHalfTime(state), opts.yourSub);
      continue;
    }
    const mp = currentPossession(state);
    if (!mp) break;
    const deck = deckInPlay(cfg, state);
    const hand = mp.isAttackModel ? dealHand(deck, cfg.matchday.seed, mp.index) : [];
    const play = policy({ state, mp, hand, deck });
    const { result, state: next } = resolveMarriedPossession(
      state,
      deck,
      play,
      matchdayRollSeed(cfg.matchday.seed, mp.index),
    );
    plays.push(play);
    results.push(result);
    state = next;
  }
  return { state, plays, results, possessions: plays.length };
}

export function playsPolicy(plays: readonly MarriedPlay[]): MatchPolicy {
  let i = 0;
  return ({ mp }) => plays[i++] ?? defaultPlay(mp.isAttackModel);
}

export function defaultPlay(attack: boolean): MarriedPlay {
  return attack
    ? { kind: "attack", build: [], breakChoice: "bank", push: [], boxAlloc: {} }
    : { kind: "defend", press: false, boxAlloc: {} };
}

export function allocByZone(mp: MatchdayPossession): Allocation {
  const alloc: Allocation = {};
  for (const u of mp.hand) {
    const same = mp.effThreats.find((t) => t.zone === u.zone);
    alloc[u.id] = (same ?? mp.effThreats[0])?.id ?? null;
  }
  return alloc;
}

export const referencePolicy: MatchPolicy = ({ mp, hand }) => {
  if (!mp.isAttackModel) return { kind: "defend", press: false, boxAlloc: allocByZone(mp) };
  const byValue = [...hand].sort((a, b) => b.value - a.value);

  const buildCard = byValue.find((c) => c.band === "MID" || c.band === "CLUB");
  const build: string[] = buildCard ? [buildCard.id] : [];

  const budget = Math.min(V3.MAX_COMMIT - build.length, hand.length - build.length - 1);
  const push = byValue
    .filter((c) => c.id !== buildCard?.id && (c.band === "ATT" || c.band === "CLUB"))
    .slice(0, Math.max(0, budget))
    .map((c) => c.id);
  return {
    kind: "attack",
    build,
    breakChoice: "push",
    push,
    boxAlloc: allocByZone(mp),
  };
};

export type BuildMatchInput = {
  seed: number;
  yourName: string;

  fielded: readonly Player[];
  bench?: readonly Player[];
  formation: FormationName;
  cohesion?: number;
  yourKit: V3Kit;
  opponent: {
    name: string;
    short: string;

    attackStyle: MatchdayConfig["theirAttackStyle"];

    defenceStyle: MatchdayConfig["theirDefenceStyle"];
    atkBase: number;
    defBase: number;

    keeper: { name: string; level: number; type?: Player["gkType"] };
    kit: V3Kit;

    shape?: { def: number; mid: number; att: number };
    spendStyle?: MatchdayConfig["theirSpendStyle"];
  };

  division?: number;
  kickoff?: MatchdayConfig["kickoff"];

  weather?: Weather;

  house?: HouseRule;

  rules?: MatchdayConfig["rules"];
  defParams: MatchdayConfig["defParams"];
  atkParams: MatchdayConfig["atkParams"];
  counterScale: number;
  counterMax: number;
};

function onGround(params: OddsParams, house: HouseRule | undefined): OddsParams {
  if (!house?.legs) return params;
  return {
    ...params,
    depletion: params.depletion * house.legs.cost,
    restRestore: params.restRestore * house.legs.rest,
  };
}

export function buildMatchConfig(input: BuildMatchInput): V3MatchConfig {
  const gk = input.fielded.find((p) => p.pos === "GK");
  const { def, atk } = namedHandsFromLineup(input.fielded);
  const formation = formationByName(input.formation);

  const choices = input.rules !== undefined && choicesLive({ rules: input.rules });
  const foot = input.division === undefined ? 0 : (CHOICES.FOOT_LIFT[input.division] ?? 0);
  const lift = choices ? CHOICES.OPPONENT_LIFT + foot : 0;
  const matchday: MatchdayConfig = {
    yourName: input.yourName,
    oppName: input.opponent.name,
    oppShort: input.opponent.short,
    theirAttackStyle: input.opponent.attackStyle,
    theirDefenceStyle: input.opponent.defenceStyle,
    yourDefHand: def,
    yourAtkHand: atk,
    theirAtkBase: input.opponent.atkBase + lift,
    theirDefBase: input.opponent.defBase + lift,
    yourGK: gk ? keeperProfileOf(gk) : { name: "Keeper", level: 2 },
    theirGK: {
      name: input.opponent.keeper.name,
      level: input.opponent.keeper.level,
      ...(input.opponent.keeper.type ? { type: input.opponent.keeper.type } : {}),
    },
    ...(input.kickoff ? { kickoff: input.kickoff } : {}),
    counterScale: input.counterScale,
    counterMax: input.counterMax,
    ...(input.opponent.spendStyle ? { theirSpendStyle: input.opponent.spendStyle } : {}),
    yourBench: benchFromLineup(input.fielded, input.bench),

    yourFormationTags: choices ? [...formation.tags, ...styleTags(input.fielded)] : formation.tags,
    ...(input.weather ? { weather: input.weather } : {}),
    defParams: choices ? onGround(input.defParams, input.house) : input.defParams,
    atkParams: choices
      ? {
          ...onGround(input.atkParams, input.house),
          dangerScale: CHOICES.ATTACK_DANGER,
          crowd: CHOICES.CROWD,
          pile: CHOICES.PILE,
          link: CHOICES.ATTACK_LINK,
          second: CHOICES.SECOND_LANE,
        }
      : input.atkParams,
    seed: input.seed,

    ...(input.rules ? { rules: input.rules } : {}),
    ...(choices && input.house ? { house: input.house } : {}),
  };
  return {
    matchday,
    deck: matchDeck(input.fielded, input.cohesion ?? COHESION_NEUTRAL),
    ...(choices && input.bench?.length
      ? { benchDeck: matchDeck(input.bench, COHESION_NEUTRAL).filter((c) => c.playerId) }
      : {}),
    yourKit: input.yourKit,
    theirKit: input.opponent.kit,
    yourShape: v3Formation(input.fielded),
    theirShape: v3OpponentFormation(input.opponent.shape),
  };
}

export { fullTimeSummary };
