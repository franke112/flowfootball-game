import type { FlightProfile } from "../beats";
import type { VenomKey } from "./venom";
import { venomKey } from "./venom";

export const TRAIL_SLOTS = 6;
export const TRAIL_N: Readonly<Record<VenomKey, number>> = {
  screamer: 6,
  pure: 4,
  placed: 4,
  scuffed: 2,
};

export const TRAIL_DEFAULT = 4;

export function trailFor(
  tier: string | null | undefined,
  prof: FlightProfile,
  off?: boolean,
): number {
  if (off) return TRAIL_DEFAULT;
  const key = tier == null ? null : venomKey(tier);
  if (prof === "shot" || prof === "rico") return key ? TRAIL_N[key] : TRAIL_DEFAULT;
  return key ? TRAIL_N[key] : 2;
}

export function trailWarm(tier: string | null | undefined): boolean {
  return tier != null && venomKey(tier) === "screamer";
}

export const TRAIL_SPEED_MIN = 0.6;
export const TRAIL_END_T = 0.92;

export const TRAIL_DT = 16;

export const TRAIL_OPACITY = { warm: 0.52, cold: 0.42 } as const;
export const TRAIL_SIZE = { base: 8, min: 3, fallWarm: 1.05, fallCold: 1.6 } as const;

export interface Ghost {
  readonly i: number;
  readonly x: number;
  readonly y: number;
  readonly opacity: number;

  readonly size: number;
  readonly warm: boolean;
}

export function ghostOpacity(i: number, n: number, warm: boolean): number {
  return round2((warm ? TRAIL_OPACITY.warm : TRAIL_OPACITY.cold) * (1 - i / n));
}

export function ghostSize(i: number, warm: boolean): number {
  return Math.max(
    TRAIL_SIZE.min,
    TRAIL_SIZE.base - i * (warm ? TRAIL_SIZE.fallWarm : TRAIL_SIZE.fallCold),
  );
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
