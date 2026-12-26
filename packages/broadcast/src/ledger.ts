import type { Lane, ManId } from "./beats";
import type { CresEntry } from "./crescendo";
import type { OverEntry } from "./post/overPass";
import type { TouchEntry } from "./post/touchPass";
import type { PaceEntry } from "./post/pacePass";
import type { RampEntry } from "./post/rampPass";
import type { LawStamp } from "./post/lawPass";
import type { PatReading } from "./patterns/reach";

export const EFFECTS = [
  "overrun",

  "ramp",

  "law",

  "touch",

  "reach",

  "woodwork",

  "screamer",

  "middleFirst",

  "buildPassage",

  "crescendo",

  "sayPools",

  "pace",
] as const;

export type EffectId = (typeof EFFECTS)[number];

export type EffectSwitches = Readonly<Partial<Record<EffectId, boolean>>>;

export interface PatEntry {
  readonly poss: number;
  readonly atk: boolean;
  readonly pattern: string;
  readonly via:
    | "screamer"
    | "middle-first"
    | "reachable"
    | "least-implausible"
    | "fallback"
    | "ruled";
}

export interface ReachEntry {
  readonly poss: number;
  readonly lane: Lane;
  readonly kind: "no-reachable-pattern" | "unbuildable-open";
  readonly picked: string;

  readonly excess?: number;
  readonly cost?: number;
  readonly worst?: {
    readonly id: ManId;
    readonly d: number;
    readonly at: readonly [number, number];
    readonly want: readonly [number, number];
  } | null;
  readonly candidates?: number;
  readonly best?: readonly string[];

  readonly carrier?: ManId | null;
  readonly at?: number | null;
  readonly want?: number;
  readonly note: string;
}

export interface ReachStat {
  readonly poss: number;
  readonly candidates: number;
  readonly reachable: number;
  readonly min: number;
  readonly picked: string;
  readonly open: number;
  readonly costs: readonly {
    readonly key: string;
    readonly excess: number;
    readonly raw: number;
  }[];
}

export interface WoodEntry {
  readonly poss: number;
  readonly kind: "in" | "out";
  readonly gx: number;
  readonly onPost: boolean;
  readonly inFrame: boolean;
}

export interface FinEntry {
  readonly poss: number;
  readonly atk: boolean;
  readonly fin: string;
  readonly goal: boolean;
}

export interface SaveEntry {
  readonly poss: number;
  readonly atk: boolean;
  readonly family: string;

  readonly m: number;

  readonly pointBlank: boolean;
}

export interface SayEntry {
  readonly poss: number;
  readonly family: string;

  readonly i: number;
}

export interface CaptionEntry {
  readonly poss: number;

  readonly at: number;

  readonly kind: string;

  readonly line: string;

  readonly family: string;

  readonly i: number;
}

export interface SeamEntry {
  readonly poss: number;
  readonly at: number;
  readonly rung: string;
}

export interface BuildEntry {
  readonly poss: number;
  readonly wide: ManId;
  readonly lane: Lane;
}

export interface PlanLedger {
  readonly pat: readonly PatEntry[];
  readonly reach: readonly ReachEntry[];
  readonly reachStat: readonly ReachStat[];
  readonly law: readonly LawStamp[];
  readonly over: readonly OverEntry[];
  readonly ramp: readonly RampEntry[];
  readonly wood: readonly WoodEntry[];
  readonly fin: readonly FinEntry[];
  readonly seam: readonly SeamEntry[];

  readonly save: readonly SaveEntry[];

  readonly cres: readonly CresEntry[];

  readonly say: readonly SayEntry[];

  readonly caption: readonly CaptionEntry[];

  readonly touch: readonly TouchEntry[];

  readonly build: readonly BuildEntry[];

  readonly costs: readonly PatReading[];

  readonly pace: readonly PaceEntry[];
}

export const EMPTY_LEDGER: PlanLedger = {
  pat: [],
  reach: [],
  reachStat: [],
  law: [],
  over: [],
  ramp: [],
  wood: [],
  fin: [],
  seam: [],
  save: [],
  cres: [],
  say: [],
  caption: [],
  touch: [],
  build: [],
  costs: [],
  pace: [],
};

export function mergeLedgers(a: PlanLedger, b: PlanLedger): PlanLedger {
  return {
    pat: [...a.pat, ...b.pat],
    reach: [...a.reach, ...b.reach],
    reachStat: [...a.reachStat, ...b.reachStat],
    law: [...a.law, ...b.law],
    over: [...a.over, ...b.over],
    ramp: [...a.ramp, ...b.ramp],
    wood: [...a.wood, ...b.wood],
    fin: [...a.fin, ...b.fin],
    seam: [...a.seam, ...b.seam],
    save: [...a.save, ...b.save],
    cres: [...a.cres, ...b.cres],
    say: [...a.say, ...b.say],
    caption: [...a.caption, ...b.caption],
    touch: [...a.touch, ...b.touch],
    build: [...a.build, ...b.build],
    costs: [...a.costs, ...b.costs],
    pace: [...a.pace, ...b.pace],
  };
}
