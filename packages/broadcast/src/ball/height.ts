export const BALL_Z = { shadow: 4, dot: 5, trail: 6, ball: 8 } as const;

export const RIM_PX = 1;
export const RIM_TONE = "rgba(11,30,19,.55)";

export function liftMaxOf(d: number): number {
  return Math.min(6.8, d * 0.16) + 1.4;
}

export interface HeightFrame {
  readonly lift: number;
  readonly liftMax: number;

  readonly frac: number;
  readonly shadowScale: number;
  readonly shadowBlur: number;
  readonly shadowOpacity: number;
  readonly bright: number;

  readonly ballScale: number;
}

export const SHADOW_MIN_SCALE = 0.55;
export const SHADOW_SHRINK = 0.42;
export const SHADOW_BLUR_K = 0.9;
export const SHADOW_MIN_OPACITY = 0.25;
export const SHADOW_BASE_OPACITY = 0.85;
export const SHADOW_FADE_K = 0.09;
export const BRIGHT_APEX = 0.06;
export const BALL_SCALE_K = 0.55;
export const BALL_SCALE_REF = 4.5;

export function heightAt(lift: number, liftMax: number, blurOff?: boolean): HeightFrame {
  const lm = liftMax > 0 ? liftMax : 0;
  const l = lift > 0 ? lift : 0;
  const frac = lm > 0 ? Math.max(0, Math.min(1, l / lm)) : 0;
  return {
    lift: lm > 0 ? l : 0,
    liftMax: lm,
    frac,
    shadowScale: Math.max(SHADOW_MIN_SCALE, 1 - SHADOW_SHRINK * frac),
    shadowBlur: blurOff ? 0 : round3(SHADOW_BLUR_K * frac),
    shadowOpacity:
      lm > 0
        ? Math.max(SHADOW_MIN_OPACITY, SHADOW_BASE_OPACITY - frac * lm * SHADOW_FADE_K)
        : SHADOW_BASE_OPACITY,
    bright: round4(1 + BRIGHT_APEX * frac),
    ballScale: lm > 0 ? 1 + BALL_SCALE_K * Math.min(1, l / BALL_SCALE_REF) : 1,
  };
}

export const STRETCH_K = 0.22;
export const STRETCH_MAX = 0.9;
export function stretchAt(speed: number, lifted: boolean): { sx: number; sy: number } {
  const st = lifted ? 1 : 1 + Math.min(STRETCH_MAX, speed * STRETCH_K);
  return { sx: st, sy: st > 1 ? 1 / Math.sqrt(st) : 1 };
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
