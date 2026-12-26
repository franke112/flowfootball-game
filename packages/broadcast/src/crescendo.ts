import type { CastNames, Lattice } from "./patterns/types";
import type { BoardState } from "./patterns/types";
import type { CelebrationTier, CelebrateBeat, GoalFlash, ManId, OffBallRun } from "./beats";
import { units } from "./geometry";

export const CRESCENDO_MS = { normal: 3000, big: 3600 } as const;

export const KNOT_MIN_MS = 1000;

export const MOB_SIZE: Readonly<Record<CelebrationTier, number>> = { 1: 1, 2: 2, 3: 4 };

const WHEEL_MS = 900;
const MOB_MS = 820;

export function wheelSpot(atk: boolean, fx: number): readonly [number, number] {
  return [fx < 50 ? 18 : 82, atk ? 12 : 88];
}

export interface CrescendoFacts {
  readonly atk: boolean;

  readonly big: boolean;

  readonly n: number;

  readonly clutch: boolean;
}

export function bigOne(f: CrescendoFacts): boolean {
  return f.atk ? f.big || f.n <= 3 : f.big;
}

export function castTier(f: CrescendoFacts): CelebrationTier {
  const base: CelebrationTier = bigOne(f) ? 3 : f.n <= 4 ? 2 : 1;
  return f.clutch && base < 2 ? 2 : base;
}

export function pricedTenths(box: { readonly pipCount: number } | null, scoredP: number): number {
  return box ? box.pipCount : Math.round(scoredP * 10);
}

export function castMob(args: {
  readonly lattice: Lattice;
  readonly board: BoardState;
  readonly atk: boolean;
  readonly scorer: ManId;
  readonly at: readonly [number, number];
  readonly count: number;
}): readonly OffBallRun[] {
  const { lattice: l, board, atk, scorer, at, count } = args;
  const side = atk ? l.you : l.them;
  const keepers = [l.yourGK, l.theirGK];
  const cands = side.filter(
    (id) => id !== scorer && !keepers.includes(id) && l.anchors[id] != null,
  );
  const spotOf = (id: ManId): readonly [number, number] => {
    const b = board[id];
    if (b) return [b.x, b.y];
    const a = l.anchors[id];
    return a ? [a[0], a[1]] : [50, 50];
  };
  const order = cands
    .map((id, i) => {
      const s = spotOf(id);
      return { id, d: units(s[0], s[1], at[0], at[1]), i };
    })
    .sort((a, b) => (a.d === b.d ? a.i - b.i : a.d - b.d));

  const FAN: readonly (readonly [number, number])[] = [
    [-4, 2],
    [4, 2],
    [-8, 5],
    [8, 5],
  ];
  const out: OffBallRun[] = [];
  for (let k = 0; k < Math.min(count, order.length); k++) {
    const f = FAN[k % FAN.length];
    out.push({
      who: order[k].id,
      x: Math.max(4, Math.min(96, at[0] + f[0])),
      y: Math.max(4, Math.min(96, at[1] + (atk ? f[1] : -f[1]))),
      ms: MOB_MS,
    });
  }
  return out;
}

export interface CresEntry {
  readonly poss: number;
  readonly atk: boolean;
  readonly tier: CelebrationTier;

  readonly mob: number;
  readonly n: number;
  readonly big: boolean;
  readonly clutch: boolean;
  readonly flash: boolean;
  readonly slump: ManId;
  readonly at: readonly [number, number];
}

export interface CrescendoResult {
  readonly beat: CelebrateBeat;
  readonly entry: CresEntry;
}

export function castCrescendo(args: {
  readonly facts: CrescendoFacts;
  readonly poss: number;
  readonly scorer: ManId;
  readonly plateName: string;
  readonly fx: number;
  readonly fy: number;
  readonly lattice: Lattice;
  readonly board: BoardState;
  readonly names: CastNames;
  readonly say?: string;

  readonly stageAMs: number;
}): CrescendoResult {
  const { facts, lattice: l, poss, scorer } = args;
  const atk = facts.atk;
  const tier = castTier(facts);
  const at = wheelSpot(atk, args.fx);
  const also = castMob({
    lattice: l,
    board: args.board,
    atk,
    scorer,
    at,
    count: MOB_SIZE[tier],
  });

  const flash: GoalFlash | null = tier === 3 && atk ? { you: true, big: true } : null;

  const slump: ManId = atk ? l.theirGK : l.yourGK;

  const beat: CelebrateBeat = {
    kind: "celebrate",
    who: scorer,
    tier,
    at,
    ms: WHEEL_MS,

    wait: Math.max(
      KNOT_MIN_MS,
      (tier === 3 ? CRESCENDO_MS.big : CRESCENDO_MS.normal) - args.stageAMs,
    ),
    snd: atk ? "roar" : "sting",
    ...(args.say ? { say: args.say } : {}),
    ...(also.length ? { also } : {}),
    ...(flash ? { flash } : {}),
    slump,
    plate: { name: args.plateName, poss, you: atk },
  };

  return {
    beat,
    entry: {
      poss,
      atk,
      tier,
      mob: also.length,
      n: facts.n,
      big: facts.big,
      clutch: facts.clutch,
      flash: flash != null,
      slump,
      at,
    },
  };
}
