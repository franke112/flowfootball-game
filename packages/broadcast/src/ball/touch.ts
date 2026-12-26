import type { PassBeat, SceneBeat } from "../beats";
import { clampX, clampY } from "./overrun";
import type { WobbleStep } from "./roll";
import { wobbleSteps } from "./roll";
import type { Impact } from "./squash";
import { impact } from "./squash";

export const TOUCH_OUT = 1.7;
export const TOUCH_SETTLE = 0.8;

export const TOUCH_MS = { out: 130, gap: 135, back: 120 } as const;

export const TOUCH_SETTLE_MS = 270;

export const TOUCH_EASE = { out: "ease-out", back: "ease-in" } as const;

export type OneTouchReason = "flick" | "cross" | "lofted" | "no-intent" | null;

export function oneTouchReason(b: SceneBeat): OneTouchReason {
  if (b.kind !== "pass") return "no-intent";
  const p = b as PassBeat;
  if (p.flick) return "flick";
  if (p.cross) return "cross";
  if (p.air) return "lofted";
  return p.touch ? null : "no-intent";
}

export interface TouchStep {
  readonly at: number;
  readonly ms: number;
  readonly to: readonly [number, number];
  readonly ease: keyof typeof TOUCH_EASE;
}

export interface TouchPlan {
  readonly tok: number;
  readonly aim: readonly [number, number];
  readonly dir: readonly [number, number];
  readonly steps: readonly [TouchStep, TouchStep];

  readonly impact: Impact;

  readonly wobble: readonly WobbleStep[];

  readonly rest: readonly [number, number];
  readonly totalMs: number;
}

export function touchPlan(
  aim: readonly [number, number],
  dir: readonly [number, number],
  tok: number,
  sign: 1 | -1,
): TouchPlan {
  const out: [number, number] = [
    clampX(aim[0] + dir[0] * TOUCH_OUT),
    clampY(aim[1] + dir[1] * TOUCH_OUT),
  ];
  const rest: [number, number] = [
    clampX(aim[0] + dir[0] * TOUCH_SETTLE),
    clampY(aim[1] + dir[1] * TOUCH_SETTLE),
  ];
  return {
    tok,
    aim: [aim[0], aim[1]],
    dir: [dir[0], dir[1]],
    steps: [
      { at: 0, ms: TOUCH_MS.out, to: out, ease: "out" },
      { at: TOUCH_MS.gap, ms: TOUCH_MS.back, to: rest, ease: "back" },
    ],

    impact: impact("boot", Math.atan2(dir[1], dir[0])),
    wobble: wobbleSteps(sign),
    rest,
    totalMs: TOUCH_MS.gap + TOUCH_MS.back,
  };
}

export function touchAt(plan: TouchPlan, ms: number): readonly [number, number] {
  const [s1, s2] = plan.steps;
  if (ms <= 0) return plan.aim;
  if (ms < s2.at) {
    const k = easeOut(Math.min(1, ms / s1.ms));
    return lerp(plan.aim, s1.to, k);
  }
  const e = ms - s2.at;
  if (e >= s2.ms) return plan.rest;

  return lerp(s1.to, s2.to, easeIn(e / s2.ms));
}

function lerp(
  a: readonly [number, number],
  b: readonly [number, number],
  k: number,
): readonly [number, number] {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

export function easeOut(t: number): number {
  return cubicBezier(0, 0, 0.58, 1, t);
}
export function easeIn(t: number): number {
  return cubicBezier(0.42, 0, 1, 1, t);
}

const NEWTON = 8;
const BISECT = 24;

export function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number, t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  if (c === 0 || c === 1) return c;

  let u = c;
  for (let i = 0; i < NEWTON; i++) {
    const d = dcb(u, p1x, p2x);
    if (d === 0) break;
    u -= (cb(u, p1x, p2x) - c) / d;
    if (u < 0) u = 0;
    else if (u > 1) u = 1;
  }
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < BISECT; i++) {
    const mid = (lo + hi) / 2;
    if (cb(mid, p1x, p2x) < c) lo = mid;
    else hi = mid;
  }
  const mid = (lo + hi) / 2;
  const solved = Math.abs(cb(u, p1x, p2x) - c) <= Math.abs(cb(mid, p1x, p2x) - c) ? u : mid;
  return cb(solved, p1y, p2y);
}

function cb(u: number, a: number, b: number): number {
  const v = 1 - u;
  return 3 * v * v * u * a + 3 * v * u * u * b + u * u * u;
}
function dcb(u: number, a: number, b: number): number {
  const v = 1 - u;
  return 3 * v * v * a + 6 * v * u * (b - a) + 3 * u * u * (1 - b);
}
