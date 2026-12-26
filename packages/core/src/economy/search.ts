import type { Position } from "../types";
import type { PackTier } from "./packs";
import { PACK_TIERS } from "./packs";
import type { PackReveal } from "./pack-open";
import { revealPack } from "./pack-open";

export type PackAddress = {
  readonly seed: number;
  readonly packIndex: number;
  readonly tier: PackTier;
  readonly division: number;
  readonly brief: Position | null;
  readonly guaranteeWonderkid: boolean;
};

export type PackSearchRange = {
  readonly seedFrom: number;
  readonly seedTo: number;
  readonly packIndexFrom: number;
  readonly packIndexTo: number;
  readonly tiers?: readonly PackTier[];
  readonly divisions?: readonly number[];
  readonly briefs?: readonly (Position | null)[];
  readonly guarantees?: readonly boolean[];
};

export function packSearchSize(range: PackSearchRange): number {
  const seeds = range.seedTo - range.seedFrom + 1;
  const indices = range.packIndexTo - range.packIndexFrom + 1;
  const tiers = (range.tiers ?? PACK_TIERS).length;
  const divisions = (range.divisions ?? [4]).length;
  const briefs = (range.briefs ?? [null]).length;
  const guarantees = (range.guarantees ?? [false]).length;
  return seeds * indices * tiers * divisions * briefs * guarantees;
}

export function* packAddresses(range: PackSearchRange): Generator<PackAddress> {
  const tiers = range.tiers ?? PACK_TIERS;
  const divisions = range.divisions ?? [4];
  const briefs = range.briefs ?? [null];
  const guarantees = range.guarantees ?? [false];
  for (let seed = range.seedFrom; seed <= range.seedTo; seed++) {
    for (let packIndex = range.packIndexFrom; packIndex <= range.packIndexTo; packIndex++) {
      for (const tier of tiers) {
        for (const division of divisions) {
          for (const brief of briefs) {
            for (const guaranteeWonderkid of guarantees) {
              yield { seed, packIndex, tier, division, brief, guaranteeWonderkid };
            }
          }
        }
      }
    }
  }
}

export function openAt(address: PackAddress): PackReveal {
  return revealPack(address.seed, address.packIndex, address.tier, address.division, {
    brief: address.brief,
    guaranteeWonderkid: address.guaranteeWonderkid,
  });
}

export type PackFacts = {
  readonly levels: readonly number[];
  readonly potentials: readonly number[];
  readonly ceilings: readonly number[];
  readonly ages: readonly number[];
  readonly positions: readonly Position[];
  readonly wonderkid: readonly boolean[];
  readonly bestPotential: number;
  readonly worstPotential: number;
  readonly anyWonderkid: boolean;
  readonly pitySlot: number | null;
};

export function packFacts(reveal: PackReveal): PackFacts {
  const potentials = reveal.candidates.map((p) => p.potential);
  return {
    levels: reveal.candidates.map((p) => p.level),
    potentials,
    ceilings: reveal.candidates.map((p) => p.ceiling),
    ages: reveal.candidates.map((p) => p.age),
    positions: reveal.candidates.map((p) => p.pos),
    wonderkid: reveal.wonderkid,
    bestPotential: Math.max(...potentials),
    worstPotential: Math.min(...potentials),
    anyWonderkid: reveal.wonderkid.some(Boolean),
    pitySlot: reveal.pitySlot,
  };
}

export type PackHit = { readonly address: PackAddress; readonly facts: PackFacts };

export function searchPacks(
  range: PackSearchRange,
  match: (facts: PackFacts, reveal: PackReveal, address: PackAddress) => boolean,
  limit = 1,
): PackHit[] {
  const hits: PackHit[] = [];
  for (const address of packAddresses(range)) {
    const reveal = openAt(address);
    const facts = packFacts(reveal);
    if (match(facts, reveal, address)) {
      hits.push({ address, facts });
      if (hits.length >= limit) break;
    }
  }
  return hits;
}
