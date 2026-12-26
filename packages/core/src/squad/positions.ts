import type { Position } from "../types";

const BRIEF_POSITION_ORDER = {
  GK: 0,
  DEF: 1,
  MID: 2,
  ATT: 3,
} satisfies Record<Position, number>;

export const BRIEF_POSITIONS: readonly Position[] = (
  Object.keys(BRIEF_POSITION_ORDER) as Position[]
).sort((a, b) => BRIEF_POSITION_ORDER[a] - BRIEF_POSITION_ORDER[b]);
