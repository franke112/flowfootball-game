import { GOAL, tierAim } from "../geometry";

export type VenomKey = "screamer" | "pure" | "placed" | "scuffed";

export function venomKey(tier: string | null | undefined): VenomKey {
  const k = String(tier ?? "pure").toLowerCase();
  return k === "screamer" || k === "placed" || k === "scuffed" ? k : "pure";
}

export const SCREAMER_DIST = 20;

export function tierDistance(aimX: number, fromX: number, lineY: number, fromY: number): number {
  return Math.hypot(tierAim(aimX) - fromX, lineY - fromY);
}

export const VENOM_MS: Readonly<Record<VenomKey, number>> = {
  screamer: 0.78,
  pure: 1,
  placed: 1,
  scuffed: 1.3,
};

export function strikeMs(dist: number, tier: string | null | undefined): number {
  return Math.max(70, Math.round(Math.max(1, dist) * 5 * VENOM_MS[venomKey(tier)]));
}

export const KNUCKLE_CURL_MAX = 0.05;
export function knuckleEligible(tier: string | null | undefined, curl: number): boolean {
  const k = venomKey(tier);
  return (k === "screamer" || k === "pure") && Math.abs(curl || 0) < KNUCKLE_CURL_MAX;
}

export function isSquirmer(pipCount: number, drawnPip: number, tier: string): boolean {
  return pipCount >= 3 && drawnPip === pipCount - 1 && venomKey(tier) !== "screamer";
}

export const PLACEMENT_OLD_UNITS = 4;
export function placementOffset(drawnPip: number): number {
  return (drawnPip % 2 === 0 ? -1 : 1) * PLACEMENT_OLD_UNITS * GOAL.K;
}

export function tierAimDecoupled(): boolean {
  for (let x = -20; x <= 120; x += 0.25) {
    if (tierAim(x) !== Math.max(42, Math.min(58, x))) return false;
  }

  return tierAim(0) === 42 && tierAim(100) === 58 && GOAL.POST_L !== 42;
}
