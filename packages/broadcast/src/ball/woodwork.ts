import type { SceneBeat, ShotBeat } from "../beats";
import { CLAMP_BAND, GOAL, POST24, clampGoal, postGap } from "../geometry";
import type { ImpactKind } from "./squash";

export type PostSide = "left" | "right";

export interface PostStrike {
  readonly side: PostSide;

  readonly kind: "in" | "out";

  readonly x: number;
  readonly y: number;

  readonly impact: ImpactKind;

  readonly angle: number;
}

export function ringsWoodwork(gx: number): boolean {
  return GOAL.onPost(gx);
}

export function postStrikeOf(b: ShotBeat): PostStrike | null {
  if (!ringsWoodwork(b.gx)) return null;
  const attackingTop = b.gy < 50;
  return {
    side: b.gx >= 50 ? "right" : "left",
    kind: GOAL.inFrame(b.gx) ? "in" : "out",
    x: b.gx,
    y: b.gy,
    impact: "post",
    angle: Math.atan2(attackingTop ? -1 : 1, 0),
  };
}

export const REBOUND = { profile: "rico", bounce: true } as const;

export interface WoodAudit {
  readonly fired: number;
  readonly onSave: number;
  readonly outsideBand: number;
  readonly bandWidened: boolean;
  readonly gap: number;
}

export function auditWoodwork(
  beats: readonly SceneBeat[],
  wood: readonly { readonly poss: number; readonly kind: "in" | "out" }[],
): WoodAudit {
  let onSave = 0;
  let outsideBand = 0;
  const ringers = new Set<number>();
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (b.kind !== "shot") continue;
    if (ringsWoodwork(b.gx)) {
      ringers.add(i);

      for (let j = i + 1; j < beats.length; j++) {
        const o = beats[j];
        if (o.kind === "outcome") {
          if (o.mech === "save") onSave++;
          break;
        }
      }
      continue;
    }

    if (GOAL.inFrame(b.gx) && (b.gx < CLAMP_BAND[0] || b.gx > CLAMP_BAND[1])) outsideBand++;
  }
  return {
    fired: wood.length,
    onSave,
    outsideBand,
    bandWidened: clampGoal(0) !== CLAMP_BAND[0] || clampGoal(100) !== CLAMP_BAND[1],
    gap: postGap(),
  };
}

export { POST24 };
