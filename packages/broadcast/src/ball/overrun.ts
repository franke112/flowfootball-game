export const MEET_FRAC = 0.72;

export const STEP_MIN_MS = 60;

export const OVER_MIN_DIST = 0.5;

export const BOUNDS = { x0: 2, x1: 98, y0: 1, y1: 99 } as const;

export function clampX(x: number): number {
  return Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x));
}
export function clampY(y: number): number {
  return Math.max(BOUNDS.y0, Math.min(BOUNDS.y1, y));
}

export interface OverrunFlight {
  readonly to: readonly [number, number];

  readonly meet: readonly [number, number];
  readonly meetMs: number;

  readonly stepMs: number;

  readonly ran: number;
}

export function overrunFlight(
  from: readonly [number, number],
  aim: readonly [number, number],
  over: number,
  ms: number,
): OverrunFlight | null {
  const dx = aim[0] - from[0];
  const dy = aim[1] - from[1];
  const dist = Math.hypot(dx, dy);
  if (!(over > 0) || dist <= OVER_MIN_DIST || ms <= 0) return null;
  const ux = dx / dist;
  const uy = dy / dist;
  const to: [number, number] = [clampX(aim[0] + ux * over), clampY(aim[1] + uy * over)];
  const meetMs = Math.round(ms * MEET_FRAC);

  const aimC: [number, number] = [clampX(aim[0]), clampY(aim[1])];
  return {
    to,
    meet: [aim[0], aim[1]],
    meetMs,
    stepMs: Math.max(STEP_MIN_MS, Math.round(ms * (1 - MEET_FRAC))),
    ran: round3(Math.hypot(to[0] - aimC[0], to[1] - aimC[1])),
  };
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
