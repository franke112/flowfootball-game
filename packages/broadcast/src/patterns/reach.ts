import type { ManId, SceneBeat } from "../beats";
import type { BoardState, Lattice, Scope } from "./types";

export const REACH_MAX = 12;

export const OPEN_MAX = 26;

export type Demand = readonly [ManId, number, number];

export interface CostReading {
  readonly cost: number;
  readonly demands: number;
  readonly worst: {
    readonly id: ManId;
    readonly d: number;
    readonly at: readonly [number, number];
    readonly want: readonly [number, number];
  } | null;
}

export interface PatReading {
  readonly key: string;
  readonly cost: number;
  readonly ref: number;
  readonly excess: number;
  readonly demands: number;
  readonly worst: CostReading["worst"];
  readonly why?: string;
}

export interface OpenReading {
  readonly id: ManId | null;
  readonly cost: number;
  readonly at: number | null;
  readonly want: number;
}

export interface Approachable {
  readonly key: string;
  dx?(o: Scope): number;
  approach(o: Scope): void;
}

export function patDemands(pt: Approachable, o: Scope): Demand[] | null {
  const scratch: Scope = {
    ...o,
    beats: [],
    used: { ...o.used },
  };
  try {
    if (pt.dx) scratch.dxv = pt.dx(scratch);
    pt.approach(scratch);
  } catch {
    return null;
  }
  return demandsOf(scratch.beats);
}

export function demandsOf(beats: readonly SceneBeat[]): Demand[] {
  const out: Demand[] = [];
  const note = (id: ManId | null | undefined, x: number | undefined, y: number | undefined) => {
    if (id != null && x != null && y != null) out.push([id, x, y]);
  };
  for (const b of beats) {
    const anyB = b as { to?: ManId | null; who?: ManId; x?: number; y?: number };
    note(anyB.to, anyB.x, anyB.y);
    note(anyB.who, anyB.x, anyB.y);
    for (const a of b.also ?? []) note(a.who, a.x, a.y);
  }
  return out;
}

export function costAgainst(
  dem: readonly Demand[],
  at: (id: ManId) => readonly [number, number] | null,
): CostReading {
  let total = 0;
  let n = 0;
  let worst: CostReading["worst"] = null;
  for (const d of dem) {
    const q = at(d[0]);
    if (!q) continue;
    const v = Math.hypot(d[1] - q[0], d[2] - q[1]);
    total += v;
    n++;
    if (!worst || v > worst.d) {
      worst = { id: d[0], d: round1(v), at: [round1(q[0]), round1(q[1])], want: [d[1], d[2]] };
    }
  }
  return { cost: n ? total / n : 0, demands: n, worst };
}

export function patCost(pt: Approachable, o: Scope): PatReading {
  const dem = patDemands(pt, o);
  if (!dem) {
    return {
      key: pt.key,
      cost: 1e6,
      ref: 0,
      excess: 1e6,
      demands: 0,
      worst: null,
      why: "approach threw",
    };
  }
  const live = costAgainst(dem, (id) => spotOf(o.board, id));
  const ref = costAgainst(dem, (id) => o.lattice.anchors[id] ?? null);
  return {
    key: pt.key,
    cost: live.cost,
    ref: ref.cost,
    excess: live.cost - ref.cost,
    demands: live.demands,
    worst: live.worst,
  };
}

export function openCost(board: BoardState, start: ManId | null, atk: boolean): OpenReading {
  const home = atk ? 82 : 15;
  const at = start ? board[start] : undefined;
  if (!start || !at) return { id: start, cost: 0, at: null, want: home };
  return { id: start, cost: round1(Math.abs(at.y - home)), at: round1(at.y), want: home };
}

function spotOf(board: BoardState, id: ManId): readonly [number, number] | null {
  const s = board[id];
  return s ? [s.x, s.y] : null;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function latticeMen(l: Lattice): readonly ManId[] {
  return [...l.you, ...l.them];
}
