import type { ManId, OffBallRun, SceneBeat } from "../beats";
import { withFields } from "../beats";
import { units } from "../geometry";
import type { BoardState, Lattice, Spot } from "../patterns/types";

export interface LawStamp {
  readonly beat: number;
  readonly kind: string;

  readonly sup?: number;

  readonly box?: number;
}

export interface LawResult {
  readonly beats: readonly SceneBeat[];
  readonly stamps: readonly LawStamp[];
}

const MIN_SUPPORT = 2;
const MIN_IN_BOX = 3;

const MAX_MANHATTAN = 110;

function distTo(
  board: BoardState,
  posts: Readonly<Record<ManId, readonly [number, number]>>,
  id: ManId,
): number {
  const at = board[id];
  const p = posts[id];
  if (!at || !p) return Number.POSITIVE_INFINITY;
  return units(at.x, at.y, p[0], p[1]);
}

export function lawPass(
  beats: readonly SceneBeat[],
  opts: {
    readonly atk: boolean;
    readonly lattice: Lattice;

    readonly board?: BoardState;
  },
): LawResult {
  const { atk, lattice } = opts;

  const board: Record<ManId, Spot> = {};
  for (const id of Object.keys(opts.board ?? {})) board[id] = (opts.board as BoardState)[id];
  const team = atk ? lattice.you : lattice.them;
  const gk = atk ? lattice.yourGK : lattice.theirGK;
  const posts = atk ? lattice.postsYou : lattice.postsThem;
  const out: SceneBeat[] = [];
  const stamps: LawStamp[] = [];

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const anyB = b as {
      who?: ManId;
      from?: ManId;
      to?: ManId | null;
      x?: number;
      y?: number;
      cross?: boolean;
    };
    let also: OffBallRun[] | null = null;
    let sup: number | undefined;
    let box: number | undefined;

    const advancing =
      (b.kind === "carry" || b.kind === "dribble") &&
      anyB.who != null &&
      team.includes(anyB.who) &&
      anyB.y != null &&
      (atk ? anyB.y <= 52 : anyB.y >= 48);

    if (advancing && anyB.x != null && anyB.y != null) {
      also = [...(b.also ?? [])];
      const by = anyB.y;
      const bx = anyB.x;
      sup = also.filter(
        (m) => team.includes(m.who) && (atk ? m.y <= by + 4 : m.y >= by - 4),
      ).length;
      if (sup < MIN_SUPPORT) {
        for (const id of team) {
          if (sup >= MIN_SUPPORT) break;
          if (id === gk || id === anyB.who) continue;
          if (also.some((m) => m.who === id)) continue;
          const anchor = lattice.anchors[id];
          if (!anchor) continue;
          if (Math.abs(anchor[0] - bx) + Math.abs(anchor[1] - by) > MAX_MANHATTAN) continue;
          also.push({
            who: id,
            x: Math.max(8, Math.min(92, bx + (sup ? 13 : -13))),
            y: Math.max(4, Math.min(96, atk ? by - 7 : by + 7)),
            ms: 780,
          });
          sup++;
        }
      }
    }

    if (anyB.cross) {
      also = also ?? [...(b.also ?? [])];

      box = also.filter((m) => team.includes(m.who) && (atk ? m.y <= 18 : m.y >= 82)).length + 1;

      const candidates = Object.keys(posts)
        .filter((id) => id !== anyB.from && id !== anyB.to && !also?.some((m) => m.who === id))
        .sort((p, q) => distTo(board, posts, p) - distTo(board, posts, q));
      for (const id of candidates) {
        if (box >= MIN_IN_BOX) break;
        const p = posts[id];
        also.push({ who: id, x: p[0], y: p[1], ms: 740 });
        box++;
      }
    }

    const advance = (src: readonly OffBallRun[] | undefined) => {
      if (anyB.x != null && anyB.y != null) {
        const mover = anyB.who ?? anyB.to ?? undefined;
        if (mover) board[mover] = { x: anyB.x, y: anyB.y };
      }
      for (const a of src ?? []) board[a.who] = { x: a.x, y: a.y };
    };

    if (also === null) {
      advance(b.also);
      out.push(b);
      continue;
    }
    out.push(
      withFields(b, {
        also,
        ...(sup === undefined ? {} : { supCount: sup }),
        ...(box === undefined ? {} : { boxCount: box }),
      }),
    );
    advance(also);
    stamps.push({
      beat: i,
      kind: b.kind,
      ...(sup === undefined ? {} : { sup }),
      ...(box === undefined ? {} : { box }),
    });
  }

  return { beats: out, stamps };
}
