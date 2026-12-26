import type { Player } from "@flowfootball/core";
import { FITNESS_MAX, LEVEL_CAP, levelForXp } from "@flowfootball/core";
import type { CareerResult, CareerState } from "./state";
import { cloneState, noteRisen } from "./state";
import { TRAIN_COST, TRAIN_PER_ROUND_CAP, TRAIN_XP, TREAT_COST, TREAT_FITNESS } from "./constants";

export type TrainingError =
  | "NO_SUCH_PLAYER"
  | "NOT_ENOUGH_COINS"
  | "ALREADY_THIS_ROUND"
  | "ROUND_CAP_REACHED"
  | "ALREADY_FRESH"
  | "AT_HIS_CEILING";

export function treatPlayer(state: CareerState, id: string): CareerResult<TrainingError> {
  const p = state.roster.find((x) => x.id === id);
  if (!p) return { error: "NO_SUCH_PLAYER" };
  if (state.coins < TREAT_COST) return { error: "NOT_ENOUGH_COINS" };
  if (state.treatedIds.includes(id)) return { error: "ALREADY_THIS_ROUND" };
  if (p.fitness >= FITNESS_MAX) return { error: "ALREADY_FRESH" };
  const next = cloneState(state);
  next.coins -= TREAT_COST;
  next.treatedIds.push(id);
  next.roster = next.roster.map((x) =>
    x.id === id ? { ...x, fitness: Math.min(FITNESS_MAX, x.fitness + TREAT_FITNESS) } : x,
  );
  return next;
}

export function trainPlayer(state: CareerState, id: string): CareerResult<TrainingError> {
  const p = state.roster.find((x) => x.id === id);
  if (!p) return { error: "NO_SUCH_PLAYER" };
  if (state.coins < TRAIN_COST) return { error: "NOT_ENOUGH_COINS" };
  if (state.trainedIds.includes(id)) return { error: "ALREADY_THIS_ROUND" };
  if (state.trainedIds.length >= TRAIN_PER_ROUND_CAP) return { error: "ROUND_CAP_REACHED" };
  if (p.level >= p.ceiling) return { error: "AT_HIS_CEILING" };
  const next = cloneState(state);
  next.coins -= TRAIN_COST;
  next.trainedIds.push(id);
  next.roster = next.roster.map((x) => {
    if (x.id !== id) return x;
    const xp = x.xp + TRAIN_XP;
    return {
      ...x,
      xp,
      level: Math.min(x.ceiling, LEVEL_CAP, Math.max(x.level, levelForXp(xp))),
    };
  });
  noteRisen(state.roster, next);
  return next;
}

export function trainable(p: Player): boolean {
  return p.level < p.ceiling;
}

export function sessionsLeftThisRound(state: CareerState): number {
  return Math.max(0, TRAIN_PER_ROUND_CAP - state.trainedIds.length);
}
