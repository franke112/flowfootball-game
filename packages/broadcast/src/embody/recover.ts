import { RECOV_CAP, RECOV_MIN, RECOV_PACE, SEP_GOAL, SEP_MID, SEP_PUSH, units } from "../geometry";
import type { EaseClass, ManId, SceneBeat } from "../beats";
import type { BoardState, Lattice, Spot } from "../patterns/types";
import { CHASE_UNITS, type EmbodyMove } from "./laws";
import { inBoxArea } from "./signature";

export { inBoxArea };

export function sepMin(ya: number, yb: number): number {
  const da = Math.max(0, 20 - ya, ya - 80);
  const db = Math.max(0, 20 - yb, yb - 80);
  const t = Math.min(da, db) / 20;
  return SEP_MID - (SEP_MID - SEP_GOAL) * t;
}

export function pairKey(a: ManId, b: ManId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export type PairAllowed = (a: ManId, b: ManId) => boolean;

const NEVER: PairAllowed = () => false;

export function declaredContacts(
  beat: SceneBeat,
  owner: ManId | null,
): readonly { readonly a: ManId; readonly b: ManId; readonly ms: number }[] {
  switch (beat.kind) {
    case "tackle":
      return beat.vic ? [{ a: beat.by, b: beat.vic, ms: 1600 }] : [];
    case "steal":
      return owner && owner !== beat.by ? [{ a: beat.by, b: owner, ms: 1100 }] : [];
    case "dribble":
      return beat.past ? [{ a: beat.who, b: beat.past, ms: 1300 }] : [];
    default:
      return [];
  }
}

const clampResolveX = (v: number) => Math.max(4, Math.min(96, v));
const clampResolveY = (v: number) => Math.max(2, Math.min(98, v));

export function resolveMove(
  board: BoardState,
  order: readonly ManId[],
  id: ManId,
  tx: number,
  ty: number,
  allowed: PairAllowed = NEVER,
): readonly [number, number] {
  let x = tx;
  let y = ty;
  for (let tries = 0; tries < 3; tries++) {
    let hit: Spot | null = null;
    let need = SEP_MID;
    for (const k of order) {
      if (k === id) continue;
      const o = board[k];
      if (!o || allowed(id, k)) continue;
      const lim = sepMin(y, o.y);
      if (Math.hypot(o.x - x, o.y - y) < lim) {
        hit = o;
        need = lim;
        break;
      }
    }
    if (!hit) break;
    let vx = x - hit.x;
    let vy = y - hit.y;
    let vl = Math.hypot(vx, vy);
    if (vl < 1e-6) {
      vx = 0;
      vy = y < 50 ? -1 : 1;
      vl = 1;
    }
    const pu = need * SEP_PUSH;
    x = clampResolveX(hit.x + (vx / vl) * pu);
    y = clampResolveY(hit.y + (vy / vl) * pu);
  }
  return [x, y];
}

export const HEAL_MOVE_MIN = 1e-3;

function clearOfAll(
  live: Record<ManId, Spot>,
  order: readonly ManId[],
  allowed: PairAllowed,
  id: ManId,
  x: number,
  y: number,
): boolean {
  for (const k of order) {
    if (k === id) continue;
    const o = live[k];
    if (!o || allowed(id, k)) continue;
    if (Math.hypot(o.x - x, o.y - y) < sepMin(y, o.y)) return false;
  }
  return true;
}

function healPush(
  live: Record<ManId, Spot>,
  order: readonly ManId[],
  allowed: PairAllowed,
  mv: ManId,
  oth: Spot,
  need: number,
): { readonly x: number; readonly y: number; readonly travelled: number } {
  const me = live[mv];
  let vx = me.x - oth.x;
  let vy = me.y - oth.y;
  let vl = Math.hypot(vx, vy);
  if (vl < 0.3) {
    vx = 0;
    vy = me.y < 50 ? -1 : 1;
    vl = 1;
  }
  const pu = need * SEP_PUSH;

  const [x, y] = resolveMove(
    live,
    order,
    mv,
    clampResolveX(oth.x + (vx / vl) * pu),
    clampResolveY(oth.y + (vy / vl) * pu),
    allowed,
  );
  return { x, y, travelled: Math.hypot(x - me.x, y - me.y) };
}

export function unstack(
  board: BoardState,
  order: readonly ManId[],
  opts: {
    readonly owner?: ManId | null;
    readonly allowed?: PairAllowed;
    readonly ms?: number;
  } = {},
): readonly EmbodyMove[] {
  const allowed = opts.allowed ?? NEVER;
  const ms = opts.ms ?? 320;
  const out: EmbodyMove[] = [];
  const live: Record<ManId, Spot> = {};
  for (const id of order) if (board[id]) live[id] = board[id];

  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      const ai = order[i];
      const bj = order[j];
      const a = live[ai];
      const b = live[bj];
      if (!a || !b || allowed(ai, bj)) continue;
      const need = sepMin(a.y, b.y);
      if (Math.hypot(a.x - b.x, a.y - b.y) >= need) continue;

      const mv = ai === opts.owner ? bj : ai;
      const oth = mv === ai ? b : a;
      const first = healPush(live, order, allowed, mv, oth, need);
      let done: { readonly who: ManId; readonly x: number; readonly y: number } | null =
        first.travelled >= HEAL_MOVE_MIN ? { who: mv, x: first.x, y: first.y } : null;
      if (!done) {
        const alt = mv === ai ? bj : ai;
        if (alt !== opts.owner) {
          const second = healPush(live, order, allowed, alt, live[mv], need);
          if (
            second.travelled >= HEAL_MOVE_MIN &&
            clearOfAll(live, order, allowed, alt, second.x, second.y)
          )
            done = { who: alt, x: second.x, y: second.y };
        }
      }

      if (!done) continue;
      live[done.who] = { x: done.x, y: done.y };
      out.push({ who: done.who, x: done.x, y: done.y, ms, ease: "settle" });
    }
  }
  return out;
}

export function reHome(board: BoardState): BoardState {
  const out: Record<ManId, Spot> = {};
  for (const id of Object.keys(board)) out[id] = { x: board[id].x, y: board[id].y };
  return out;
}

export function paceMs(d: number): number {
  return Math.max(RECOV_MIN, Math.min(RECOV_CAP, Math.round((d / RECOV_PACE) * 1000)));
}

export const RECOV_QUEUE_MIN = 1.5;

export const RECOV_FIRE_MIN = 0.6;

export const RECOV_STAGGER = 70;

export interface RecoveryRun extends EmbodyMove {
  readonly from: Spot;
  readonly d: number;
}

export interface RecoverCtx {
  readonly lattice: Lattice;
  readonly board: BoardState;

  readonly owner?: ManId | null;

  readonly skip?: ReadonlySet<ManId>;

  readonly brk: boolean;
  readonly stagger?: number;
}

export function recoverShape(c: RecoverCtx): readonly RecoveryRun[] {
  if (c.brk) return [];
  const skip = c.skip ?? new Set<ManId>();
  const rows: { id: ManId; d: number; to: readonly [number, number]; from: Spot }[] = [];
  for (const id of [...c.lattice.you, ...c.lattice.them]) {
    const a = c.lattice.anchors[id];
    const e = c.board[id];
    if (!a || !e || skip.has(id) || id === c.owner) continue;
    const d = units(e.x, e.y, a[0], a[1]);
    if (d < RECOV_QUEUE_MIN) continue;
    rows.push({ id, d, to: a, from: e });
  }

  rows.sort((p, q) => p.d - q.d || (p.id < q.id ? -1 : 1));
  const st = c.stagger ?? RECOV_STAGGER;
  return rows.map((r, i) => ({
    who: r.id,
    x: r.to[0],
    y: r.to[1],
    ms: paceMs(r.d),
    ease: (r.d > CHASE_UNITS ? "chase" : "m") as EaseClass,
    delay: i * st,
    from: r.from,
    d: r.d,
  }));
}

export function priceRun(
  run: RecoveryRun,
  liveNow: Spot,
): { readonly ms: number; readonly ease: EaseClass } | null {
  const d = units(liveNow.x, liveNow.y, run.x, run.y);
  if (d < RECOV_FIRE_MIN) return null;
  return { ms: paceMs(d), ease: d > CHASE_UNITS ? "chase" : "m" };
}

export function homesAfterRecovery(homes: BoardState, runs: readonly RecoveryRun[]): BoardState {
  const out: Record<ManId, Spot> = {};
  for (const id of Object.keys(homes)) out[id] = homes[id];
  for (const r of runs) out[r.who] = { x: r.x, y: r.y };
  return out;
}
