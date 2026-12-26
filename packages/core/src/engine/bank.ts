import type { Card, NumberTag } from "../types";
import { effectiveValue } from "../cards/cards";
import { CHOICES, V3 } from "./constants";
import { choicesLive } from "./setpiece";
import { type MatchdayState, currentPossession, keeperBend } from "./box";

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

export function crossValue(saved: readonly Card[]): number {
  const card = crossCard(saved);
  return card ? effectiveValue(card, "BREAK", "attack", 0) : 0;
}

export function crossCard(saved: readonly Card[]): Card | null {
  let best: Card | null = null;
  let bestValue = 0;
  for (const c of saved) {
    const v = effectiveValue(c, "BREAK", "attack", 0);
    if (v > bestValue) {
      bestValue = v;
      best = c;
    }
  }
  return best;
}

export function bankP(saved: readonly Card[], timesCrossed = 0): number {
  const value = crossValue(saved) - timesCrossed;
  return clamp(V3.BANK_BASE + value * V3.BANK_STEP, V3.BANK_BASE, V3.BANK_CAP);
}

export function crossP(
  saved: readonly Card[],
  theirDefBase: number,
  timesCrossed = 0,
  arrival = 0,
): number {
  const over =
    crossValue(saved) + Math.min(0, arrival) - timesCrossed - CHOICES.BANK_REL * theirDefBase;
  return clamp(CHOICES.BANK_BASE + over * CHOICES.BANK_STEP, CHOICES.BANK_LO, CHOICES.BANK_CAP);
}

export type BankOdds = {
  readonly p: number;

  readonly struck: number;

  readonly crossValue: number;

  readonly timesCrossed: number;

  readonly keeperEff: number;

  readonly tags: NumberTag[];
};

export function bankOdds(state: MatchdayState, saved: readonly Card[], arrival: number): BankOdds {
  const mp = currentPossession(state);
  if (!mp) throw new Error("bankOdds called at full time");
  const timesCrossed = state.crossesTaken[mp.side];
  const value = crossValue(saved);
  const choices = choicesLive(state.cfg);
  const struck = choices
    ? crossP(saved, state.cfg.theirDefBase, timesCrossed, arrival)
    : bankP(saved, timesCrossed);
  const floor = choices ? CHOICES.BANK_LO : V3.BANK_BASE;
  const p = Math.max(floor, keeperBend(struck, mp.keeperEff, mp.params));
  const tags: NumberTag[] = [{ name: "The ball you kept back", value }];
  if (choices && arrival < 0) tags.push({ name: "Crossed from deep", value: arrival });
  if (timesCrossed > 0) tags.push({ name: "They have seen this cross", value: -timesCrossed });
  return { p, struck, crossValue: value, timesCrossed, keeperEff: mp.keeperEff, tags };
}

export function bankScorer(saved: readonly Card[]): string | null {
  return crossCard(saved)?.playerName ?? null;
}

export function bankIsEvCorrect(bank: number, bestPush: number): boolean {
  return bank >= bestPush;
}
