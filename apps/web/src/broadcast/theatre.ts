import { GOAL, MOB_SIZE } from "@flowfootball/broadcast";
import { NET_DEPTH_U, netRestY } from "./frame";
import { el } from "../shell/dom";
import { showCutOut } from "../ui/portrait";

export { NET_DEPTH_U, netRestY };

export function netEntry(gx: number): number {
  return Math.max(0, Math.min(100, ((gx - GOAL.POST_L) / GOAL.W) * 100));
}

export const FLIP_AT = 1 / 3;
export const PLATE_AT = 1 / 2;

export const MIN_SCORE_MS = 380;
export const MIN_PLATE_MS = 1200;

export interface CrescendoStages {
  readonly flip: number;

  readonly plate: number;

  readonly end: number;
}

export function crescendoStages(holdMs: number): CrescendoStages {
  const hold = Math.max(0, holdMs);
  return { flip: hold * FLIP_AT, plate: hold * PLATE_AT, end: hold };
}

export { MOB_SIZE };

export const SLUMP_BACK = 0.35;

export function slumpSpot(lineY: number, setY: number): { x: number; y: number } {
  return { x: 50, y: lineY + (setY - lineY) * SLUMP_BACK };
}

export function plateLine(opts: {
  readonly name: string;
  readonly minute: number;
  readonly big: boolean;
  readonly clutch: boolean;
}): string {
  const lead = opts.clutch ? "AGAINST THE ODDS · " : opts.big ? "THE BIG ONE · " : "";
  return `${lead}${opts.name} ${opts.minute}'`;
}

export const plateWord = (you: boolean): string => (you ? "Goal" : "They score");

const NOISES: Readonly<Record<string, string>> = {
  save: "Smack!",
  claim: "Smack!",
  punch: "Biff!",
  block: "Thud!",
  "great-block": "Thud!",
  cleared: "Bonk!",
  tackled: "Crunch!",
  "press-strip": "Crunch!",
  intercepted: "Snap!",
  "tip-wide": "Whoosh!",
  "off-target": "Whoosh!",
  miss: "Whoosh!",
};

const SET_PIECE_NOISES: Readonly<Record<string, string>> = {
  held: "Smack!",
  saved: "Smack!",
  offtarget: "Whoosh!",
  theirmiss: "Whoosh!",
};
export const WOOD_NOISE = "Clang!";
export const NOISE_MS = 900;

export function noiseOf(outcome: string, mech: string): string | null {
  if (mech === "penalty" || mech === "freekick") return SET_PIECE_NOISES[outcome] ?? null;
  return NOISES[mech] ?? null;
}

interface At {
  readonly x: number;
  readonly y: number;
}

export function noiseSpot(ball: At, men: readonly At[] = []): At {
  const outfield = ball.y < 50 ? 1 : -1;
  const inward = ball.x < 50 ? 1 : -1;
  let best: At = { x: 50, y: 50 };
  let least = Number.POSITIVE_INFINITY;
  for (const side of [inward, -inward]) {
    for (const across of [25, 21, 30, 36]) {
      for (const out of [9, 4, 14, 19, 26]) {
        const x = Math.min(82, Math.max(18, ball.x + side * across));
        const y = Math.min(80, Math.max(20, ball.y + outfield * out));

        if (Math.abs(x - ball.x) < 17 && Math.abs(y - ball.y) < 6) continue;

        const faces = men.filter((m) => Math.abs(m.x - x) < 17 && Math.abs(m.y - 3 - y) < 7).length;
        const cost = faces * 12 + Math.hypot(x - ball.x, y - ball.y) * 0.5;
        if (cost >= least) continue;
        least = cost;
        best = { x, y };
      }
    }
  }
  return best;
}

export interface CatchSpec {
  readonly you: boolean;
  readonly big: boolean;

  readonly gx: number;

  readonly atk: boolean;

  readonly post: boolean;
}

export const NETPOP_MS = 550;
export const NETPOP_BIG_MS = 750;
export const SHAKE_MS = 380;

export const CLUTCH_MS = 1050;

export const SLUMP_MS = 800;

export const WAVE_AT = 1000;
export const WAVE_MS = 800;

export class Theatre {
  readonly el: HTMLElement;
  readonly plateEl: HTMLElement;
  private shouts = { you: "", them: "" };
  private readonly nets: Record<"top" | "bottom", HTMLElement>;
  private readonly posts: Record<"top" | "bottom", HTMLElement>;
  private readonly bands: Record<"top" | "bottom", HTMLElement>;
  private readonly clutchEl: HTMLElement;
  private readonly noiseEl: HTMLElement;
  private readonly timers = new Set<number>();

  private frame: HTMLElement | null = null;

  constructor() {
    this.nets = { top: net("top"), bottom: net("bottom") };
    this.posts = { top: postFlash("top"), bottom: postFlash("bottom") };
    this.bands = { top: band("top"), bottom: band("bottom") };
    this.clutchEl = el("div", {
      class: "bclutch",
      attrs: { "aria-hidden": "true", "data-on": "false" },
    });
    this.noiseEl = el("span", { class: "bnoise", attrs: { "data-on": "false" } });
    this.plateEl = el("p", {
      class: "bplate t-chrome",
      attrs: { "data-on": "false", "data-park": "high", role: "status", "aria-live": "polite" },
      text: "",
    });
    this.el = el("div", {
      class: "btheatre",
      attrs: { "aria-hidden": "true" },
      children: [
        this.nets.top,
        this.nets.bottom,
        this.posts.top,
        this.posts.bottom,
        this.bands.top,
        this.bands.bottom,
        this.clutchEl,
        this.noiseEl,
      ],
    });
  }

  bindFrame(frame: HTMLElement): void {
    this.frame = frame;
  }

  stage(name: "catch" | "knot" | "score" | "plate" | null): void {
    if (name) this.el.setAttribute("data-stage", name);
    else this.el.removeAttribute("data-stage");
  }

  get shownStage(): string | null {
    return this.el.getAttribute("data-stage");
  }

  async ready(): Promise<void> {
    const { assetUrl } = await import("../assets");
    this.shouts = {
      you: `url("${assetUrl("shout.goal")}")`,
      them: `url("${assetUrl("shout.theirs")}")`,
    };
    this.noiseEl.style.backgroundImage = `url("${assetUrl("shout.noise")}")`;

    for (const id of ["shout.goal", "shout.theirs"]) new Image().src = assetUrl(id);
    for (const end of ["top", "bottom"] as const) {
      this.nets[end].style.backgroundImage = `url("${assetUrl("pitch.goal-net")}")`;
    }
  }

  catch(spec: CatchSpec): void {
    const end = spec.atk ? "top" : "bottom";
    const netEl = this.nets[end];
    netEl.style.setProperty("--nx", `${netEntry(spec.gx).toFixed(1)}%`);
    retrigger(
      netEl,
      "data-pop",
      spec.big ? "big" : "on",
      spec.big ? NETPOP_BIG_MS : NETPOP_MS,
      this,
    );
    if (spec.post) {
      const p = this.posts[end];
      p.style.setProperty("--px", `${spec.gx < 50 ? GOAL.POST_L : GOAL.POST_R}%`);
      retrigger(p, "data-on", "true", NETPOP_MS, this);
    }
    this.flare(spec.you, spec.big);
    this.shake();
  }

  flare(you: boolean, big: boolean, tone: "good" | "sting" = you ? "good" : "sting"): void {
    const b = this.bands[you ? "top" : "bottom"];
    b.setAttribute("data-tone", tone);
    b.setAttribute("data-size", big ? "big" : "normal");
    retrigger(b, "data-on", "true", 750, this);
  }

  noise(word: string, ball: At, men: readonly At[] = []): void {
    const at = noiseSpot(ball, men);
    this.noiseEl.textContent = word;
    this.noiseEl.style.left = `${at.x.toFixed(1)}%`;
    this.noiseEl.style.top = `${at.y.toFixed(1)}%`;
    retrigger(this.noiseEl, "data-on", "true", NOISE_MS, this);
  }

  shake(): void {
    if (!this.frame) return;
    retrigger(this.frame, "data-shake", "true", SHAKE_MS, this);
  }

  clutch(side: "you" | "them"): void {
    this.clutchEl.setAttribute("data-side", side);
    retrigger(this.clutchEl, "data-on", "true", CLUTCH_MS, this);
  }

  plate(
    line: string,
    you: boolean,
    man?: { readonly faceId: string; readonly wears: string },
  ): void {
    const him = el("span", { class: "bplate__man", attrs: { "aria-hidden": "true" } });
    if (man) {
      const cut = document.createElement("img");
      cut.alt = "";
      showCutOut(cut, man.faceId, man.wears, you ? "cheer" : "stand");
      him.append(cut);
    }
    this.plateEl.replaceChildren(
      him,
      el("strong", { class: "bplate__word", text: plateWord(you) }),

      ...line.split(" · ").map((part) => el("span", { class: "bplate__who", text: part })),
    );
    this.plateEl.setAttribute("data-side", you ? "you" : "them");
    this.plateEl.style.backgroundImage = this.shouts[you ? "you" : "them"];

    this.plateEl.setAttribute("data-park", you ? "low" : "high");
    this.plateEl.setAttribute("data-on", "true");
  }

  plateOff(): void {
    this.plateEl.setAttribute("data-on", "false");
  }

  get plateShown(): boolean {
    return this.plateEl.getAttribute("data-on") === "true";
  }

  retire(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear();
    for (const end of ["top", "bottom"] as const) {
      this.nets[end].setAttribute("data-pop", "off");
      this.posts[end].setAttribute("data-on", "false");
      this.bands[end].setAttribute("data-on", "false");
    }
    this.clutchEl.setAttribute("data-on", "false");
    this.noiseEl.setAttribute("data-on", "false");
    this.plateOff();
    this.stage(null);
    this.frame?.setAttribute("data-shake", "false");
  }

  track(id: number): void {
    this.timers.add(id);
  }

  untrack(id: number): void {
    this.timers.delete(id);
  }
}

function retrigger(
  node: HTMLElement,
  attr: string,
  value: string,
  ms: number,
  theatre: Theatre,
): void {
  node.setAttribute(attr, attr === "data-pop" ? "off" : "false");
  void node.offsetWidth;
  node.setAttribute(attr, value);
  const id = window.setTimeout(() => {
    node.setAttribute(attr, attr === "data-pop" ? "off" : "false");
    theatre.untrack(id);
  }, ms);
  theatre.track(id);
}

function net(end: "top" | "bottom"): HTMLElement {
  const node = el("div", { class: "bnet", attrs: { "data-end": end, "data-pop": "off" } });
  node.style.setProperty("--goal-x", `${GOAL.POST_L}%`);
  node.style.setProperty("--goal-w", `${GOAL.W}%`);
  return node;
}

function postFlash(end: "top" | "bottom"): HTMLElement {
  return el("div", { class: "bpost", attrs: { "data-end": end, "data-on": "false" } });
}

function band(end: "top" | "bottom"): HTMLElement {
  return el("div", {
    class: "bflash",
    attrs: { "data-end": end, "data-on": "false", "data-tone": end === "top" ? "good" : "sting" },
  });
}
