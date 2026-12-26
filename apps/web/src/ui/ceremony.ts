import { SKIN_TIERS, type SkinTier } from "./skins";

export type ChargeMode = "concurrent" | "sequential";

export interface LadderRung {
  readonly charge: number;
  readonly chargeMode: ChargeMode;

  readonly pause: number;

  readonly hold: number;
}

export const CEREMONY_LADDER: Readonly<Record<SkinTier, LadderRung>> = Object.freeze({
  bronze: { charge: 400, chargeMode: "concurrent", pause: 150, hold: 0 },
  silver: { charge: 400, chargeMode: "concurrent", pause: 250, hold: 0 },
  gold: { charge: 900, chargeMode: "sequential", pause: 450, hold: 800 },
  black: { charge: 900, chargeMode: "sequential", pause: 700, hold: 1600 },
  holo: { charge: 900, chargeMode: "sequential", pause: 900, hold: 3000 },
} satisfies Record<SkinTier, LadderRung>);

export const HOLD_BUDGET_MS = 4000;

export const CEREMONY_BEATS = Object.freeze({
  land: 300,

  tear: 450,

  fan: 300,

  fanStagger: 40,

  dripChip: 120,

  dripCrest: 120,

  flip: 450,

  glowRamp: 350,

  calm: 350,

  slideOff: 260,
});

export function tierRank(tier: SkinTier): number {
  return SKIN_TIERS.indexOf(tier);
}

export function packBestTier(tiers: readonly SkinTier[]): SkinTier {
  if (tiers.length === 0) return "bronze";
  return tiers.reduce((best, t) => (tierRank(t) > tierRank(best) ? t : best), tiers[0] as SkinTier);
}

export function allocateHolds(
  tiers: readonly SkinTier[],
  budget: number = HOLD_BUDGET_MS,
  values?: readonly number[],
): number[] {
  const plate = (i: number): number => (values?.[i] as number | undefined) ?? 0;
  const order = tiers
    .map((tier, index) => ({ tier, index }))
    .sort(
      (a, b) =>
        tierRank(b.tier) - tierRank(a.tier) || plate(b.index) - plate(a.index) || a.index - b.index,
    );
  const holds = new Array<number>(tiers.length).fill(0);
  let left = Math.max(0, budget);
  for (let i = 0; i < order.length; ) {
    const head = order[i] as { tier: SkinTier; index: number };
    let j = i;
    while (
      j < order.length &&
      (order[j] as { tier: SkinTier; index: number }).tier === head.tier &&
      plate((order[j] as { tier: SkinTier; index: number }).index) === plate(head.index)
    ) {
      j++;
    }
    const k = j - i;
    const want = CEREMONY_LADDER[head.tier].hold;
    if (want * k <= left) {
      for (let m = i; m < j; m++) holds[(order[m] as { index: number }).index] = want;
      left -= want * k;
    } else {
      const pot = left;
      for (let m = i; m < j; m++) {
        const rank = m - i;
        const give = Math.floor((pot * (rank + 1)) / k) - Math.floor((pot * rank) / k);
        holds[(order[m] as { index: number }).index] = give;
        left -= give;
      }
    }
    i = j;
  }
  return holds;
}

export function isWalkout(tier: SkinTier): boolean {
  return tier === "holo";
}

export type BeatKind =
  | "land"
  | "tear"
  | "fan"
  | "charge"
  | "drip-chip"
  | "drip-crest"
  | "pause"
  | "flip"
  | "hold"
  | "calm"
  | "faces";

export interface CeremonyBeat {
  readonly kind: BeatKind;

  readonly at: number;

  readonly ms: number;

  readonly card: number | null;

  readonly walkout: boolean;
}

export interface CeremonyInput {
  readonly tiers: readonly SkinTier[];

  readonly values?: readonly number[];

  readonly reduced?: boolean;

  readonly budgetMs?: number;
}

export interface CeremonyPlan {
  readonly n: number;
  readonly tiers: readonly SkinTier[];
  readonly bestTier: SkinTier;
  readonly charge: number;
  readonly chargeMode: ChargeMode;

  readonly pause: number;
  readonly holds: readonly number[];
  readonly walkouts: readonly boolean[];
  readonly budgetMs: number;
  readonly reduced: boolean;
  readonly beats: readonly CeremonyBeat[];
  readonly totalMs: number;
}

export function planCeremony(input: CeremonyInput): CeremonyPlan {
  const tiers = input.tiers;
  const n = tiers.length;
  const bestTier = packBestTier(tiers);
  const rung = CEREMONY_LADDER[bestTier];
  const budgetMs = input.budgetMs ?? HOLD_BUDGET_MS;
  const reduced = input.reduced === true;
  const holds = reduced
    ? new Array<number>(n).fill(0)
    : allocateHolds(tiers, budgetMs, input.values);
  const walkouts = tiers.map((tier) => isWalkout(tier));

  const beats: CeremonyBeat[] = [];
  let at = 0;
  const push = (kind: BeatKind, ms: number, card: number | null, walkout = false): void => {
    beats.push({ kind, at, ms, card, walkout });
    at += ms;
  };

  if (reduced) {
    push("land", 0, null);
    push("faces", 0, null);
    push("calm", 0, null);
    return {
      n,
      tiers,
      bestTier,
      charge: 0,
      chargeMode: rung.chargeMode,
      pause: 0,
      holds,
      walkouts,
      budgetMs,
      reduced,
      beats,
      totalMs: at,
    };
  }

  push("land", CEREMONY_BEATS.land, null);
  push("tear", CEREMONY_BEATS.tear, null);

  push("fan", CEREMONY_BEATS.fan + CEREMONY_BEATS.fanStagger * Math.max(0, n - 1), null);
  push("charge", rung.charge, null);
  for (let i = 0; i < n; i++) {
    push("drip-chip", CEREMONY_BEATS.dripChip, i);
    push("drip-crest", CEREMONY_BEATS.dripCrest, i);
    push("pause", rung.pause, i);
    push("flip", CEREMONY_BEATS.flip, i);

    push("hold", holds[i] as number, i, walkouts[i] === true && (holds[i] as number) > 0);
  }
  push("calm", CEREMONY_BEATS.calm, null);

  return {
    n,
    tiers,
    bestTier,
    charge: rung.charge,
    chargeMode: rung.chargeMode,
    pause: rung.pause,
    holds,
    walkouts,
    budgetMs,
    reduced,
    beats,
    totalMs: at,
  };
}

export interface BeatCue {
  readonly id: string;

  readonly releaseAfterMs: number | null;

  readonly gain: number | null;

  outcome: string;
}

export interface BeatReading {
  readonly kind: BeatKind;
  readonly card: number | null;
  readonly plannedAt: number;
  readonly plannedMs: number;

  readonly at: number;

  ms: number;

  readonly walkout: boolean;

  truncated?: boolean;

  readonly cue: BeatCue | null;
}

export interface PackLog {
  readonly seed: number;
  readonly packIndex: number;
  readonly tier: string;
  readonly brief: string | null;
  readonly opening: string;
  readonly bestTier: SkinTier;
  readonly tiers: readonly SkinTier[];
  readonly n: number;
  readonly charge: number;
  readonly chargeMode: ChargeMode;
  readonly pause: number;
  readonly holds: readonly number[];
  readonly walkouts: readonly boolean[];
  readonly budgetMs: number;
  readonly plannedTotalMs: number;
  actualTotalMs: number;
  readonly reduced: boolean;
  skipped: boolean;
  complete: boolean;

  gestureMs: number;

  readonly cuesInstrumented: boolean;
  readonly beats: BeatReading[];
}

declare global {
  interface Window {
    __packLog?: PackLog;
  }
}

export const TIMING_TOLERANCE = 0.1;

export const ZERO_PLANNED_FLOOR_MS = 120;

export function timingFailures(
  beats: readonly BeatReading[],
  tolerance: number = TIMING_TOLERANCE,
  floorMs = ZERO_PLANNED_FLOOR_MS,
): string[] {
  const out: string[] = [];
  for (const beat of beats) {
    const name = `${beat.kind}${beat.card === null ? "" : `#${beat.card}`}`;
    if (beat.plannedMs === 0) {
      if (beat.ms > floorMs) {
        out.push(`${name}: planned 0ms, ran ${Math.round(beat.ms)}ms (floor ${floorMs}ms)`);
      }
      continue;
    }
    const drift = (beat.ms - beat.plannedMs) / beat.plannedMs;

    if (beat.truncated === true && drift < 0) continue;
    if (Math.abs(drift) > tolerance) {
      out.push(
        `${name}: planned ${beat.plannedMs}ms, ran ${Math.round(beat.ms)}ms ` +
          `(${(drift * 100).toFixed(1)}%, bound ±${(tolerance * 100).toFixed(0)}%)`,
      );
    }
  }
  return out;
}

export interface RunnerHooks {
  onBeat(beat: CeremonyBeat, index: number): void;

  onDone(skipped: boolean): void;

  gateAt?: number;

  onGate?(beat: CeremonyBeat, index: number): void;

  cueFor?(beat: CeremonyBeat, index: number): BeatCue | null;

  now?(): number;
  schedule?(fn: () => void, ms: number): number;
  cancel?(handle: number): void;
}

export class CeremonyRunner {
  private readonly hooks: RunnerHooks;
  private readonly now: () => number;
  private readonly schedule: (fn: () => void, ms: number) => number;
  private readonly cancel: (handle: number) => void;
  private t0 = 0;
  private handle: number | null = null;
  private index = 0;
  private done = false;

  private readonly gateAt: number | null;

  private gateFrom = 0;
  private waiting = false;
  private released = false;

  readonly plan: CeremonyPlan;
  readonly log: PackLog;

  constructor(plan: CeremonyPlan, address: PackLogAddress, hooks: RunnerHooks) {
    this.plan = plan;
    this.hooks = hooks;
    this.now = hooks.now ?? (() => performance.now());
    this.schedule = hooks.schedule ?? ((fn, ms) => setTimeout(fn, ms) as unknown as number);
    this.cancel =
      hooks.cancel ?? ((h) => clearTimeout(h as unknown as ReturnType<typeof setTimeout>));
    this.gateAt = typeof hooks.gateAt === "number" ? hooks.gateAt : null;
    this.log = {
      seed: address.seed,
      packIndex: address.packIndex,
      tier: address.tier,
      brief: address.brief,
      opening: address.opening,
      bestTier: plan.bestTier,
      tiers: plan.tiers,
      n: plan.n,
      charge: plan.charge,
      chargeMode: plan.chargeMode,
      pause: plan.pause,
      holds: plan.holds,
      walkouts: plan.walkouts,
      budgetMs: plan.budgetMs,
      plannedTotalMs: plan.totalMs,
      actualTotalMs: 0,
      reduced: plan.reduced,
      skipped: false,
      complete: false,
      gestureMs: 0,

      cuesInstrumented: typeof hooks.cueFor === "function",
      beats: [],
    };
  }

  start(): void {
    this.t0 = this.now();
    if (typeof window !== "undefined") window.__packLog = this.log;
    this.step(0);
  }

  private step(index: number): void {
    if (this.done) return;
    const beats = this.plan.beats;
    const elapsed = this.now() - this.t0;
    const previous = this.log.beats[this.log.beats.length - 1];
    if (previous) previous.ms = elapsed - previous.at;
    if (index >= beats.length) {
      this.finish(false);
      return;
    }
    const beat = beats[index] as CeremonyBeat;

    if (this.gateAt === index && !this.released) {
      this.index = index;
      this.waiting = true;
      this.gateFrom = this.now();
      this.hooks.onGate?.(beat, index);
      return;
    }
    this.index = index;
    this.log.beats.push({
      kind: beat.kind,
      card: beat.card,
      plannedAt: beat.at,
      plannedMs: beat.ms,
      at: elapsed,
      ms: 0,

      walkout: beat.walkout === true,

      cue: this.hooks.cueFor?.(beat, index) ?? null,
    });
    this.hooks.onBeat(beat, index);
    const deadline = beat.at + beat.ms;
    const wait = Math.max(0, deadline - (this.now() - this.t0));
    this.handle = this.schedule(() => this.step(index + 1), wait);
  }

  skip(): void {
    if (this.done) return;

    if (this.waiting) this.release();
    if (this.done) return;
    if (this.handle !== null) this.cancel(this.handle);
    this.handle = null;
    const elapsed = this.now() - this.t0;
    const previous = this.log.beats[this.log.beats.length - 1];

    if (previous) {
      previous.ms = elapsed - previous.at;
      previous.truncated = true;
    }
    this.log.skipped = true;
    const index = this.plan.beats.length - 1;
    const calm = this.plan.beats[index] as CeremonyBeat;
    this.index = index;

    this.log.beats.push({
      kind: calm.kind,
      card: calm.card,
      plannedAt: calm.at,
      plannedMs: calm.ms,
      at: elapsed,
      ms: 0,
      walkout: calm.walkout === true,

      cue: this.hooks.cueFor?.(calm, index) ?? null,
    });
    this.hooks.onBeat(calm, index);
    if (calm.ms <= 0) {
      this.closeCalm(elapsed);
      return;
    }
    this.handle = this.schedule(() => this.closeCalm(this.now() - this.t0), calm.ms);
  }

  private closeCalm(at: number): void {
    if (this.done) return;
    const beat = this.log.beats[this.log.beats.length - 1];
    if (beat) beat.ms = at - beat.at;
    this.finish(true);
  }

  release(): void {
    if (this.done || !this.waiting || this.gateAt === null) return;
    const beat = this.plan.beats[this.gateAt] as CeremonyBeat;
    this.waiting = false;
    this.released = true;
    this.log.gestureMs = this.now() - this.gateFrom;
    this.t0 = this.now() - beat.at;
    this.step(this.gateAt);
  }

  get gated(): boolean {
    return this.waiting;
  }

  stop(): void {
    if (this.handle !== null) this.cancel(this.handle);
    this.handle = null;
    this.done = true;
  }

  private finish(skipped: boolean): void {
    this.done = true;
    this.handle = null;
    this.log.actualTotalMs = this.now() - this.t0;
    this.log.complete = true;
    this.hooks.onDone(skipped);
  }

  get beatIndex(): number {
    return this.index;
  }
}

export function runSlideOff(
  onDone: () => void,
  hooks: Pick<RunnerHooks, "schedule" | "cancel"> = {},
): () => void {
  const schedule = hooks.schedule ?? ((fn, ms) => setTimeout(fn, ms) as unknown as number);
  const cancel =
    hooks.cancel ?? ((h) => clearTimeout(h as unknown as ReturnType<typeof setTimeout>));
  const handle = schedule(onDone, CEREMONY_BEATS.slideOff);
  return () => cancel(handle);
}

export interface PackLogAddress {
  readonly seed: number;
  readonly packIndex: number;
  readonly tier: string;
  readonly brief: string | null;

  readonly opening: string;
}
