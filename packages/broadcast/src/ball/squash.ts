export type ImpactKind = "boot" | "gloves" | "turf" | "net" | "post" | "body" | "loose" | "bobble";

export interface SquashPair {
  readonly along: number;
  readonly across: number;
}

const pair = (d: number): SquashPair => ({ along: 1 - d, across: 1 + d });

export const SQUASH = {
  BOOT: pair(0.28),
  TURF: pair(0.15),
  POP: pair(0.22),
} as const;

export const SQUASH_PAIRS: readonly SquashPair[] = [SQUASH.BOOT, SQUASH.TURF, SQUASH.POP];

export function pairFor(kind: ImpactKind): SquashPair {
  if (kind === "turf" || kind === "loose") return SQUASH.TURF;
  if (kind === "bobble") return SQUASH.POP;
  return SQUASH.BOOT;
}

export const SQUASH_MS = 90;

export interface Impact {
  readonly kind: ImpactKind;

  readonly angle: number;
  readonly pair: SquashPair;
  readonly ms: number;
}

export interface SquashState {
  readonly impact: Impact | null;
  readonly elapsed: number;
}

export const SQUASH_IDLE: SquashState = { impact: null, elapsed: 0 };

export function impact(kind: ImpactKind, angle: number, ms: number = SQUASH_MS): Impact {
  return { kind, angle, pair: pairFor(kind), ms };
}

export interface PitchHold {
  readonly frozen: boolean;
  readonly gauge: boolean;
}

export function squashStart(s: SquashState, im: Impact, pitch: PitchHold): SquashState {
  if (pitch.frozen || pitch.gauge) return s;
  return { impact: im, elapsed: 0 };
}

export function squashFreeze(_s: SquashState): SquashState {
  return SQUASH_IDLE;
}

export function squashTick(s: SquashState, dt: number, pitch: PitchHold): SquashState {
  if (pitch.frozen) return SQUASH_IDLE;
  if (!s.impact) return SQUASH_IDLE;
  const e = s.elapsed + dt;
  return e >= s.impact.ms ? SQUASH_IDLE : { impact: s.impact, elapsed: e };
}

export interface SquashFrame {
  readonly angle: number;
  readonly sx: number;
  readonly sy: number;

  readonly amount: number;
}

export function squashFrame(s: SquashState): SquashFrame | null {
  const im = s.impact;
  if (!im) return null;
  const e = s.elapsed / im.ms;
  if (e >= 1) return null;
  const k = 1 - e;
  const sx = 1 + (im.pair.along - 1) * k;
  const sy = 1 + (im.pair.across - 1) * k;
  return { angle: im.angle, sx, sy, amount: round3(1 - sx) };
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
