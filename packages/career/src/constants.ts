export const ROUNDS_PER_SEASON = 7;

export const TOP_DIVISION = 1;
export const BOTTOM_DIVISION = 5;
export const DIVISIONS: readonly number[] = [1, 2, 3, 4, 5];
export const CLUBS_PER_DIVISION = 8;

export const PROMOTED_PER_SEASON = 2;
export const RELEGATED_PER_SEASON = 2;

export const POINTS_WIN = 3;
export const POINTS_DRAW = 1;

export const STARTING_COINS = 120;
export const COINS_WIN = 100;
export const COINS_DRAW = 40;
export const COINS_LOSS = 10;

export const POSITION_PAYOUT: readonly number[] = [400, 300, 220, 160, 120, 90, 60, 40];

export function divisionMultiplier(division: number): number {
  return 1 + (BOTTOM_DIVISION - division) * 0.5;
}

export function matchPurse(result: "win" | "draw" | "loss"): number {
  return result === "win" ? COINS_WIN : result === "draw" ? COINS_DRAW : COINS_LOSS;
}

export function isPayablePosition(position: number): boolean {
  return Number.isInteger(position) && position >= 1 && position <= POSITION_PAYOUT.length;
}

export function seasonPurse(position: number, division: number): number {
  if (!isPayablePosition(position)) return 0;
  return Math.round(POSITION_PAYOUT[position - 1] * divisionMultiplier(division));
}

export const STARTING_COHESION = 70;
export const COHESION_MAX = 100;
export const COHESION_PER_MATCH = 5;

export const COHESION_COST_SIGNING = 12;
export const COHESION_COST_DEPARTURE = 4;

export const COHESION_DERBY_WIN = 10;
export const COHESION_DERBY_LOSS = 10;
export const COHESION_DERBY_HIDING = 20;

export const DERBY_HIDING = 3;

export const TOWN_MEETING_AFTER = 3;
export const TOWN_WHIP_ROUND = 200;

export const OLD_BOY_AFTER = 5;

export const VOSS_BOOT_GOALS = 4;

export function clampCohesion(value: number): number {
  return Math.max(0, Math.min(COHESION_MAX, value));
}

export const TRAIN_PER_ROUND_CAP = 3;

export const ACADEMY_BASE_INTAKE = 2;

export const ACADEMY_EXTRA_CHANCE = 0.3;

export const ACADEMY_MAX_INTAKE = 6;

export const TREAT_COST = 15;
export const TREAT_FITNESS = 40;
export const TRAIN_COST = 25;
export const TRAIN_XP = 4;

export const TRANSFER_PRICES: readonly number[] = [0, 100, 250, 450, 700, 1000];

export const SELL_FRACTION = 0.6;

export const DEALER_SALE_BONUS = 1.25;

export const CAREER_AXES = {
  fixtures: "career.fixtures",

  paper: "career.paper",

  decline: "career.decline",

  retire: "career.retire",

  academy: "career.academy",

  match: "career.match",
} as const;

export type CareerAxis = (typeof CAREER_AXES)[keyof typeof CAREER_AXES];
