import type { ManId } from "../beats";
import { M_PER_X_UNIT, M_PER_Y_UNIT } from "../geometry";
import {
  PITCH_L,
  PITCH_W,
  type Side,
  type Station,
  attackingBlock,
  defendingBlock,
  depthOf,
  keeperSpot,
  shapeSpot,
  stationOf,
  yAtDepth,
  type CornerPlace,
  cornerPlaces,
  goalSide,
  runUp,
} from "./shape";

export const STEP_S = 1 / 60;

export const V_WALK = 2.2;
export const V_JOG = 4.4;
export const V_RUN = 6.4;

const V_CAUGHT = 5;

const LAST_MEN = 4;
export const V_SPRINT = 8.6;
export const V_CARRY = 7.2;
const A_FREE = 4.4;
const A_ORDER = 6.6;
const A_DIVE = 34;
const V_DIVE = 11;

const REACH = 1.5;

const EDGE_M = 1;

export const FEET = 1.75;

export type OrderKind = "run" | "receive" | "carry" | "close" | "collect" | "dive" | "walk";

export interface Order {
  readonly kind: OrderKind;

  x: number;
  y: number;

  at: number;
  readonly vmax: number;
  readonly acc: number;

  until: number;

  via: { x: number; y: number } | null;
}

interface Place {
  readonly x: number;
  readonly y: number;
}

export interface Intent {
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

export interface Body {
  readonly id: ManId;
  readonly side: Side;
  readonly gk: boolean;
  readonly station: Station;

  readonly homeX: number;
  readonly homeY: number;
  readonly phase: number;
  x: number;
  y: number;
  vx: number;
  vy: number;

  ox: number;
  oy: number;

  tx: number;
  ty: number;
  cap: number;
  order: Order | null;
  intent: Intent | null;

  stun: number;

  urgent: number;

  lag: number;

  attacks: boolean;
}

export type Landing = "loose" | "out" | "dead" | "net";

function passes(b: Body, s: Stopped, ring: number): boolean {
  const dx = b.tx - b.x;
  const dy = b.ty - b.y;
  const k = clamp(((s.x - b.x) * dx + (s.y - b.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(b.x + dx * k - s.x, b.y + dy * k - s.y) >= ring;
}

export interface Stopped {
  readonly x: number;
  readonly y: number;
  readonly taker: ManId;
  readonly penalty: boolean;
}

const AT_THE_EDGE = 2;
const TEN_YARDS = 9.15;

const STRAGGLERS = 3;
const BOX_L = 16.5;
const BOX_HALF_W = 20.16;

export type BallMode = "held" | "flight" | "loose" | "dead";

export interface Flight {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly t0: number;
  readonly T: number;
  readonly air: boolean;

  readonly apex: number;

  readonly bow: number;

  readonly drag: number;
  readonly to: ManId | null;

  readonly after: Landing;
}

export interface WorldMan {
  readonly id: ManId;
  readonly side: Side;
  readonly gk: boolean;

  readonly x: number;
  readonly y: number;
}

export interface KickSpec {
  readonly x: number;
  readonly y: number;
  readonly T: number;
  readonly air?: boolean;
  readonly apex?: number;
  readonly bow?: number;
  readonly drag?: number;
  readonly to?: ManId | null;
  readonly after?: Landing;
}

export interface BallLook {
  readonly x: number;
  readonly y: number;

  readonly height: number;
  readonly alpha: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const TRAIL = 90;

const APART = 3.1;

const ROOM = 6;

export const V_POST = 7.8;

const LANE_M = 9;

const HOLDS = 5;

const POST_FAR = 44;
const POST_NEAR = 70;

const LAG_MAX = 1.25;

function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

export class PitchWorld {
  readonly bodies: readonly Body[];
  private readonly byId = new Map<ManId, Body>();
  t = 0;

  mode: BallMode = "dead";
  owner: ManId | null = null;
  ballX = PITCH_W / 2;
  ballY = PITCH_L / 2;
  private oldBallX = PITCH_W / 2;
  private oldBallY = PITCH_L / 2;
  flight: Flight | null = null;
  private looseVx = 0;
  private looseVy = 0;
  private alpha = 1;
  private alphaGoal = 1;

  attacking: Side = "you";
  private turnedAt = -9;
  private readonly caught = new Set<ManId>();

  readonly press: Record<Side, number> = { you: 0, them: 0 };

  regroup = false;

  apart = false;

  private party: { readonly side: Side; readonly who: ManId; readonly at: number } | null = null;

  tempo = 1;

  private seenX = PITCH_W / 2;
  private seenY = PITCH_L / 2;

  private readonly trail: Float64Array = new Float64Array(TRAIL * 2);
  private trailAt = 0;
  private presser: ManId | null = null;
  private cover: ManId | null = null;
  private pressSince = -9;
  private marks = new Map<ManId, ManId>();

  private posts = new Map<ManId, { readonly x: number; readonly y: number }>();

  private postsAttack = false;
  private stopped: Stopped | null = null;

  private wall: ReadonlySet<ManId> = new Set();

  private corner: Map<ManId, Place> | null = null;

  private swing = new Map<ManId, Place>();

  private wallAt = 0;

  private sent: ManId | null = null;
  private thinkAt = 0;
  private faceX = 0;
  private faceY = -1;
  private close = new Map<string, number>();
  private kicks = 0;

  onKick: (() => void) | null = null;

  contacts = 0;

  constructor(men: readonly WorldMan[]) {
    this.bodies = men.map((m) => {
      const x = m.x * M_PER_X_UNIT;
      const y = m.y * M_PER_Y_UNIT;
      const body: Body = {
        id: m.id,
        side: m.side,
        gk: m.gk,
        station: stationOf(m.side, m.x, m.y),
        homeX: x,
        homeY: y,
        phase: hash(m.id) * Math.PI * 2,
        x,
        y,
        vx: 0,
        vy: 0,
        ox: x,
        oy: y,
        tx: x,
        ty: y,
        cap: V_JOG,
        order: null,
        intent: null,
        stun: -1,
        urgent: -1,
        lag: 0.2,
        attacks: m.side === "you",
      };
      this.byId.set(m.id, body);
      return body;
    });
    this.forget();
  }

  private forget(): void {
    for (let i = 0; i < TRAIL; i++) {
      this.trail[i * 2] = this.seenX;
      this.trail[i * 2 + 1] = this.seenY;
    }
    for (const b of this.bodies) b.attacks = b.side === this.attacking;
  }

  private seenBy(b: Body): { x: number; y: number } {
    const back = Math.min(TRAIL - 1, Math.round(b.lag / STEP_S));
    const i = (this.trailAt - 1 - back + TRAIL * 2) % TRAIL;
    return { x: this.trail[i * 2], y: this.trail[i * 2 + 1] };
  }

  body(id: ManId | null | undefined): Body | null {
    return id ? (this.byId.get(id) ?? null) : null;
  }

  put(id: ManId, x: number, y: number): void {
    const b = this.byId.get(id);
    if (!b) return;
    b.x = b.ox = b.tx = x * M_PER_X_UNIT;
    b.y = b.oy = b.ty = y * M_PER_Y_UNIT;
    b.vx = b.vy = 0;
    b.order = null;
    b.intent = null;
    b.stun = b.urgent = -1;
  }

  putBall(x: number, y: number, owner: ManId | null): void {
    const b = this.body(owner);
    this.flight = null;
    this.alpha = this.alphaGoal = 1;
    if (b) {
      this.owner = b.id;
      this.mode = "held";
      this.setAttacking(b.side);
      this.faceX = 0;
      this.faceY = b.side === "you" ? -1 : 1;
      this.ballX = b.x;
      this.ballY = b.y + this.faceY * FEET;
    } else {
      this.owner = null;
      this.mode = "loose";
      this.looseVx = this.looseVy = 0;
      this.ballX = x * M_PER_X_UNIT;
      this.ballY = y * M_PER_Y_UNIT;
    }
    this.seenX = this.oldBallX = this.ballX;
    this.seenY = this.oldBallY = this.ballY;
    this.forget();
  }

  station(
    posts: readonly { readonly id: ManId; readonly x: number; readonly y: number }[],
    attacking: boolean,
    sent: ManId | null = null,
  ): void {
    this.posts = new Map(posts.map((p) => [p.id, { x: p.x, y: p.y }]));
    this.postsAttack = attacking;
    this.sent = sent;
  }

  catchOut(side: Side | null): void {
    this.caught.clear();
    if (!side) return;
    const men = this.bodies
      .filter((b) => b.side === side && !b.gk && !this.posts.has(b.id))
      .sort((p, q) => depthOf(side, p.y) - depthOf(side, q.y));
    for (const b of men.slice(Math.max(0, LAST_MEN - this.posts.size))) this.caught.add(b.id);
  }

  postedBy(x: number): ManId | null {
    let best: ManId | null = null;
    let near = LANE_M;
    for (const [id, p] of this.posts) {
      const d = Math.abs(p.x - x);
      if (d >= near || !this.isPosted(id)) continue;
      near = d;
      best = id;
    }
    return best;
  }

  isPosted(id: ManId): boolean {
    const b = this.body(id);
    return b !== null && this.posts.has(id) && (b.side === this.attacking) === this.postsAttack;
  }

  private stationed(b: Body): boolean {
    return this.posts.has(b.id) && b.attacks === this.postsAttack && b.id !== this.owner;
  }

  settleDown(): void {
    this.party = null;
  }

  stop(s: Stopped | null): void {
    this.stopped = s;
    this.wall = new Set();
    if (s) this.presser = this.cover = null;
  }

  lineUp(wall: readonly ManId[], x: number, y: number): void {
    this.wall = new Set(wall);
    const s = this.stopped;
    if (s) this.wallAt = Math.atan2(x - s.x, Math.abs(y - s.y));
  }

  fillTheBox(
    meet: readonly { readonly id: ManId; readonly x: number; readonly y: number }[],
    keen: ManId | null,
  ): void {
    const s = this.stopped;
    if (!s) return;
    const flag = s.x > PITCH_W / 2 ? 1 : -1;
    const top = s.y < PITCH_L / 2;
    const at = (p: CornerPlace): Place => ({
      x: PITCH_W / 2 + flag * p.near,
      y: top ? p.out : PITCH_L - p.out,
    });
    const seen = meet.map((p) => ({
      near: (p.x - PITCH_W / 2) * flag,
      out: top ? p.y : PITCH_L - p.y,
    }));
    const places = cornerPlaces(seen);
    const corner = new Map<ManId, Place>();
    this.corner = corner;
    this.swing = new Map(meet.map((p) => [p.id, { x: p.x, y: p.y }]));
    for (const [i, p] of meet.entries()) corner.set(p.id, at(runUp(seen[i])));
    const mine = this.body(s.taker)?.side;
    const line = top ? 0 : PITCH_L;

    const send = (side: boolean, near: readonly Place[], far: readonly Place[]) => {
      const men = this.bodies
        .filter((b) => !b.gk && b.id !== s.taker && !corner.has(b.id) && (b.side === mine) === side)
        .sort((p, q) => Math.abs(p.y - line) - Math.abs(q.y - line));
      const back = men.splice(Math.max(0, men.length - far.length));
      for (const [group, spots] of [
        [men, near],
        [back, far],
      ] as const) {
        const pairs = group
          .flatMap((b) => spots.map((p) => ({ b, p, d: Math.hypot(b.x - p.x, b.y - p.y) })))
          .sort((p, q) => p.d - q.d);
        const full = new Set<Place>();
        for (const { b, p } of pairs) {
          if (corner.has(b.id) || full.has(p)) continue;
          full.add(p);
          corner.set(b.id, p);
        }
      }
    };
    send(true, places.attack.map(at), places.home.map(at));
    const marked = places.markers.map(at);
    const first = this.body(keen);
    if (first && first.side !== mine && !first.gk && marked.length > 0)
      corner.set(first.id, marked[0]);
    const free = marked.slice(corner.get(first?.id ?? "") === marked[0] ? 1 : 0);
    send(false, [...free, ...places.defence.map(at)], places.upfield.map(at));
    for (const id of corner.keys()) {
      const b = this.body(id);
      if (b) b.order = b.intent = null;
    }
    for (const [id, p] of corner) {
      const i = marked.indexOf(p);
      if (i >= 0) this.swing.set(id, at(goalSide(seen[i])));
    }
  }

  attackIt(): void {
    for (const [id, p] of this.swing) this.corner?.set(id, p);
  }

  get packed(): boolean {
    return this.corner !== null;
  }

  get full(): boolean {
    let late = 0;
    for (const [id, p] of this.corner ?? []) {
      const b = this.body(id);
      if (!b || Math.hypot(b.x - p.x, b.y - p.y) <= 1.5) continue;
      if (this.swing.has(id)) return false;
      late++;
    }
    return late <= STRAGGLERS;
  }

  private crowd(places: ReadonlyMap<ManId, Place>): void {
    for (const [id, p] of places) {
      const b = this.body(id);
      if (!b) continue;

      b.tx = p.x + Math.sin(this.t * 1.7 + b.phase) * 0.5;
      b.ty = p.y + Math.sin(this.t * 1.3 + b.phase * 2.3) * 0.5;

      b.cap = this.swing.has(id) ? V_SPRINT : V_RUN;
    }
  }

  get waiting(): boolean {
    return this.stopped !== null;
  }

  get clear(): boolean {
    const s = this.stopped;
    return !s || this.bodies.every((b) => this.wall.has(b.id) || this.legal(b, s, b.x, b.y, 0));
  }

  private legal(b: Body, s: Stopped, x: number, y: number, room: number): boolean {
    if (b.gk || b.id === s.taker) return true;
    const near = Math.hypot(x - s.x, y - s.y) < TEN_YARDS + room;
    if (!s.penalty) return !near || b.side === this.body(s.taker)?.side;
    const up = s.y < PITCH_L / 2 ? y : PITCH_L - y;
    return !near && (up > BOX_L + room || Math.abs(x - PITCH_W / 2) > BOX_HALF_W + room);
  }

  private stand(s: Stopped): void {
    const out = s.y < PITCH_L / 2 ? 1 : -1;
    const taken = this.bodies
      .filter((b) => s.penalty && !b.gk && b.id !== s.taker && this.legal(b, s, b.tx, b.ty, 0.8))
      .map((b) => ({ x: b.tx, y: b.ty }));
    for (const b of this.bodies) {
      if (b.gk || b.id === s.taker || this.wall.has(b.id)) continue;
      if (s.penalty) {
        if (this.legal(b, s, b.tx, b.ty, 0.8)) continue;

        const wide = b.tx < PITCH_W / 2 ? -1 : 1;
        for (let n = 0; n < 12; n++) {
          const off = b.tx - PITCH_W / 2;
          const edge = s.y + out * (BOX_L - 11 + 1.4);
          const arc = Math.sqrt(Math.max(0, (TEN_YARDS + 1.4) ** 2 - off * off));
          b.ty = out > 0 ? Math.max(edge, s.y + arc) : Math.min(edge, s.y - arc);
          if (!taken.some((o) => Math.hypot(o.x - b.tx, o.y - b.ty) < AT_THE_EDGE)) break;
          b.tx += wide * 0.7;
        }
        taken.push({ x: b.tx, y: b.ty });
      } else {
        if (b.side === this.body(s.taker)?.side) continue;
        const gone = Math.hypot(b.x - s.x, b.y - s.y) > TEN_YARDS + 0.4;
        if (gone && passes(b, s, TEN_YARDS + 0.8)) continue;

        const angle = (x: number, y: number): number => Math.atan2(x - s.x, out * (s.y - y));
        let at = angle(b.x, b.y);
        if (gone) {
          const turn = angle(b.tx, b.ty) - at;
          at += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.6, 0.6);
        }
        const wide = this.wall.size > 0 ? (this.wall.size * 0.8 + 3) / TEN_YARDS : 0;
        if (Math.abs(at - this.wallAt) < wide) at = this.wallAt + (at < this.wallAt ? -wide : wide);
        b.tx = s.x + Math.sin(at) * (TEN_YARDS + 1.4);
        b.ty = s.y - out * Math.cos(at) * (TEN_YARDS + 1.4);
      }
      b.cap = Math.max(b.cap, V_RUN);
    }
  }

  emptyTheBox(): void {
    this.corner = null;
    this.swing.clear();
  }

  setAttacking(side: Side): void {
    if (side === this.attacking) return;
    this.attacking = side;
    this.turnedAt = this.t;
    this.presser = this.cover = null;
    this.marks.clear();
  }

  order(
    id: ManId | null | undefined,
    x: number,
    y: number,
    within: number,
    kind: OrderKind = "run",
    opts: { hold?: number; via?: { x: number; y: number } | null; vmax?: number } = {},
  ): void {
    const b = this.body(id);
    if (!b) return;
    const vmax =
      opts.vmax ??
      (kind === "dive" ? V_DIVE : kind === "carry" ? V_CARRY : kind === "walk" ? V_JOG : V_SPRINT);
    b.order = {
      kind,
      x: clamp(x, 0.8, PITCH_W - 0.8),
      y: clamp(y, 0.8, PITCH_L - 0.8),
      at: this.t + Math.max(0.05, within),
      vmax,
      acc: kind === "dive" ? A_DIVE : A_ORDER,
      until: this.t + Math.max(0.05, within) + (opts.hold ?? 0.6),
      via: opts.via ?? null,
    };
    b.intent = null;
  }

  clearOrder(id: ManId | null | undefined): void {
    const b = this.body(id);
    if (b) b.order = null;
  }

  eta(b: Body, x: number, y: number, vmax = V_SPRINT, acc = A_ORDER): number {
    const dx = x - b.x;
    const dy = y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.3) return 0.05;
    const ux = dx / d;
    const uy = dy / d;
    const along = b.vx * ux + b.vy * uy;
    const across = Math.abs(b.vx * uy - b.vy * ux);
    let wait = (across / acc) * 0.5;
    let v0 = along;
    let left = d;
    if (v0 < 0) {
      wait += -v0 / acc;
      left += (v0 * v0) / (2 * acc);
      v0 = 0;
    }
    v0 = Math.min(v0, vmax);
    const need = (vmax * vmax - v0 * v0) / (2 * acc);
    if (left <= need) return wait + (Math.sqrt(v0 * v0 + 2 * acc * left) - v0) / acc;
    return wait + (vmax - v0) / acc + (left - need) / vmax;
  }

  allowClose(a: ManId, b: ManId, seconds: number): void {
    this.contacts += 1;
    this.close.set(a < b ? `${a}|${b}` : `${b}|${a}`, this.t + seconds);
  }

  closeAllowed(a: ManId, b: ManId): boolean {
    return (this.close.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0) > this.t;
  }

  kick(k: KickSpec): void {
    const d = Math.hypot(k.x - this.ballX, k.y - this.ballY);
    this.kicks += 1;

    const by = this.body(this.owner);
    if (by?.order?.kind === "walk") by.order = null;
    const lean = this.kicks % 2 === 0 ? 1 : -1;
    const air = !!k.air;
    this.flight = {
      x0: this.ballX,
      y0: this.ballY,
      x1: k.x,
      y1: k.y,
      t0: this.t,
      T: Math.max(0.12, k.T),
      air,
      apex: air ? (k.apex ?? clamp(1.6 + d * 0.12, 2, 7)) : 0,
      bow: k.bow ?? lean * clamp(d * 0.018, 0, air ? 1.1 : 0.55),
      drag: k.drag ?? (air ? 0.12 : 0.32),
      to: k.to ?? null,
      after: k.after ?? "loose",
    };
    this.mode = "flight";
    this.owner = null;
    this.alphaGoal = 1;
    const r = this.body(k.to);
    if (r) this.setAttacking(r.side);
    this.onKick?.();
  }

  get flightFrac(): number {
    const f = this.flight;
    return f ? clamp((this.t - f.t0) / f.T, 0, 1) : 1;
  }

  give(id: ManId): void {
    const b = this.body(id);
    if (!b) return;
    this.owner = id;
    this.mode = "held";
    this.flight = null;
    this.alphaGoal = 1;
    this.setAttacking(b.side);
    if (b.order && (b.order.kind === "receive" || b.order.kind === "collect")) b.order = null;
  }

  kill(lies = false): void {
    this.mode = "dead";
    this.owner = null;
    this.flight = null;
    this.alphaGoal = lies ? 1 : 0;
  }

  respot(id: ManId | null, x?: number, y?: number): void {
    const b = this.body(id);
    this.flight = null;
    this.alpha = 0;
    this.alphaGoal = 1;
    if (b && x == null) {
      this.faceX = 0;
      this.faceY = b.side === "you" ? -1 : 1;
      this.ballX = b.x;
      this.ballY = b.y + this.faceY * FEET;
      this.give(b.id);
    } else {
      this.owner = null;
      this.mode = "loose";
      this.looseVx = this.looseVy = 0;
      this.ballX = x ?? PITCH_W / 2;
      this.ballY = y ?? PITCH_L / 2;
      if (b) this.setAttacking(b.side);
    }
    this.oldBallX = this.ballX;
    this.oldBallY = this.ballY;
  }

  get dead(): boolean {
    return this.mode === "dead";
  }

  distToBall(b: Body): number {
    return Math.hypot(b.x - this.ballX, b.y - this.ballY);
  }

  look(k = 1): BallLook {
    const f = this.flight;
    let height = 0;
    if (f && f.apex > 0) {
      const u = this.flightFrac;
      height = 4 * f.apex * u * (1 - u);
    }
    return {
      x: (this.oldBallX + (this.ballX - this.oldBallX) * k) / M_PER_X_UNIT,
      y: (this.oldBallY + (this.ballY - this.oldBallY) * k) / M_PER_Y_UNIT,
      height,
      alpha: this.alpha,
    };
  }

  step(dt: number): void {
    this.t += dt;
    this.oldBallX = this.ballX;
    this.oldBallY = this.ballY;
    for (const b of this.bodies) {
      b.ox = b.x;
      b.oy = b.y;
    }
    this.stepBall(dt);
    if (this.t >= this.thinkAt) {
      this.thinkAt = this.t + 0.12;
      this.think();
    }
    for (const b of this.bodies) this.stepBody(b, dt);
    this.separate(dt);

    if (this.apart) this.separate(dt);
    this.stepHeld(dt);
    const k = 1 - Math.exp(-dt / 0.16);
    const f = this.flight;
    const lead = f ? 0.65 : 0;
    const fx = f ? this.ballX + (f.x1 - this.ballX) * lead : this.ballX;
    const fy = f ? this.ballY + (f.y1 - this.ballY) * lead : this.ballY;
    if (this.mode !== "dead") {
      this.seenX += (fx - this.seenX) * k;
      this.seenY += (fy - this.seenY) * k;
    }
    this.trail[this.trailAt * 2] = this.seenX;
    this.trail[this.trailAt * 2 + 1] = this.seenY;
    this.trailAt = (this.trailAt + 1) % TRAIL;
    this.alpha += clamp(this.alphaGoal - this.alpha, -dt * 4, dt * 5);
  }

  private stepBall(dt: number): void {
    if (this.mode === "flight" && this.flight) {
      const f = this.flight;
      const u = clamp((this.t - f.t0) / f.T, 0, 1);
      const s = u * (1 + f.drag) - f.drag * u * u;
      const dx = f.x1 - f.x0;
      const dy = f.y1 - f.y0;
      const d = Math.hypot(dx, dy) || 1;
      const side = f.bow * Math.sin(Math.PI * s);
      this.ballX = f.x0 + dx * s + (-dy / d) * side;
      this.ballY = f.y0 + dy * s + (dx / d) * side;
      const r = this.body(f.to);

      if (r && u > 0.72 && !f.air && this.distToBall(r) < REACH) {
        this.give(r.id);
        return;
      }
      if (u >= 1) {
        this.flight = null;
        if (r && this.distToBall(r) < REACH + 0.5) this.give(r.id);
        else if (f.after === "dead" || f.after === "out") this.kill(f.after === "out");
        else {
          const v = f.after === "net" ? 0 : (d / f.T) * (1 - f.drag) * (r ? 0.4 : 0.55);
          this.mode = "loose";
          this.looseVx = (dx / d) * v;
          this.looseVy = (dy / d) * v;
          if (r) this.order(r.id, this.ballX, this.ballY, 0.3, "collect", { hold: 3 });
        }
      }
      return;
    }
    if (this.mode === "loose") {
      const v = Math.hypot(this.looseVx, this.looseVy);
      if (v > 0) {
        const nv = Math.max(0, v - 5.5 * dt);
        this.looseVx *= nv / v;
        this.looseVy *= nv / v;
        this.ballX = clamp(this.ballX + this.looseVx * dt, 0.5, PITCH_W - 0.5);
        this.ballY = clamp(this.ballY + this.looseVy * dt, 0.5, PITCH_L - 0.5);
      }
      for (const b of this.bodies) {
        if (b.order?.kind !== "collect") continue;
        b.order.x = this.ballX + this.looseVx * 0.25;
        b.order.y = this.ballY + this.looseVy * 0.25;
        b.order.at = this.t + 0.25;
        b.order.until = this.t + 1;
        if (this.distToBall(b) < REACH) {
          this.give(b.id);
          return;
        }
      }
    }
  }

  private stepHeld(dt: number): void {
    if (this.mode !== "held") return;
    const b = this.body(this.owner);
    if (!b) return;
    const v = Math.hypot(b.vx, b.vy);
    const wantX = v > 0.9 ? b.vx / v : this.faceX;
    const wantY = v > 0.9 ? b.vy / v : this.faceY;
    const turn = 1 - Math.exp(-dt / 0.11);
    this.faceX += (wantX - this.faceX) * turn;
    this.faceY += (wantY - this.faceY) * turn;
    const n = Math.hypot(this.faceX, this.faceY) || 1;
    const push = v > 2 ? (v / V_CARRY) * 0.95 * Math.abs(Math.sin(this.t * 6.4)) : 0;
    const out = FEET + push;

    const still = this.stopped?.taker === b.id ? this.stopped : null;
    const gx = still ? still.x : b.x + (this.faceX / n) * out;
    const gy = still ? still.y : b.y + (this.faceY / n) * out;

    const k = 1 - Math.exp(-dt / 0.07);
    let mx = (gx - this.ballX) * k;
    let my = (gy - this.ballY) * k;
    const far = Math.hypot(mx, my);
    const most = (v + 9) * dt;
    if (far > most) {
      mx *= most / far;
      my *= most / far;
    }
    this.ballX += mx;
    this.ballY += my;
  }

  face(x: number, y: number): void {
    const b = this.body(this.owner);
    if (!b) return;
    const d = Math.hypot(x - b.x, y - b.y);
    if (d < 0.5) return;
    this.faceX = (x - b.x) / d;
    this.faceY = (y - b.y) / d;
  }

  rejoice(who: ManId): void {
    const b = this.body(who);
    if (this.party?.who === who) return;
    this.party = b ? { side: b.side, who, at: this.t } : null;
  }

  private afterGoal(party: NonNullable<PitchWorld["party"]>): void {
    const star = this.body(party.who);
    for (const b of this.bodies) {
      const own = b.phase / (Math.PI * 2);
      const since = this.t - party.at;
      if (b.side !== party.side) {
        const at = this.kickoffSpot(b);
        const turned = since > 0.9 + own * 1.8;
        b.tx = turned ? at.x : b.x;
        b.ty = turned ? at.y : b.y;
        b.cap = V_WALK * (0.8 + own * 0.5);
      } else if (star && !b.gk && since > 0.15 + own * 0.6) {
        const d = Math.hypot(b.x - star.x, b.y - star.y) || 1;
        const ring = 5.5 + own * 5;
        const k = Math.max(0, d - ring) / d;
        b.tx = b.x + (star.x - b.x) * k;
        b.ty = b.y + (star.y - b.y) * k;
        b.cap = V_JOG + own * 1.6;
      }
    }
  }

  private think(): void {
    if (this.party) {
      this.afterGoal(this.party);
      return;
    }
    if (this.regroup) {
      for (const b of this.bodies) {
        const at = this.kickoffSpot(b);
        b.tx = at.x;
        b.ty = at.y;
        b.cap = V_JOG;
      }
      return;
    }
    const att = this.attacking;
    const def: Side = att === "you" ? "them" : "you";
    const since = this.t - this.turnedAt;
    const ballDepth = depthOf(att, this.seenY);
    for (const b of this.bodies) {
      if (b.gk) {
        const s = keeperSpot(b.side, this.seenX, this.seenY);
        b.tx = s.x;
        b.ty = s.y;
        b.cap = V_JOG;
        continue;
      }

      const away = Math.hypot(b.x - this.ballX, b.y - this.ballY);
      b.lag = clamp(0.04 + away / 62 + (b.phase / (Math.PI * 2)) * 0.42, 0.05, LAG_MAX);
      const mine = b.side === att;

      if (b.attacks !== mine && since > b.lag * 0.8) b.attacks = mine;
      const seen = this.seenBy(b);
      const depth = depthOf(b.attacks ? b.side : b.side === "you" ? "them" : "you", seen.y);
      const block = b.attacks
        ? attackingBlock(depth)
        : defendingBlock(PITCH_L - depth, this.press[b.side]);
      const s = shapeSpot(b.side, b.station, block, seen.x, b.attacks);
      b.tx = s.x + Math.sin(this.t * 0.83 + b.phase) * 0.9;
      b.ty = s.y + Math.sin(this.t * 0.61 + b.phase * 2.3) * 1.1;
      b.cap = since < 3.2 ? 7.4 : V_JOG + 0.6;
      if (b.attacks) continue;

      const danger = clamp((60 - (PITCH_L - depth)) / 34, 0, 1);
      const past = depthOf(b.side, b.y) - (PITCH_L - depth);
      if (danger > 0 && past > -2 && b.station.role < 0.85) {
        b.cap = Math.max(b.cap, 5.6 + 2.6 * danger - (b.phase / 6.3) * 0.7);
      }
    }
    this.offer(att);
    this.mark(att, def, ballDepth);
    this.takePosts(ballDepth);
    if (!this.stopped) this.hunt(def);
    if (this.caught.size > 0)
      for (const b of this.bodies)
        if (!b.attacks && this.caught.has(b.id)) b.cap = Math.min(b.cap, V_CAUGHT);
    this.room();
    if (this.corner && !this.stopped) {
      const line = this.ballY < PITCH_L / 2 ? this.ballY : PITCH_L - this.ballY;
      if (line > BOX_L + 2 || this.owner?.endsWith("GK")) this.corner = null;
    }
    if (this.corner) this.crowd(this.corner);
    if (this.stopped) this.stand(this.stopped);
  }

  private takePosts(ballDepth: number): void {
    const near = clamp((ballDepth - POST_FAR) / (POST_NEAR - POST_FAR), 0, 1);
    for (const [id, p] of this.posts) {
      const b = this.body(id);
      if (!b || !this.stationed(b)) continue;
      const k = b.attacks ? 1 : near;

      const lean = clamp((this.seenBy(b).x - p.x) * 0.06, -1.6, 1.6);
      const x = p.x + lean + Math.sin(this.t * 1.05 + b.phase) * 0.9;
      const y = p.y + Math.sin(this.t * 0.79 + b.phase * 2.3) * 1.1;
      b.tx += (x - b.tx) * k;
      b.ty += (y - b.ty) * k;
      b.cap = Math.max(b.cap, b.attacks ? V_POST : V_JOG + (V_POST - V_JOG) * near);
    }
  }

  private room(): void {
    const men = this.bodies;
    for (let i = 0; i < men.length; i++) {
      const p = men[i];
      if (p.gk) continue;
      for (let j = i + 1; j < men.length; j++) {
        const q = men[j];
        if (q.gk || q.side !== p.side) continue;
        const fixedP =
          p.order !== null || p.id === this.owner || p.id === this.presser || this.stationed(p);
        const fixedQ =
          q.order !== null || q.id === this.owner || q.id === this.presser || this.stationed(q);
        if (fixedP && fixedQ) continue;
        const px = p.order ? p.order.x : p.tx;
        const py = p.order ? p.order.y : p.ty;
        const qx = q.order ? q.order.x : q.tx;
        const qy = q.order ? q.order.y : q.ty;
        const dx = qx - px;
        const dy = qy - py;
        const d = Math.hypot(dx, dy);
        if (d >= ROOM) continue;

        const ux = d > 0.2 ? dx / d : Math.sign(q.station.wide - p.station.wide) || 1;
        const uy = d > 0.2 ? dy / d : 0;
        const gap = ROOM - d;
        const share = fixedP ? 0 : fixedQ ? 1 : 0.5;
        p.tx = clamp(p.tx - ux * gap * share, 1.5, PITCH_W - 1.5);
        p.ty = clamp(p.ty - uy * gap * share, 3, PITCH_L - 3);
        q.tx = clamp(q.tx + ux * gap * (1 - share), 1.5, PITCH_W - 1.5);
        q.ty = clamp(q.ty + uy * gap * (1 - share), 3, PITCH_L - 3);
      }
    }
  }

  private offer(att: Side): void {
    const up = att === "you" ? -1 : 1;
    const near = this.bodies
      .filter((b) => b.side === att && !b.gk && b.id !== this.owner && !b.order)
      .map((b) => ({ b, d: Math.hypot(b.tx - this.seenX, b.ty - this.seenY) }))
      .sort((p, q) => p.d - q.d);
    for (let i = 0; i < near.length; i++) {
      const { b, d } = near[i];
      const beat = 4.2 + (b.phase / 6.3) * 2.6;
      const u = ((this.t + b.phase * 5) % beat) / beat;
      if (i < 3) {
        const swing = u < 0.42 ? 2.6 : -1.6;
        const want = clamp(d + swing, 8.5, 14 + i * 2);
        if (d > 0.5) {
          const k = (want - d) / d;
          b.tx += (b.tx - this.seenX) * k;
          b.ty += (b.ty - this.seenY) * k;
        }
        b.cap = Math.max(b.cap, 5.6);
      } else if (b.station.role > 0.35) {
        const period = 7.5 + (b.phase / 6.3) * 5;
        const w = (this.t + b.phase * 3) % period;
        if (w < 1.9) {
          b.ty += up * 7.5;
          b.tx += (PITCH_W / 2 - b.tx) * 0.12;
          b.cap = 7;
        } else if (w > period * 0.55 && w < period * 0.55 + 1.5) {
          b.ty -= up * 5;
          b.tx += (this.seenX - b.tx) * 0.16;
          b.cap = 6;
        }
      }
      b.tx = clamp(b.tx, 1.5, PITCH_W - 1.5);
      b.ty = clamp(b.ty, 4, PITCH_L - 4);
    }
  }

  private mark(att: Side, def: Side, ballDepth: number): void {
    const tight = clamp((ballDepth - 55) / 30, 0, 1);
    const goalX = PITCH_W / 2;
    const goalY = yAtDepth(def, 0);
    const foes = this.bodies.filter((b) => b.side === att && !b.gk && b.id !== this.owner);
    const mine = this.bodies.filter((b) => b.side === def && !b.gk && b.station.role < 0.8);
    const pairs: { b: Body; o: Body; d: number }[] = [];
    for (const b of mine)
      for (const o of foes) {
        const d = Math.hypot(b.tx - o.x, b.ty - o.y) - (this.marks.get(b.id) === o.id ? 3 : 0);
        if (d < 11) pairs.push({ b, o, d });
      }
    pairs.sort((p, q) => p.d - q.d);
    const next = new Map<ManId, ManId>();
    const taken = new Set<ManId>();
    for (const { b, o } of pairs) {
      if (next.has(b.id) || taken.has(o.id)) continue;
      next.set(b.id, o.id);
      taken.add(o.id);
      const gx = goalX - o.x;
      const gy = goalY - o.y;
      const g = Math.hypot(gx, gy) || 1;
      const w = 0.34 + 0.42 * tight;
      b.tx += (o.x + (gx / g) * 2.8 - b.tx) * w;
      b.ty += (o.y + (gy / g) * 2.8 - b.ty) * w;
      b.cap = Math.max(b.cap, 5.4 + 1.6 * tight);
    }
    this.marks = next;
  }

  private hunt(def: Side): void {
    if (this.mode === "dead") return;
    const f = this.flight;
    const o = this.body(this.owner);
    const v = o ? Math.hypot(o.vx, o.vy) : 0;
    const lead = o && v > 2.5 ? 0.55 : 0;
    const fx = f ? f.x1 : this.ballX + (o ? o.vx * lead : 0);
    const fy = f ? f.y1 : this.ballY + (o ? o.vy * lead : 0);
    const depth = depthOf(def, fy);
    const gx = PITCH_W / 2 - fx;
    const gy = yAtDepth(def, 0) - fy;
    const g = Math.hypot(gx, gy) || 1;

    let ux = gx / g;
    let uy = gy / g;
    if (o && v > 2.5) {
      const mx = ux + (o.vx / v) * 0.9;
      const my = uy + (o.vy / v) * 0.9;
      const n = Math.hypot(mx, my);
      if (n > 0.4) {
        ux = mx / n;
        uy = my / n;
      }
    }
    const gone = this.body(this.sent);

    if (gone && (gone.side !== def || gone.stun > this.t || depth < 34)) this.sent = null;
    const ranked = this.bodies
      .filter(
        (b) => b.side === def && !b.gk && b.stun < this.t && (!b.order || b.id === this.presser),
      )
      .map((b) => {
        const d = Math.hypot(b.x - fx, b.y - fy);
        const behind = (b.x - fx) * ux + (b.y - fy) * uy;
        const stick =
          b.id === this.sent ? -90 : b.id === this.presser ? -3.2 : b.id === this.cover ? -1 : 0;

        const held = this.stationed(b) || this.caught.has(b.id) ? HOLDS : 0;
        return { b, s: d + (behind < -0.5 ? 6 : 0) + stick + held };
      })
      .sort((p, q) => p.s - q.s);
    if (ranked.length === 0) return;
    if (ranked[0].b.id !== this.presser && this.t - this.pressSince > 0.45) {
      this.presser = ranked[0].b.id;
      this.pressSince = this.t;
    }
    const first = this.body(this.presser) ?? ranked[0].b;

    const eager =
      first.id === this.sent
        ? 1
        : clamp(clamp((84 - depth) / 38, 0, 1) + this.press[def] * 0.4, 0, 1);
    const gap = 2 + (1 - eager) * 4.6;
    if (!first.order) {
      first.tx = fx + ux * gap;
      first.ty = fy + uy * gap;

      const left = Math.hypot(first.tx - first.x, first.ty - first.y);
      first.cap = left > 4 ? 6.4 + 1.8 * eager : 5 + 1.6 * eager;
    }
    const second = ranked.find(
      (r) => r.b.id !== first.id && r.b.station.role < 0.8 && !this.stationed(r.b),
    );
    this.cover = second ? second.b.id : null;
    if (second && !second.b.order && depth < 66) {
      second.b.tx += (fx + ux * 7.5 - second.b.tx) * 0.6;
      second.b.ty += (fy + uy * 7.5 - second.b.ty) * 0.6;
      second.b.cap = Math.max(second.b.cap, 6);
    }
  }

  kickoffSpot(b: Body): { x: number; y: number } {
    if (b.gk) return { x: b.homeX, y: b.homeY };
    const half = PITCH_L / 2;
    const y = b.side === "you" ? Math.max(b.homeY, half + 2.6) : Math.min(b.homeY, half - 2.6);

    const dx = b.homeX - PITCH_W / 2;
    const dy = y - half;
    const d = Math.hypot(dx, dy);
    if (d >= 9.6) return { x: b.homeX, y };
    const out = b.side === "you" ? 1 : -1;
    const x = PITCH_W / 2 + (Math.sign(dx) || 1) * Math.max(Math.abs(dx), 7.5);
    return { x, y: half + out * Math.sqrt(Math.max(9, 9.6 * 9.6 - (x - PITCH_W / 2) ** 2)) };
  }

  private stepBody(b: Body, dt: number): void {
    let gx = b.tx;
    let gy = b.ty;
    let v = 0;
    let acc = A_FREE;
    const o = b.order;
    if (o && this.t > o.until) b.order = null;
    if (b.order) {
      const ord = b.order;
      if (ord.via) {
        gx = ord.via.x;
        gy = ord.via.y;
        if (Math.hypot(gx - b.x, gy - b.y) < 1.3) ord.via = null;
      }
      if (!ord.via) {
        gx = ord.x;
        gy = ord.y;
      }
      acc = ord.acc;
      const d = Math.hypot(gx - b.x, gy - b.y) + (ord.via ? Math.hypot(ord.x - gx, ord.y - gy) : 0);
      const left = Math.max(ord.at - this.t, 0.06);
      const roll = ord.kind === "carry" || ord.kind === "receive" ? 2.4 : 0.6;
      const brake = ord.via ? 99 : Math.sqrt(roll * roll + 2 * acc * 0.7 * d);
      v = d < 0.22 ? 0 : Math.min(ord.vmax, brake, Math.max((d / left) * 1.06, 1.1));
    } else {
      const i = b.intent;
      let going = false;
      if (i) {
        const d = Math.hypot(i.x - b.x, i.y - b.y);
        const left = i.at - this.t;
        if (left < -0.4) b.intent = null;
        else if (d > 0.6 && d / 5 + 0.45 >= left) {
          gx = i.x;
          gy = i.y;
          acc = A_ORDER;
          v = clamp(d / Math.max(left, 0.15), 2.2, V_SPRINT);
          v = Math.min(v, Math.sqrt(1 + 2 * acc * 0.7 * d));
          going = true;
        } else if (d <= 0.6) {
          gx = i.x;
          gy = i.y;
          v = 0;
          going = true;
        }
      }
      if (!going) {
        const d = Math.hypot(gx - b.x, gy - b.y);
        const cap = b.urgent > this.t ? 8 : b.id === this.owner ? 1.6 : b.cap;
        v = d < 0.3 ? 0 : Math.min(cap, 0.35 + d / 1.05);
        if (b.urgent > this.t) acc = A_ORDER;
      }
    }
    if (b.stun > this.t) v = Math.min(v, 0.9);
    const dx = gx - b.x;
    const dy = gy - b.y;
    const d = Math.hypot(dx, dy) || 1;
    let ax = (dx / d) * v - b.vx;
    let ay = (dy / d) * v - b.vy;
    const a = Math.hypot(ax, ay);
    const lim = acc * dt;
    if (a > lim) {
      ax *= lim / a;
      ay *= lim / a;
    }
    b.vx += ax;
    b.vy += ay;

    b.x = clamp(b.x + b.vx * dt, EDGE_M, PITCH_W - EDGE_M);
    b.y = clamp(b.y + b.vy * dt, 0.6, PITCH_L - EDGE_M);
  }

  private separate(dt: number): void {
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      const p = this.bodies[i];
      for (let j = i + 1; j < n; j++) {
        const q = this.bodies[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (dx > 3.2 || dx < -3.2 || dy > 3.2 || dy < -3.2) continue;
        if (this.wall.has(p.id) && this.wall.has(q.id)) continue;
        let min = p.side === q.side ? 3 : 2.6;
        const key = p.id < q.id ? `${p.id}|${q.id}` : `${q.id}|${p.id}`;
        const till = this.close.get(key);
        if (till !== undefined) {
          if (till > this.t) min = 1.9;
          else this.close.delete(key);
        }
        if (this.apart) min = APART;
        const d = Math.hypot(dx, dy);
        if (d >= min) continue;
        const ux = d > 0.01 ? dx / d : Math.cos(p.phase);
        const uy = d > 0.01 ? dy / d : Math.sin(p.phase);
        const push = (this.apart ? Math.min(5, (min - d) * 30) : Math.min(3.2, (min - d) * 5)) * dt;

        const wp = this.wall.has(p.id) ? 0 : p.id === this.owner || p.order ? 0.25 : 1;
        const wq = this.wall.has(q.id) ? 0 : q.id === this.owner || q.order ? 0.25 : 1;
        const sum = wp + wq;
        p.x -= (ux * push * 2 * wp) / sum;
        p.y -= (uy * push * 2 * wp) / sum;
        q.x += (ux * push * 2 * wq) / sum;
        q.y += (uy * push * 2 * wq) / sum;
      }
    }
  }
}
