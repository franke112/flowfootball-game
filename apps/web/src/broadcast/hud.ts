import { asPrinted } from "@flowfootball/broadcast";
import { PIP_NEUTRAL, PIPS, pipState } from "../ui/pips";
import { el } from "../shell/dom";
import type { ClockEntry } from "./ledgers";
import { ledgers } from "./ledgers";
import type { GaugeSpec, ReelHud } from "./reel";

export interface HudNames {
  readonly you: string;
  readonly them: string;
}

export interface HudBadge {
  readonly text: string;
  readonly side: "you" | "them";
  readonly isBreak: boolean;
}

const VERDICT_MS = 620;

const DUEL_MS = 900;

const CALL_MS = 1500;

const CLOCK_STEP_MS = 40;

export function gaugeWord(
  spec: Pick<GaugeSpec, "stage" | "filled" | "drawn" | "clutch" | "foul">,
): { readonly word: string; readonly on: boolean } {
  const duel = spec.stage === "duel";
  if (spec.drawn < spec.filled) {
    if (spec.clutch)
      return { word: duel ? "DUEL WON — AGAINST THE ODDS" : "AGAINST THE ODDS", on: true };
    return { word: duel ? "DUEL WON" : "MADE IT", on: true };
  }

  if (spec.foul) return { word: "HE IS CAUGHT", on: false };
  return { word: duel ? "DUEL LOST" : "NOT THIS TIME", on: false };
}

export class Hud implements ReelHud {
  readonly overlay: HTMLElement;

  readonly bar: HTMLElement;

  private readonly badgeEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly scorePlate: HTMLElement;
  private readonly clockEl: HTMLElement;
  private readonly lineEl: HTMLElement;
  private readonly strikeEl: HTMLElement;
  private readonly gaugeEl: HTMLElement;
  private readonly pips: HTMLElement[] = [];
  private readonly gaugeLabel: HTMLElement;
  private readonly gaugeVerdict: HTMLElement;

  private readonly names: HudNames;
  private readonly sleep: (ms: number) => Promise<void>;

  private spins = 0;
  private shownYou = 0;
  private shownThem = 0;
  private minute = 0;
  private clockWord = "";
  private clockTimer: ReturnType<typeof setTimeout> | undefined;
  private clockFrame = 0;

  private clockTo: number | null = null;
  private lastLine = "";
  private outcomeWord: string | null = null;
  private outcomeMech: string | null = null;

  private strikeSlots: readonly string[] = ["low", "high"];

  private gaugeSlots: readonly string[] = ["bottom", "top"];

  private badgeSlots: readonly string[] = ["high", "low", "foot"];

  constructor(names: HudNames, sleep: (ms: number) => Promise<void>) {
    this.names = names;
    this.sleep = sleep;

    this.badgeEl = el("p", { class: "bbadge t-chrome-sm", text: "" });
    this.scoreEl = el("p", { class: "bscore__line t-display-2 t-num", text: "" });
    this.clockEl = el("p", { class: "bscore__clock t-chrome-sm t-num", text: "" });
    this.scorePlate = el("div", { class: "bscore", children: [this.scoreEl, this.clockEl] });
    this.strikeEl = el("p", { class: "bstrike t-chrome", text: "" });
    this.gaugeLabel = el("p", { class: "bgauge__label t-chrome-sm", text: "" });
    this.gaugeVerdict = el("p", { class: "bgauge__verdict t-chrome", text: "" });

    const strip = el("div", { class: "bgauge__pips" });
    for (let i = 0; i < PIPS; i++) {
      const pip = el("span", { class: "bpip", attrs: { "data-pip": PIP_NEUTRAL } });
      this.pips.push(pip);
      strip.appendChild(pip);
    }
    this.gaugeEl = el("div", {
      class: "bgauge",
      attrs: { "data-on": "false", "data-park": "bottom", "aria-hidden": "true" },
      children: [this.gaugeLabel, strip, this.gaugeVerdict],
    });

    this.liveEl = el("p", { class: "blive t-chrome-sm", text: "LIVE" });
    this.overlay = el("div", {
      class: "bhud",
      attrs: { "aria-hidden": "true" },
      children: [this.badgeEl, this.scorePlate, this.liveEl, this.strikeEl, this.gaugeEl],
    });

    this.lineEl = el("p", { class: "bcomm__line t-caption", text: "" });
    this.bar = el("div", {
      class: "bcomm",
      attrs: { role: "status", "aria-live": "polite" },
      children: [this.lineEl],
    });

    this.paintScore();
  }

  badge(b: HudBadge): void {
    this.badgeEl.textContent = b.text;
    this.badgeEl.setAttribute("data-side", b.side);
    this.badgeEl.setAttribute("data-break", b.isBreak ? "true" : "false");
    this.overlay.setAttribute("data-possession", b.side);
    this.overlay.removeAttribute("data-whistle");
    this.gaugeSlots = b.side === "you" ? ["bottom", "top"] : ["top", "bottom"];
    this.badgeSlots = b.side === "you" ? ["low", "foot", "high"] : ["high", "low", "foot"];
    this.overlay.setAttribute("data-badge", this.badgeSlots[0] as string);
  }

  whistle(): void {
    this.overlay.setAttribute("data-whistle", "true");
  }

  setMinute(minute: number, label: string): number {
    const to = Math.max(this.minute, Math.max(0, Math.round(minute)));

    const runs =
      (label === this.clockWord || this.clockWord === "half time") && to > this.minute + 1;

    if (this.clockTo !== null && label === this.clockWord) {
      this.clockTo = Math.max(this.clockTo, to);
      return this.clockTo;
    }
    clearTimeout(this.clockTimer);
    cancelAnimationFrame(this.clockFrame);
    this.clockTo = runs ? to : null;
    this.printMinute(runs ? this.minute + 1 : to, label);
    if (runs) this.runClock();
    return to;
  }

  private runClock(): void {
    this.clockTimer = setTimeout(() => {
      this.clockFrame = requestAnimationFrame(() => {
        this.printMinute(this.minute + 1, this.clockWord);
        if (this.clockTo !== null && this.minute < this.clockTo) this.runClock();
        else this.clockTo = null;
      });
    }, CLOCK_STEP_MS);
  }

  private printMinute(minute: number, label: string): void {
    this.minute = minute;
    this.clockWord = label;
    this.clockEl.textContent = `${minute}' · ${label}`;
    const entry: ClockEntry = { minute, label };
    ledgers().clock.push(entry);
  }

  get shownMinute(): number {
    return this.minute;
  }

  setScore(you: number, them: number): void {
    this.shownYou = you;
    this.shownThem = them;
    this.paintScore();
  }

  goal(ours: boolean): { you: number; them: number } {
    if (ours) this.shownYou += 1;
    else this.shownThem += 1;
    this.paintScore();
    this.pulse();
    return { you: this.shownYou, them: this.shownThem };
  }

  pulse(): void {
    this.scoreEl.setAttribute("data-pulse", "true");
    window.setTimeout(() => this.scoreEl.removeAttribute("data-pulse"), 400);
  }

  get score(): { you: number; them: number } {
    return { you: this.shownYou, them: this.shownThem };
  }

  private paintScore(): void {
    this.scoreEl.textContent = `${this.names.you} ${this.shownYou} – ${this.shownThem} ${this.names.them}`;
  }

  say(line: string): void {
    if (!line || line === this.lastLine) return;
    this.lastLine = line;
    this.lineEl.textContent = asPrinted(line);
  }

  hush(): void {
    this.lastLine = "";
    this.lineEl.textContent = "";
  }

  panelStrike(of10: number, blend: number, ours: boolean): void {
    const who = ours ? "You score" : "They score";

    this.strikeSlots = ours ? ["low", "high"] : ["high", "low"];
    this.overlay.setAttribute("data-strike", this.strikeSlots[0] as string);
    this.strikeEl.textContent = `${who} in about ${of10} of 10`;
    this.strikeEl.setAttribute("data-on", "true");
    this.strikeEl.setAttribute("data-blend", blend.toFixed(3));
  }

  outcome(word: string, mech: string): void {
    this.strikeEl.setAttribute("data-on", "false");
    this.overlay.setAttribute("data-outcome", `${word}:${mech}`);

    this.outcomeWord = word;
    this.outcomeMech = mech;
  }

  get lastOutcome(): string | null {
    return this.outcomeWord;
  }

  get lastMech(): string | null {
    return this.outcomeMech;
  }

  async gauge(spec: GaugeSpec): Promise<void> {
    this.spins += 1;
    this.gaugeEl.setAttribute("data-on", "true");
    this.gaugeEl.setAttribute("data-stage", spec.stage);
    this.gaugeEl.setAttribute("data-hope", spec.hope ? "true" : "false");
    this.gaugeLabel.textContent = spec.label;
    this.gaugeVerdict.textContent = "";
    this.gaugeEl.removeAttribute("data-hit");
    for (let i = 0; i < PIPS; i++) {
      this.pips[i].setAttribute("data-pip", pipState(i, spec.filled, spec.drawn, false));
      this.pips[i].removeAttribute("data-comet");
      this.pips[i].removeAttribute("data-drawn");
    }

    const steps = 2 * PIPS + spec.drawn + 1;
    const per = Math.max(8, spec.ms / steps);
    for (let s = 0; s < steps; s++) {
      const at = s % PIPS;
      if (s > 0) this.pips[(at + 9) % 10].removeAttribute("data-comet");
      this.pips[at].setAttribute("data-comet", "true");
      await this.sleep(per);
    }
    this.pips[spec.drawn].setAttribute("data-drawn", "true");
    const duel = spec.stage === "duel";
    const { word, on } = gaugeWord(spec);
    this.gaugeVerdict.textContent = word;
    this.gaugeEl.setAttribute("data-hit", on ? "true" : "false");

    const spin = ++this.spins;
    if (duel) await this.sleep(DUEL_MS);
    void this.sleep(VERDICT_MS).then(() => {
      if (spin === this.spins) this.gaugeEl.setAttribute("data-on", "false");
    });
  }

  call(word: string, yours: boolean): void {
    const spin = ++this.spins;
    this.gaugeEl.setAttribute("data-on", "true");
    this.gaugeEl.setAttribute("data-stage", "call");
    this.gaugeEl.setAttribute("data-hit", yours ? "true" : "false");
    this.gaugeLabel.textContent = "";
    this.gaugeVerdict.textContent = word;
    void this.sleep(CALL_MS).then(() => {
      if (spin === this.spins) this.gaugeEl.setAttribute("data-on", "false");
    });
  }

  avoid(guarded: readonly DOMRect[]): void {
    const pair = [this.badgeEl, this.liveEl];
    this.liveEl.removeAttribute("data-off");
    this.yieldPill(this.overlay, "data-badge", pair, this.badgeSlots, guarded);
    const live = this.liveEl.getBoundingClientRect();
    this.liveEl.toggleAttribute(
      "data-off",
      guarded.some((g) => shared(live, g) > 0),
    );
    this.yieldPill(this.overlay, "data-strike", [this.strikeEl], this.strikeSlots, guarded);
    this.yieldPill(this.gaugeEl, "data-park", [this.gaugeEl], this.gaugeSlots, guarded);
  }

  plate(): DOMRect {
    return this.scorePlate.getBoundingClientRect();
  }

  private yieldPill(
    host: HTMLElement,
    attr: string,
    pills: readonly HTMLElement[],
    slots: readonly string[],
    guarded: readonly DOMRect[],
  ): void {
    let least = Number.POSITIVE_INFINITY;
    let best = slots[0];
    for (const slot of slots) {
      host.setAttribute(attr, slot);
      const drawn = pills.map((p) => p.getBoundingClientRect());
      const first = drawn[0];
      if (!first || first.width <= 0 || first.height <= 0) return;
      const over = guarded.reduce((sum, g) => sum + drawn.reduce((t, r) => t + shared(r, g), 0), 0);
      if (over === 0) return;
      if (over < least) {
        least = over;
        best = slot;
      }
    }
    if (best) host.setAttribute(attr, best);
  }
}

const shared = (a: DOMRect, b: DOMRect): number =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
