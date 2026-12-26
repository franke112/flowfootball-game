import type { FlightProfile, SceneBeat } from "../beats";
import { BOBBLE_LIFT, arcLandings, arcsFor, bounceFromBeat, bounceLiftOf, liftAt } from "./bounce";
import { heightAt, liftMaxOf, stretchAt } from "./height";
import type { KnuckleSpec } from "./knuckle";
import { dipAt, flutterAt, knuckleSpec } from "./knuckle";
import { clampX, clampY } from "./overrun";
import { ballPx, rollDegFor, rollExpected, rollMult, rollSign, wrapRoll } from "./roll";
import type { Impact, ImpactKind } from "./squash";
import { impact } from "./squash";
import type { Ghost } from "./trail";
import {
  TRAIL_DT,
  TRAIL_END_T,
  TRAIL_SPEED_MIN,
  ghostOpacity,
  ghostSize,
  trailFor,
  trailWarm,
} from "./trail";
import { knuckleEligible, strikeMs } from "./venom";

export const EASE_EXP: Readonly<Record<FlightProfile, number>> = {
  roll: 2.2,
  drill: 2.7,
  loft: 1.9,
  shot: 3.3,
  rico: 2.4,
};

export const PACE_MS: Readonly<Record<FlightProfile, readonly [number, number]>> = {
  loft: [26, 280],
  roll: [24, 170],
  drill: [15, 150],
  rico: [9, 90],

  shot: [5, 0],
};

export function flightMs(dist: number, prof: FlightProfile, tier?: string | null): number {
  if (prof === "shot") return strikeMs(dist, tier);
  const [k, c] = PACE_MS[prof];
  return Math.round(dist * k + c);
}

export const ROLL_MAX_DIST = 16;

export const DRILL_MS = 320;

export const SNAP_DIST = 0.5;

export function profileFor(b: SceneBeat, dist: number): FlightProfile {
  if (b.kind === "shot") return "shot";
  if (b.kind === "deflect" || b.kind === "rico") return "rico";
  if (b.kind === "pass" || b.kind === "flightHold") {
    if (b.kind === "pass" && b.pace) return b.pace;
    if (b.air) return "loft";
    return dist < ROLL_MAX_DIST ? "roll" : "drill";
  }
  return "roll";
}

export interface BallEngineState {
  readonly tok: number;

  readonly bowFlip: 1 | -1;

  readonly roll: number;

  readonly sign: 1 | -1;
}

export const BALL_ENGINE_START: BallEngineState = { tok: 0, bowFlip: 1, roll: 0, sign: 1 };

export interface FlightRequest {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly ms: number;
  readonly air?: boolean;

  readonly flick?: boolean;

  readonly hold?: boolean;
  readonly profile?: FlightProfile;
  readonly curl?: number;

  readonly touch?: readonly [number, number] | null;
  readonly bounce?: boolean;
  readonly bounceLift?: number;

  readonly fullDist?: number;
  readonly fromFrac?: number;
  readonly holdFrac?: number;
  readonly tier?: string | null;

  readonly hs?: number;
  readonly knuckle?: boolean;

  readonly over?: number;
  readonly off?: BallSwitches;
}

export interface BallSwitches {
  readonly bounce?: boolean;
  readonly squash?: boolean;
  readonly knuckle?: boolean;
  readonly trail?: boolean;
  readonly blur?: boolean;
  readonly roll?: boolean;
  readonly height?: boolean;
  readonly touch?: boolean;
  readonly overrun?: boolean;
  readonly ramp?: boolean;
  readonly post?: boolean;
}

export const BALL_EFFECTS = [
  "bounce",
  "squash",
  "knuckle",
  "trail",
  "blur",
  "roll",
  "height",
  "touch",
  "overrun",
  "ramp",
  "post",
] as const;

export interface FlightSpec {
  readonly tok: number;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];

  readonly ctrl: readonly [number, number];
  readonly ms: number;
  readonly profile: FlightProfile;
  readonly ease: number;
  readonly dist: number;
  readonly air: boolean;
  readonly hold: boolean;

  readonly snap: boolean;
  readonly lifted: boolean;
  readonly liftMax: number;
  readonly arcs: number;

  readonly landings: readonly number[];
  readonly fromFrac: number;
  readonly holdFrac: number;
  readonly knuckle: KnuckleSpec | null;
  readonly curl: number;
  readonly tier: string | null;
  readonly trail: number;
  readonly trailWarm: boolean;
  readonly bounce: boolean;
  readonly over: number;
  readonly hs: number;
  readonly touch: readonly [number, number] | null;
  readonly flick: boolean;

  readonly rollFrom: number;
  readonly rollSign: 1 | -1;
  readonly rollTotal: number;
  readonly rollExpected: number;
  readonly faceSpins: boolean;
  readonly blurOff: boolean;
}

export interface CastFlight {
  readonly spec: FlightSpec;
  readonly next: BallEngineState;
}

export const ROLL_QUAD = 64;

export function castFlight(req: FlightRequest, state: BallEngineState): CastFlight {
  const off = req.off ?? {};
  const tok = state.tok + 1;
  const x0 = req.from[0];
  const y0 = req.from[1];
  const x1 = req.to[0];
  const y1 = req.to[1];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const air = !!req.air;
  const prof: FlightProfile =
    req.profile ?? (air ? "loft" : req.ms && req.ms < DRILL_MS ? "drill" : "roll");
  const mult = rollMult(air, prof);
  const sign = rollSign(dx, dy, req.curl ?? 0);
  const expected = rollExpected(dx, dy, mult);

  const bncOn = !!req.bounce && !off.bounce;
  const bncD = req.fullDist ?? dist;
  const liftCeil = air ? liftMaxOf(bncD) : bncOn ? (req.bounceLift ?? bounceLiftOf(bncD)) : 0;
  let arcs = bncOn ? arcsFor(liftCeil, bncD, off.bounce) : 1;
  let lifted = air || (bncOn && arcs > 1);

  const tier = req.tier ?? null;
  const trail = trailFor(tier, prof, off.trail);
  const warm = trailWarm(tier);
  const snap = !req.ms || req.ms <= 0 || dist < SNAP_DIST;

  if (snap) {
    const holdFrac = req.holdFrac ?? 1;
    const hLM = air ? liftMaxOf(req.fullDist ?? dist) : 0;
    const spec: FlightSpec = {
      tok,
      from: [x0, y0],
      to: [x1, y1],
      ctrl: [(x0 + x1) / 2, (y0 + y1) / 2],
      ms: 0,
      profile: prof,
      ease: EASE_EXP[prof],
      dist,
      air,
      hold: !!req.hold,
      snap: true,
      lifted: air && !!req.hold,
      liftMax: air && req.hold ? hLM : 0,
      arcs,
      landings: [],
      fromFrac: req.fromFrac ?? 0,
      holdFrac,
      knuckle: null,
      curl: req.curl ?? 0,
      tier,
      trail,
      trailWarm: warm,
      bounce: bncOn,
      over: req.over ?? 0,
      hs: req.hs ?? 0,
      touch: null,
      flick: !!req.flick,
      rollFrom: state.roll,
      rollSign: sign,
      rollTotal: off.roll ? 0 : expected,
      rollExpected: expected,
      faceSpins: !off.roll,
      blurOff: !!off.blur,
    };
    return {
      spec,
      next: {
        tok,
        bowFlip: state.bowFlip,
        roll: wrapRoll(state.roll + sign * spec.rollTotal),
        sign,
      },
    };
  }

  const bowFlip = (state.bowFlip === 1 ? -1 : 1) as 1 | -1;
  const curl = req.curl != null && req.curl !== 0 ? req.curl : null;
  const driven = prof === "drill" || prof === "shot" || prof === "rico";
  const bow =
    curl != null
      ? Math.min(11, dist * 0.22) * curl
      : Math.min(9, dist * 0.18) * (air ? 1.5 : 1) * (driven ? 0.25 : 1) * bowFlip;
  const ctrl: [number, number] = [
    (x0 + x1) / 2 - (dy / dist) * bow,
    (y0 + y1) / 2 + (dx / dist) * bow,
  ];

  const touch = !air && !req.flick && !req.hold && req.touch && !off.touch ? req.touch : null;
  const fullD = req.fullDist ?? dist;
  const fromFrac = req.fromFrac ?? 0;
  const holdFrac = req.holdFrac ?? 1;
  let liftMax = air ? liftMaxOf(fullD) : lifted ? liftCeil : 0;

  const knuck = req.knuckle && !off.knuckle ? knuckleSpec(dist, dx, dy) : null;
  if (knuck) {
    lifted = true;
    liftMax = Math.max(liftMax, knuck.amp * 0.9);
    arcs = 1;
  }

  const landings = arcs > 1 ? arcLandings(arcs) : [];

  const spec: FlightSpec = {
    tok,
    from: [x0, y0],
    to: [x1, y1],
    ctrl,
    ms: req.ms,
    profile: prof,
    ease: EASE_EXP[prof],
    dist,
    air,
    hold: !!req.hold,
    snap: false,
    lifted: lifted && !off.height,
    liftMax: off.height ? 0 : liftMax,
    arcs,
    landings,
    fromFrac,
    holdFrac,
    knuckle: knuck,
    curl: req.curl ?? 0,
    tier,
    trail,
    trailWarm: warm,
    bounce: bncOn,
    over: req.over ?? 0,
    hs: req.hs ?? 0,
    touch,
    flick: !!req.flick,
    rollFrom: state.roll,
    rollSign: sign,
    rollTotal: 0,
    rollExpected: expected,

    faceSpins: !knuck && !off.roll,
    blurOff: !!off.blur,
  };
  const total = spec.faceSpins ? rollDegFor(arcLenPx(spec, 1), mult) : 0;
  const out: FlightSpec = { ...spec, rollTotal: total };
  return {
    spec: out,
    next: { tok, bowFlip, roll: wrapRoll(state.roll + sign * total), sign },
  };
}

export function isCurrent(spec: FlightSpec, state: BallEngineState): boolean {
  return spec.tok === state.tok;
}

export interface ShadowFrame {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly blur: number;
  readonly opacity: number;
}

export interface BallFrame {
  readonly t: number;
  readonly u: number;

  readonly x: number;
  readonly y: number;
  readonly lift: number;
  readonly liftFrac: number;
  readonly liftMax: number;
  readonly arcs: number;
  readonly bright: number;
  readonly shadow: ShadowFrame;

  readonly scaleX: number;
  readonly scaleY: number;
  readonly rot: number;
  readonly rollDeg: number;
  readonly faceSpins: boolean;

  readonly speed: number;

  readonly landed: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export function easeAt(spec: FlightSpec, t: number): number {
  const c = clamp01(t);
  if (c >= 1) return 1;
  return 1 - (1 - c) ** spec.ease;
}

export function bezierAt(spec: FlightSpec, u: number): [number, number] {
  const v = 1 - u;
  return [
    v * v * spec.from[0] + 2 * v * u * spec.ctrl[0] + u * u * spec.to[0],
    v * v * spec.from[1] + 2 * v * u * spec.ctrl[1] + u * u * spec.to[1],
  ];
}

function deriv(spec: FlightSpec, u: number): [number, number] {
  const v = 1 - u;
  return [
    2 * v * (spec.ctrl[0] - spec.from[0]) + 2 * u * (spec.to[0] - spec.ctrl[0]),
    2 * v * (spec.ctrl[1] - spec.from[1]) + 2 * u * (spec.to[1] - spec.ctrl[1]),
  ];
}

export function arcLenPx(spec: FlightSpec, u: number): number {
  if (!(u > 0)) return 0;
  const n = ROLL_QUAD;
  const h = u / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const d = deriv(spec, i * h);
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    s += w * ballPx(d[0], d[1]);
  }
  return (s * h) / 3;
}

export function speedAt(spec: FlightSpec, t: number): number {
  if (spec.snap || spec.ms <= 0) return 0;
  const c = clamp01(t);
  if (c >= 1) return 0;
  const u = easeAt(spec, c);
  const d = deriv(spec, u);
  const dudt = spec.ease * (1 - c) ** (spec.ease - 1);
  return (Math.hypot(d[0], d[1]) * dudt * 16) / spec.ms;
}

export function ballAt(spec: FlightSpec, t: number): BallFrame {
  const c = clamp01(t);
  const u = spec.snap ? 1 : easeAt(spec, c);
  const p = spec.snap ? [spec.to[0], spec.to[1]] : bezierAt(spec, u);
  let x = p[0];
  let y = p[1];
  if (spec.knuckle) {
    const fl = spec.knuckle.amp * flutterAt(u);
    x += spec.knuckle.nx * fl;
    y += spec.knuckle.ny * fl;
  }

  const af = spec.fromFrac + u * (spec.holdFrac - spec.fromFrac);
  let lift = spec.lifted ? liftAt(af, spec.arcs) * spec.liftMax : 0;

  if (spec.knuckle && u > 0.75) lift *= dipAt(u);
  const h = heightAt(lift, spec.liftMax, spec.blurOff);
  const speed = speedAt(spec, c);
  const st = stretchAt(speed, spec.lifted);
  const d = spec.snap ? [spec.to[0] - spec.from[0], spec.to[1] - spec.from[1]] : deriv(spec, u);
  let landed = 0;
  for (const l of spec.landings) if (af >= l) landed++;
  return {
    t: c,
    u,
    x,
    y,
    lift: h.lift,
    liftFrac: h.frac,
    liftMax: h.liftMax,
    arcs: spec.arcs,
    bright: h.bright,
    shadow: {
      x,
      y,
      scale: h.shadowScale,
      blur: h.shadowBlur,
      opacity: h.shadowOpacity,
    },
    scaleX: h.ballScale * st.sx,
    scaleY: h.ballScale * st.sy,
    rot: spec.lifted ? 0 : Math.atan2(d[1], d[0]),
    rollDeg: spec.faceSpins
      ? wrapRoll(spec.rollFrom + spec.rollSign * rollAt(spec, u))
      : spec.rollFrom,
    faceSpins: spec.faceSpins,
    speed,
    landed,
  };
}

export function rollAt(spec: FlightSpec, u: number): number {
  if (!spec.faceSpins) return 0;
  if (spec.snap) return spec.rollTotal;
  return rollDegFor(arcLenPx(spec, u), rollMult(spec.air, spec.profile));
}

export function ghostsAt(spec: FlightSpec, t: number): Ghost[] {
  const out: Ghost[] = [];
  if (spec.snap || spec.ms <= 0) return out;
  const c = clamp01(t);
  const lit = speedAt(spec, c) > TRAIL_SPEED_MIN && c < TRAIL_END_T;
  if (!lit) return out;
  const dt = TRAIL_DT / spec.ms;
  for (let i = 0; i < spec.trail; i++) {
    const th = c - (i + 1) * dt;
    if (th < 0) break;
    const f = ballAt(spec, th);
    out.push({
      i,
      x: f.x,
      y: f.y,
      opacity: ghostOpacity(i, spec.trail, spec.trailWarm),
      size: ghostSize(i, spec.trailWarm),
      warm: spec.trailWarm,
    });
  }
  return out;
}

export interface BallEntry {
  readonly kind: FlightProfile;
  readonly dist: number;
  readonly air: boolean;
  readonly lift: number;
  readonly held: boolean;
  readonly touch: boolean;
  readonly oneTouch: boolean;
  readonly curl: number;
  readonly tier: string | null;
  readonly hs: number;
  readonly arcs: number;
  readonly bounce: boolean;
  readonly knuckle: boolean;
  readonly endX: number;
  readonly endY: number;
  readonly wantX: number;
  readonly wantY: number;
  readonly rollExp: number;
  readonly rollAct: number;
}

export function flightEntry(spec: FlightSpec): BallEntry {
  const end = ballAt(spec, 1);
  return {
    kind: spec.profile,
    dist: round1(spec.dist),
    air: spec.air,
    lift: round1(spec.liftMax),
    held: spec.hold,
    touch: !!spec.touch,
    oneTouch: spec.flick || spec.profile === "rico",
    curl: round2(spec.curl),
    tier: spec.tier,
    hs: spec.hs,
    arcs: spec.arcs,
    bounce: spec.bounce,
    knuckle: !!spec.knuckle,
    endX: round4(end.x),
    endY: round4(end.y),
    wantX: round4(spec.to[0]),
    wantY: round4(spec.to[1]),
    rollExp: Math.round(spec.rollExpected),
    rollAct: Math.round(Math.abs(spec.rollTotal)),
  };
}

export interface BeatFlight {
  readonly spec: FlightSpec;
  readonly next: BallEngineState;

  readonly impact: Impact | null;
}

function impactOf(b: SceneBeat, off: BallSwitches, keepers?: readonly string[]): ImpactKind | null {
  if (off.squash) return null;
  if (b.kind === "deflect") {
    const isGK = keepers ? keepers.includes(b.off) : /GK$/i.test(b.off);
    return isGK ? "gloves" : "body";
  }
  if (b.kind === "rico") return "post";
  if (b.kind === "shot") return "boot";
  if (b.kind === "bobble") return "bobble";
  if (b.kind === "steal") return "loose";
  return null;
}

export function beatFlight(
  b: SceneBeat,
  from: readonly [number, number],
  aim: readonly [number, number],
  opts: {
    readonly state: BallEngineState;
    readonly ms?: number;
    readonly off?: BallSwitches;
    readonly holdFrac?: number;
    readonly fromFrac?: number;
    readonly fullDist?: number;

    readonly keepers?: readonly string[];
  },
): BeatFlight {
  const off = opts.off ?? {};
  const dist = Math.hypot(aim[0] - from[0], aim[1] - from[1]);
  const prof = profileFor(b, dist);
  const tier = b.kind === "shot" ? b.tier : null;
  const curl = b.kind === "shot" ? (b.curl ?? 0) : 0;
  const ms = opts.ms ?? flightMs(dist, prof, tier);
  const req: FlightRequest = {
    from,
    to: [clampX(aim[0]), clampY(aim[1])],
    ms,
    air: b.kind === "pass" || b.kind === "flightHold" ? !!b.air : false,
    flick: b.kind === "pass" ? !!b.flick : b.kind === "flightHold",
    hold: b.kind === "flightHold",
    profile: prof,
    curl,
    touch: b.kind === "pass" ? (b.touch ?? null) : null,
    bounce: bounceFromBeat(b),
    ...(b.kind === "bobble" ? { bounceLift: BOBBLE_LIFT } : {}),
    ...(opts.fullDist != null ? { fullDist: opts.fullDist } : {}),
    ...(opts.fromFrac != null ? { fromFrac: opts.fromFrac } : {}),
    ...(opts.holdFrac != null ? { holdFrac: opts.holdFrac } : {}),
    tier,
    knuckle: b.kind === "shot" ? knuckleEligible(b.tier, curl) : false,
    over: b.kind === "pass" ? (b.over ?? 0) : 0,
    off,
  };
  const cast = castFlight(req, opts.state);
  const kind = impactOf(b, off, opts.keepers);
  const ang = Math.atan2(aim[1] - from[1], aim[0] - from[0]);
  return { spec: cast.spec, next: cast.next, impact: kind ? impact(kind, ang) : null };
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;
