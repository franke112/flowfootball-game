import type {
  CarryBeat,
  DeadBall,
  DiveBeat,
  ManId,
  OffBallRun,
  PassBeat,
  SceneBeat,
  ShotBeat,
} from "../beats";
import type { ScenePlan } from "../compile";
import { MOB_SIZE } from "../crescendo";
import { GOAL, M_PER_X_UNIT, M_PER_Y_UNIT } from "../geometry";
import { NO_ORDERS, type Orders, type Post } from "../placement";
import { PITCH_L, PITCH_W, type Side } from "./shape";
import {
  type Body,
  FEET,
  type Landing,
  type PitchWorld,
  STEP_S,
  V_CARRY,
  V_POST,
  V_SPRINT,
} from "./world";

export interface WorldClock {
  until(done: () => boolean, cap: number): Promise<void>;

  cut?(place: () => void): Promise<void>;
}

export function instantClock(world: PitchWorld, tap?: () => void): WorldClock {
  return {
    async until(done, cap) {
      const end = world.t + cap;
      while (world.t < end && !done()) {
        world.step(STEP_S);
        tap?.();
      }
    },
  };
}

export interface Cue {
  crossed?(): Promise<void> | void;

  struck?(seconds: number): void;

  wood?(): void;
}

export interface Flourish {
  readonly touch: boolean;

  readonly overrun: boolean;
}

interface Pt {
  readonly x: number;
  readonly y: number;
}

const m = (x: number, y: number): Pt => ({ x: x * M_PER_X_UNIT, y: y * M_PER_Y_UNIT });

const PAST_THE_BALL = 6;
const metres = (p: Post) => ({ id: p.id, ...m(p.x, p.y) });
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function flightTime(d: number, kind: "ground" | "drill" | "air"): number {
  if (kind === "air") return 0.72 + d / 27;
  if (kind === "drill") return Math.max(0.24, d / (16 + 0.3 * d));
  return Math.max(0.3, d / (11 + 0.28 * d));
}

const SHOT_SPEED: Record<string, number> = { SCREAMER: 31, PURE: 27, PLACED: 22, SCUFFED: 16 };

function nominal(b: SceneBeat): number {
  return b.wait ?? Math.max(620, (b.ms ?? 600) + 80);
}

function blind(b: SceneBeat): boolean {
  return (
    b.kind === "freeze" ||
    b.kind === "gauge" ||
    b.kind === "shot" ||
    b.kind === "cut" ||
    b.kind === "outcome" ||
    b.kind === "celebrate"
  );
}

function isKickoff(b: SceneBeat): boolean {
  return b.kind === "carry" && (b.also?.length ?? 0) >= 12;
}

const IN_GOAL = 2.7;
const GOAL_HALF_M = GOAL.W_M / 2;

const TO_THE_EDGE = 0.4;

const STOPPAGE_S = 7;

const UNTIL_THE_KICK = 60;

export const KICKOFF_TAKER: Readonly<Record<Side, ManId>> = { you: "y_st", them: "t_strike" };

const HORIZON_S = 5;

const INTO_THE_BOX_S = 1.5;

const PLAYS: ReadonlySet<SceneBeat["kind"]> = new Set([
  "pass",
  "carry",
  "dribble",
  "flightHold",
  "shot",
  "steal",
  "tackle",
  "cut",
  "bobble",
]);

const BLOCK_HORIZON_S = 9;

const POSTED_M = 9;

export class Director {
  private beats: readonly SceneBeat[] = [];
  private seams = new Set<number>();
  private atk = true;
  private early = new Set<number>();
  private flourish: Flourish = { touch: true, overrun: true };
  private orders: Orders = NO_ORDERS;

  private boxAt = Number.POSITIVE_INFINITY;

  private driveAt = -1;

  private waiting: ManId[] = [];
  private wallUp: (() => boolean) | null = null;

  private placed: (() => boolean) | null = null;

  private readonly gone = new Set<ManId>();

  constructor(
    readonly world: PitchWorld,
    private readonly clock: WorldClock,

    readonly pace: number,
  ) {}

  begin(
    plan: Pick<ScenePlan, "beats" | "seams">,
    atk: boolean,
    flourish: Flourish = { touch: true, overrun: true },
    orders: Orders = NO_ORDERS,
  ): void {
    this.flourish = flourish;
    this.orders = orders;
    this.boxAt = plan.seams.find((s) => s.rung === "box")?.at ?? Number.POSITIVE_INFINITY;
    this.driveAt = -1;
    const priced = plan.beats.findIndex((b) => b.kind === "gauge");
    for (let i = 0; i < Math.min(priced, this.boxAt); i++)
      if (plan.beats[i].kind === "carry") this.driveAt = i;
    this.waiting = [];
    this.wallUp = this.placed = null;
    this.gone.clear();
    this.world.stop(null);
    this.world.emptyTheBox();

    this.world.station(atk ? [] : orders.posts.map(metres), atk, atk ? null : orders.sent);
    this.world.catchOut(orders.breaking ? (atk ? "them" : "you") : null);
    this.beats = plan.beats;
    this.seams = new Set(plan.seams.map((s) => s.at));
    this.atk = atk;
    this.early.clear();

    this.world.settleDown();
    this.world.regroup = plan.beats.some(isKickoff);
  }

  async play(i: number, cue: Cue = {}): Promise<void> {
    const b = this.beats[i];
    const w = this.world;
    if (b.kind === "carry" && isKickoff(b)) return this.kickoff(b.who);
    const after = this.beats[i + 1];

    if (after?.kind === "carry" && isKickoff(after)) return this.kickoff(after.who);
    if (this.atk && i <= this.driveAt) this.setOff(i);
    if (i === this.boxAt) w.station(this.orders.posts.map(metres), true);

    if (!w.packed) {
      this.scout(i);
      this.closeDown(i);
      this.runs(b);
    }
    for (const id of b.rec ?? []) {
      const r = w.body(id);
      if (r) r.urgent = w.t + 1.8;
    }
    if (this.early.has(i)) {
      await this.clock.until(() => w.mode !== "flight", 2);
      return;
    }
    if (b.kind === "carry" && b.dead === "corner") return this.corner(b, i);
    if ((b.kind === "pass" || b.kind === "carry") && b.dead)
      return this.setDown(
        b.kind === "pass" ? b.to : b.who,
        m(b.x ?? 50, b.y ?? 50),
        b.dead,
        after?.kind === "walk" ? (after.also ?? []) : [],
      );
    if (w.waiting && PLAYS.has(b.kind)) this.resume();
    switch (b.kind) {
      case "pass":
        return this.pass(b, i);
      case "walk": {
        const up = this.lineWall(b.also ?? []);
        const ready = this.placed ?? up;

        return this.clock.until(() => up() && ready(), STOPPAGE_S / 2);
      }
      case "flightHold": {
        await this.bring(b.from);
        const f = this.launch(b.to, m(b.x ?? 50, b.y ?? 50), {
          air: !!b.air,
          drill: false,
          cross: true,
        });
        const at = b.at ?? 0.56;
        await this.clock.until(() => w.flightFrac >= at, f + 0.2);
        return;
      }
      case "flightResume":
        await this.clock.until(() => w.mode === "held", 2.4);
        await this.settleBall(this.lastTarget);
        return;
      case "carry":
        return this.carry(b.who, m(b.x, b.y), (nominal(b) / 1000) * this.pace);
      case "dribble":
        return this.dribble(b.who, b.past, m(b.x, b.y), ((b.ms ?? 620) / 1000) * this.pace);
      case "bobble":
        return this.bobble(b.who);
      case "steal":
        return this.bring(b.by);
      case "tackle":
        return this.tackle(b.by, b.vic);
      case "cut":
        return this.cut(b.by, m(b.fx, b.fy));
      case "deflect":
      case "rico":
        return this.rebound(b.to, this.spot(b));
      case "shot":
        return this.shot(b, i, cue);
      case "dive":
        return this.dive(b);
      case "celebrate":
        return this.celebrate(b);
      default:
        return;
    }
  }

  async settle(): Promise<void> {
    const w = this.world;
    await this.clock.until(() => {
      if (w.mode === "flight") return true;
      const o = w.body(w.owner);
      return !o || Math.hypot(o.vx, o.vy) < 1.6;
    }, 0.7);
  }

  private lastTarget: ManId | null = null;

  private estimate(b: SceneBeat, from: Pt): { at: Pt; T: number } {
    const base = (nominal(b) / 1000) * this.pace;
    if (b.kind === "pass" || b.kind === "flightHold") {
      const r = this.world.body(b.to);
      const at = b.x != null && b.y != null ? m(b.x, b.y) : r ? { x: r.x, y: r.y } : from;
      return { at, T: Math.max(base, flightTime(dist(from, at), b.air ? "air" : "ground") + 0.15) };
    }
    if (b.kind === "carry" || b.kind === "dribble") {
      const at = m(b.x, b.y);
      return { at, T: Math.max(base, dist(from, at) / 6.4) };
    }
    return { at: from, T: base };
  }

  private setOff(i: number): void {
    const w = this.world;
    const needed = new Set<ManId>();
    let at: Pt = { x: w.ballX, y: w.ballY };
    let left = INTO_THE_BOX_S;
    for (let j = i; j <= this.driveAt; j++) {
      const b = this.beats[j];
      const e = this.estimate(b, at);
      at = e.at;
      left += e.T;
      if ("from" in b && b.from) needed.add(b.from);
      if ("to" in b && b.to) needed.add(b.to);
      if ("who" in b && b.who) needed.add(b.who);
    }
    const before = this.gone.size;
    for (const p of this.orders.posts) {
      const man = w.body(p.id);
      if (!man || this.gone.has(p.id) || needed.has(p.id)) continue;
      const to = m(p.x, p.y);
      if (w.eta(man, to.x, to.y, V_POST) > left) this.gone.add(p.id);
    }
    if (this.gone.size > before)
      w.station(this.orders.posts.filter((p) => this.gone.has(p.id)).map(metres), true);
  }

  private scout(i: number): void {
    const w = this.world;
    const seen = new Set<ManId>();
    let at: Pt = { x: w.ballX, y: w.ballY };
    let t = w.t;
    const want = (id: ManId | null | undefined, p: Pt, due: number): void => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      const b = w.body(id);
      if (!b || b.gk) return;
      b.intent = { x: p.x, y: p.y, at: due };
    };
    for (const b of w.bodies) b.intent = null;
    for (let j = i; j < this.beats.length; j++) {
      const b = this.beats[j];
      if (j > i && (this.seams.has(j) || blind(b))) break;
      if (t - w.t > HORIZON_S) break;
      const e = this.estimate(b, at);
      if (b.kind === "pass" || b.kind === "flightHold") {
        if (b.x != null && b.y != null) want(b.to, e.at, t + e.T - 0.1);
      } else if (b.kind === "carry") want(b.who, e.at, t + e.T);
      else if (b.kind === "dribble") {
        want(b.past, { x: (at.x + e.at.x) / 2, y: (at.y + e.at.y) / 2 }, t + e.T * 0.45);
        want(b.who, e.at, t + e.T);
      } else if (b.kind === "tackle" && j <= i + 1) want(b.by, at, t + 0.2);
      if (j > i && b.kind !== "walk") {
        for (const run of b.also ?? []) {
          const p = m(run.x, run.y);
          if (this.free(run.who, p, e.at)) want(run.who, p, t + (run.ms / 1000) * this.pace);
        }
      }
      at = e.at;
      t += e.T;
    }
  }

  private closeDown(i: number): void {
    const w = this.world;
    if (w.waiting) return;
    let at: Pt = { x: w.ballX, y: w.ballY };
    let t = w.t;
    let j = i;
    for (; j < this.beats.length; j++) {
      const b = this.beats[j];
      if (j > i && this.seams.has(j)) return;
      if (b.kind === "shot") break;

      if ((b.kind === "pass" || b.kind === "carry") && b.dead) return;
      if (b.kind === "cut" || b.kind === "outcome" || b.kind === "celebrate") return;
      if (b.kind === "freeze" || b.kind === "gauge") continue;
      const e = this.estimate(b, at);
      at = e.at;
      t += e.T;
      if (t - w.t > BLOCK_HORIZON_S) return;
    }
    const shot = this.beats[j];
    if (shot?.kind !== "shot") return;
    const shooter = w.body(shot.who);
    if (!shooter) return;
    const goal: Pt = { x: PITCH_W / 2, y: GOAL.line(this.atk) * M_PER_Y_UNIT };
    const d = dist(at, goal) || 1;
    const ux = (goal.x - at.x) / d;
    const uy = (goal.y - at.y) / d;
    const next = this.beats[j + 1];
    const named = next?.kind === "deflect" ? w.body(next.off) : null;
    const ahead = clamp(d * 0.4, 2.4, 3.6);
    const spot = { x: at.x + ux * ahead, y: at.y + uy * ahead };
    let man = named && !named.gk && named.side !== shooter.side ? named : null;
    if (!man && t - w.t > HORIZON_S) return;
    if (!man) {
      const off = shot.gx * M_PER_X_UNIT > goal.x ? 1 : -1;
      spot.x += -uy * off * 1.7 * (this.atk ? -1 : 1);
      spot.y += ux * off * 1.7 * (this.atk ? -1 : 1);
      const placed = w.postedBy(at.x);
      let best = Number.POSITIVE_INFINITY;
      for (const b of w.bodies) {
        if (b.gk || b.side === shooter.side || b.order || b.intent) continue;

        const far = Math.hypot(b.x - spot.x, b.y - spot.y) - (b.id === placed ? POSTED_M : 0);
        if (far < best) {
          best = far;
          man = b;
        }
      }
    }
    if (man && !man.order) man.intent = { x: spot.x, y: spot.y, at: Math.max(t - 0.1, w.t + 0.1) };
  }

  private runs(b: SceneBeat): void {
    if (b.kind === "celebrate" || b.kind === "walk") return;
    const w = this.world;
    const busy = new Set<ManId>();
    if (w.owner) busy.add(w.owner);
    if ("to" in b && b.to) busy.add(b.to);
    if ("who" in b && b.who) busy.add(b.who);
    for (const run of b.also ?? []) {
      const r = w.body(run.who);
      if (!r || busy.has(run.who)) continue;
      const p = m(run.x, run.y);
      if (!this.free(run.who, p, { x: w.ballX, y: w.ballY })) continue;
      const T = Math.max((run.ms / 1000) * this.pace, w.eta(r, p.x, p.y) * 1.04);
      w.order(run.who, p.x, p.y, T, "run", { hold: 0.9 });
    }
  }

  private free(id: ManId, to: Pt, ball: Pt): boolean {
    const w = this.world;
    if (w.isPosted(id)) return false;
    if (id.startsWith("y") === this.atk) return true;
    const up = this.atk ? to.y - ball.y : ball.y - to.y;
    return up < PAST_THE_BALL;
  }

  private aim(r: Body | null, want: Pt, o: LaunchOpts): { p: Pt; T: number; air: boolean } {
    const w = this.world;
    const from: Pt = { x: w.ballX, y: w.ballY };
    let last = { p: want, T: 0.5, air: o.air };
    for (let s = 1; s > -0.05; s -= 0.1) {
      const p = r ? { x: r.x + (want.x - r.x) * s, y: r.y + (want.y - r.y) * s } : want;
      const d = dist(from, p);
      const air = (o.air && d > 11) || d > 36;
      const nat = flightTime(d, air ? "air" : o.drill ? "drill" : "ground");
      const most = nat * (o.cross ? 1.7 : 1.35) + 0.12;
      const need = r ? w.eta(r, p.x, p.y) * 1.03 + 0.04 : 0;
      last = { p, T: Math.max(nat, Math.min(need, most)), air };
      if (need <= most) break;
    }
    return last;
  }

  private launch(to: ManId | null, want: Pt, o: LaunchOpts): number {
    const w = this.world;
    const r = w.body(to);
    const passer = w.body(w.owner);
    const f = this.aim(r, want, o);
    let air = f.air;
    let T = f.T;
    let apex: number | undefined;
    if (!air && passer && this.inTheWay(f.p, passer.side)) {
      air = true;
      apex = 2.1;
      T *= 1.06;
    }
    w.face(f.p.x, f.p.y);
    w.kick({ x: f.p.x, y: f.p.y, T, air, apex, to });
    if (r) w.order(r.id, f.p.x, f.p.y, T, "receive", { hold: 0.5 });
    if (!air && passer) this.lunge(f.p, T, passer.side);
    this.lastTarget = to;
    return T;
  }

  private lunge(p: Pt, T: number, side: Body["side"]): void {
    const w = this.world;
    const dx = p.x - w.ballX;
    const dy = p.y - w.ballY;
    const d = Math.hypot(dx, dy);
    if (d < 7) return;
    let best: { b: Body; x: number; y: number; within: number } | null = null;
    let close = 4.6;
    for (const b of w.bodies) {
      if (b.side === side || b.gk || b.order || b.stun > w.t) continue;
      const along = ((b.x - w.ballX) * dx + (b.y - w.ballY) * dy) / d;
      if (along < 2.5 || along > d - 2) continue;
      const lx = w.ballX + (dx / d) * along;
      const ly = w.ballY + (dy / d) * along;
      const off = Math.hypot(b.x - lx, b.y - ly);
      if (off < 1.7 || off >= close) continue;
      close = off;
      const k = 1.5 / off;
      best = { b, x: lx + (b.x - lx) * k, y: ly + (b.y - ly) * k, within: (along / d) * T };
    }
    if (best)
      w.order(best.b.id, best.x, best.y, Math.max(0.25, best.within), "close", { hold: 0.12 });
  }

  private inTheWay(p: Pt, side: Body["side"]): boolean {
    const w = this.world;
    const dx = p.x - w.ballX;
    const dy = p.y - w.ballY;
    const d = Math.hypot(dx, dy);
    if (d < 9) return false;
    for (const b of w.bodies) {
      if (b.side === side) continue;
      const along = ((b.x - w.ballX) * dx + (b.y - w.ballY) * dy) / d;
      if (along < 2.6 || along > d - 2.6) continue;
      const off = Math.abs((b.x - w.ballX) * dy - (b.y - w.ballY) * dx) / d;
      if (off < 1.25) return true;
    }
    return false;
  }

  private async pass(b: PassBeat, i: number): Promise<void> {
    const w = this.world;
    await this.bring(b.from);
    const next = this.beats[i + 1];
    const r = w.body(b.to);

    if (next?.kind === "dive" && next.gather) {
      const at = m(next.x, next.y);
      const f = this.aim(null, at, { air: !!b.air, drill: false, cross: true });
      const gk = w.body(next.gk);
      const T = Math.max(f.T, gk ? w.eta(gk, at.x, at.y, 6.5) : 0);
      w.kick({ x: at.x, y: at.y, T, air: f.air, to: next.gk });
      w.order(next.gk, at.x, at.y, T, "run", { hold: 2, vmax: 7 });
      if (r) w.order(r.id, at.x + 1.8, at.y + (this.atk ? 2.2 : -2.2), T + 0.12, "run");
      if (r) w.allowClose(r.id, next.gk, T + 1);
      this.early.add(i + 1);
      await this.clock.until(() => w.owner === next.gk, T + 0.6);
      return this.settleBall(next.gk);
    }
    let want: Pt;
    if (b.x != null && b.y != null) want = m(b.x, b.y);
    else if (r) {
      const d = Math.hypot(w.ballX - r.x, w.ballY - r.y) || 1;
      const k = Math.min(2.6, d * 0.14) / d;
      want = {
        x: r.x + (w.ballX - r.x) * k + r.vx * 0.35,
        y: r.y + (w.ballY - r.y) * k + r.vy * 0.35,
      };
    } else want = { x: w.ballX, y: w.ballY };
    const T = this.launch(b.to, want, {
      air: !!b.air,
      drill: b.pace === "drill" || !!b.flick,
      cross: !!b.cross,
    });
    if (next?.kind === "deflect" && next.off !== b.to) {
      const f = w.flight;
      const off = w.body(next.off);
      if (f && off && r) {
        w.order(off.id, f.x1, f.y1, Math.max(T, w.eta(off, f.x1, f.y1)), "close");
        w.allowClose(off.id, r.id, T + 1.2);
      }
    }
    await this.clock.until(() => w.owner === b.to, T + 1.4);
    await this.settleBall(b.to);

    if (r && b.touch && !b.flick && this.flourish.touch) {
      const long = b.over && this.flourish.overrun ? 1 + b.over : 1;
      const x = r.x + b.touch[0] * 1.5 * long;
      const y = r.y + b.touch[1] * 1.9 * long;
      w.order(r.id, x, y, 0.42, "carry", { hold: 0.05 });
      w.face(x, y);
      await this.clock.until(() => false, 0.16);
    }
  }

  private async settleBall(id: ManId | null): Promise<void> {
    const w = this.world;
    const b = w.body(id);
    if (!b || w.owner === b.id || w.dead) return;
    if (w.distToBall(b) > 2.6) {
      const T = this.launch(b.id, { x: b.x, y: b.y }, { air: false, drill: true, cross: false });
      await this.clock.until(() => w.owner === b.id, T + 0.6);
    }
    if (w.owner !== b.id) w.give(b.id);
  }

  private async carry(id: ManId, to: Pt, nominalS: number): Promise<void> {
    const w = this.world;
    await this.bring(id);
    const b = w.body(id);
    if (!b) return;
    const d = Math.hypot(to.x - b.x, to.y - b.y);
    const T = Math.max(nominalS, w.eta(b, to.x, to.y, V_CARRY) + 0.1);
    w.order(id, to.x, to.y, T, "carry", { hold: 0.25 });
    const met = new Set<ManId>();
    let past: Body | null = null;
    await this.clock.until(() => {
      const left = Math.hypot(to.x - b.x, to.y - b.y);
      const o = b.order;
      if (past && !o?.via) {
        past.stun = w.t + 0.5;
        past = null;
      }
      if (o && !past && left > 4.5 && met.size < 2) past = this.takeOn(b, to, left, met);
      return left < Math.min(1.1, d * 0.3);
    }, T + 0.6);
  }

  private async setDown(
    id: ManId,
    at: Pt,
    dead: DeadBall,
    wall: readonly OffBallRun[],
  ): Promise<void> {
    const w = this.world;
    const b = w.body(id);
    if (!b) return;
    const from: Pt = { x: w.ballX, y: w.ballY };
    w.kick({
      x: at.x,
      y: at.y,
      T: flightTime(dist(from, at), "ground") + 0.2,
      after: "net",
      bow: 0,
    });
    w.setAttacking(b.side);
    w.stop({ x: at.x, y: at.y, taker: id, penalty: dead === "penalty" });

    const spot = { x: at.x, y: at.y + (this.atk ? FEET : -FEET) };
    const T = w.eta(b, spot.x, spot.y);
    w.order(id, spot.x, spot.y, T, "run", { hold: UNTIL_THE_KICK });
    this.waiting = [id];

    if (wall.length > 0) this.lineWall(wall);
    this.placed = () => w.mode !== "flight" && dist(b, spot) < 0.5 && w.clear;
    await this.clock.until(this.placed, STOPPAGE_S);
    w.give(id);
  }

  private async corner(b: CarryBeat, i: number): Promise<void> {
    const w = this.world;
    const taker = w.body(b.who);
    if (!taker) return;
    const at = m(b.x, b.y);
    const from: Pt = { x: w.ballX, y: w.ballY };
    w.kick({
      x: at.x,
      y: at.y,
      T: flightTime(dist(from, at), "ground") + 0.2,
      after: "net",
      bow: 0,
    });
    w.setAttacking(taker.side);
    w.stop({ x: at.x, y: at.y, taker: b.who, penalty: false });
    const cleared = this.beats.slice(i + 1).find((n) => n.kind === "deflect");
    w.fillTheBox(
      (b.also ?? [])
        .filter((r) => w.body(r.who)?.side === taker.side && r.who !== b.who)
        .slice(0, 2)
        .map((r) => ({ id: r.who, ...m(r.x, r.y) })),
      cleared?.kind === "deflect" ? cleared.off : null,
    );
    const spot = { x: at.x + (at.x < PITCH_W / 2 ? -FEET : FEET), y: at.y };
    w.order(b.who, spot.x, spot.y, w.eta(taker, spot.x, spot.y), "run", { hold: UNTIL_THE_KICK });
    this.waiting = [b.who];
    this.placed = () => w.mode !== "flight" && dist(taker, spot) < 0.5 && w.clear && w.full;
    await this.clock.until(this.placed, STOPPAGE_S);
    w.give(b.who);
  }

  private lineWall(places: readonly OffBallRun[]): () => boolean {
    if (this.wallUp) return this.wallUp;
    const w = this.world;
    const men = places.flatMap((p) => w.body(p.who) ?? []).sort((p, q) => p.x - q.x);
    const spots = places.map((p) => m(p.x, p.y)).sort((p, q) => p.x - q.x);
    const mid = spots[spots.length >> 1] ?? { x: w.ballX, y: w.ballY };
    w.lineUp(
      men.map((b) => b.id),
      mid.x,
      mid.y,
    );
    this.waiting.push(...men.map((b) => b.id));
    men.forEach((b, i) => {
      const at = spots[i];
      w.order(b.id, at.x, at.y, w.eta(b, at.x, at.y, V_SPRINT), "run", { hold: UNTIL_THE_KICK });
    });
    this.wallUp = () => men.every((b, i) => dist(b, spots[i]) < 0.3);
    return this.wallUp;
  }

  private resume(): void {
    this.world.stop(null);
    this.world.attackIt();
    for (const id of this.waiting) this.world.clearOrder(id);
    this.waiting = [];
    this.wallUp = this.placed = null;
  }

  private takeOn(b: Body, to: Pt, left: number, met: Set<ManId>): Body | null {
    const w = this.world;
    const ux = (to.x - b.x) / left;
    const uy = (to.y - b.y) / left;
    for (const v of w.bodies) {
      if (v.side === b.side || v.gk || met.has(v.id)) continue;
      const along = (v.x - b.x) * ux + (v.y - b.y) * uy;
      if (along < 1.2 || along > 3.8) continue;
      const off = (v.x - b.x) * -uy + (v.y - b.y) * ux;
      if (Math.abs(off) > 1.9) continue;
      let side = off > 0 ? -1 : 1;
      const wide = b.x + ux * along - uy * side * 2.2;
      if (wide < 1.5 || wide > PITCH_W - 1.5) side = -side;
      met.add(v.id);
      if (!b.order) return null;
      b.order.via = {
        x: b.x + ux * (along + 0.6) - uy * (off + side * 2.3),
        y: b.y + uy * (along + 0.6) + ux * (off + side * 2.3),
      };
      b.order.at = Math.max(b.order.at, w.t + (left + 1.5) / 6.6);
      b.order.until = Math.max(b.order.until, b.order.at + 0.25);
      w.allowClose(b.id, v.id, 1.2);
      return v;
    }
    return null;
  }

  private async dribble(id: ManId, past: ManId, to: Pt, nominalS: number): Promise<void> {
    const w = this.world;
    await this.bring(id);
    const b = w.body(id);
    const v = w.body(past);
    if (!b) return;
    const dx = to.x - b.x;
    const dy = to.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    let via: Pt | null = null;
    if (v) {
      const side = (v.x - b.x) * dy - (v.y - b.y) * dx > 0 ? -1 : 1;
      const mid = clamp(d * 0.5, 2.5, 6);
      const px = b.x + (dx / d) * mid;
      const py = b.y + (dy / d) * mid;
      const nx = dy / d;
      const ny = -dx / d;
      via = { x: px + nx * side * -1.9, y: py + ny * side * -1.9 };
      const sx = px + nx * side * 1.1;
      const sy = py + ny * side * 1.1;
      w.order(past, sx, sy, Math.max(0.3, w.eta(v, sx, sy)), "close", { hold: 0.1 });
      w.allowClose(id, past, 1.6);
    }
    const T = Math.max(nominalS, (d + 2) / 6.2);
    w.order(id, to.x, to.y, T, "carry", { hold: 0.2, via });
    let beaten = false;
    await this.clock.until(() => {
      const o = b.order;
      if (v && !beaten && !o?.via) {
        beaten = true;
        v.stun = w.t + 0.75;
        v.order = null;
      }
      return Math.hypot(to.x - b.x, to.y - b.y) < 1.1;
    }, T + 0.5);
  }

  private async bobble(id: ManId): Promise<void> {
    const w = this.world;
    await this.bring(id);
    const b = w.body(id);
    if (!b) return;
    const d = w.distToBall(b) || 1;
    const p = {
      x: w.ballX + ((w.ballX - b.x) / d) * 1.7,
      y: w.ballY + ((w.ballY - b.y) / d) * 1.7,
    };
    w.kick({ x: p.x, y: p.y, T: 0.34, to: id, bow: 0 });
    w.order(id, p.x, p.y, 0.4, "receive", { hold: 0.4 });
    await this.clock.until(() => w.owner === id, 1);
    await this.settleBall(id);
  }

  async bring(id: ManId | null | undefined): Promise<void> {
    const w = this.world;
    const b = w.body(id);
    if (!b || w.owner === b.id) return;
    if (w.mode === "flight" && w.flight?.to === b.id) {
      await this.clock.until(() => w.owner === b.id, 2);
      return this.settleBall(b.id);
    }
    if (w.dead) {
      if (b.gk) {
        const y = b.side === "you" ? PITCH_L - 5.5 : 5.5;
        w.order(b.id, PITCH_W / 2, y, 0.8, "run", { hold: 1 });
        await this.clock.until(() => false, 0.45);
      }
      w.respot(b.id);
      await this.clock.until(() => false, 0.2);
      return;
    }
    const holder = w.body(w.owner);
    const d = w.distToBall(b);
    if (d < 7) {
      w.order(b.id, w.ballX, w.ballY, w.eta(b, w.ballX, w.ballY), "collect", { hold: 2 });
      if (holder) w.allowClose(b.id, holder.id, 1.6);
      await this.clock.until(() => {
        if (w.owner !== b.id && w.distToBall(b) < 1.7) w.give(b.id);
        else if (b.order) {
          b.order.x = w.ballX;
          b.order.y = w.ballY;
        }
        return w.owner === b.id;
      }, 1.8);
      return this.settleBall(b.id);
    }
    const step = holder && holder.side !== b.side ? 5 : 2.5;
    const want = {
      x: b.x + ((w.ballX - b.x) / d) * step,
      y: b.y + ((w.ballY - b.y) / d) * step,
    };
    const T = this.launch(b.id, want, { air: false, drill: false, cross: false });
    await this.clock.until(() => w.owner === b.id, T + 1.4);
    await this.settleBall(b.id);
  }

  private async tackle(by: ManId, vic: ManId): Promise<void> {
    const w = this.world;
    await this.bring(vic);
    const b = w.body(by);
    const v = w.body(vic);
    if (!b || !v) return this.settleBall(by);
    w.allowClose(by, vic, 2.5);
    w.order(by, w.ballX, w.ballY, w.eta(b, w.ballX, w.ballY), "close", { hold: 1.5 });
    await this.clock.until(() => {
      if (b.order) {
        b.order.x = w.ballX;
        b.order.y = w.ballY;
        b.order.at = w.t + 0.1;
      }
      return w.distToBall(b) < 1.5;
    }, 1.9);

    v.stun = w.t + 0.9;
    const back = b.side === "you" ? 1 : -1;
    const p = { x: w.ballX + (w.ballX < PITCH_W / 2 ? 1 : -1) * 2.2, y: w.ballY + back * 2.6 };
    w.kick({ x: p.x, y: p.y, T: 0.34, to: by, bow: 0 });
    w.order(by, p.x, p.y, 0.4, "receive", { hold: 0.6 });
    await this.clock.until(() => w.owner === by, 1.2);
    await this.settleBall(by);
  }

  private async cut(by: ManId, at: Pt): Promise<void> {
    const T = this.launch(by, at, { air: false, drill: true, cross: false });
    await this.clock.until(() => this.world.owner === by, T + 1.2);
    await this.settleBall(by);
  }

  private async rebound(to: ManId | null, at: Pt): Promise<void> {
    const w = this.world;
    const T = this.loosen(to, at);
    if (!to) return this.clock.until(() => w.mode !== "flight", T + 0.2);
    await this.clock.until(() => w.owner === to, T + 1.6);
    await this.settleBall(to);
  }

  private spot(b: { readonly to: ManId | null; readonly x?: number; readonly y?: number }): Pt {
    if (b.x != null && b.y != null) return m(b.x, b.y);
    const w = this.world;
    const r = w.body(b.to);
    if (r) return { x: r.x, y: r.y };
    return { x: w.ballX + (w.ballX < PITCH_W / 2 ? -7 : 7), y: w.ballY + (this.atk ? 5 : -5) };
  }

  private loosen(to: ManId | null, at: Pt): number {
    const w = this.world;
    const r = w.body(to);
    const f = this.aim(r, at, { air: false, drill: false, cross: true });
    w.kick({ x: f.p.x, y: f.p.y, T: f.T, to, drag: 0.55, bow: 0 });
    if (r) w.order(r.id, f.p.x, f.p.y, f.T, "receive", { hold: 0.6 });
    this.lastTarget = to;
    return f.T;
  }

  private wide(from: Pt, at: Pt): { to: Pt; landing: Landing } {
    const far = Math.max(6, Math.abs(at.y - from.y));
    const s = 1 + 4.2 / far;
    const over = Math.abs(at.x - PITCH_W / 2) < GOAL_HALF_M;
    if (over)
      return {
        to: { x: from.x + (at.x - from.x) * s, y: from.y + (at.y - from.y) * s },
        landing: "dead",
      };
    const side = at.x < PITCH_W / 2 ? -1 : 1;
    const x = at.x + ((at.x - from.x) / far) * TO_THE_EDGE;
    const clear = GOAL_HALF_M + 2;
    return {
      to: {
        x: PITCH_W / 2 + side * Math.max(clear, side * (x - PITCH_W / 2)),
        y: at.y + (this.atk ? -1 : 1) * TO_THE_EDGE,
      },
      landing: "out",
    };
  }

  private async shot(b: ShotBeat, i: number, cue: Cue): Promise<void> {
    const w = this.world;
    await this.bring(b.who);
    const next = this.beats[i + 1];
    const after = this.beats[i + 2];
    const lineY = GOAL.line(this.atk) * M_PER_Y_UNIT;
    const out = this.atk ? -1 : 1;
    const from: Pt = { x: w.ballX, y: w.ballY };
    const speed = SHOT_SPEED[b.tier] ?? 26;
    const gkBeat: DiveBeat | null = next?.kind === "dive" ? next : null;
    const saved = gkBeat !== null && !gkBeat.watch && !gkBeat.wrong && !b.net;
    let to: Pt = { x: b.gx * M_PER_X_UNIT, y: lineY };
    let landing: Landing = "loose";

    if (next?.kind === "deflect") {
      const mid = PITCH_W / 2;
      to = { x: clamp(to.x, mid - IN_GOAL, mid + IN_GOAL), y: lineY };

      const line = dist(from, to) || 1;
      const ux = (to.x - from.x) / line;
      const uy = (to.y - from.y) / line;
      const lane = (o: Body): { along: number; gap: number } => {
        const along = (o.x - from.x) * ux + (o.y - from.y) * uy;
        const k = clamp(along, 1.8, line * 0.8);
        return { along, gap: Math.hypot(o.x - from.x - ux * k, o.y - from.y - uy * k) };
      };
      const fits = (o: Body): boolean => {
        const l = lane(o);
        return l.along > 1 && l.along < line * 0.9 && l.gap < 4.4;
      };
      let o = w.body(next.off);
      if (!o || !fits(o)) {
        const side = o?.side ?? (w.body(b.who)?.side === "you" ? "them" : "you");
        const near = w.bodies.filter((x) => x.side === side && !x.gk && fits(x));
        near.sort((p, q) => lane(p).gap - lane(q).gap);
        o = near[0] ?? o;
      }
      if (o) {
        const k = clamp(lane(o).along, 1.8, line * 0.8);

        const off = (o.x - from.x) * -uy + (o.y - from.y) * ux;
        const leg = clamp(off, -0.9, 0.9);
        to = { x: from.x + ux * k - uy * leg, y: from.y + uy * k + ux * leg };
        w.order(o.id, to.x, to.y, dist(from, to) / speed, "dive", { hold: 0.4 });
        w.allowClose(o.id, b.who, 1);
      }
    } else if (saved && gkBeat) to = m(gkBeat.x, gkBeat.y);
    else if (b.net) {
      const mid = PITCH_W / 2;
      to = {
        x: clamp(to.x, mid - IN_GOAL, mid + IN_GOAL),
        y: this.atk ? GOAL.NET_M / 2 : PITCH_L - GOAL.NET_M / 2,
      };
      landing = "net";
    } else if (!b.post) {
      ({ to, landing } = this.wide(from, to));
    }

    const d = dist(from, to);
    const T = Math.max(0.16, d / speed);
    const curl = (b.curl ?? 0) * 3;
    w.face(to.x, to.y);
    w.kick({
      x: to.x,
      y: to.y,
      T,
      to: null,
      after: landing,
      air: true,
      apex: b.tier === "SCUFFED" ? 0.2 : clamp(d * 0.05, 0.3, 1.6),
      bow: curl,
      drag: 0.14,
    });
    cue.struck?.(T);
    if (gkBeat) {
      const g = m(gkBeat.x, gkBeat.y);
      const gk = w.body(gkBeat.gk);
      if (gk && gkBeat.watch) w.order(gk.id, gk.x + (g.x - gk.x) * 0.3, gk.y, T + 0.2, "run");
      else if (gk) w.order(gk.id, g.x, g.y, gkBeat.wrong ? T + 0.08 : T, "dive", { hold: 1.1 });
      this.early.add(i + 1);
    }
    await this.clock.until(() => w.mode !== "flight", T + 0.2);

    if (b.net) {
      const joy = this.beats.slice(i + 1, i + 4).find((x) => x.kind === "celebrate");
      if (joy?.kind === "celebrate") this.celebrate(joy);
      await cue.crossed?.();
      return;
    }

    if (landing === "dead" || landing === "out")
      w.setAttacking(w.body(b.who)?.side === "you" ? "them" : "you");
    if (saved && gkBeat) {
      if (gkBeat.gather) w.give(gkBeat.gk);
      else if (after?.kind === "deflect" || after?.kind === "rico") {
        this.loosen(after.to, this.spot(after));
        this.early.add(i + 2);
      } else {
        const s = to.x < PITCH_W / 2 ? -1 : 1;
        const past = this.wide(to, { x: PITCH_W / 2 + s * (GOAL_HALF_M + 3), y: lineY });
        w.kick({ ...past.to, T: 0.45, after: past.landing, bow: 0 });
      }
      return;
    }
    if (b.post) {
      cue.wood?.();
      const j = after?.kind === "rico" || after?.kind === "deflect" ? i + 2 : -1;
      const r = j > 0 ? this.beats[j] : null;
      if (r && (r.kind === "rico" || r.kind === "deflect")) {
        this.loosen(r.to, this.spot(r));
        this.early.add(j);
      } else {
        const s = to.x < PITCH_W / 2 ? -1 : 1;
        w.kick({ x: to.x + s * 2.4, y: lineY + out * TO_THE_EDGE, T: 0.4, after: "out", bow: 0 });
      }
    }
  }

  private async dive(b: DiveBeat): Promise<void> {
    const w = this.world;
    const g = w.body(b.gk);
    const at = m(b.x, b.y);
    if (!g) return;
    if (b.gather && !w.dead) {
      const T = Math.max(0.3, w.eta(g, w.ballX, w.ballY));
      w.order(g.id, w.ballX, w.ballY, T, "close", { hold: 1.5 });
      if (w.owner) w.allowClose(g.id, w.owner, 2);
      await this.clock.until(() => {
        if (g.order) {
          g.order.x = w.ballX;
          g.order.y = w.ballY;
        }
        return w.distToBall(g) < 1.7;
      }, 1.6);
      return this.settleBall(g.id);
    }
    w.order(g.id, at.x, at.y, ((b.ms ?? 420) / 1000) * this.pace, "dive", { hold: 0.8 });
  }

  get gathered(): boolean {
    return this.knot.every((id) => {
      const b = this.world.body(id);
      return !b?.order || Math.hypot(b.order.x - b.x, b.order.y - b.y) < 1.4;
    });
  }

  private knot: readonly ManId[] = [];

  private celebrate(b: Extract<SceneBeat, { kind: "celebrate" }>): void {
    const w = this.world;
    w.rejoice(b.who);
    const go = (id: ManId, p: Pt, hold: number): void => {
      const r = w.body(id);
      if (r) w.order(id, p.x, p.y, w.eta(r, p.x, p.y, 7.4) * 1.04, "run", { hold, vmax: 7.6 });
    };
    const knot = [b.who];
    go(b.who, m(b.at[0], b.at[1]), 9);
    for (const run of (b.also ?? []).slice(0, MOB_SIZE[b.tier])) {
      knot.push(run.who);
      go(run.who, m(run.x, run.y), 9);
    }
    for (let i = 0; i < knot.length; i++)
      for (let j = i + 1; j < knot.length; j++) w.allowClose(knot[i], knot[j], 12);
    this.knot = knot;
  }

  async kickoff(taker: ManId | null, newHalf = false): Promise<void> {
    const w = this.world;
    const b = w.body(taker);

    const stay = (): void => {
      if (b) {
        const at = this.overTheBall(b);
        w.order(b.id, at.x, at.y, 0, "walk", { hold: 30, vmax: 5 });
      }
    };
    const place = (): void => {
      w.regroup = true;
      for (const x of w.bodies) {
        const at = x === b ? this.overTheBall(x) : w.kickoffSpot(x);
        w.put(x.id, at.x / M_PER_X_UNIT, at.y / M_PER_Y_UNIT);
      }
      w.putBall(50, 50, b ? b.id : null);
      stay();
    };

    const over = w.body(w.owner);

    if (!newHalf && b && over && over.side !== b.side && over.id === KICKOFF_TAKER[over.side])
      if (this.ready(over)) return;
    if (!this.ready(b)) {
      if (this.clock.cut) await this.clock.cut(place);
      else place();
      return;
    }
    if (!b) return;
    if (w.owner === b.id) return stay();
    const at = this.overTheBall(b);
    w.regroup = true;
    w.order(b.id, at.x, at.y, w.eta(b, at.x, at.y, 5), "walk", { hold: 3, vmax: 5 });
    await this.clock.until(() => Math.hypot(at.x - b.x, at.y - b.y) < 0.35, 3);
    w.give(b.id);
    stay();
  }

  line(): void {
    const w = this.world;
    for (const b of w.bodies) {
      const at = w.kickoffSpot(b);
      w.put(b.id, at.x / M_PER_X_UNIT, at.y / M_PER_Y_UNIT);
    }
    w.putBall(50, 50, null);
  }

  private overTheBall(b: Body): Pt {
    return { x: PITCH_W / 2, y: PITCH_L / 2 + (b.side === "you" ? FEET : -FEET) };
  }

  private ready(taker: Body | null): boolean {
    const w = this.world;
    if (Math.hypot(w.ballX - PITCH_W / 2, w.ballY - PITCH_L / 2) > 1.2) return false;
    return w.bodies.every((b) => {
      const at = w.kickoffSpot(b);
      const d = Math.hypot(at.x - b.x, at.y - b.y);
      return d < (b === taker ? 14 : 2.5);
    });
  }
}

interface LaunchOpts {
  readonly air: boolean;
  readonly drill: boolean;

  readonly cross: boolean;
}
