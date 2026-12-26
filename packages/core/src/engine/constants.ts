import type { AllocationParams, OddsParams, SpendStyle } from "../types";

export const SCHEDULED_POSSESSIONS = 8;

export const HALF_AT = 4;

export const MAX_BREAKS = 2;

export const MAX_BREAKS_PER_HALF = 1;

export const PEAK_REFRACTORY = 1;

export const GRIND_DEPLETION = 0.12;

export const DEFAULT_MATCHDAY_TUNING = {
  counterScale: 0.18,

  counterMax: 1.6,
} as const;

export const V3 = {
  HAND: 5,

  MAX_COMMIT: 3,

  buildPressure: (theirDefBase: number): number => Math.round(theirDefBase * 0.5),
  breakResist: (theirDefBase: number): number => Math.round(theirDefBase * 0.55),

  ARR_LO: -4,
  ARR_HI: 6,

  ARR_CARRY: 0.3,

  DUEL_MID: 0.62,
  DUEL_K: 0.06,
  DUEL_LO: 0.15,
  DUEL_HI: 0.9,

  EDGE_SCALE: 0.9,
  EDGE_CAP: 8,

  SHAPE_AT: 3,
  SHAPE_TAG: 2,

  BANK_BASE: 0.1,
  BANK_STEP: 0.02,
  BANK_CAP: 0.28,

  THEIR_REACH_BASE: 0.86,
  THEIR_REACH_LO: 0.5,
  PRESS_CUT: 0.28,
  PRESS_FATIGUE: 0.14,
} as const;

export const CHOICES = {
  OPPONENT_LIFT: 2,

  FOOT_LIFT: { 5: 3, 1: -1 } as Readonly<Record<number, number>>,

  ATTACK_DANGER: 42,

  CROWD: 3,

  PILE: 2,
  ATTACK_LINK: 0,
  SECOND_LANE: 0.75,

  WANDER: 0.35,

  PRESS_CUT: 0.28,
  PRESS_LEGS: 0.35,

  PRESS_BREAK: 3,

  BANK_BASE: 0.36,
  BANK_STEP: 0.09,
  BANK_REL: 0.35,
  BANK_LO: 0.05,
  BANK_CAP: 0.7,

  BUILD_CARRY: 1,
  BUILD_TOP: 8,
  DUEL_HOLD: 2,

  PEN_BAND: 0.02,
  CORNER_BAND: 0.28,

  FK_SET: 3,
  FK_QUALITY_K: 0.035,
  FK_HI: 0.45,
  WIDE_BONUS: 0.14,
  WIDE_HI: 0.4,
} as const;

export const SP = {
  FOUL_BASE: 0.18,

  FOUL_LUNGE_K: 0.6,

  FOUL_LO: 0.06,
  FOUL_HI: 0.42,

  OFF_FOUL: 0.08,

  EDGE_AT: 2,

  PEN_BAND: 0.06,

  PEN_BASE: 0.75,
  PEN_LO: 0.6,
  PEN_HI: 0.85,

  PEN_QUALITY_K: 0.012,

  PEN_NEUTRAL_QUALITY: 5,

  PEN_KEEPER_K: 0.02,

  PEN_DIVE_READ: 0.12,

  FK_BASE: 0.12,
  FK_QUALITY_K: 0.014,
  FK_KEEPER_K: 0.012,
  FK_LO: 0.04,
  FK_HI: 0.32,

  WALL_MIN: 4,
  WALL_MAX: 5,

  SHORT_EDGE: 1,

  CORNER_BAND: 0.12,

  CORNER_BASE: 0.09,

  CORNER_DELIVERY_K: 0.006,

  CORNER_TARGET_K: 0.008,

  CORNER_KEEPER_K: 0.012,

  CORNER_CLAIM_READ: 0.04,
  CORNER_LO: 0.03,
  CORNER_HI: 0.28,

  CORNER_CLAIM: 0.26,
  CORNER_PUNCH: 0.2,
  CORNER_SECOND: 0.2,

  CORNER_READ_SHIFT: 0.12,

  CORNER_SECOND_DECAY: 0.75,

  WIDE_DELIVERY_BONUS: 0.02,
} as const;

export const DEFAULT_ALLOC_PARAMS: AllocationParams = {
  offZone: 0.5,
  link: 2,
  funnelFires: "engage",
};

export const DEFAULT_ODDS_PARAMS: OddsParams = {
  readLeverage: 2.0,
  tellReliability: 0.72,
  intentSharp: 0.15,
  depletion: 0.35,
  restRestore: 0.5,
  freshMin: 0.3,
  clampLo: 0.05,
  clampHi: 0.9,
  sideWeight: 0.35,

  dangerScale: 24,
  psychCurve: 1.0,
  ordLo: 1.0,
  ordHi: 1.0,
  bigIntensity: 1.6,
};

export const DEFAULT_ATTACK_PARAMS: OddsParams = {
  readLeverage: 2.0,
  tellReliability: 0.72,
  intentSharp: 0.15,
  depletion: 0.35,
  restRestore: 0.5,
  freshMin: 0.3,
  clampLo: 0.05,
  clampHi: 0.9,
  sideWeight: 0.35,

  dangerScale: 39,
  psychCurve: 1.0,
  ordLo: 1.0,
  ordHi: 1.0,
  bigIntensity: 0.55,
};

export const THREAT_JITTER = 2;
export const COVER_JITTER = 2;

export const ROLE_JITTER = 1;

export const KEEPER_BASE = 0.05;
export const KEEPER_PER_LEVEL = 0.06;
export const KEEPER_STOPPER_BONUS = 0.05;
export const KEEPER_COMMANDER_BONUS = 0.03;
export const KEEPER_EFF_LO = 0.05;
export const KEEPER_EFF_HI = 0.42;

export const KEEPER_TIRED_AT = 60;
export const KEEPER_TIRED_LEVEL_PENALTY = 1;

export const PLAYER_BASE_OFFSET = 6;
export const PLAYER_BASE_PER_LEVEL = 2.2;

export const SPEND_STYLES = {
  balanced: {
    label: "a settled side — they pick their moments",
    baseCommit: 1,
    recovery: 0.7,
    subBelow: 0.6,
  },
  grind: {
    label: "they run their stars into the ground",
    baseCommit: 2,
    recovery: 0.5,
    subBelow: 0.35,
  },
  rotate: {
    label: "they rotate hard — fresh runners all day",
    baseCommit: 1,
    recovery: 0.85,
    subBelow: 0.8,
  },
} as const satisfies Record<string, SpendStyle>;

export type SpendStyleName = keyof typeof SPEND_STYLES;

export const CARDS_PER_PLAYER = 4;

export const COHESION_NEUTRAL = 50;

export const COHESION_FOURTH_CLUB_CARD = 90;
export const CLUB_CARDS_BASE = 3;
export const CLUB_CARDS_BONUS = 4;

export const LINK_BONUS_2 = 2;
export const LINK_BONUS_3 = 5;
export const RUN_BONUS = 4;
export const MAX_COMBO_BONUS = 5;
