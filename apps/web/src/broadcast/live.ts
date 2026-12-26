import type {
  Cue,
  Flourish,
  ManId,
  Orders,
  ScenePlan,
  WorldClock,
  WorldMan,
} from "@flowfootball/broadcast";
import { Director, M_PER_X_UNIT, M_PER_Y_UNIT, PitchWorld, STEP_S } from "@flowfootball/broadcast";

export const PACE = 1.8;

const BRAKE_S = 0.2;
const START_S = 0.24;
const CREEP = 0.2;

const FRAME_MAX_MS = 100;

export interface Frames {
  now(): number;
  request(cb: (now: number) => void): number;
}

const screenFrames: Frames = {
  now: () => performance.now(),
  request: (cb) => requestAnimationFrame(cb),
};

interface Wait {
  readonly done: () => boolean;
  readonly end: number;
  readonly resolve: () => void;
}

export interface LiveOptions {
  readonly pace?: number;
  readonly frames?: Frames;

  readonly still?: () => boolean;

  readonly cut?: (place: () => void) => Promise<void>;
}

export class LivePitch implements WorldClock {
  readonly world: PitchWorld;
  readonly director: Director;
  readonly pace: number;

  rate = 1;
  private readonly frames: Frames;
  private readonly still: () => boolean;
  private readonly cutAway: ((place: () => void) => Promise<void>) | null;
  private wait: Wait | null = null;
  private frame = false;
  private last = Number.NEGATIVE_INFINITY;
  private gain = CREEP;
  private bank = 0;

  private rest = -1;

  constructor(
    men: readonly WorldMan[],
    private readonly paint: (between: number) => void,
    options: LiveOptions = {},
  ) {
    this.world = new PitchWorld(men);
    this.pace = options.pace ?? PACE;
    this.frames = options.frames ?? screenFrames;
    this.still = options.still ?? (() => false);
    this.cutAway = options.cut ?? null;
    this.director = new Director(this.world, this, this.pace);
  }

  begin(
    plan: Pick<ScenePlan, "beats" | "seams">,
    atk: boolean,
    flourish?: Flourish,
    orders?: Orders,
  ): void {
    this.rate = 1;
    this.director.begin(plan, atk, flourish, orders);
  }

  play(i: number, cue?: Cue): Promise<void> {
    return this.director.play(i, cue);
  }

  until(done: () => boolean, cap: number): Promise<void> {
    this.release();
    if (cap <= 0 || done()) return Promise.resolve();
    return new Promise((resolve) => {
      this.rest = -1;
      this.wait = { done, end: this.world.t + cap, resolve };
      this.wake();
    });
  }

  run(ms: number): Promise<void> {
    return this.until(() => false, ((ms / 1000) * this.pace) / this.rate);
  }

  release(): void {
    const w = this.wait;
    this.wait = null;
    w?.resolve();
  }

  since(worldTime: number): number {
    return ((this.world.t - worldTime) * 1000 * this.rate) / this.pace;
  }

  async halt(): Promise<void> {
    this.release();
    this.rate = 1;
    this.world.apart = true;
    const wait = this.until(() => false, BRAKE_S);
    this.rest = this.world.t + BRAKE_S;
    await wait;
    this.world.apart = false;
    this.stop();
  }

  async hold(): Promise<void> {
    this.world.apart = true;
    await this.director.settle();
    await this.halt();
  }

  async cut(place: () => void): Promise<void> {
    if (!this.cutAway || this.still()) place();
    else await this.cutAway(place);
    this.paint(1);
  }

  send(id: ManId, x: number, y: number, ms: number): void {
    this.world.order(
      id,
      x * M_PER_X_UNIT,
      y * M_PER_Y_UNIT,
      ((ms / 1000) * this.pace) / this.rate,
      "walk",
      { hold: 9 },
    );
  }

  private stop(): void {
    this.rest = -1;
    this.gain = CREEP;
    this.bank = 0;
    this.last = Number.NEGATIVE_INFINITY;
    this.paint(1);
  }

  private wake(): void {
    if (this.frame) return;
    this.frame = true;
    const now = this.frames.now();
    if (now - this.last > 3 * FRAME_MAX_MS) {
      this.last = now;
      this.gain = CREEP;
      this.bank = 0;
    }
    this.frames.request(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frame = false;
    const moving = this.wait !== null || this.gain > CREEP;
    if (!moving) return;

    if (!this.wait && this.rest < 0) this.rest = this.world.t + BRAKE_S;

    const gone = Number.isFinite(this.last) ? now - this.last : 0;
    const dt = Math.min(FRAME_MAX_MS, Math.max(0, gone)) / 1000;
    this.last = now;
    if (this.rest >= 0) {
      const left = Math.max(0, this.rest - this.world.t) / BRAKE_S;
      this.gain = Math.min(this.gain, Math.max(CREEP * 0.8, Math.sqrt(left)));
    } else this.gain = Math.min(1, this.gain + dt / START_S);
    this.bank += (dt * this.pace * this.world.tempo * this.gain) / this.rate;
    let over: Wait | null = null;
    let stopped = false;

    while (this.bank >= STEP_S && !stopped) {
      this.bank -= STEP_S;
      this.world.step(STEP_S);
      if (this.wait && (this.wait.done() || this.world.t >= this.wait.end - 1e-9)) {
        over = this.wait;
        this.wait = null;
      } else if (!this.wait && !over && this.world.t >= this.rest) stopped = true;
    }
    if (stopped) {
      this.stop();
      return;
    }
    if (!this.still()) this.paint(Math.min(1, this.bank / STEP_S));
    else if (over) this.paint(1);
    over?.resolve();
    this.frame = true;
    this.frames.request(this.tick);
  };
}
