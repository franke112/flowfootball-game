export type EaseClass = "m" | "chase" | "burst" | "settle";

export type FlightProfile = "roll" | "drill" | "loft" | "shot" | "rico";

export type VenomTier = "SCREAMER" | "PURE" | "PLACED" | "SCUFFED";

export type SaveFamily = "GATHER" | "PARRY" | "TIP" | "BLOCK" | "CLAIM" | "PUNCH";

export type FreezeKind =
  | "delivery"
  | "gauge"
  | "verdict"
  | "spot"
  | "restart"
  | "contact"
  | "cross-flight"
  | "strike-pose";

export type CelebrationTier = 1 | 2 | 3;

export type ManId = string;

export type Lane = "LEFT" | "CENTRE" | "EDGE";

export type GaugeStage = "duel" | "strike" | "corner";

export interface OffBallRun {
  readonly who: ManId;
  readonly x: number;
  readonly y: number;

  readonly ms: number;
  readonly ease?: EaseClass;
}

export interface ClutchStamp {
  readonly side: "you" | "them";
  readonly stage: GaugeStage;
  readonly n: number;
  readonly implied: number;
  readonly goal?: boolean;
}

export interface GoalFlash {
  readonly you: boolean;
  readonly big: boolean;
}

export interface BeatBase {
  readonly kind: string;

  readonly say?: string;

  readonly wait?: number;

  readonly ms?: number;

  readonly extra?: number;

  readonly rate?: number;

  readonly snd?: string;

  readonly also?: readonly OffBallRun[];

  readonly rec?: readonly ManId[];

  readonly about?: ManId;

  readonly supCount?: number;

  readonly boxCount?: number;
}

export type DeadBall = "penalty" | "free-kick" | "corner";

export interface PassBeat extends BeatBase {
  readonly kind: "pass";
  readonly from: ManId;
  readonly to: ManId;
  readonly x?: number;
  readonly y?: number;

  readonly air?: boolean;

  readonly flick?: boolean;

  readonly cross?: boolean;
  readonly pace?: FlightProfile;

  readonly touch?: readonly [number, number];

  readonly over?: number;
  readonly dead?: DeadBall;
}

export interface DeflectBeat extends BeatBase {
  readonly kind: "deflect";
  readonly off: ManId;
  readonly to: ManId | null;
  readonly x?: number;
  readonly y?: number;
}

export interface FlightHoldBeat extends BeatBase {
  readonly kind: "flightHold";
  readonly from: ManId;
  readonly to: ManId;
  readonly x?: number;
  readonly y?: number;
  readonly air?: boolean;
  readonly cross?: boolean;

  readonly at?: number;
}

export interface FlightResumeBeat extends BeatBase {
  readonly kind: "flightResume";
}

export interface FreezeBeat extends BeatBase {
  readonly kind: "freeze";
  readonly freeze: FreezeKind;

  readonly focus: ManId | null;

  readonly call?: { readonly word: "FREE KICK" | "PENALTY"; readonly yours: boolean };
}

export interface CarryBeat extends BeatBase {
  readonly kind: "carry";
  readonly who: ManId;
  readonly x: number;
  readonly y: number;

  readonly ease?: EaseClass;
  readonly dead?: DeadBall;
}

export interface BobbleBeat extends BeatBase {
  readonly kind: "bobble";
  readonly who: ManId;
}

export interface StealBeat extends BeatBase {
  readonly kind: "steal";
  readonly by: ManId;
}

export interface TackleBeat extends BeatBase {
  readonly kind: "tackle";
  readonly by: ManId;
  readonly vic: ManId;
}

export interface CutBeat extends BeatBase {
  readonly kind: "cut";
  readonly by: ManId;
  readonly fx: number;
  readonly fy: number;
}

export interface DribbleBeat extends BeatBase {
  readonly kind: "dribble";
  readonly who: ManId;
  readonly past: ManId;
  readonly x: number;
  readonly y: number;
}

export interface RicoBeat extends BeatBase {
  readonly kind: "rico";
  readonly to: ManId | null;
  readonly x?: number;
  readonly y?: number;
}

export interface ShotBeat extends BeatBase {
  readonly kind: "shot";
  readonly who: ManId;

  readonly gx: number;
  readonly gy: number;
  readonly tier: VenomTier;
  readonly curl?: number;

  readonly net?: boolean;

  readonly post?: boolean;

  readonly slow?: boolean;

  readonly gflash?: GoalFlash;
}

export interface DiveBeat extends BeatBase {
  readonly kind: "dive";
  readonly gk: ManId;
  readonly x: number;
  readonly y: number;
  readonly family?: SaveFamily;

  readonly gather?: boolean;

  readonly watch?: boolean;

  readonly wrong?: boolean;

  readonly close?: boolean;
}

export interface CelebrateBeat extends BeatBase {
  readonly kind: "celebrate";
  readonly who: ManId;
  readonly tier: CelebrationTier;
  readonly at: readonly [number, number];

  readonly flash?: GoalFlash;

  readonly slump?: ManId;

  readonly plate?: NamePlate;
}

export interface NamePlate {
  readonly name: string;

  readonly poss: number;

  readonly you: boolean;
}

export interface WalkBeat extends BeatBase {
  readonly kind: "walk";
}

export interface ClutchMarkBeat extends BeatBase {
  readonly kind: "clutchMark";
  readonly clutchStamp: ClutchStamp;
}

export interface SayBeat extends BeatBase {
  readonly kind: "say";
  readonly line: string;

  readonly family?: string;
}

export interface PanelStrikeBeat extends BeatBase {
  readonly kind: "panelStrike";
  readonly of10: number;

  readonly blend: number;
  readonly side: "you" | "them";
}

export interface GaugeBeat extends BeatBase {
  readonly kind: "gauge";
  readonly stage: GaugeStage;
  readonly filled: number;

  readonly drawn: number;
  readonly pic: string;
  readonly clutch: boolean;

  readonly clutchStamp?: ClutchStamp | null;

  readonly hope?: boolean;
  readonly label?: string;

  readonly foul?: true;

  readonly lane?: Lane;
  readonly bodies?: number;
}

export interface OutcomeBeat extends BeatBase {
  readonly kind: "outcome";
  readonly outcome: string;

  readonly mech: string;
}

export interface SeamBeat extends BeatBase {
  readonly kind: "seam";
  readonly rung: SeamRung;
}

export type SeamRung = "build" | "break" | "box";

export interface SeamMark {
  readonly at: number;
  readonly rung: SeamRung;
}

export type SceneBeat =
  | PassBeat
  | DeflectBeat
  | FlightHoldBeat
  | FlightResumeBeat
  | FreezeBeat
  | CarryBeat
  | BobbleBeat
  | StealBeat
  | TackleBeat
  | CutBeat
  | DribbleBeat
  | RicoBeat
  | ShotBeat
  | DiveBeat
  | CelebrateBeat
  | WalkBeat
  | ClutchMarkBeat
  | SayBeat
  | PanelStrikeBeat
  | GaugeBeat
  | OutcomeBeat
  | SeamBeat;

export type BeatKind = SceneBeat["kind"];

export const BEAT_KINDS = [
  "pass",
  "deflect",
  "flightHold",
  "flightResume",
  "freeze",
  "carry",
  "bobble",
  "steal",
  "tackle",
  "cut",
  "dribble",
  "rico",
  "shot",
  "dive",
  "celebrate",
  "walk",
  "clutchMark",
  "say",
  "panelStrike",
  "gauge",
  "outcome",
  "seam",
] as const satisfies readonly BeatKind[];

export const BALL_MOVING_KINDS = [
  "pass",
  "deflect",
  "carry",
  "dribble",
  "rico",
  "shot",
] as const satisfies readonly BeatKind[];

export function isBeatKind(v: string): v is BeatKind {
  return (BEAT_KINDS as readonly string[]).includes(v);
}

export function movesBall(b: SceneBeat): boolean {
  return (BALL_MOVING_KINDS as readonly string[]).includes(b.kind);
}

export function isSettleBeat(b: SceneBeat): boolean {
  return b.kind === "freeze" || b.kind === "gauge";
}

export type Draft<T> = { -readonly [K in keyof T]: T[K] };

export function withFields<B extends SceneBeat>(b: B, fields: Record<string, unknown>): B {
  return { ...b, ...fields } as B;
}
