import type { SceneBeat } from "../beats";
import { withFields } from "../beats";

function targetOf(b: SceneBeat): readonly [number, number] | null {
  if (b.kind === "pass" || b.kind === "flightHold")
    return b.x != null && b.y != null ? [b.x, b.y] : null;
  if (b.kind === "carry" || b.kind === "dribble") return [b.x, b.y];
  if (b.kind === "shot") return [b.gx, b.gy];
  return null;
}

export interface TouchEntry {
  readonly poss: number;
  readonly atk: boolean;
  readonly stamped: number;
  readonly exempt: number;
  readonly refused: number;
}

export function touchPass(
  beats: readonly SceneBeat[],
  atk: boolean,
  at: { readonly poss: number },
): { beats: readonly SceneBeat[]; entry: TouchEntry } {
  const out = beats.slice();
  let stamped = 0;
  let exempt = 0;
  let refused = 0;
  for (let i = 0; i < out.length; i++) {
    const b = out[i];
    if (b.kind !== "pass") continue;
    if (b.flick || b.air || b.cross) {
      exempt++;
      continue;
    }
    let next: SceneBeat | null = null;
    for (let j = i + 1; j < out.length; j++) {
      const k = out[j].kind;
      if (k === "say" || k === "panelStrike") continue;
      next = out[j];
      break;
    }
    if (!next) {
      refused++;
      continue;
    }
    if (
      next.kind === "shot" ||
      next.kind === "gauge" ||
      next.kind === "freeze" ||
      next.kind === "outcome"
    ) {
      refused++;
      continue;
    }
    const to = targetOf(next);
    let ax: number;
    let ay: number;
    if (to && b.x != null && b.y != null) {
      const ddx = to[0] - b.x;
      const ddy = to[1] - b.y;
      const dd = Math.hypot(ddx, ddy) || 1;
      ax = ddx / dd;
      ay = ddy / dd;
    } else {
      ax = 0;
      ay = atk ? -1 : 1;
    }
    out[i] = withFields(b, { touch: [round3(ax), round3(ay)] });
    stamped++;
  }
  return { beats: out, entry: { poss: at.poss, atk, stamped, exempt, refused } };
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
