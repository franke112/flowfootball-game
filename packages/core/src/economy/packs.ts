import type { Position } from "../types";
import { LEVEL_CAP } from "../squad/player";

export type PackTier = "SCOUTING" | "NETWORK" | "BLUECHIP";

export const PACK_TIERS: readonly PackTier[] = Object.freeze([
  "SCOUTING",
  "NETWORK",
  "BLUECHIP",
] as const);

export type PackSpec = {
  readonly price: number;
  readonly reveal: number;

  readonly floor: number;
  readonly minAge: number;
  readonly maxAge: number;
  readonly wonderkidRate: number;

  readonly pity: number;

  readonly copy: string;
};

export const PACKS: Readonly<Record<PackTier, PackSpec>> = Object.freeze({
  SCOUTING: Object.freeze({
    price: 60,
    reveal: 3,
    floor: 1,
    minAge: 21,
    maxAge: 31,
    wonderkidRate: 0.02,
    pity: 30,
    copy: "A name off the non-league grapevine.",
  }),
  NETWORK: Object.freeze({
    price: 140,
    reveal: 4,
    floor: 2,
    minAge: 20,
    maxAge: 29,
    wonderkidRate: 0.05,
    pity: 10,
    copy: "The scouting network earns its petrol money.",
  }),
  BLUECHIP: Object.freeze({
    price: 280,
    reveal: 5,
    floor: 3,
    minAge: 19,
    maxAge: 27,
    wonderkidRate: 0.15,
    pity: 4,
    copy: "The chairman clears his throat and reaches for the chequebook.",
  }),
});

export function packLevelFloor(tier: PackTier, division: number): number {
  return Math.min(LEVEL_CAP, PACKS[tier].floor + (division <= 2 ? 1 : 0));
}

export const PACK_LEVEL_BUMP_CHANCE = 0.35;

export const SCOUTING_BRIEF_SURCHARGE = 0.4;

export function briefedSlots(tier: PackTier): number {
  return Math.ceil(PACKS[tier].reveal / 2);
}

export function packPrice(tier: PackTier, brief: Position | null = null): number {
  const base = PACKS[tier].price;
  return brief === null ? base : Math.round(base * (1 + SCOUTING_BRIEF_SURCHARGE));
}
