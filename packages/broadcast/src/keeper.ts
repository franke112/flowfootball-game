import { GOAL } from "./geometry";

export const EFF_LO = 0.05;
export const EFF_HI = 0.42;

export const COVER_LO = 0.34;
export const COVER_HI = 0.62;

export interface KeeperCover {
  readonly gk: string;

  readonly you: boolean;

  readonly eff: number;

  readonly half: number;

  readonly lineY: number;

  readonly setY: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function keeperCover(args: {
  readonly eff: number;
  readonly atk: boolean;
  readonly yourGK: string;
  readonly theirGK: string;
}): KeeperCover {
  const { eff, atk } = args;
  const t = EFF_HI - EFF_LO <= 1e-9 ? 0 : clamp((eff - EFF_LO) / (EFF_HI - EFF_LO), 0, 1);
  const half = GOAL.HALF * (COVER_LO + (COVER_HI - COVER_LO) * t);
  return {
    gk: atk ? args.theirGK : args.yourGK,
    you: !atk,
    eff,
    half,
    lineY: GOAL.line(atk),
    setY: GOAL.keepY(atk),
  };
}
