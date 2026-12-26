import { RECOV_CAP, units } from "../geometry";
import type { ManId, SceneBeat } from "../beats";
import { withFields } from "../beats";
import { flightMs, profileFor } from "../ball/flight";
import { paceMs } from "../embody/recover";
import type { BoardState, Spot } from "../patterns/types";
import { rampNom } from "./rampPass";

export const RECOV_REACH_MAX = 90.58;
export const MAN_TOP_PACE = (RECOV_REACH_MAX / RECOV_CAP) * 1000;

export const IMPLIED_ACTION_MS = 600;

const REACH_EPS = 1e-7;

export function reachIn(ms: number): number {
  const raw = ms >= RECOV_CAP ? RECOV_REACH_MAX : MAN_TOP_PACE * (ms / 1000);
  return raw * (1 - REACH_EPS);
}

export interface PaceEntry {
  readonly poss: number;
  readonly beat: number;
  readonly kind: string;
  readonly who: ManId;

  readonly want: number;
  readonly reach: number;
  readonly ms: number;

  readonly why: "clamped" | "priced";
}

export interface PaceResult {
  readonly beats: readonly SceneBeat[];
  readonly entries: readonly PaceEntry[];
}

function pullBack(from: Spot, x: number, y: number, d: number, reach: number): [number, number] {
  const t = reach / d;
  return [from.x + (x - from.x) * t, from.y + (y - from.y) * t];
}

export function pacePass(
  beats: readonly SceneBeat[],
  opts: {
    readonly board: BoardState;
    readonly poss: number;
    readonly off?: boolean;
  },
): PaceResult {
  if (opts.off) return { beats, entries: [] };

  const live: Record<ManId, Spot> = {};
  for (const id of Object.keys(opts.board)) live[id] = opts.board[id];
  const entries: PaceEntry[] = [];
  const out: SceneBeat[] = [];

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const anyB = b as {
      who?: ManId;
      from?: ManId;
      to?: ManId | null;
      by?: ManId;
      gk?: ManId;
      x?: number;
      y?: number;
      fx?: number;
      fy?: number;
      cross?: boolean;
      tier?: string;
    };

    let flightBudget: number | null = null;
    if (
      (b.kind === "pass" || b.kind === "flightHold") &&
      anyB.from &&
      anyB.x != null &&
      anyB.y != null
    ) {
      const src = live[anyB.from];
      if (src) {
        const fd = units(src.x, src.y, anyB.x, anyB.y);
        flightBudget = flightMs(fd, profileFor(b, fd), null);
      }
    }

    let patch: Record<string, unknown> | null = null;
    const note = (who: ManId, want: number, reach: number, ms: number, why: PaceEntry["why"]) =>
      entries.push({ poss: opts.poss, beat: i, kind: b.kind, who, want, reach, ms, why });

    const waits = (b.kind === "carry" || b.kind === "pass") && b.dead === "corner";

    const judge = (
      who: ManId,
      x: number,
      y: number,
      ownMs: number | null,
      chasesFlight: boolean,
    ): { readonly x: number; readonly y: number; readonly ms: number | null } => {
      const from = live[who];
      if (!from) {
        live[who] = { x, y };
        return { x, y, ms: ownMs };
      }
      const d = units(from.x, from.y, x, y);

      let ms = ownMs;
      if (ms == null) {
        ms = Math.max(paceMs(d), IMPLIED_ACTION_MS);
        if (d > 0.001) note(who, round2(d), round2(reachIn(ms)), ms, "priced");
      }

      if (chasesFlight && flightBudget != null && flightBudget > ms && d > reachIn(ms)) {
        ms = flightBudget;
      }

      const reach = reachIn(ms);
      if (d <= reach || d <= 0.001 || waits) {
        live[who] = { x, y };
        return { x, y, ms };
      }
      const [nx, ny] = pullBack(from, x, y, d, reach);
      note(who, round2(d), round2(reach), ms, "clamped");
      live[who] = { x: nx, y: ny };
      return { x: nx, y: ny, ms };
    };

    if (b.kind === "carry" || b.kind === "dribble") {
      if (anyB.who && anyB.x != null && anyB.y != null) {
        const r = judge(anyB.who, anyB.x, anyB.y, b.ms ?? null, false);
        patch = { x: r.x, y: r.y, ...(b.ms == null && r.ms != null ? { ms: r.ms } : {}) };
      }
    } else if (b.kind === "cut") {
      if (anyB.by && anyB.fx != null && anyB.fy != null) {
        const r = judge(anyB.by, anyB.fx, anyB.fy, b.ms ?? null, false);
        patch = { fx: r.x, fy: r.y, ...(b.ms == null && r.ms != null ? { ms: r.ms } : {}) };
      }
    } else if (b.kind === "dive") {
      if (anyB.gk && anyB.x != null && anyB.y != null) {
        const r = judge(anyB.gk, anyB.x, anyB.y, b.ms ?? null, false);
        patch = { x: r.x, y: r.y, ...(b.ms == null && r.ms != null ? { ms: r.ms } : {}) };
      }
    } else if (anyB.x != null && anyB.y != null) {
      const rec = anyB.to ?? null;
      if (rec) live[rec] = { x: anyB.x, y: anyB.y };
    }

    const also = b.also;
    if (also?.length) {
      let moved = false;
      const next = also.map((a) => {
        const r = judge(a.who, a.x, a.y, a.ms, true);
        if (r.x !== a.x || r.y !== a.y || (r.ms != null && r.ms !== a.ms)) {
          moved = true;
          return { ...a, x: r.x, y: r.y, ...(r.ms != null ? { ms: r.ms } : {}) };
        }
        return a;
      });
      if (moved) patch = { ...(patch ?? {}), also: next };
    }

    if (patch && patch.ms != null && b.wait == null) patch.wait = rampNom(b);

    out.push(patch ? withFields(b, patch) : b);
  }

  return { beats: out, entries };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
