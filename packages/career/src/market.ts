import type { FormationName, PackTier, Player, Position } from "@flowfootball/core";
import {
  LEVEL_CAP,
  MIN_KEEPERS,
  SQUAD_MIN,
  packPrice,
  buyPack as corebuyPack,
  dismissPack as coredismissPack,
  keepFromPack as corekeepFromPack,
  canFieldXI,
  isPackError,
  keepers,
  marketOpen as coreMarketOpen,
  repairLineup,
  validateLineup,
} from "@flowfootball/core";
import type { PackError, PackWorld } from "@flowfootball/core";
import type { CareerResult, CareerState } from "./state";
import { cloneState, isCareerError, takenNames } from "./state";
import {
  COHESION_COST_DEPARTURE,
  COHESION_COST_SIGNING,
  DEALER_SALE_BONUS,
  SELL_FRACTION,
  TRANSFER_PRICES,
  clampCohesion,
} from "./constants";
import { hasCoach } from "./coaches";
import { tell, VOSS_ID } from "./story/beats";

export type MarketError =
  | "MARKET_CLOSED"
  | "NO_SUCH_PLAYER"
  | "SQUAD_WOULD_COLLAPSE"
  | "SQUAD_AT_THE_FLOOR";

export function marketOpen(state: CareerState): boolean {
  return coreMarketOpen({ phase: state.phase, round: state.round });
}

export function playerPrice(p: Pick<Player, "level" | "potential" | "age">): number {
  const base = TRANSFER_PRICES[Math.min(LEVEL_CAP, Math.max(1, p.level))] ?? 0;
  const promise = Math.max(0, p.potential - p.level) * 90;
  const ageFactor = p.age >= 29 ? 0.6 : p.age >= 26 ? 0.85 : 1;
  return Math.max(30, Math.round(((base + promise) * ageFactor) / 10) * 10);
}

export function sellValue(p: Pick<Player, "level" | "potential" | "age">): number {
  return Math.max(20, Math.round((playerPrice(p) * SELL_FRACTION) / 10) * 10);
}

export function saleReceipt(state: CareerState, p: Player): number {
  const raw = sellValue(p);
  const cut = hasCoach(state.coaches, "dealer")
    ? Math.round((raw * DEALER_SALE_BONUS) / 10) * 10
    : raw;
  return Math.min(cut, feeCeiling(state, p) ?? cut);
}

export function feeCeiling(state: CareerState, p: Player): number | null {
  const fee = state.fees?.[p.id];
  return fee && p.level <= fee.level ? Math.round((fee.paid * SELL_FRACTION) / 10) * 10 : null;
}

function shapeIsFillable(roster: readonly Player[], formation: FormationName): boolean {
  return (
    validateLineup(roster, repairLineup(roster, { gk: "", out: [] }, formation), formation)
      .length === 0
  );
}

export function canPartWith(
  roster: readonly Player[],
  id: string,
  formation?: FormationName,
): boolean {
  const rest = roster.filter((p) => p.id !== id);
  const floor = rest.length >= SQUAD_MIN && keepers(rest).length >= MIN_KEEPERS && canFieldXI(rest);
  if (!floor || !formation) return floor;
  if (!shapeIsFillable(roster, formation)) return true;
  return shapeIsFillable(rest, formation);
}

function saleWouldBreakTheShape(state: CareerState, rest: readonly Player[]): boolean {
  const canNow = validateLineup(
    state.roster,
    repairLineup(state.roster, state.lineup, state.formation),
    state.formation,
  );
  if (canNow.length > 0) return false;
  return (
    validateLineup(rest, repairLineup(rest, state.lineup, state.formation), state.formation)
      .length > 0
  );
}

function removeMan(state: CareerState, id: string, paid: number): CareerResult<MarketError> {
  if (!marketOpen(state)) return { error: "MARKET_CLOSED" };
  const player = state.roster.find((p) => p.id === id);
  if (!player) return { error: "NO_SUCH_PLAYER" };
  const rest = state.roster.filter((p) => p.id !== id);
  if (rest.length < SQUAD_MIN) return { error: "SQUAD_AT_THE_FLOOR" };
  if (!canFieldXI(rest) || keepers(rest).length < MIN_KEEPERS) {
    return { error: "SQUAD_WOULD_COLLAPSE" };
  }
  if (saleWouldBreakTheShape(state, rest)) return { error: "SQUAD_WOULD_COLLAPSE" };
  const next = cloneState(state);
  next.roster = rest;
  next.coins += paid;
  next.cohesion = clampCohesion(next.cohesion - COHESION_COST_DEPARTURE);

  next.retiredNames = [...next.retiredNames, player.name];
  next.lineup = repairLineup(next.roster, next.lineup, next.formation);
  if (next.bought) next.bought = next.bought.filter((b) => b !== id);
  if (next.fees) delete next.fees[id];
  if (id === VOSS_ID) {
    if (paid > 0) tell(next, "voss.sold", { coins: paid });
    else tell(next, "voss.released");
  }
  return next;
}

export function sellPlayer(state: CareerState, id: string): CareerResult<MarketError> {
  const p = state.roster.find((x) => x.id === id);
  if (!p) return { error: "NO_SUCH_PLAYER" };
  return removeMan(state, id, saleReceipt(state, p));
}

export function releasePlayer(state: CareerState, id: string): CareerResult<MarketError> {
  return removeMan(state, id, 0);
}

function packSlice(state: CareerState): PackWorld {
  return {
    seed: state.seed,
    division: state.division,
    phase: state.phase,
    round: state.round,
    coins: state.coins,
    roster: state.roster,
    packsBought: state.packsBought,
    packsSinceWonderkid: state.packsSinceWonderkid,
    pendingPack: state.pendingPack,
  };
}

function foldPack(state: CareerState, next: PackWorld): CareerState {
  const out = cloneState(state);
  out.coins = next.coins;
  out.roster = next.roster.map((p) => ({ ...p }));
  out.packsBought = next.packsBought;
  out.packsSinceWonderkid = { ...next.packsSinceWonderkid };
  out.pendingPack = next.pendingPack ? structuredClone(next.pendingPack) : null;
  return out;
}

export function buyPack(
  state: CareerState,
  tier: PackTier,
  brief: Position | null = null,
): CareerResult<PackError> {
  const result = corebuyPack(packSlice(state), tier, brief, takenNames(state));
  if (isPackError(result)) return result;
  return foldPack(state, result);
}

export function keepFromPack(state: CareerState, playerId: string): CareerResult<PackError> {
  const result = corekeepFromPack(packSlice(state), playerId);
  if (isPackError(result)) return result;
  const next = foldPack(state, result);
  next.cohesion = clampCohesion(next.cohesion - COHESION_COST_SIGNING);
  if (next.bought) next.bought = [...next.bought, playerId];
  const man = next.roster.find((p) => p.id === playerId);
  const trip = state.pendingPack;
  if (man && trip)
    next.fees = {
      ...next.fees,
      [man.id]: { paid: packPrice(trip.tier, trip.brief), level: man.level },
    };
  return next;
}

export function dismissPack(state: CareerState): CareerResult<PackError> {
  const result = coredismissPack(packSlice(state));
  if (isPackError(result)) return result;
  return foldPack(state, result);
}

export { isCareerError };
