import type { SaveFamily } from "./beats";
import { GOAL, metres } from "./geometry";
import { pDraw } from "./patterns/select";

export const BLOCK_RANGE_M = 16.5;

export const SAVE_SALT = 2;

export const SAVE_BRANCH_FAMILIES = ["GATHER", "PARRY", "BLOCK"] as const;

export interface SaveCast {
  readonly family: Extract<SaveFamily, "GATHER" | "PARRY" | "BLOCK">;

  readonly m: number;

  readonly pointBlank: boolean;
}

export function castSave(args: {
  readonly seed: number;
  readonly index: number;
  readonly atk: boolean;

  readonly fx: number;
  readonly fy: number;
}): SaveCast {
  const { seed, index, atk, fx, fy } = args;
  const m = metres(fx, fy, 50, GOAL.line(atk));
  const pointBlank = m <= BLOCK_RANGE_M;
  const n = pointBlank ? 3 : 2;
  const family = SAVE_BRANCH_FAMILIES[pDraw(seed, index, SAVE_SALT) % n];
  return { family, m, pointBlank };
}
