import { PITCH_AR, REF_W } from "../geometry";

export const ROLLK = 0.45;

export const ROLL_AIR = 1.6;
export const ROLL_SHOT = 1.5;

export const BALL_PX = 11;

export const PX_PER_X = REF_W / 100;
export const PX_PER_Y = (REF_W * PITCH_AR) / 100;

export function ballPx(dxu: number, dyu: number): number {
  return Math.hypot(dxu * PX_PER_X, dyu * PX_PER_Y);
}

export function rollSign(dx: number, dy: number, curl: number): 1 | -1 {
  if (curl) return curl > 0 ? 1 : -1;
  if (Math.abs(dx) > 0.05) return dx > 0 ? 1 : -1;
  return dy > 0 ? 1 : -1;
}

export function rollMult(air: boolean, profile: string): number {
  return (air ? ROLL_AIR : 1) * (profile === "shot" ? ROLL_SHOT : 1);
}

export function rollDegFor(px: number, mult: number, diam: number = BALL_PX): number {
  return (px / (Math.PI * diam)) * 360 * ROLLK * mult;
}

export function rollExpected(dxu: number, dyu: number, mult: number): number {
  return rollDegFor(ballPx(dxu, dyu), mult);
}

export const ROLL_WRAP = 36000;
export function wrapRoll(deg: number): number {
  return deg > ROLL_WRAP || deg < -ROLL_WRAP ? deg % 360 : deg;
}

export const WOBBLE = { out: 9, back: 3.5, outMs: 150, backAt: 160, backMs: 200 } as const;

export interface WobbleStep {
  readonly at: number;
  readonly deg: number;
  readonly ms: number;
  readonly ease: string;
}
export function wobbleSteps(sign: 1 | -1): readonly WobbleStep[] {
  const ease = "cubic-bezier(.25,.46,.45,.94)";
  return [
    { at: 0, deg: WOBBLE.out * sign, ms: WOBBLE.outMs, ease },
    { at: WOBBLE.backAt, deg: -WOBBLE.back * sign, ms: WOBBLE.backMs, ease },
  ];
}

export interface RollEntry {
  readonly profile: string;
  readonly expected: number;
  readonly actual: number;
  readonly sign: 1 | -1;
  readonly spun: boolean;
}
