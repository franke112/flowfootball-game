export const PITCH_AR = 1.5441;

export const M_PER_X_UNIT = 0.68;
export const M_PER_Y_UNIT = 1.05;

export const LBL_FLOOR = 8;

export const NETPAD = 0.029412;

export const REF_W = 880;

export const PS_SMALL = 0.55;

const W_M = 7.32;
const H_M = 2.44;
const NET_M = 2;
const PITCH_W_M = 68;
const PITCH_L_M = 105;

const W = (W_M / PITCH_W_M) * 100;
const HALF = W / 2;

const OLDHALF = 10;
const KEEP_OFF = 4;

export const GOAL = {
  W_M,
  H_M,
  NET_M,
  PITCH_W_M,
  PITCH_L_M,

  W,

  HALF,

  K: HALF / OLDHALF,
  POST_L: 50 - HALF,
  POST_R: 50 + HALF,

  NET_RATIO: NET_M / W_M,

  LINE_T: 1,
  LINE_B: 99,

  KEEP_OFF,

  x(old: number): number {
    return 50 + ((old - 50) * HALF) / OLDHALF;
  },

  line(atk: boolean): number {
    return atk ? 1 : 99;
  },

  dy(atk: boolean, off: number): number {
    return atk ? 1 + off : 99 - off;
  },

  keepY(atk: boolean): number {
    return atk ? 1 + KEEP_OFF : 99 - KEEP_OFF;
  },

  past(atk: boolean): number {
    const o = HALF + W * 0.12;
    return atk ? 50 + o : 50 - o;
  },

  inFrame(x: number): boolean {
    return x > 50 - HALF && x < 50 + HALF;
  },

  onPost(x: number): boolean {
    const d = Math.abs(Math.abs(x - 50) - HALF);
    return d <= W * 0.045;
  },
} as const;

export const TIER_BAND: readonly [number, number] = [42, 58];

export function tierAim(x: number): number {
  return Math.max(TIER_BAND[0], Math.min(TIER_BAND[1], x));
}

export function clampGoal(x: number): number {
  return Math.max(GOAL.x(42), Math.min(GOAL.x(58), x));
}

export const CLAMP_BAND: readonly [number, number] = [GOAL.x(42), GOAL.x(58)];

export function postGap(): number {
  const postBandInnerEdge = GOAL.POST_L + GOAL.W * 0.045;
  return CLAMP_BAND[0] - postBandInnerEdge;
}

export const POST24 = { IN: 0.24, OUT: 0.3 } as const;

export function postAimIn(x: number): number {
  const s = x >= 50 ? 1 : -1;
  return 50 + s * (GOAL.HALF - POST24.IN);
}

export function postAimOut(x: number): number {
  const s = x >= 50 ? 1 : -1;
  return 50 + s * (GOAL.HALF + POST24.OUT);
}

export function metres(ax: number, ay: number, bx: number, by: number): number {
  const dx = (ax - bx) * M_PER_X_UNIT;
  const dy = (ay - by) * M_PER_Y_UNIT;
  return Math.sqrt(dx * dx + dy * dy);
}

export function units(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export const RECOV_PACE = 18.67;

export const RECOV_CAP = 2600;
export const RECOV_MIN = 380;

export const SEP_MID = 2.3;
export const SEP_GOAL = 1.1;
export const SEP_PUSH = 1.0435;

export function spreadX(i: number, n: number): number {
  if (n <= 0) throw new RangeError("spreadX: n must be >= 1");
  if (n === 1) return 50;
  const inset = 12;
  return inset + ((100 - 2 * inset) * i) / (n - 1);
}
