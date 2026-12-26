import { el } from "../shell/dom";
import type { Lattice, ManId, Spot } from "@flowfootball/broadcast";
import { BoardLayer, type ManView, noMotion } from "./board";
import { CoverWedge } from "./cover";
import { type PitchFrame, applyFrame, fitPitch } from "./frame";
import { Hud, type HudNames } from "./hud";
import { coloursOf } from "./kit";
import { isOff, ledgers } from "./ledgers";
import { MotionRegistry } from "./motion";
import { PitchSurface, type Venue } from "./pitch";
import { Theatre } from "./theatre";

export const BREATHER_MS = 1400;
export const BREATHER_GOAL_MS = 950;

const TRAVEL_MS = 320;

export function travelMs(from: number, to: number, still: boolean): number {
  return still || from <= 0 || to <= 0 || from === to ? 0 : TRAVEL_MS;
}

const HELD = ".bchip, .bball, .bbadge, .bscore, .bplate, .blive, .bstrike";
const TRAVEL_STEPS = 16;

export function travelSteps(from: number, to: number): number[] {
  return Array.from({ length: TRAVEL_STEPS + 1 }, (_, i) =>
    i === TRAVEL_STEPS ? 1 : 1 + (from / to - 1) * (1 - i / TRAVEL_STEPS) ** 4,
  );
}

export interface StageOptions {
  readonly names: HudNames;
  readonly cast: readonly ManView[];

  readonly lattice: Lattice;
  readonly sleep?: (ms: number) => Promise<void>;

  readonly venue?: Venue;
}

const realSleep = (ms: number): Promise<void> =>
  ms <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));

export class Stage {
  readonly el: HTMLElement;
  readonly box: HTMLElement;
  readonly motion: MotionRegistry;
  readonly pitch: PitchSurface;
  readonly board: BoardLayer;
  readonly hud: Hud;

  readonly theatre: Theatre;

  readonly cover: CoverWedge;

  private readonly breatherEl: HTMLElement;
  private readonly breatherLine: HTMLElement;
  private readonly breatherNote: HTMLElement;
  private readonly sleep: (ms: number) => Promise<void>;
  private observer: ResizeObserver | null = null;
  private frame: PitchFrame = fitPitch(0, 0);

  private glass = "";
  private skip: (() => void) | null = null;

  constructor(options: StageOptions) {
    this.sleep = options.sleep ?? realSleep;
    this.motion = new MotionRegistry({ sleep: this.sleep });
    this.pitch = new PitchSurface(options.venue);
    this.board = new BoardLayer(options.lattice, options.cast, this.motion);
    this.hud = new Hud(options.names, this.sleep);

    this.board.guard(this.hud);
    this.theatre = new Theatre();
    this.cover = new CoverWedge();

    this.breatherLine = el("p", { class: "bbreather__line t-chrome", text: "" });
    this.breatherNote = el("p", { class: "bbreather__note t-caption", text: "" });
    this.breatherEl = el("div", {
      class: "bbreather",
      attrs: { "data-on": "false", role: "status", "aria-live": "polite" },
      children: [this.breatherLine, this.breatherNote],
    });

    this.box = el("div", {
      class: "bbox",
      children: [
        this.pitch.el,
        this.cover.el,
        this.theatre.el,
        this.board.el,
        this.hud.overlay,
        this.theatre.plateEl,
        this.breatherEl,
      ],
    });
    this.theatre.bindFrame(this.box);
    this.el = el("div", {
      class: "bstage",
      attrs: { "data-phase": "still" },
      children: [this.box, this.hud.bar],
    });
    const theirs = coloursOf(options.names.them);
    if (theirs) {
      this.el.style.setProperty("--club-band", theirs.band);
      this.el.style.setProperty("--club-first", theirs.first);
      this.el.style.setProperty("--club-second", theirs.second);
    }
  }

  async mount(): Promise<void> {
    this.observe();

    await Promise.all([this.pitch.ready(), this.theatre.ready()]);
    this.pitch.resize(this.frame.width, this.frame.height);

    this.el.setAttribute("data-grass", "laid");
  }

  unmount(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.releaseSkip();

    this.board.live.release();
    this.cover.retire();
    this.theatre.retire();
    this.pitch.slowmo(false);

    this.board.thaw();
  }

  setPhase(phase: "still" | "watch" | "seam" | "breather"): void {
    this.el.setAttribute("data-phase", phase);
  }

  get phase(): string {
    return this.el.getAttribute("data-phase") ?? "";
  }

  place(board: Record<ManId, Spot>, ball: Spot, owner: ManId | null): void {
    this.board.place(board, ball, owner);
  }

  private travel(from: number, to: number): number {
    const ms = typeof this.box.animate === "function" ? travelMs(from, to, noMotion()) : 0;
    if (ms === 0) return 0;
    const steps = travelSteps(from, to);
    this.box.animate(
      steps.map((s) => ({ transform: `scale(${s})` })),
      { duration: ms },
    );

    if (from > to && "composite" in KeyframeEffect.prototype)
      for (const held of this.box.querySelectorAll(HELD))
        held.animate(
          steps.map((s) => ({ transform: `scale(${1 / s})` })),
          { duration: ms, composite: "add" },
        );
    return ms;
  }

  private observe(): void {
    const measure = () => {
      const rect = this.el.getBoundingClientRect();

      const barH = this.hud.bar.getBoundingClientRect().height;
      const gap = Number.parseFloat(getComputedStyle(this.el).rowGap) || 0;
      const next = fitPitch(rect.width, Math.max(0, rect.height - barH - gap));
      const glass = `${window.innerWidth}x${window.innerHeight}`;
      const turned = glass !== this.glass;
      this.glass = glass;
      if (next.width === this.frame.width && next.height === this.frame.height) return;
      const from = this.frame.width;
      this.frame = next;
      applyFrame(this.el, next);
      this.pitch.resize(next.width, next.height);

      if (next.width > 0) {
        this.el.setAttribute("data-ready", "true");
        this.board.relayout();
      }

      this.motion.register("resize", turned ? 0 : this.travel(from, next.width));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    this.observer = new ResizeObserver(measure);
    this.observer.observe(this.el);
  }

  get pitchFrame(): PitchFrame {
    return this.frame;
  }

  async breather(opts: {
    readonly line: string;
    readonly note: string;
    readonly goal: boolean;
    readonly poss: number;
  }): Promise<void> {
    if (isOff("breather")) return;
    const budget = opts.goal ? BREATHER_GOAL_MS : BREATHER_MS;
    this.setPhase("breather");

    this.breatherEl.setAttribute("data-park", this.board.ballSpot.y < 50 ? "low" : "high");
    this.breatherLine.textContent = opts.line;
    this.breatherNote.textContent = opts.note;
    this.breatherEl.setAttribute("data-on", "true");

    void this.board.live.run(budget);

    const started = this.motion.now();
    let skipped = false;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = (bySkip: boolean) => {
        if (done) return;
        done = true;
        skipped = bySkip;
        this.releaseSkip();
        window.clearTimeout(timer);
        resolve();
      };
      const onClick = () => finish(true);
      document.addEventListener("pointerdown", onClick, { capture: true, once: true });
      this.skip = () => document.removeEventListener("pointerdown", onClick, { capture: true });
      const timer = window.setTimeout(() => finish(false), budget);
    });

    this.breatherEl.setAttribute("data-on", "false");
    ledgers().breather.push({
      poss: opts.poss,
      at: started,
      budget,
      actual: Math.round(this.motion.now() - started),
      skipped,
      goal: opts.goal,
    });
    this.setPhase("still");
  }

  private releaseSkip(): void {
    this.skip?.();
    this.skip = null;
  }
}
