import {
  EFFECTS,
  type EffectId,
  type EffectSwitches,
  type ManId,
  type PlanLedger,
} from "@flowfootball/broadcast";
import { EMPTY_LEDGER, mergeLedgers } from "@flowfootball/broadcast";
import { type SettleEntry, type SettleStats, settleStats } from "./motion";

export interface BeatEntry {
  readonly poss: number;
  readonly i: number;
  readonly kind: string;

  readonly nom: number;

  readonly cost: number;
  readonly rate: number;
  readonly extra: number;
  readonly settled: boolean;
}

export interface TempoEntry {
  readonly poss: number;
  readonly beats: number;

  readonly at: number;

  readonly playMs: number;
  readonly seams: number;
}

export interface BreatherEntry {
  readonly poss: number;

  readonly at: number;
  readonly budget: number;
  readonly actual: number;
  readonly skipped: boolean;
  readonly goal: boolean;
}

export interface CrescendoStage {
  readonly stage: "knot" | "flip" | "plate" | "end";

  readonly at: number;
}

export interface CrescendoEntry {
  readonly poss: number;
  readonly beat: number;

  readonly scoreYou: number;
  readonly scoreThem: number;

  readonly turnedAtCrossing: boolean;

  readonly ceremonyMs: number;
  readonly you: boolean;
  readonly big: boolean;

  readonly tier: number | null;

  readonly mob: number;

  readonly clutch: string | null;

  readonly stages: readonly CrescendoStage[];
}

export interface SeamEntry {
  readonly poss: number;
  readonly at: number;
  readonly rung: string;

  readonly phase: string;
}

export interface ClockEntry {
  readonly minute: number;
  readonly label: string;
}

export interface CoverEntry {
  readonly poss: number;
  readonly beat: number;
  readonly kind: "arm" | "aim";
  readonly gk: ManId;
  readonly gkX: number;
  readonly ballX: number;
  readonly ballY: number;
}

export interface SlowmoEntry {
  readonly poss: number;
  readonly beat: number;

  readonly flightMs: number;
}

export interface FocusEntry {
  readonly poss: number;
  readonly beat: number;

  readonly third: number;
}

export interface CastEntry {
  readonly poss: number;
  readonly beat: number;

  readonly named: readonly ManId[];

  readonly size: number;
  readonly third: number;
}

export interface ClutchEntry {
  readonly poss: number;
  readonly beat: number;
  readonly side: "you" | "them";
  readonly via: "gauge" | "mark" | "wrap";
}

export const PLAYER_EFFECTS = [
  "crescendo",
  "gkCover",
  "clutch",
  "slowmo",
  "focusTint",
  "castFocus",
  "breather",
] as const;
export type PlayerEffectId = (typeof PLAYER_EFFECTS)[number];

export type SwitchId = EffectId | PlayerEffectId;

export const ALL_EFFECTS: readonly SwitchId[] = [...EFFECTS, ...PLAYER_EFFECTS];

export interface BookEntry {
  readonly asked: string;

  readonly used: string;

  readonly complete: boolean;
  readonly cast: number;
}

export interface CompileFailure {
  readonly poss: number;
  readonly side: string;
  readonly outcome: string;
  readonly book: string;
  readonly message: string;
}

export interface Ledgers {
  match: { seed: number; possessions: number };
  book: BookEntry | null;
  failures: CompileFailure[];
  plan: PlanLedger;
  beats: BeatEntry[];
  tempo: TempoEntry[];

  breather: BreatherEntry[];

  crescendo: CrescendoEntry[];

  cover: CoverEntry[];

  slowmo: SlowmoEntry[];

  focus: FocusEntry[];

  cast: CastEntry[];

  clutch: ClutchEntry[];
  seams: SeamEntry[];
  clock: ClockEntry[];
  settle: SettleEntry[];
}

interface BroadcastGlobals {
  __own?: Ledgers;
  __beatLog?: BeatEntry[];
  __tempoLog?: TempoEntry[];
  __breLog?: BreatherEntry[];
  __cresLog?: CrescendoEntry[];
  __coverLog?: CoverEntry[];
  __slowLog?: SlowmoEntry[];
  __focusLog?: FocusEntry[];
  __castLog?: CastEntry[];
  __clutchLog?: ClutchEntry[];
  __seamLog?: SeamEntry[];
  __clockLog?: ClockEntry[];
  __freezeLog?: SettleEntry[];
  __planLedger?: PlanLedger;
  __fx?: Record<SwitchId, boolean>;
  __fxOff?: Partial<Record<SwitchId, boolean>>;
  __freezeStats?: () => SettleStats;
}

function globals(): BroadcastGlobals {
  return globalThis as unknown as BroadcastGlobals;
}

function empty(seed: number): Ledgers {
  return {
    match: { seed, possessions: 0 },
    book: null,
    failures: [],
    plan: EMPTY_LEDGER,
    beats: [],
    tempo: [],
    breather: [],
    crescendo: [],
    cover: [],
    slowmo: [],
    focus: [],
    cast: [],
    clutch: [],
    seams: [],
    clock: [],
    settle: [],
  };
}

let live: Ledgers = empty(0);

export function resetLedgers(seed: number): Ledgers {
  live = empty(seed);
  const g = globals();
  g.__own = live;
  g.__beatLog = live.beats;
  g.__tempoLog = live.tempo;
  g.__breLog = live.breather;
  g.__cresLog = live.crescendo;
  g.__coverLog = live.cover;
  g.__slowLog = live.slowmo;
  g.__focusLog = live.focus;
  g.__castLog = live.cast;
  g.__clutchLog = live.clutch;
  g.__seamLog = live.seams;
  g.__clockLog = live.clock;
  g.__freezeLog = live.settle;
  g.__planLedger = live.plan;
  g.__freezeStats = () => settleStats(live.settle, ["freeze", "gauge"]);
  if (!g.__fxOff) g.__fxOff = {};
  g.__fx = Object.fromEntries(ALL_EFFECTS.map((id) => [id, !g.__fxOff?.[id]])) as Record<
    SwitchId,
    boolean
  >;
  return live;
}

export function ledgers(): Ledgers {
  return live;
}

export function foldPlanLedger(ledger: PlanLedger): void {
  live.plan = mergeLedgers(live.plan, ledger);
  live.match.possessions += 1;
  globals().__planLedger = live.plan;
}

export function publishSettle(log: readonly SettleEntry[]): void {
  live.settle.length = 0;
  live.settle.push(...log);
}

export function isOff(id: SwitchId): boolean {
  return !!globals().__fxOff?.[id];
}

export function setOff(id: SwitchId, off: boolean): void {
  const g = globals();
  if (!g.__fxOff) g.__fxOff = {};
  g.__fxOff[id] = off;
  if (g.__fx) g.__fx[id] = !off;
}

export function compilerSwitches(): EffectSwitches {
  const out: Partial<Record<EffectId, boolean>> = {};
  for (const id of EFFECTS) if (isOff(id)) out[id] = true;
  return out;
}

export { settleStats };
export type { SettleStats };
