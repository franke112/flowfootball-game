import type { Player, Position, SubPosition } from "../types";
import { LEVEL_CAP, SUBPOS_BY_BAND, mintPlayer } from "../squad/player";
import { SQUAD_MAX } from "../squad/squad";
import { stream } from "../rng";
import type { PackTier } from "./packs";
import { PACKS, PACK_LEVEL_BUMP_CHANCE, briefedSlots, packLevelFloor, packPrice } from "./packs";

export const PACK_AXIS = "pack";

export const PACK_BRIEF_AXIS = "pack.brief";

export const PACK_PITY_AXIS = "pack.pity";

export const PACK_ROSTER_CAP = SQUAD_MAX;

export type PackPhase = "SEASON" | "OFFSEASON";

export const MID_WINDOW_ROUND = 3;

export type PackReveal = {
  readonly tier: PackTier;

  readonly brief: Position | null;

  readonly packIndex: number;
  readonly division: number;
  readonly candidates: readonly Player[];

  readonly wonderkid: readonly boolean[];

  readonly pitySlot: number | null;
};

export type PendingPack = PackReveal;

export type PackWorld = {
  readonly seed: number;
  readonly division: number;
  readonly phase: PackPhase;
  readonly round: number;
  readonly coins: number;
  readonly roster: readonly Player[];

  readonly packsBought: number;

  readonly packsSinceWonderkid: Readonly<Record<PackTier, number>>;
  readonly pendingPack: PendingPack | null;
};

export type PackError =
  | "MARKET_CLOSED"
  | "NOT_ENOUGH_COINS"
  | "ROSTER_FULL"
  | "PACK_ALREADY_OPEN"
  | "NO_PACK_OPEN"
  | "NOT_A_CANDIDATE";

export type PackResult = PackWorld | { readonly error: PackError };

export function isPackError(r: PackResult): r is { readonly error: PackError } {
  return (r as { error?: PackError }).error !== undefined;
}

export function marketOpen(world: Pick<PackWorld, "phase" | "round">): boolean {
  return (
    world.phase === "OFFSEASON" || (world.phase === "SEASON" && world.round === MID_WINDOW_ROUND)
  );
}

export function freshPity(): Record<PackTier, number> {
  return { SCOUTING: 0, NETWORK: 0, BLUECHIP: 0 };
}

export function packSubPos(rng: { next(): number; pick<T>(a: readonly T[]): T }): SubPosition {
  const roll = rng.next();
  if (roll < 0.15) return "GK";
  if (roll < 0.43) return rng.pick(SUBPOS_BY_BAND.DEF);
  if (roll < 0.71) return rng.pick(SUBPOS_BY_BAND.MID);
  return rng.pick(SUBPOS_BY_BAND.ATT);
}

export type RevealOptions = {
  readonly brief?: Position | null;

  readonly guaranteeWonderkid?: boolean;

  readonly taken?: ReadonlySet<string>;
};

export function revealPack(
  seed: number,
  packIndex: number,
  tier: PackTier,
  division: number,
  options: RevealOptions = {},
): PackReveal {
  const spec = PACKS[tier];
  const brief = options.brief ?? null;
  const floor = packLevelFloor(tier, division);
  const briefed = brief === null ? 0 : briefedSlots(tier);
  const packKey = `p${packIndex}`;

  const rolls: { level: number; wonderkid: boolean; subPos: SubPosition }[] = [];
  for (let i = 0; i < spec.reveal; i++) {
    const rng = stream(seed, PACK_AXIS, packIndex, i);
    const level = Math.min(LEVEL_CAP, floor + (rng.next() < PACK_LEVEL_BUMP_CHANCE ? 1 : 0));
    const wonderkid = rng.next() < spec.wonderkidRate;
    let subPos = packSubPos(rng);
    if (brief !== null && i < briefed) {
      subPos =
        brief === "GK"
          ? "GK"
          : stream(seed, PACK_BRIEF_AXIS, packIndex, i).pick(SUBPOS_BY_BAND[brief]);
    }
    rolls.push({ level, wonderkid, subPos });
  }

  let pitySlot: number | null = null;
  if (options.guaranteeWonderkid && !rolls.some((r) => r.wonderkid)) {
    pitySlot = stream(seed, PACK_PITY_AXIS, packIndex).int(0, spec.reveal - 1);
    rolls[pitySlot].wonderkid = true;
  }

  const taken = new Set<string>(options.taken ?? []);
  const candidates: Player[] = [];
  for (let i = 0; i < rolls.length; i++) {
    const roll = rolls[i];
    const player = mintPlayer(
      seed,
      `${packKey}/${tier}/${i}`,
      {
        subPos: roll.subPos,
        minLevel: roll.level,
        maxLevel: roll.level,
        minAge: spec.minAge,
        maxAge: spec.maxAge,
        ...(roll.wonderkid ? { minCeiling: LEVEL_CAP } : {}),
      },
      taken,
    );
    taken.add(player.name);
    candidates.push(player);
  }

  return {
    tier,
    brief,
    packIndex,
    division,
    candidates,
    wonderkid: rolls.map((r) => r.wonderkid),
    pitySlot,
  };
}

export type PityReadout = {
  readonly tier: PackTier;

  readonly threshold: number;

  readonly since: number;

  readonly remaining: number;

  readonly guaranteedNext: boolean;
};

export function pityOf(world: Pick<PackWorld, "packsSinceWonderkid">, tier: PackTier): PityReadout {
  const threshold = PACKS[tier].pity;
  const since = world.packsSinceWonderkid[tier] ?? 0;
  const remaining = Math.max(0, threshold - since - 1);
  return { tier, threshold, since, remaining, guaranteedNext: since + 1 >= threshold };
}

export function buyPack(
  world: PackWorld,
  tier: PackTier,
  brief: Position | null = null,
  taken?: ReadonlySet<string>,
): PackResult {
  if (!marketOpen(world)) return { error: "MARKET_CLOSED" };
  if (world.pendingPack) return { error: "PACK_ALREADY_OPEN" };
  const price = packPrice(tier, brief);
  if (world.coins < price) return { error: "NOT_ENOUGH_COINS" };
  if (world.roster.length >= PACK_ROSTER_CAP) return { error: "ROSTER_FULL" };

  const packIndex = world.packsBought + 1;
  const guaranteeWonderkid = pityOf(world, tier).guaranteedNext;
  const reveal = revealPack(world.seed, packIndex, tier, world.division, {
    brief,
    guaranteeWonderkid,
    taken: taken ?? new Set(world.roster.map((p) => p.name)),
  });

  const struck = reveal.wonderkid.some(Boolean);
  return {
    ...world,
    coins: world.coins - price,
    packsBought: packIndex,
    packsSinceWonderkid: {
      ...world.packsSinceWonderkid,
      [tier]: struck ? 0 : (world.packsSinceWonderkid[tier] ?? 0) + 1,
    },
    pendingPack: reveal,
  };
}

export function keepFromPack(world: PackWorld, playerId: string): PackResult {
  if (!world.pendingPack) return { error: "NO_PACK_OPEN" };
  if (world.roster.length >= PACK_ROSTER_CAP) return { error: "ROSTER_FULL" };
  const pick = world.pendingPack.candidates.find((c) => c.id === playerId);
  if (!pick) return { error: "NOT_A_CANDIDATE" };
  return { ...world, roster: [...world.roster, pick], pendingPack: null };
}

export function dismissPack(world: PackWorld): PackResult {
  if (!world.pendingPack) return { error: "NO_PACK_OPEN" };
  return { ...world, pendingPack: null };
}
