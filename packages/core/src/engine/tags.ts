import type { DefenderState, NumberTag, TaggedUnit, Threat } from "../types";

export const TAG = {
  tired: "Tired",
  bigPush: "Big push",
  theBreak: "The break",
  wobble: "Wobble",
} as const;

export function tagSum(tags: readonly NumberTag[]): number {
  return tags.reduce((s, t) => s + t.value, 0);
}

export function effectiveOf(base: number, tags: readonly NumberTag[], floor = 1): number {
  return Math.max(floor, base + tagSum(tags));
}

export function tiredTag(base: number, fresh: number): NumberTag | null {
  const drop = Math.round(base * (1 - fresh));
  return drop > 0 ? { name: TAG.tired, value: -drop } : null;
}

export function breakTag(
  base: number,
  extra: number,
  scale: number,
  max: number,
): NumberTag | null {
  const factor = Math.min(max, 1 + scale * Math.max(0, extra));
  const boost = Math.round(base * (factor - 1));
  return boost > 0 ? { name: TAG.theBreak, value: boost } : null;
}

export function bigPushTag(base: number, intensity: number): NumberTag | null {
  if (intensity > 1) {
    const boost = Math.round(base * (intensity - 1));
    return boost > 0 ? { name: TAG.bigPush, value: boost } : null;
  }
  if (intensity < 1) {
    const drop = Math.round(base * (1 - intensity));
    return drop > 0 ? { name: TAG.wobble, value: -drop } : null;
  }
  return null;
}

export function taggedShape(
  shape: readonly Threat[],
  freshById: ReadonlyMap<string, number>,
  extraById: ReadonlyMap<string, readonly NumberTag[]>,
): { threats: Threat[]; breakdown: Map<string, TaggedUnit> } {
  const breakdown = new Map<string, TaggedUnit>();
  const threats = shape.map((t) => {
    const tags = collectTags(t.strength, freshById.get(t.id) ?? 1, extraById.get(t.id));
    const eff = effectiveOf(t.strength, tags);
    breakdown.set(t.id, { id: t.id, base: t.strength, tags, eff });
    return { ...t, strength: eff };
  });
  return { threats, breakdown };
}

export function taggedHand(
  hand: readonly DefenderState[],
  extraById: ReadonlyMap<string, readonly NumberTag[]>,
): { units: DefenderState[]; breakdown: Map<string, TaggedUnit> } {
  const breakdown = new Map<string, TaggedUnit>();
  const units = hand.map((d) => {
    const tags = collectTags(d.base, d.fresh, extraById.get(d.id));
    const eff = effectiveOf(d.base, tags);
    breakdown.set(d.id, { id: d.id, base: d.base, tags, eff });
    return { ...d, base: eff, fresh: 1 };
  });
  return { units, breakdown };
}

export const MAX_VISIBLE_TAGS = 4;

function collectTags(
  base: number,
  fresh: number,
  extra: readonly NumberTag[] | undefined,
): NumberTag[] {
  const tags: NumberTag[] = [];
  const tired = tiredTag(base, fresh);
  if (tired) tags.push(tired);
  if (extra) for (const e of extra) if (e.value !== 0) tags.push(e);
  return tags.slice(0, MAX_VISIBLE_TAGS);
}
