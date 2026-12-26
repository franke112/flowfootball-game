import type { EaseClass, GoalFlash, Lane, ManId, SceneBeat } from "../beats";

export interface Spot {
  readonly x: number;
  readonly y: number;
}

export type BoardState = Readonly<Record<ManId, Spot>>;

export type CastNames = Readonly<Record<ManId, string>>;

export interface Lattice {
  readonly id: string;

  readonly you: readonly ManId[];

  readonly them: readonly ManId[];
  readonly yourGK: ManId;
  readonly theirGK: ManId;

  readonly anchors: Readonly<Record<ManId, readonly [number, number]>>;

  readonly laneX: Readonly<Record<Lane, number>>;

  readonly slotDot: Readonly<Record<string, ManId>>;

  readonly tackler: Readonly<Record<Lane, ManId>>;

  readonly carrier: Readonly<Record<Lane, ManId>>;

  readonly postsYou: Readonly<Record<ManId, readonly [number, number]>>;
  readonly postsThem: Readonly<Record<ManId, readonly [number, number]>>;

  readonly flowVia: Readonly<Record<ManId, ManId>>;

  readonly scorerOrder: readonly ManId[];

  readonly roleWord: Readonly<Record<ManId, string>>;
}

export interface PatternFacts {
  readonly brk: boolean;
  readonly big: boolean;
  readonly lane: Lane;
  readonly solo: boolean;

  readonly deep?: boolean;

  readonly picked?: boolean;
}

export type FinishFamily =
  | "header"
  | "volley"
  | "smash"
  | "sweep"
  | "curler"
  | "tapin"
  | "oneonone"
  | "scramble"
  | "first";

export interface FinishSpec {
  readonly who: ManId;

  readonly cross?: { readonly from: ManId; readonly air?: boolean; readonly say: string };

  readonly slide?: {
    readonly from: ManId;
    readonly say: string;
    readonly rec?: readonly ManId[];
  } | null;

  readonly fx: number;
  readonly fy: number;
  readonly fin: FinishFamily;

  readonly set?: string;
}

export interface Scope {
  readonly beats: SceneBeat[];
  readonly atk: boolean;
  readonly lane: Lane;

  readonly lx: number;

  readonly arr: number;
  readonly brk: boolean;
  readonly big: boolean;
  readonly solo: boolean;
  readonly seed: number;

  readonly index: number;

  used: Record<string, number>;

  nm(id: ManId): string;

  readonly gkT: string;

  readonly gkY: string;
  readonly lattice: Lattice;
  readonly board: BoardState;

  readonly tk: ManId;
  readonly tk2: ManId;

  readonly fin: ManId;

  start: ManId;

  readonly picked?: boolean;

  dxv: number;

  bodies: number;
  blockers: ManId[];
  readonly clearTo: ManId;
  readonly clearTo2: ManId;

  car?: ManId;
  readonly threatLabel?: string;
}

export interface AttackPattern {
  readonly key: string;
  ok(f: PatternFacts): boolean;

  readonly drv: ManId;
  dx(o: Scope): number;
  approach(o: Scope): void;
  entry(o: Scope): FinishSpec;
}

export interface DefendPattern {
  readonly key: string;
  ok(f: Pick<PatternFacts, "lane">): boolean;

  readonly car: ManId | null;
  approach(o: Scope): void;
  entry(o: Scope): FinishSpec;
}

export interface TurnoverSequence {
  readonly key: string;
  ok(f: Pick<PatternFacts, "lane">): boolean;
  readonly mech: string;
  beats(o: Scope): void;
}

export interface BankVariant {
  readonly key: string;
  ok?(f: PatternFacts): boolean;
  beats(o: Scope): void;
}

export interface FoldVariant {
  readonly key: string;
  ok?(f: PatternFacts): boolean;
  beats(o: Scope): void;
}

export interface BankGoalVariant {
  readonly key: string;
  ok?(f: PatternFacts): boolean;
  beats(o: Scope, flash: GoalFlash): Spot;
}

export interface PatternBook {
  readonly id: string;
  readonly lattice: Lattice;
  readonly attack: readonly AttackPattern[];
  readonly defend: readonly DefendPattern[];
  readonly turnover: readonly TurnoverSequence[];
  readonly bank: readonly BankVariant[];

  readonly fold?: readonly FoldVariant[];

  readonly bankGoal?: readonly BankGoalVariant[];

  readonly middleFamily: readonly string[];

  readonly screamerPoses: readonly string[];
}

export function run(
  who: ManId,
  x: number,
  y: number,
  ms: number,
  ease?: EaseClass,
): { who: ManId; x: number; y: number; ms: number; ease?: EaseClass } {
  return ease ? { who, x, y, ms, ease } : { who, x, y, ms };
}
