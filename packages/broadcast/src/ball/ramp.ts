import type { SceneBeat } from "../beats";

export const HIT_STOP_MS = 100;

export const RAMP_TAIL_MS = 600;

export function beatRate(b: SceneBeat): number {
  const r = b.rate;
  return typeof r === "number" && r > 0 ? r : 1;
}

export function beatSlow(b: SceneBeat): boolean {
  return b.kind === "shot" && !!b.slow;
}

export function beatMs(nominal: number, b: SceneBeat): number {
  return Math.max(0, Math.round(nominal * beatRate(b)) + (b.extra ?? 0));
}

export interface RampStage {
  readonly rate: number;
  readonly slow: boolean;

  readonly hitStopMs: number;

  readonly plantMs: number;

  readonly followMs: number;

  readonly tailMs: number;
}

export const PLANT_MS = 140;
export const FOLLOW_MS = 200;

export function rampStage(b: SceneBeat): RampStage {
  const rate = beatRate(b);
  return {
    rate,
    slow: beatSlow(b),
    hitStopMs: Math.round(HIT_STOP_MS * rate),
    plantMs: Math.round(PLANT_MS * rate),
    followMs: Math.round(FOLLOW_MS * rate),
    tailMs: Math.round(RAMP_TAIL_MS * rate),
  };
}
