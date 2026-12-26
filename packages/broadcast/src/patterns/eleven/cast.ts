import type { ManId } from "../../beats";
import type { Scope } from "../types";

export function fields(o: Scope, id: ManId): boolean {
  return o.lattice.anchors[id] != null;
}

export function pickMan(o: Scope, cands: readonly ManId[], not: readonly ManId[] = []): ManId {
  let last: ManId | null = null;
  for (const id of cands) {
    if (!fields(o, id)) continue;
    last = id;
    if (!not.includes(id)) return id;
  }
  if (last) return last;

  const side = o.atk ? o.lattice.you : o.lattice.them;
  const keepers = [o.lattice.yourGK, o.lattice.theirGK];
  for (const id of side) if (!not.includes(id) && !keepers.includes(id)) return id;
  return side[1] ?? side[0];
}

export const otherBack = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_cb2", "y_cb3", "y_cb"], not);

export const farRail = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_fb2", "y_wg2", "y_fb"], not);

export const farWide = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_wg2", "y_fb2", "y_am"], not);

export const secondEngine = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_cm", "y_am", "y_dm"], not);

export const secondForward = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_st2", "y_am", "y_st"], not);

export const screener = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["y_dm", "y_cm", "y_cb"], not);

export const theirOtherBack = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["t_spine2", "t_spine3", "t_spine"], not);

export const theirFarRail = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["t_fullback2", "t_wing2", "t_fullback"], not);

export const theirFarWide = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["t_wing2", "t_fullback2", "t_late"], not);

export const theirSecondEngine = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["t_pivot", "t_late", "t_screen"], not);

export const theirSecondForward = (o: Scope, not: readonly ManId[] = []): ManId =>
  pickMan(o, ["t_strike2", "t_late", "t_strike"], not);

function bandFrom(o: Scope, mine: boolean, which: 0 | 1): readonly ManId[] {
  const l = o.lattice;
  const side = mine ? l.you : l.them;
  const gk = mine ? l.yourGK : l.theirGK;

  const depth = (id: ManId) => (mine ? l.anchors[id][1] : 100 - l.anchors[id][1]);
  const men = side.filter((id) => id !== gk).sort((a, b) => depth(b) - depth(a));
  const cutAfter = (from: number, span: number) => {
    let at = from;
    let best = -1;
    for (let i = from; i < Math.min(men.length - 1, from + span); i++) {
      const g = depth(men[i]) - depth(men[i + 1]);
      if (g > best) {
        best = g;
        at = i;
      }
    }
    return at;
  };
  const first = cutAfter(0, 5);
  if (which === 0) return sortByX(o, men.slice(0, first + 1));
  const second = cutAfter(first + 1, 5);
  return sortByX(o, men.slice(first + 1, second + 1));
}

export function backLine(o: Scope): readonly ManId[] {
  return bandFrom(o, true, 0);
}

export function theirBackLine(o: Scope): readonly ManId[] {
  return bandFrom(o, false, 0);
}

export function midLine(o: Scope): readonly ManId[] {
  return bandFrom(o, true, 1);
}

function sortByX(o: Scope, ids: readonly ManId[]): readonly ManId[] {
  return [...ids].sort(
    (a, b) => (o.lattice.anchors[a]?.[0] ?? 50) - (o.lattice.anchors[b]?.[0] ?? 50),
  );
}

export function lineRuns(
  ids: readonly ManId[],
  y: number,
  ms: number,
  ease?: "m" | "chase" | "burst" | "settle",
): { who: ManId; x: number; y: number; ms: number; ease?: "m" | "chase" | "burst" | "settle" }[] {
  const n = ids.length;
  const inset = 16;
  return ids.map((who, i) => {
    const x = n === 1 ? 50 : inset + ((100 - 2 * inset) * i) / (n - 1);
    return ease ? { who, x, y, ms, ease } : { who, x, y, ms };
  });
}
