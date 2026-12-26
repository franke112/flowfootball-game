import type { EaseClass, ManId, SceneBeat } from "../beats";
import type { BoardState, Lattice, Spot } from "../patterns/types";
import type { Moment, Signature } from "./signature";
import { sigAntic, sigLean } from "./signature";

export const EASE_CURVE: Readonly<Record<EaseClass, string>> = {
  m: "cubic-bezier(.35,.1,.35,1)",
  chase: "cubic-bezier(.55,.06,.68,.94)",
  burst: "cubic-bezier(.16,.84,.44,1)",
  settle: "cubic-bezier(.25,.46,.45,.94)",
};

export const SKATE_MIN_MS = 40;

export const CHASE_UNITS = 34;

export function easeForMove(dist: number, declared?: EaseClass): EaseClass {
  if (declared) return declared;
  return dist > CHASE_UNITS ? "chase" : "m";
}

export const PSQ_ALONG = 0.72;
export const PSQ_ACROSS = 1.28;

export const ANTIC_F = 0.16;
export const ANTIC_PX = 2.6;

export const SHADOW_THROW_PX = 7;

export const SQUASH_MS = 90;
export const SQUASH_MS_FAST = 36;

export const SQUASH_MS_SOLD = 110;

export type PfxKind = "lean" | "squash" | "antic";

export interface PfxStamp {
  readonly who: ManId;
  readonly kind: PfxKind;

  readonly at: number;

  readonly ms: number;

  readonly ang: number;

  readonly amt: number;

  readonly across?: number;
}

export interface MoveEmbodiment {
  readonly who: ManId;
  readonly ease: EaseClass;
  readonly stamps: readonly PfxStamp[];

  readonly facing: { readonly deg: number; readonly ms: number } | null;
}

const PFX_MIN_DIST = 0.4;

const FACE_MIN_DIST = 0.6;

export function embodyMove(
  who: ManId,
  sig: Signature | undefined,
  from: Spot,
  to: Spot,
  ms: number,
  ease: EaseClass,
  m: Moment,
): MoveEmbodiment {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const stamps: PfxStamp[] = [];

  if (dist > PFX_MIN_DIST && ms >= SKATE_MIN_MS) {
    const big = ease === "burst" || ease === "chase";
    const raw = Math.min(0.34, (big ? 0.16 : 0.05) + dist * (big ? 0.01 : 0.004));
    stamps.push({
      who,
      kind: "lean",
      at: 0,
      ms: Math.min(ms, Math.max(120, ms * 0.75)),
      ang,
      amt: sigLean(sig, raw, m),
    });
    if (big)
      stamps.push({
        who,
        kind: "antic",
        at: 0,
        ms: Math.min(ms, Math.max(70, ms * ANTIC_F)),
        ang,
        amt: ANTIC_PX * sigAntic(sig, m),
      });

    if (ease === "settle")
      stamps.push({
        who,
        kind: "lean",
        at: 0,
        ms: Math.min(ms, Math.max(120, ms * 0.6)),
        ang,
        amt: sigLean(sig, -Math.min(0.18, 0.04 + dist * 0.006), m),
      });
  }

  return {
    who,
    ease,
    stamps,
    facing:
      dist > FACE_MIN_DIST ? { deg: (ang * 180) / Math.PI + 90, ms: Math.max(90, ms * 0.5) } : null,
  };
}

export function contactSquash(
  kind: "tackle" | "steal" | "sold",
  a: { readonly id: ManId; readonly at: Spot },
  b: { readonly id: ManId; readonly at: Spot } | null,
  fast = false,
): readonly PfxStamp[] {
  const target = b ? b.at : a.at;
  const ang = Math.atan2(target.y - a.at.y, target.x - a.at.x);
  const ms = kind === "sold" ? SQUASH_MS_SOLD : fast ? SQUASH_MS_FAST : SQUASH_MS;
  const one = (who: ManId, angle: number): PfxStamp => ({
    who,
    kind: "squash",
    at: 0,
    ms,
    ang: angle,
    amt: PSQ_ALONG,
    across: PSQ_ACROSS,
  });

  if (kind === "tackle" && b) return [one(a.id, ang), one(b.id, ang + Math.PI)];
  return [one(a.id, ang)];
}

export const JOCKEY_TICK_MS = 240;

export function jockeyAt(
  sig: Signature | undefined,
  tick: number,
  ctx: { readonly seed: number; readonly late: number; readonly rand: (salt: number) => number },
): { readonly dx: number; readonly dy: number; readonly holdMs: number } {
  let a = sig?.gk ? 1.4 : 3;
  let cadK = 1;
  let bias = 1;
  let flat = 1;
  if (sig) {
    cadK = sig.cad;
    a *= sig.amp;
    const t = sig.style ? TELL_IDLE(sig, ctx.late, ctx.rand(tick * 3)) : null;

    cadK *= t?.cad === 1 ? 1 : 1 - 0.35 * ctx.late;
    if (t?.idle != null) a *= t.idle;

    bias = sig.band === "DEF" ? 0.35 : sig.band === "ATT" ? 1.6 : 1;
    flat = sig.band === "DEF" ? 1.5 : 1;
  }
  const r1 = ctx.rand(tick * 3 + 1);
  const r2 = ctx.rand(tick * 3 + 2);
  const r3 = ctx.rand(tick * 3 + 3);
  return {
    dx: Math.round((r1 * 2 - 1) * a * flat * 10) / 10,
    dy: Math.round((r2 * 2 - 1) * a * bias * 10) / 10,
    holdMs: Math.round((550 + r3 * 950) / Math.max(0.35, cadK)),
  };
}

function TELL_IDLE(
  sig: Signature,
  late: number,
  r: number,
): { readonly cad?: number; readonly idle?: number } | null {
  if (sig.style === "WARHORSE" || sig.style === "ENGINE") return { cad: 1 };
  if (sig.style === "TARGET_MAN") return { idle: 0.35 };
  if (sig.style === "FLYER") return { cad: 1.25 - 0.5 * late };
  if (sig.style === "MAVERICK") return { idle: 0.9 + 0.4 * r };
  return null;
}

export interface EmbodyMove {
  readonly who: ManId;
  readonly x: number;
  readonly y: number;
  readonly ms: number;
  readonly ease: EaseClass;

  readonly delay?: number;
}

const clampX = (v: number) => Math.max(6, Math.min(94, v));
const clampY = (v: number) => Math.max(3, Math.min(97, v));

export interface DriftCtx {
  readonly lattice: Lattice;

  readonly board: BoardState;

  readonly homes: BoardState;
  readonly ball: Spot;

  readonly owner: ManId | null;

  readonly atk: boolean;

  readonly involved: ReadonlySet<ManId>;
  readonly ms: number;
}

export function unitDrift(c: DriftCtx): readonly EmbodyMove[] {
  const { lattice: L, board, homes, ball } = c;
  const bx = ball.x;
  const by = ball.y;
  const progUp = Math.max(0, Math.min(1, (76 - by) / 60));
  const progDn = Math.max(0, Math.min(1, (by - 30) / 60));
  const yours = new Set(L.you);
  const gks = new Set([L.yourGK, L.theirGK]);

  const offers = new Map<ManId, readonly [number, number]>();
  if (c.owner && board[c.owner]) {
    const ownYours = yours.has(c.owner);
    if (ownYours === c.atk) {
      const mates = (ownYours ? L.you : L.them)
        .filter((id) => id !== c.owner && !gks.has(id) && !c.involved.has(id) && board[id])
        .sort(
          (a, b) =>
            Math.hypot(board[a].x - bx, board[a].y - by) -
            Math.hypot(board[b].x - bx, board[b].y - by),
        );
      const fwd = ownYours ? -1 : 1;
      const toCentre = bx < 50 ? 1 : -1;
      if (mates[0]) offers.set(mates[0], [bx + 12 * toCentre, by - 8 * fwd]);
      if (mates[1]) offers.set(mates[1], [bx - 12 * toCentre, by + 6 * fwd]);
    }
  }

  const out: EmbodyMove[] = [];
  for (const id of [...L.you, ...L.them]) {
    if (c.involved.has(id) || !board[id]) continue;
    const e = board[id];
    const home = homes[id] ?? e;
    const gk = gks.has(id);
    const mine = yours.has(id);
    const poss = c.atk ? mine : !mine;
    const s = gk ? 0.05 : poss ? 0.1 : 0.16;
    let nx = home.x + (bx - 50) * s;
    let ny = home.y;
    if (!gk) {
      ny = c.atk
        ? mine
          ? home.y - 8 * progUp
          : home.y - 4 * progUp
        : mine
          ? home.y + 4 * progDn
          : home.y + 8 * progDn;
      if (Math.abs(nx - bx) < 20) {
        nx += (bx - nx) * 0.1;
        ny += (by - ny) * 0.06;
      } else if (Math.abs(home.x - 50) > 22) {
        nx -= (home.x - 50) * 0.06;
      }
    }
    const offer = offers.get(id);
    if (offer) {
      nx = e.x + (offer[0] - e.x) * 0.5;
      ny = e.y + (offer[1] - e.y) * 0.5;
    }
    out.push({ who: id, x: clampX(nx), y: clampY(ny), ms: c.ms, ease: "m" });
  }

  for (const mid of c.involved) {
    const anchor = L.anchors[mid];
    if (!anchor) continue;
    const team = yours.has(mid) ? L.you : L.them;
    let best: ManId | null = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const tid of team) {
      if (tid === mid || c.involved.has(tid) || gks.has(tid) || !board[tid]) continue;
      const a = L.anchors[tid];
      if (!a) continue;
      const d = (a[0] - anchor[0]) ** 2 + (a[1] - anchor[1]) ** 2;
      if (d < bd) {
        bd = d;
        best = tid;
      }
    }
    if (best) {
      const e = board[best];
      out.push({
        who: best,
        x: clampX(e.x + (anchor[0] - e.x) * 0.18),
        y: clampY(e.y + (anchor[1] - e.y) * 0.18),
        ms: c.ms,
        ease: "m",
      });
    }
  }
  return out;
}

export const PRESS_SHOULDER = 1.7;

export const PRESS_HOLD = 1.75;

export const PRESS_MAX_STEP = 9;

export function pressureStep(
  holderId: ManId,
  c: {
    readonly lattice: Lattice;
    readonly board: BoardState;
    readonly homes: BoardState;
    readonly involved: ReadonlySet<ManId>;
    readonly ms: number;
  },
): readonly EmbodyMove[] {
  const { lattice: L, board } = c;
  const h = board[holderId];
  if (!h) return [];
  const gks = new Set([L.yourGK, L.theirGK]);
  const opp = (L.you.includes(holderId) ? L.them : L.you).filter(
    (id) => !gks.has(id) && !c.involved.has(id) && board[id],
  );
  let best: ManId | null = null;
  let bd = Number.POSITIVE_INFINITY;
  for (const id of opp) {
    const d = Math.hypot(board[id].x - h.x, board[id].y - h.y);
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  if (!best || bd <= PRESS_HOLD) return [];

  const p = board[best];
  const step = Math.min(PRESS_MAX_STEP, bd * 0.4, Math.max(0, bd - PRESS_SHOULDER));
  const out: EmbodyMove[] = [
    {
      who: best,
      x: p.x + ((h.x - p.x) / bd) * step,
      y: p.y + ((h.y - p.y) / bd) * step,
      ms: c.ms,
      ease: "chase",
    },
  ];

  const pHome = c.homes[best] ?? p;
  const team = L.you.includes(best) ? L.you : L.them;
  let cover: ManId | null = null;
  let cd = Number.POSITIVE_INFINITY;
  for (const id of team) {
    if (id === best || gks.has(id) || c.involved.has(id) || !board[id]) continue;
    const d = (board[id].x - pHome.x) ** 2 + (board[id].y - pHome.y) ** 2;
    if (d < cd) {
      cd = d;
      cover = id;
    }
  }
  if (cover) {
    const e = board[cover];
    out.push({
      who: cover,
      x: e.x + (pHome.x - e.x) * 0.18,
      y: e.y + (pHome.y - e.y) * 0.18,
      ms: c.ms,
      ease: "chase",
    });
  }
  return out;
}

export function runDelay(beat: SceneBeat, ms: number): number {
  const cross = beat.kind === "pass" && beat.cross === true;
  if (beat.kind !== "pass" || cross) return 0;
  return Math.max(60, Math.round((ms || 300) * 0.45));
}

export const CHAIN_EASE: EaseClass = "chase";
