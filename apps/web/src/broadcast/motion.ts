export interface SettleEntry {
  readonly kind: string;

  readonly at: number;

  readonly waited: number;

  readonly checks: number;

  readonly forced: boolean;

  readonly live: number;
}

export interface MoveEntry {
  readonly tag: string;
  readonly ms: number;
}

export const CHECK_MS = 30;

export const FORCE_MS = 2800;

export const CLEAN_CHECKS = 2;

export interface MotionOptions {
  now?: () => number;

  sleep?: (ms: number) => Promise<void>;
}

const defaultNow = (): number =>
  typeof performance === "undefined" ? Date.now() : performance.now();

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export class MotionRegistry {
  private readonly nowFn: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  private settleAt = 0;
  private moves = 0;
  readonly log: SettleEntry[] = [];

  constructor(options: MotionOptions = {}) {
    this.nowFn = options.now ?? defaultNow;
    this.sleepFn = options.sleep ?? defaultSleep;
  }

  now(): number {
    return this.nowFn();
  }

  get count(): number {
    return this.moves;
  }

  register(tag: string, ms: number): void {
    this.moves += 1;
    const end = this.nowFn() + Math.max(0, ms);
    if (end > this.settleAt) this.settleAt = end;
    void tag;
  }

  settled(): boolean {
    return this.nowFn() >= this.settleAt;
  }

  remaining(): number {
    return Math.max(0, this.settleAt - this.nowFn());
  }

  async waitSettled(kind: string, at = -1): Promise<SettleEntry> {
    const started = this.nowFn();
    const live = this.remaining() > 0 ? 1 : 0;
    let clean = 0;
    let checks = 0;
    let forced = false;

    while (clean < CLEAN_CHECKS) {
      if (this.nowFn() - started >= FORCE_MS) {
        forced = true;
        break;
      }
      await this.sleepFn(CHECK_MS);
      checks += 1;
      if (this.settled()) clean += 1;
      else clean = 0;
    }

    const entry: SettleEntry = {
      kind,
      at,
      waited: Math.round(this.nowFn() - started),
      checks,
      forced,
      live,
    };
    this.log.push(entry);
    return entry;
  }

  async uiGate(): Promise<SettleEntry> {
    return this.waitSettled("ui");
  }

  clearMoves(): void {
    this.settleAt = 0;
  }
}

export interface SettleStats {
  count: number;
  mean: number;
  max: number;
  min: number;
  forced: number;
}

export function settleStats(log: readonly SettleEntry[], kinds?: readonly string[]): SettleStats {
  const rows = kinds ? log.filter((e) => kinds.includes(e.kind)) : log;
  if (rows.length === 0) return { count: 0, mean: 0, max: 0, min: 0, forced: 0 };
  let total = 0;
  let max = Number.NEGATIVE_INFINITY;
  let min = Number.POSITIVE_INFINITY;
  let forced = 0;
  for (const e of rows) {
    total += e.waited;
    if (e.waited > max) max = e.waited;
    if (e.waited < min) min = e.waited;
    if (e.forced) forced += 1;
  }
  return {
    count: rows.length,
    mean: Math.round(total / rows.length),
    max,
    min,
    forced,
  };
}
