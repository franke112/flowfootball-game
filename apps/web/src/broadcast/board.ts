import { Figure } from "./figure";
import type { Lattice, ManId, PairAllowed, Spot } from "@flowfootball/broadcast";
import { GOAL, KICKOFF_TAKER, M_PER_X_UNIT, M_PER_Y_UNIT } from "@flowfootball/broadcast";
import { el } from "../shell/dom";
import { type Third, thirdOf } from "./frame";
import { LivePitch } from "./live";
import type { MotionRegistry } from "./motion";
import { RunLines } from "./runs";

export type Tier = 1 | 2 | 3;

export const CAST_MAX = 9;

const FRAME_MS = 17;

const CUT_OUT_MS = 170;
const CUT_IN_MS = 230;

export const CLUSTER_MAX = 3;

export const PROMOTE_MS = 300;

export const EDGE_X = 22;

const EDGE_INSET_PX = 1;

const PLAY_INSET_PX = 4;

const EDGE_SLACK_PX = 0.25;

export const ROW_STEP_PX = 30;

const CHIP_SLACK_PX = 0;

const OWN_MARGIN_PX = 10;

const AWAY_PX = 24;

const UNNAMED_COST = 900;

const THEIRS_UNNAMED = 210;
const KEEPER_UNNAMED = 120;
const PICTURES_KEPT = 48;

const OVER_MAN = 30;
const OVER_BALL = 300;

const OVER_FACE = 380;
const OVER_SHIRT = 60;
const OVER_PX = 4;

const OVER_RUN = 140;
const GRAZE_PX = 2;

const PART_ROWS = [0.35, 0.7];

const LEANS = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1];

const STRAY_PX = 30;

export const SQUASH_MS = 260;

export interface ManView {
  readonly id: ManId;
  readonly ours: boolean;
  readonly keeper: boolean;

  readonly name: string;

  readonly role: string;

  readonly faceId: string;
  readonly wears: string;
}

export function bandLetter(role: string): string {
  const r = role.toLowerCase();
  if (r.includes("keeper")) return "G";
  if (r.includes("back")) return "D";
  if (r.includes("striker") || r.includes("winger")) return "A";
  return "M";
}

const shareOf = (a: DOMRect, b: DOMRect): number =>
  (Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))) /
  Math.max(1, a.width * a.height);

export interface CoexReceipt {
  readonly contactsOpened: number;
}

interface Chip {
  view: ManView;
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly shadow: HTMLElement;

  readonly figure: Figure;
  depth: number;

  high: string;
  spot: Spot;
  tier: Tier;

  side: "down" | "up";
  turned: number;
  quiet: boolean;

  lean: number;
}

interface Edges {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}

interface Measures {
  readonly w: number;
  readonly h: number;
  readonly ball: number;

  readonly plate: Edges | null;
  readonly labels: ReadonlyMap<
    ManId,
    { readonly w: number; readonly h: number; readonly down: number; readonly up: number }
  >;
  readonly discs: ReadonlyMap<ManId, number>;

  readonly head: { readonly up: number; readonly r: number };
}

const HEAD_UP = 0.56;
const HEAD_R = 0.25;

const FACE = { from: 0.08, to: 0.54, wide: 0.4 };
const SHIRT = { from: 0.54, to: 0.9, wide: 0.28 };

const CROWN = 0.9;
const FEET = 0.22;

const STEER_MS = 90;
const SIDE_DWELL_MS = 900;

const LEAN = 0.34;
const LEAN_STEP = 3;

export interface ChromeGuard {
  avoid(guarded: readonly DOMRect[]): void;

  plate(): DOMRect;
}

export class BoardLayer {
  readonly el: HTMLElement;
  readonly ballEl: HTMLElement;
  private readonly shadowsEl: HTMLElement;

  readonly runs = new RunLines();
  private readonly menEl: HTMLElement;
  private readonly chips = new Map<ManId, Chip>();
  private readonly motion: MotionRegistry;

  readonly live: LivePitch;
  private chrome: ChromeGuard | null = null;

  private labelRects: readonly DOMRect[] = [];

  private close = false;
  private lead: ManId | null = null;
  private cast: readonly ManId[] = [];

  private carrier: ManId | null = null;
  private sizes: Measures | null = null;
  private steeredAt = Number.NEGATIVE_INFINITY;
  private coex: { -readonly [K in keyof CoexReceipt]: CoexReceipt[K] } = { contactsOpened: 0 };

  constructor(lattice: Lattice, cast: readonly ManView[], motion: MotionRegistry) {
    this.motion = motion;
    const ours = new Set(lattice.you);
    this.live = new LivePitch(
      cast.map((view) => {
        const [x, y] = lattice.anchors[view.id] ?? [50, 50];
        return { id: view.id, side: ours.has(view.id) ? "you" : "them", gk: view.keeper, x, y };
      }),
      (between) => this.paint(between),
      { still: noMotion, cut: (place) => this.cut(place) },
    );
    this.shadowsEl = el("div", { class: "bboard__shadows", attrs: { "aria-hidden": "true" } });
    this.menEl = el("div", { class: "bboard__men" });
    this.ballEl = el("div", { class: "bball", attrs: { "aria-hidden": "true" } });
    this.el = el("div", {
      class: "bboard",
      attrs: { role: "img", "aria-label": "The pitch, live" },
      children: [this.shadowsEl, this.runs.el, this.menEl, this.ballEl],
    });

    this.el.style.setProperty("--t-grow", `${PROMOTE_MS}ms`);

    for (const view of cast) {
      const label = el("span", {
        class: "bchip__label",
        children: [
          el("span", {
            class: "bchip__name",
            text: view.name,
          }),
          el("span", {
            class: "bchip__role",
            text: view.role,
          }),
        ],
      });
      const figure = new Figure(view.faceId, view.wears);
      const root = el("div", {
        class: "bchip",
        attrs: {
          "data-man": view.id,
          "data-team": view.ours ? "you" : "them",
          "data-tier": "2",
          ...(view.keeper ? { "data-gk": "true" } : {}),
        },
        children: [figure.el, label],
      });
      const shadow = el("div", { class: "bshadow", attrs: { "data-man": view.id } });
      this.shadowsEl.appendChild(shadow);
      this.menEl.appendChild(root);
      this.chips.set(view.id, {
        view,
        root,
        label,
        shadow,
        figure,
        depth: -1,
        high: "",
        spot: { x: 50, y: 50 },
        tier: 2,
        side: "down",
        turned: Number.NEGATIVE_INFINITY,
        quiet: false,
        lean: 0,
      });

      this.write(this.chips.get(view.id) as Chip, 0);
    }
    this.ballEl.style.transitionDuration = "0ms";
  }

  guard(chrome: ChromeGuard): void {
    this.chrome = chrome;
  }

  snapshot(): Record<ManId, Spot> {
    const out: Record<ManId, Spot> = {};
    for (const [id, chip] of this.chips) out[id] = { ...chip.spot };
    return out;
  }

  spotOf(id: ManId): Spot | null {
    const b = this.live.world.body(id);
    return b ? { x: b.x / M_PER_X_UNIT, y: b.y / M_PER_Y_UNIT } : null;
  }

  get ballSpot(): Spot {
    const { x, y } = this.live.world.look();
    return { x: clamp(x), y: clamp(y) };
  }

  get owner(): ManId | null {
    return this.live.world.owner;
  }

  place(board: Record<ManId, Spot>, ball: Spot, owner: ManId | null): void {
    for (const id of this.chips.keys()) {
      const spot = board[id];
      if (spot) this.live.world.put(id, spot.x, spot.y);
    }
    this.live.world.putBall(ball.x, ball.y, owner);
    this.paint(1);
  }

  private paint(between: number): void {
    const world = this.live.world;
    const now = performance.now();
    let moved = false;
    for (const b of world.bodies) {
      const chip = this.chips.get(b.id);
      if (!chip) continue;
      const x = clamp((b.ox + (b.x - b.ox) * between) / M_PER_X_UNIT);
      const y = clamp((b.oy + (b.y - b.oy) * between) / M_PER_Y_UNIT);
      chip.figure.dive(b.order?.kind === "dive" ? b.order.x - b.x : null);
      if (Math.abs(x - chip.spot.x) < 0.004 && Math.abs(y - chip.spot.y) < 0.004) {
        chip.figure.rest(now);
        continue;
      }
      moved = true;
      chip.figure.step(x - chip.spot.x, y - chip.spot.y, now);
      chip.spot = { x, y };
      const t = xform(chip.spot);
      chip.root.style.transform = t;
      chip.shadow.style.transform = t;

      const depth = Math.round(y);
      if (depth !== chip.depth) {
        chip.depth = depth;
        chip.root.style.setProperty("--depth", `${depth}`);
      }

      const high = y < 12 ? y.toFixed(1) : "";
      if (high !== chip.high) {
        chip.high = high;
        if (high) chip.root.style.setProperty("--high", high);
        else chip.root.style.removeProperty("--high");
      }
    }
    const ball = world.look(between);
    this.ballEl.style.transform = xform({ x: clamp(ball.x), y: clamp(ball.y) });
    this.ballEl.style.setProperty("--lift", ball.height.toFixed(2));
    this.ballEl.style.opacity = ball.alpha.toFixed(2);

    if (moved) this.motion.register("world", FRAME_MS);
    if (this.close && this.sizes && now - this.steeredAt >= STEER_MS) {
      this.steeredAt = now;
      this.steer(this.sizes, now);
    }
  }

  private steer(m: Measures, now: number): void {
    const taken: Edges[] = m.plate ? [m.plate] : [];
    const ball = this.live.world.look();
    const bx = (ball.x / 100) * m.w;
    const by = (ball.y / 100) * m.h;
    const named = [...this.chips.values()].filter((c) => c.tier === 1);
    named.sort((a, b) => this.cast.indexOf(a.view.id) - this.cast.indexOf(b.view.id));
    for (const chip of named) {
      const size = m.labels.get(chip.view.id);
      if (!size) continue;
      const cx = (chip.spot.x / 100) * m.w;
      const cy = (chip.spot.y / 100) * m.h;
      const free = cx - size.w / 2;
      const home = "down";
      const look = (side: "down" | "up", lean: number) => {
        const l = Math.min(Math.max(free + lean, PLAY_INSET_PX), m.w - PLAY_INSET_PX - size.w);
        const t = side === "down" ? cy + size.down : cy - size.up - size.h;
        const box = { l, t, r: l + size.w, b: t + size.h };
        let over = Math.max(0, reachInto(box, bx, by, m.ball)) * 4;
        for (const o of this.chips.values()) {
          if (o === chip) continue;
          const x = (o.spot.x / 100) * m.w;
          const y = (o.spot.y / 100) * m.h;
          over += Math.max(0, reachInto(box, x, y, m.discs.get(o.view.id) ?? 5));
          over += Math.max(0, reachInto(box, x, y - m.head.up, m.head.r)) * 2;
        }
        for (const k of taken)
          if (box.l < k.r && k.l < box.r && box.t < k.b && k.t < box.b) over += 40;
        if (box.t < 0 || box.b > m.h) over += 80;
        return { side, box, over };
      };

      const reach = size.w * LEAN;
      const leaning = (side: "down" | "up") => {
        let won = { lean: 0, cost: Number.POSITIVE_INFINITY };
        for (const lean of [0, -reach / 2, reach / 2, -reach, reach]) {
          const cost =
            look(side, lean).over + Math.abs(lean) * 0.04 + Math.abs(lean - chip.lean) * 0.05;
          if (cost < won.cost) won = { lean, cost };
        }
        return won.lean;
      };
      const drift = (to: number) =>
        chip.quiet ? to : chip.lean + Math.max(-LEAN_STEP, Math.min(LEAN_STEP, to - chip.lean));
      const other = chip.side === "down" ? "up" : "down";
      const near = drift(leaning(chip.side));
      const far = drift(leaning(other));
      const a = look(chip.side, near);
      const b = look(other, far);
      const settled = now - chip.turned > SIDE_DWELL_MS;
      const pull = b.side === home ? 1.5 : 7;
      const turn = b.over + pull < a.over && (settled || a.over >= 40);
      const best = turn ? b : a;
      const lead = chip.view.id === this.lead;
      const limit =
        (chip.quiet ? 1 : 5) * (lead || chip.root.hasAttribute("data-placed") ? 2.5 : 1);
      const quiet = best.over > limit;
      if (turn) {
        chip.side = b.side;
        chip.turned = now;
        chip.label.setAttribute("data-side", b.side);
      }
      if (quiet !== chip.quiet) {
        chip.quiet = quiet;
        chip.root.setAttribute("data-crowd", quiet ? "quiet" : "open");
      }
      chip.lean = turn ? far : near;
      chip.label.style.setProperty("--lbl-nudge", `${(best.box.l - free).toFixed(1)}px`);
      if (!quiet) taken.push(best.box);
    }
  }

  private async cut(place: () => void): Promise<void> {
    const fade = async (from: number, to: number, ms: number): Promise<void> => {
      this.el.style.opacity = to === 1 ? "" : String(to);
      this.motion.register("cut", ms);
      const run = this.el.animate([{ opacity: from }, { opacity: to }], { duration: ms });
      await run.finished.catch(() => undefined);
    };
    try {
      await fade(1, 0, CUT_OUT_MS);
      place();
      this.paint(1);
    } finally {
      await fade(0, 1, CUT_IN_MS);
    }
  }

  openContact(a: ManId, b: ManId, ms: number): void {
    if (!a || !b || a === b) return;
    this.live.world.allowClose(a, b, ms / 1000);
    this.coex.contactsOpened += 1;
    this.publishCoex();
  }

  private publishCoex(): void {
    const g = globalThis as unknown as {
      __coexLog?: CoexReceipt;
      __coexPairAllowed?: PairAllowed;
    };
    g.__coexLog = this.coex;
    g.__coexPairAllowed = (a, b) => this.live.world.closeAllowed(a, b);
  }

  squashBall(): void {
    this.ballEl.removeAttribute("data-squash");
    void this.ballEl.offsetWidth;
    this.ballEl.setAttribute("data-squash", "true");
    this.motion.register("squash", SQUASH_MS);
    window.setTimeout(() => this.ballEl.removeAttribute("data-squash"), SQUASH_MS);
  }

  lineUp(): void {
    this.live.director.line();
    this.paint(1);
  }

  recover(side: "you" | "them", newHalf = false): Promise<void> {
    return this.live.director.kickoff(KICKOFF_TAKER[side], newHalf);
  }

  setCast(
    cast: readonly ManId[],
    activeThird: Third,
    opts?: { readonly mustInclude?: ManId; readonly close?: boolean },
  ): void {
    this.inPlay(opts?.close === true);
    const seen = new Set<ManId>();
    const unique: ManId[] = [];
    for (const id of cast) {
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push(id);
    }
    let capped = unique.slice(0, CAST_MAX);
    const must = opts?.mustInclude;
    if (must != null && !capped.includes(must)) {
      capped =
        capped.length >= CAST_MAX ? [...capped.slice(0, CAST_MAX - 1), must] : [...capped, must];
    }
    this.lead = capped[0] ?? null;
    this.carrier = must ?? null;
    this.cast = capped;
    const tier1 = new Set(capped);
    for (const [id, chip] of this.chips) {
      const anchorThird = thirdOf(chip.spot.y);

      const tier: Tier = tier1.has(id) ? 1 : this.close || anchorThird === activeThird ? 2 : 3;
      if (tier === chip.tier) continue;
      chip.tier = tier;
      chip.root.setAttribute("data-tier", `${tier}`);
      this.motion.register(`tier:${id}`, PROMOTE_MS);
    }
    this.deCollide();
  }

  private inPlay(on: boolean): void {
    this.close = on;
    this.el.toggleAttribute("data-live", on);
    this.el.removeAttribute("data-whistle");
  }

  rename(cast: readonly ManView[]): void {
    for (const view of cast) {
      const chip = this.chips.get(view.id);
      if (!chip || chip.view.name === view.name) continue;
      chip.view = view;
      const name = chip.label.querySelector(".bchip__name");
      if (name) name.textContent = view.name;
      chip.figure.dress(view.faceId, view.wears);
    }
    this.deCollide();
  }

  setPlaced(ids: readonly ManId[]): void {
    for (const [id, chip] of this.chips) {
      const on = ids.includes(id);
      if (on === chip.root.hasAttribute("data-placed")) continue;
      chip.root.toggleAttribute("data-placed", on);
    }
  }

  duellists(): ManId[] {
    const on = this.owner;
    const at = this.ballSpot;
    if (!on) return [];
    const ours = this.isOurs(on);
    let rival: ManId | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const [id, chip] of this.chips) {
      if (chip.view.ours === ours || chip.view.keeper) continue;
      const d = Math.hypot(
        (chip.spot.x - at.x) * M_PER_X_UNIT,
        (chip.spot.y - at.y) * M_PER_Y_UNIT,
      );
      if (d >= best) continue;
      best = d;
      rival = id;
    }
    return rival ? [on, rival] : [on];
  }

  setDuel(ids: readonly ManId[]): void {
    for (const [id, chip] of this.chips) chip.root.toggleAttribute("data-duel", ids.includes(id));
  }

  viewOf(id: ManId): ManView | undefined {
    return this.chips.get(id)?.view;
  }

  isOurs(id: ManId): boolean {
    return this.chips.get(id)?.view.ours === true;
  }

  tierOf(id: ManId): Tier | undefined {
    return this.chips.get(id)?.tier;
  }

  relayout(held = false): void {
    if (held) {
      this.inPlay(false);

      this.el.setAttribute("data-whistle", "");
    }
    this.deCollide();
  }

  labelCount(): number {
    let n = 0;
    for (const chip of this.chips.values()) if (chip.tier === 1) n += 1;
    return n;
  }

  castCount(): number {
    return this.labelCount();
  }

  private packHeld(
    labelled: readonly Chip[],
    things: readonly { id: ManId | null; r: DOMRect }[],
    drawn: readonly { id: ManId; face: DOMRect; shirt: DOMRect }[],
    box: DOMRect,
    plate: DOMRect | null,
    ladderFor: (
      y: number,
      held: "down" | "up" | null,
    ) => readonly { side: "down" | "up"; row: number }[],
    inside: (r: DOMRect) => boolean,
    overlaps: (a: DOMRect, b: DOMRect) => boolean,
  ): void {
    type Slot = { side: "down" | "up"; row: number; nudge: number; r: DOMRect; cost: number };
    const middle = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const men = new Map<ManId | null, { x: number; y: number }>();
    for (const d of things) if (!men.has(d.id)) men.set(d.id, middle(d.r));
    const slots = new Map<Chip, Slot[]>();
    for (const chip of labelled) {
      chip.root.setAttribute("data-crowd", "open");
      chip.quiet = false;
      chip.label.setAttribute("data-anchor", "centre");
      const own = men.get(chip.view.id);

      const rivals = [...this.chips.values()].filter(
        (o) => o !== chip && (o.view.ours === chip.view.ours || labelled.includes(o)),
      );
      const found: Slot[] = [];
      const ladder = ladderFor(chip.spot.y, null).flatMap((c) =>
        c.row === 0 ? [c] : [...PART_ROWS.map((row) => ({ side: c.side, row })), c],
      );
      chip.label.style.setProperty("--lbl-nudge", "0px");
      for (const [at, c] of ladder.entries()) {
        chip.label.setAttribute("data-side", c.side);
        chip.label.style.setProperty("--lbl-row", `${c.row}`);
        const straight = chip.label.getBoundingClientRect();

        const least = box.left + EDGE_INSET_PX - straight.left;
        const most = box.right - EDGE_INSET_PX - straight.right;
        const kept = (x: number) => Math.max(least, Math.min(most, x));
        const reach = straight.width * LEAN;
        const tried = new Set(LEANS.map((share) => kept(share * reach)));
        for (const nudge of tried) {
          const r = new DOMRect(straight.x + nudge, straight.y, straight.width, straight.height);
          if (!inside(r) || (plate && overlaps(plate, r))) continue;
          const m = middle(r);
          const away = own ? Math.hypot(m.x - own.x, m.y - own.y) : 0;
          let rival = Number.POSITIVE_INFINITY;
          for (const o of rivals) {
            const p = men.get(o.view.id);
            if (p) rival = Math.min(rival, Math.hypot(m.x - p.x, m.y - p.y));
          }

          let over = OVER_RUN * this.runs.hiddenBy(r, box);
          let other = Number.POSITIVE_INFINITY;
          for (const d of things) {
            if (d.id === chip.view.id) continue;
            const deep = chipReach(d.r, r);
            if (deep > CHIP_SLACK_PX)
              over += (d.id ? OVER_MAN : OVER_BALL) * Math.min(1, deep / GRAZE_PX) + OVER_PX * deep;
            const p = d.id ? middle(d.r) : null;
            if (p) other = Math.min(other, Math.hypot(m.x - p.x, m.y - p.y));
          }
          for (const d of drawn) {
            if (d.id === chip.view.id) continue;

            over +=
              OVER_FACE * Math.min(1, 2 * shareOf(d.face, r)) + OVER_SHIRT * shareOf(d.shirt, r);
          }

          if (!chip.view.ours && away > STRAY_PX && other < away) continue;

          const turned = c.side === ladder[0]?.side ? 0 : this.inGoal(chip.spot.y) ? 40 : 3;
          found.push({
            side: c.side,
            row: c.row,
            nudge,
            r,
            cost:
              (away * away) / AWAY_PX +
              2 * Math.max(0, away + OWN_MARGIN_PX - rival) +
              over +
              turned +
              at * 0.01,
          });
        }
      }
      slots.set(
        chip,
        found.sort((a, b) => a.cost - b.cost),
      );
    }

    const unnamed = (c: Chip): number =>
      c.view.id === this.carrier
        ? UNNAMED_COST
        : c.view.keeper
          ? KEEPER_UNNAMED
          : c.view.ours
            ? UNNAMED_COST
            : THEIRS_UNNAMED;
    type Picture = { cost: number; won: readonly (Slot | null)[] };
    let pictures: Picture[] = [{ cost: 0, won: [] }];
    for (const chip of labelled) {
      const next: Picture[] = [];
      for (const p of pictures) {
        next.push({ cost: p.cost + unnamed(chip), won: [...p.won, null] });
        for (const s of slots.get(chip) ?? [])
          if (!p.won.some((w) => w && overlaps(w.r, s.r)))
            next.push({ cost: p.cost + s.cost, won: [...p.won, s] });
      }
      pictures = next.sort((a, b) => a.cost - b.cost).slice(0, PICTURES_KEPT);
    }
    const best = pictures[0]?.won ?? [];
    for (const [n, chip] of labelled.entries()) {
      if (!best[n]) chip.root.setAttribute("data-crowd", "collapsed");

      const s = best[n] ?? slots.get(chip)?.[0] ?? { side: "down", row: 0, nudge: 0 };
      chip.label.setAttribute("data-side", s.side);
      chip.label.style.setProperty("--lbl-row", `${s.row}`);
      chip.label.style.setProperty("--lbl-nudge", `${s.nudge}px`);
    }
  }

  private inGoal(y: number): boolean {
    return Math.abs(y - (y < 50 ? GOAL.LINE_T : GOAL.LINE_B)) <= GOAL.KEEP_OFF;
  }

  private deCollide(): void {
    const live = this.close;

    this.menEl.toggleAttribute("data-held", !live);

    const first = (c: Chip): number =>
      live && c.view.id === this.lead ? -1 : this.cast.indexOf(c.view.id);
    const labelled = [...this.chips.values()]
      .filter((c) => c.tier === 1)
      .sort((a, b) => first(a) - first(b) || a.spot.y - b.spot.y || a.spot.x - b.spot.x);

    const rows = live ? 0 : (CLUSTER_MAX - 1) / 2;
    const box = this.el.getBoundingClientRect();

    if (box.width <= 0 || box.height <= 0) return;

    const nearLine = (y: number): number => (y < 50 ? GOAL.LINE_T : GOAL.LINE_B);
    const ladderFor = (
      y: number,
      held: "down" | "up" | null,
    ): { side: "down" | "up"; row: number }[] => {
      const lead: "down" | "up" =
        Math.abs(y - nearLine(y)) <= GOAL.KEEP_OFF ? (y < 50 ? "down" : "up") : (held ?? "down");
      const other: "down" | "up" = lead === "down" ? "up" : "down";
      const out: { side: "down" | "up"; row: number }[] = [];
      for (let row = 0; row <= rows; row++) {
        out.push({ side: lead, row });
        out.push({ side: other, row });
      }
      return out;
    };

    const overlaps = (a: DOMRect, b: DOMRect): boolean =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

    const inside = (r: DOMRect): boolean =>
      r.top >= box.top - EDGE_SLACK_PX &&
      r.bottom <= box.bottom + EDGE_SLACK_PX &&
      r.left >= box.left - EDGE_SLACK_PX &&
      r.right <= box.right + EDGE_SLACK_PX;

    const original = [...this.chips.values()].map((c) => ({
      chip: c,
      r: c.root.getBoundingClientRect(),
    }));
    for (const { chip } of original) chip.root.style.setProperty("--t-grow", "0ms");
    void this.el.offsetHeight;
    const settled = new Map<string, { width: number; height: number }>();
    for (const { chip } of original) {
      const r = chip.root.getBoundingClientRect();
      settled.set(chip.view.id, { width: r.width, height: r.height });
    }
    for (const { chip, r } of original) {
      chip.root.style.inlineSize = `${r.width}px`;
      chip.root.style.blockSize = `${r.height}px`;
    }
    void this.el.offsetHeight;
    for (const { chip } of original) {
      chip.root.style.removeProperty("--t-grow");
      chip.root.style.removeProperty("inline-size");
      chip.root.style.removeProperty("block-size");
    }

    const discs = original.map(({ chip, r }) => {
      const size = settled.get(chip.view.id) ?? r;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dr = {
        left: cx - size.width / 2,
        top: cy - size.height / 2,
        right: cx + size.width / 2,
        bottom: cy + size.height / 2,
        width: size.width,
        height: size.height,
      } as DOMRect;
      return { id: chip.view.id, r: dr };
    });

    const things: { id: ManId | null; r: DOMRect }[] = [...discs];
    const lying = this.ballEl.getBoundingClientRect();
    if (!live && lying.width > 0) things.push({ id: null, r: lying });

    const head = this.headOf(discs);
    if (live)
      for (const d of discs) {
        const [cx, cy] = [d.r.left + d.r.width / 2, d.r.top + d.r.height / 2 - head.up];
        things.push({ id: d.id, r: new DOMRect(cx - head.r, cy - head.r, head.r * 2, head.r * 2) });
      }

    const drawn = live
      ? []
      : [...this.chips.values()].map((c) => {
          const r = c.figure.el.getBoundingClientRect();
          const part = (p: { from: number; to: number; wide: number }) =>
            new DOMRect(
              r.left + r.width / 2 - (r.height * p.wide) / 2,
              r.top + r.height * p.from,
              r.height * p.wide,
              r.height * (p.to - p.from),
            );
          return { id: c.view.id, face: part(FACE), shirt: part(SHIRT) };
        });

    for (const c of this.chips.values())
      c.label.setAttribute(
        "data-anchor",
        c.spot.x < EDGE_X ? "start" : c.spot.x > 100 - EDGE_X ? "end" : "centre",
      );

    const plate = this.chrome?.plate() ?? null;
    const taken: DOMRect[] = plate ? [plate] : [];
    if (!live) {
      this.packHeld(labelled, things, drawn, box, plate, ladderFor, inside, overlaps);
      for (const c of labelled)
        if (c.root.getAttribute("data-crowd") === "open")
          taken.push(c.label.getBoundingClientRect());
    } else
      for (const chip of labelled) {
        chip.root.setAttribute("data-crowd", "open");
        chip.label.setAttribute("data-anchor", "centre");
        this.nudge(chip.label, box);

        let placed: DOMRect | null = null;
        let fallback: { side: "down" | "up"; reach: number } | null = null;
        const settle = (side: "down" | "up") => {
          chip.label.setAttribute("data-side", side);
          chip.label.style.setProperty("--lbl-row", "0");
        };
        for (const c of ladderFor(chip.spot.y, chip.side)) {
          settle(c.side);
          const r = chip.label.getBoundingClientRect();
          if (!inside(r) || taken.some((other) => overlaps(other, r))) continue;
          let reach = 0;
          for (const d of things)
            if (d.id !== chip.view.id) reach = Math.max(reach, chipReach(d.r, r));
          if (reach <= CHIP_SLACK_PX) {
            placed = r;
            break;
          }
          if (!fallback || reach < fallback.reach) fallback = { side: c.side, reach };
        }
        if (!placed && fallback) {
          settle(fallback.side);
          placed = chip.label.getBoundingClientRect();
        }
        if (placed) taken.push(placed);
        else chip.root.setAttribute("data-crowd", "collapsed");
      }

    this.labelRects = [...(plate ? taken.slice(1) : taken), ...drawn.map((d) => d.face)];
    if (live) {
      for (const chip of labelled) {
        chip.quiet ||= chip.root.getAttribute("data-crowd") === "collapsed";
        chip.root.setAttribute("data-crowd", chip.quiet ? "quiet" : "open");
      }
      this.measure(labelled, discs, box, plate);
      if (this.sizes) this.steer(this.sizes, performance.now());
    } else this.sizes = null;

    this.chrome?.avoid(this.guardedBoxes(box));
  }

  private guardedBoxes(box: DOMRect): DOMRect[] {
    const ball = this.ballEl.getBoundingClientRect();
    if (ball.width <= 0 || ball.height <= 0) return [...this.labelRects];
    const bx = ball.x + ball.width / 2;
    const by = ball.y + ball.height / 2;
    let best: Chip | null = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const chip of this.chips.values()) {
      const cx = box.left + (chip.spot.x / 100) * box.width;
      const cy = box.top + (chip.spot.y / 100) * box.height;
      const d = Math.hypot(bx - cx, by - cy);
      if (d < bd) {
        bd = d;
        best = chip;
      }
    }
    const guarded = best
      ? [ball, best.figure.el.getBoundingClientRect(), best.root.getBoundingClientRect()]
      : [ball];
    return [...guarded, ...this.labelRects];
  }

  private measure(
    labelled: readonly Chip[],
    discs: readonly { readonly id: ManId; readonly r: DOMRect }[],
    box: DOMRect,
    plate: DOMRect | null,
  ): void {
    const at = new Map(discs.map((d) => [d.id, d.r]));
    const labels = new Map<ManId, { w: number; h: number; down: number; up: number }>();
    const head = this.headOf(discs);
    for (const chip of labelled) {
      const r = chip.label.getBoundingClientRect();
      const d = at.get(chip.view.id);
      if (!d || r.width <= 0) continue;
      const cy = d.top + d.height / 2;
      const side = chip.label.getAttribute("data-side") === "up" ? "up" : "down";
      labels.set(chip.view.id, {
        w: r.width,
        h: r.height,
        down: side === "down" ? r.top - cy : d.height / 2 + 1,
        up: side === "up" ? cy - r.bottom : head.tall * CROWN - d.height * FEET + 1,
      });
      chip.side = side;
    }
    const ball = this.ballEl.getBoundingClientRect();
    this.sizes = {
      w: box.width,
      h: box.height,
      ball: ball.width / 2,
      plate: plate
        ? {
            l: plate.left - box.left,
            t: plate.top - box.top,
            r: plate.right - box.left,
            b: plate.bottom - box.top,
          }
        : null,
      labels,
      discs: new Map(discs.map((d) => [d.id, d.r.width / 2])),
      head,
    };
  }

  private headOf(discs: readonly { readonly id: ManId }[]): {
    tall: number;
    up: number;
    r: number;
  } {
    const one = discs.map((d) => this.chips.get(d.id)?.figure).find((f) => f);
    const tall = one ? one.el.offsetHeight : 0;
    return { tall, up: tall * HEAD_UP, r: tall * HEAD_R };
  }

  private nudge(label: HTMLElement, box: DOMRect): void {
    label.style.setProperty("--lbl-nudge", "0px");
    const r = label.getBoundingClientRect();
    const dx =
      r.left < box.left + EDGE_INSET_PX
        ? box.left + EDGE_INSET_PX - r.left
        : r.right > box.right - EDGE_INSET_PX
          ? box.right - EDGE_INSET_PX - r.right
          : 0;
    if (dx !== 0) label.style.setProperty("--lbl-nudge", `${dx}px`);
  }

  freeze(): void {
    this.el.setAttribute("data-frozen", "true");

    for (const chip of this.chips.values()) this.write(chip, 0);
    this.paint(1);

    void this.el.offsetHeight;

    this.deCollide();
  }

  thaw(): void {
    this.el.removeAttribute("data-frozen");
  }

  cheer(side: "you" | "them" | null): void {
    for (const chip of this.chips.values()) chip.figure.cheer(chip.root.dataset.team === side);
  }

  private write(chip: Chip, ms: number): void {
    const t = xform(chip.spot);
    const duration = `${Math.max(0, ms)}ms`;
    for (const node of [chip.root, chip.shadow]) {
      node.style.setProperty("--t-chip", duration);
      node.style.setProperty("--e-chip", "linear");
      node.style.transform = t;
    }
  }
}

function reachInto(
  box: { l: number; t: number; r: number; b: number },
  x: number,
  y: number,
  radius: number,
): number {
  const dx = x - Math.min(Math.max(x, box.l), box.r);
  const dy = y - Math.min(Math.max(y, box.t), box.b);
  return radius - Math.hypot(dx, dy);
}

export function noMotion(): boolean {
  return (
    document.body.classList.contains("no-motion") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const clamp = (v: number): number => Math.max(0, Math.min(100, v));

export function chipReach(chip: DOMRect, label: DOMRect, scale = 1): number {
  const cx = chip.left + chip.width / 2;
  const cy = chip.top + chip.height / 2;
  const radius = (Math.min(chip.width, chip.height) / 2) * scale;
  const qx = Math.min(Math.max(cx, label.left), label.right);
  const qy = Math.min(Math.max(cy, label.top), label.bottom);
  return radius - Math.hypot(cx - qx, cy - qy);
}

export function xform(spot: Spot): string {
  return `translate3d(calc(var(--pitch-w) * ${spot.x / 100}), calc(var(--pitch-h) * ${
    spot.y / 100
  }), 0) translate(-50%, -50%)`;
}
