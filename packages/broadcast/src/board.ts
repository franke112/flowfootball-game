import type { ManId, SceneBeat } from "./beats";
import type { BoardState, Lattice, Spot } from "./patterns/types";

export function openBoard(lattice: Lattice): BoardState {
  const out: Record<ManId, Spot> = {};
  for (const id of [...lattice.you, ...lattice.them]) {
    const a = lattice.anchors[id];
    if (a) out[id] = { x: a[0], y: a[1] };
  }
  return out;
}

const clampX = (v: number) => Math.max(0, Math.min(100, v));

function walkBeats(
  board: BoardState,
  beats: readonly SceneBeat[],
): { readonly next: Record<ManId, Spot>; readonly touched: Set<ManId> } {
  const next: Record<ManId, Spot> = {};
  for (const id of Object.keys(board)) next[id] = board[id];

  const touched = new Set<ManId>();
  const put = (id: ManId | null | undefined, x: number | undefined, y: number | undefined) => {
    if (id == null || x == null || y == null) return;
    next[id] = { x: clampX(x), y: clampX(y) };
    touched.add(id);
  };

  for (const b of beats) {
    switch (b.kind) {
      case "carry":
      case "dribble":
        put(b.who, b.x, b.y);
        break;
      case "pass":
      case "flightHold":
        put(b.to, b.x, b.y);
        break;
      case "deflect":
      case "rico":
        put(b.to, b.x, b.y);
        break;
      case "cut":
        put(b.by, b.fx, b.fy);
        break;
      case "dive":
        put(b.gk, b.x, b.y);
        break;
      default:
        break;
    }
    for (const a of b.also ?? []) put(a.who, a.x, a.y);
  }

  return { next, touched };
}

export function touchedBy(beats: readonly SceneBeat[]): ReadonlySet<ManId> {
  return walkBeats({}, beats).touched;
}

export function advanceBoard(
  board: BoardState,
  beats: readonly SceneBeat[],
  lattice: Lattice,
  opts: { readonly recovered: boolean },
): BoardState {
  const { next, touched } = walkBeats(board, beats);

  if (opts.recovered) {
    for (const id of [...lattice.you, ...lattice.them]) {
      if (touched.has(id)) continue;
      const a = lattice.anchors[id];
      if (a) next[id] = { x: a[0], y: a[1] };
    }
  }
  return next;
}

export function ownerAfter(beats: readonly SceneBeat[], from: ManId | null): ManId | null {
  let owner = from;
  for (const b of beats) {
    switch (b.kind) {
      case "pass":
      case "flightHold":
        owner = b.to;
        break;
      case "deflect":
      case "rico":
        owner = b.to;
        break;
      case "carry":
      case "dribble":
      case "bobble":
        owner = b.who;
        break;
      case "steal":
        owner = b.by;
        break;
      case "tackle":
      case "cut":
        owner = b.by;
        break;
      case "shot":
        owner = null;
        break;
      case "dive":
        owner = b.gather ? b.gk : null;
        break;
      default:
        break;
    }
  }
  return owner;
}
