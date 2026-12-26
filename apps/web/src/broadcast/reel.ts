import type {
  CelebrateBeat,
  ClutchStamp,
  ManId,
  Orders,
  SceneBeat,
  ScenePlan,
  Spot,
} from "@flowfootball/broadcast";
import { GOAL, MOB_SIZE, declaredContacts, isSettleBeat, movesBall } from "@flowfootball/broadcast";
import { type MatchMoment, knockOf } from "../audio/match-audio";
import type { BoardLayer } from "./board";
import type { CoverWedge } from "./cover";
import { thirdOf } from "./frame";
import type { BeatEntry, CrescendoStage } from "./ledgers";

import { isOff, ledgers } from "./ledgers";
import type { MotionRegistry } from "./motion";
import type { PitchSurface } from "./pitch";
import {
  MIN_PLATE_MS,
  MIN_SCORE_MS,
  SLUMP_MS,
  type Theatre,
  WAVE_AT,
  WOOD_NOISE,
  crescendoStages,
  noiseOf,
  plateLine,
  slumpSpot,
} from "./theatre";

export const GAUGE_STILL_MS = 340;

export const GAUGE_STEP_MS = 42;
export const GAUGE_LAPS = 2;

export const CEREMONY_MS = 620;

export const KNOT_MS = 3400;

const KNOT_BY = 0.6;

export function stageAMs(plan: ScenePlan): number {
  const cel = plan.beats.findIndex((b) => b.kind === "celebrate");
  if (cel < 0) return CEREMONY_MS;
  let shot = -1;
  for (let i = cel - 1; i >= 0; i--) {
    if (plan.beats[i].kind === "shot") {
      shot = i;
      break;
    }
  }
  let ms = 0;
  for (let i = shot < 0 ? cel : shot; i < cel; i++) ms += cost(plan.beats[i]);
  return ms;
}

export interface ReelHud {
  say(line: string): void;

  panelStrike(of10: number, blend: number, ours: boolean): void;

  call(word: string, yours: boolean): void;
  gauge(spec: GaugeSpec): Promise<void>;

  outcome(word: string, mech: string): void;

  pulse(): void;

  readonly shownMinute: number;
}

export interface GaugeSpec {
  readonly stage: "duel" | "strike" | "corner";
  readonly filled: number;
  readonly drawn: number;
  readonly label: string;
  readonly hope: boolean;
  readonly clutch: boolean;

  readonly foul?: boolean;
  readonly ms: number;
}

export interface ReelDeps {
  readonly board: BoardLayer;
  readonly pitch: PitchSurface;
  readonly motion: MotionRegistry;
  readonly hud: ReelHud;

  readonly theatre: Theatre;

  readonly cover: CoverWedge;

  readonly sleep: (ms: number) => Promise<void>;

  readonly onSeam?: (at: number, rung: string) => Promise<void>;

  readonly sound?: (moment: MatchMoment) => void;

  onCrossing(beat: number, ours: boolean, big: boolean): void;

  onBeat(entry: BeatEntry): void;

  onCrescendo(entry: {
    readonly beat: number;
    readonly tier: number;
    readonly big: boolean;
    readonly mob: number;
    readonly clutch: string | null;
    readonly stages: readonly CrescendoStage[];
  }): void;
}

export interface ReelResult {
  readonly beats: number;

  readonly startedAt: number;
  readonly playMs: number;
  readonly seams: number;
  readonly touched: ReadonlySet<ManId>;
  readonly owner: ManId | null;
}

export function rampNom(b: SceneBeat): number {
  return b.wait ?? Math.max(620, (b.ms ?? 600) + 80);
}

export function cost(b: SceneBeat): number {
  return Math.max(0, rampNom(b) * (b.rate ?? 1) + (b.extra ?? 0));
}

export function beatCast(b: SceneBeat): ManId[] {
  const out: ManId[] = [];
  const push = (id: ManId | null | undefined) => {
    if (id && !out.includes(id)) out.push(id);
  };
  switch (b.kind) {
    case "pass":
    case "flightHold":
      push(b.from);
      push(b.to);
      break;
    case "deflect":
      push(b.off);
      push(b.to);
      break;
    case "rico":
      push(b.to);
      break;
    case "carry":
    case "bobble":
      push(b.who);
      break;
    case "dribble":
      push(b.who);
      push(b.past);
      break;
    case "steal":
      push(b.by);
      break;
    case "tackle":
      push(b.by);
      push(b.vic);
      break;
    case "cut":
      push(b.by);
      break;
    case "shot":
      push(b.who);
      break;
    case "dive":
      push(b.gk);
      break;
    case "celebrate":
      push(b.who);
      break;
    default:
      break;
  }

  if (b.kind !== "walk") for (const run of b.also ?? []) push(run.who);
  for (const id of b.rec ?? []) push(id);
  return out;
}

export const NAMED = 2;

export function namedOn(
  now: readonly ManId[],
  before: readonly ManId[],
  placed: readonly ManId[],
  yours: (id: ManId) => boolean,
): ManId[] {
  const play = [...now, ...before.filter((id) => !now.includes(id) && !placed.includes(id))].slice(
    0,
    NAMED,
  );
  if (placed.length === 0) return play;
  const [lead, ...rest] = play;
  const out = lead ? [lead] : [];
  for (const id of [...placed, ...rest.filter(yours)]) if (!out.includes(id)) out.push(id);
  return out;
}

export function principals(b: SceneBeat): ManId[] {
  const cast = beatCast(b);
  if (b.kind === "walk") return [];
  const extras = new Set([...(b.also ?? []).map((run) => run.who), ...(b.rec ?? [])]);
  const own = cast.filter((id) => !extras.has(id));
  return own.length > 0 ? own : cast.slice(0, NAMED);
}

export async function playReel(
  plan: ScenePlan,
  deps: ReelDeps,
  opts: {
    readonly atk: boolean;
    readonly poss: number;
    readonly big: boolean;

    readonly orders?: Orders;

    readonly from?: number;
  },
): Promise<ReelResult> {
  const { board, pitch, motion, hud, sleep, theatre, cover } = deps;
  const sound = deps.sound ?? (() => undefined);
  const { live } = board;
  const seamAt = new Map<number, string>();
  for (const s of plan.seams) seamAt.set(s.at, s.rung);

  const touched = new Set<ManId>();
  const started = motion.now();

  const placedMen: ManId[] = (opts.orders?.posts ?? []).map((p) => p.id);
  if (opts.orders?.sent) placedMen.unshift(opts.orders.sent);
  const placedFrom = opts.atk
    ? (plan.seams.find((s) => s.rung === "box")?.at ?? Number.POSITIVE_INFINITY)
    : 0;
  let cast: ManId[] = [];
  let duel: readonly ManId[] = [];
  let seams = 0;

  let holding = false;

  let apex: Spot | null = null;

  const celebrate = plan.beats.find((b): b is CelebrateBeat => b.kind === "celebrate") ?? null;

  let pendingClutch: ClutchStamp | null = null;

  let crossedAt: number | null = null;

  const announce = (): void => {
    const plate = celebrate?.plate;
    if (!plate) return;
    const line = plateLine({
      name: plate.name,
      minute: hud.shownMinute,
      big: celebrate.tier === 3,
      clutch: pendingClutch != null,
    });
    theatre.plate(line, plate.you, board.viewOf(celebrate.who));
  };

  try {
    return await run();
  } finally {
    cover.retire();
    theatre.retire();
    pitch.slowmo(false);
    live.world.onKick = null;

    board.thaw();
  }

  function fireClutch(side: "you" | "them", beat: number, via: "gauge" | "mark" | "wrap"): void {
    ledgers().clutch.push({ poss: opts.poss, beat, side, via });
  }

  async function hold(kind: string, at: number): Promise<void> {
    if (!holding) await live.hold();
    holding = true;
    await motion.waitSettled(kind, at);
    board.freeze();
  }

  async function run(): Promise<ReelResult> {
    board.cheer(null);
    live.begin(plan, opts.atk, { touch: !isOff("touch"), overrun: !isOff("overrun") }, opts.orders);
    for (let i = opts.from ?? 0; i < plan.beats.length; i++) {
      const rung = seamAt.get(i);
      if (rung !== undefined) {
        seams += 1;

        cover.retire();

        if (deps.onSeam) {
          await hold("seam", i);
          await deps.onSeam(i, rung);
          board.thaw();
        }
      }

      const b = plan.beats[i];
      for (const id of beatCast(b)) touched.add(id);

      if (apex && b.kind !== "shot" && movesBall(b)) {
        cover.retire();
        apex = null;
      }

      if (!isOff("castFocus")) {
        const now = principals(b);
        const placed = i >= placedFrom ? placedMen : [];

        const before = b.kind === "walk" ? [] : cast;
        cast = namedOn(now, before, placed, (id) => board.isOurs(id));
        if (b.about && !cast.includes(b.about)) cast.push(b.about);

        board.setPlaced(placedMen);

        if (b.kind === "freeze" && b.freeze === "contact") duel = board.duellists();
        else if (b.kind !== "gauge") duel = [];
        board.setDuel(duel);
        if (duel.length > 0) cast = [...duel, ...placed.filter((id) => !duel.includes(id))];
        const third = thirdOf(board.ballSpot.y);
        board.setCast(cast, third, { close: true });
        ledgers().cast.push({
          poss: opts.poss,
          beat: i,
          named: beatCast(b),
          size: cast.length,
          third,
        });
      }
      if (!isOff("focusTint")) {
        const third = thirdOf(board.ballSpot.y);
        pitch.focus(third);
        ledgers().focus.push({ poss: opts.poss, beat: i, third });
      }

      const rate = b.rate ?? 1;
      if (b.say) hud.say(b.say);
      sound("crowd");
      if (b.snd === "whistle") sound("whistle");
      let knocks = 0;
      live.world.onKick = () => {
        sound(knockOf(b, knocks === 0));
        knocks += 1;
      };

      for (const c of declaredContacts(b, board.owner)) board.openContact(c.a, c.b, c.ms);

      if (b.kind === "celebrate") {
        const knot = [b.who, ...(b.also ?? []).slice(0, MOB_SIZE[b.tier]).map((m) => m.who)];
        for (let k = 0; k < knot.length; k++)
          for (let l = k + 1; l < knot.length; l++) board.openContact(knot[k], knot[l], KNOT_MS);
      }
      for (const man of b.also ?? []) touched.add(man.who);

      const settle = isSettleBeat(b);
      let crossed = false;
      const t0 = live.world.t;
      const began = motion.now();
      if (hasFootball(b)) {
        holding = false;
        live.rate = rate;
        await live.play(i, {
          struck: (seconds) => {
            if (b.kind !== "shot" || !b.slow || isOff("slowmo")) return;
            pitch.slowmo(true);

            const flightMs = Math.round((seconds * 1000 * rate) / live.pace);
            ledgers().slowmo.push({ poss: opts.poss, beat: i, flightMs });
          },
          crossed: () => {
            if (b.kind !== "shot") return;

            crossed = true;
            crossedAt = motion.now();
            deps.onCrossing(i, opts.atk, b.gflash?.big ?? opts.big);
            if (b.post) sound("woodwork");
            sound(opts.atk ? "roar" : "hush");
            if (isOff("crescendo")) return;

            theatre.catch({
              you: b.gflash?.you ?? opts.atk,
              big: b.gflash?.big ?? false,
              gx: b.gx,
              atk: opts.atk,
              post: !!b.post,
            });
            board.squashBall();
            board.cheer(opts.atk ? "you" : "them");
            theatre.stage("catch");
            announce();
          },
          wood: () => {
            sound("woodwork");

            if (b.kind !== "shot" || isOff("crescendo")) return;
            theatre.catch({ you: opts.atk, big: false, gx: b.gx, atk: opts.atk, post: true });
            theatre.noise(WOOD_NOISE, board.ballSpot, Object.values(board.snapshot()));
          },
        });
        if (b.kind === "shot" && !crossed) sound("gasp");
      }

      switch (b.kind) {
        case "dive": {
          if (!isOff("gkCover")) {
            const gkX = board.spotOf(b.gk)?.x ?? 50;

            const ball = apex ?? board.ballSpot;
            cover.aim(ball, gkX);
            ledgers().cover.push({
              poss: opts.poss,
              beat: i,
              kind: "aim",
              gk: b.gk,
              gkX,
              ballX: ball.x,
              ballY: ball.y,
            });
          }
          break;
        }
        case "panelStrike": {
          hud.panelStrike(b.of10, b.blend, b.side === "you");
          break;
        }
        case "gauge": {
          const held = holding;
          await hold("gauge", i);
          if (!held) await sleep(GAUGE_STILL_MS);
          await hud.gauge({
            stage: b.stage,
            filled: b.filled,
            drawn: b.drawn,
            label:
              b.label ??
              (b.stage === "duel"
                ? "THE BREAK"
                : b.stage === "corner"
                  ? "THE DELIVERY"
                  : "THE STRIKE"),
            hope: !!b.hope,
            clutch: b.clutch,
            foul: !!b.foul,
            ms: (GAUGE_LAPS * 10 + b.drawn + 1) * GAUGE_STEP_MS,
          });
          board.thaw();

          if (b.clutchStamp) {
            if (b.clutchStamp.goal) pendingClutch = b.clutchStamp;
            else if (!isOff("clutch")) {
              theatre.clutch(b.clutchStamp.side);

              fireClutch(b.clutchStamp.side, i, "gauge");
            }
          }
          break;
        }
        case "clutchMark": {
          if (b.clutchStamp.goal) pendingClutch = b.clutchStamp;
          else if (!isOff("clutch")) {
            theatre.clutch(b.clutchStamp.side);
            fireClutch(b.clutchStamp.side, i, "mark");
          }
          break;
        }
        case "freeze": {
          await hold("freeze", i);
          if (b.call) hud.call(b.call.word, b.call.yours);

          if (!isOff("gkCover") && b.freeze !== "contact" && b.freeze !== "restart") {
            const gkX = board.spotOf(plan.keeper.gk)?.x ?? 50;
            const ball = board.ballSpot;
            apex = ball;
            cover.arm(plan.keeper, ball, gkX);
            ledgers().cover.push({
              poss: opts.poss,
              beat: i,
              kind: "arm",
              gk: plan.keeper.gk,
              gkX,
              ballX: ball.x,
              ballY: ball.y,
            });
          }
          break;
        }
        case "celebrate": {
          cover.retire();
          break;
        }
        case "outcome": {
          hud.outcome(b.outcome, b.mech);

          cover.retire();
          pitch.slowmo(false);

          if (!isOff("crescendo")) {
            const noise = noiseOf(b.outcome, b.mech);
            if (noise) theatre.noise(noise, board.ballSpot, Object.values(board.snapshot()));
            if (b.mech === "great-block") theatre.flare(false, false, "good");
            else if (b.mech === "block") theatre.flare(true, false, "sting");
          }
          break;
        }
        default:
          break;
      }

      if (movesBall(b)) touched.add(ballMover(b) ?? "");

      const spend = cost(b);
      deps.onBeat({
        poss: opts.poss,
        i,
        kind: b.kind,
        nom: Math.round(rampNom(b)),
        cost: Math.round(spend),
        rate,
        extra: b.extra ?? 0,
        settled: settle,
      });

      if (holding) {
        const next = plan.beats[i + 1]?.kind;
        const price = b.kind === "freeze" && next === "gauge" ? GAUGE_STILL_MS : spend;
        await sleep(Math.max(0, Math.min(price, spend) - (motion.now() - began)));
      } else if (b.kind === "celebrate" && !isOff("crescendo")) await crescendo(b, i, t0);
      else await live.run(spend - live.since(t0));
      if (crossed && !celebrate && !isOff("crescendo")) await live.run(CEREMONY_MS);
      if (b.kind === "freeze" || b.kind === "gauge") board.thaw();
    }

    const tail = seamAt.get(plan.beats.length);
    if (tail !== undefined) {
      seams += 1;
      cover.retire();
      if (deps.onSeam) {
        await hold("seam", plan.beats.length);
        await deps.onSeam(plan.beats.length, tail);
        board.thaw();
      }
    }

    touched.delete("");
    return {
      beats: plan.beats.length - (opts.from ?? 0),
      startedAt: started,
      playMs: Math.round(motion.now() - started),
      seams,
      touched,
      owner: board.owner,
    };
  }

  async function crescendo(b: CelebrateBeat, i: number, from: number): Promise<void> {
    const big = b.tier === 3;
    const st = crescendoStages(cost(b));
    const t0 = motion.now();
    const stages: CrescendoStage[] = [
      { stage: "knot", at: crossedAt === null ? 0 : Math.round(t0 - crossedAt) },
    ];
    const stamp = (stage: CrescendoStage["stage"]): void => {
      stages.push({ stage, at: Math.round(motion.now() - t0) });
    };

    let frozenAt: number | null = null;
    let ran = 0;
    const spent = (): number =>
      frozenAt === null ? live.since(from) : ran + (motion.now() - frozenAt);

    const until = (target: number): Promise<void> => {
      const left = target - spent();
      return frozenAt === null ? live.run(left) : sleep(Math.max(0, left));
    };

    if (b.slump && board.spotOf(b.slump)) {
      const s = slumpSpot(GOAL.line(opts.atk), GOAL.keepY(opts.atk));
      live.send(b.slump, s.x, s.y, SLUMP_MS * (b.rate ?? 1));
      touched.add(b.slump);
    }

    const clutch = pendingClutch;
    pendingClutch = null;
    if (clutch && !isOff("clutch")) {
      theatre.clutch(clutch.side);
      fireClutch(clutch.side, i, "wrap");
    }
    theatre.stage("knot");

    if (b.flash) {
      const wave = b.flash;
      void (async () => {
        await sleep(Math.min(WAVE_AT, st.flip));
        theatre.flare(wave.you, true);
      })();
    }

    await until(st.flip);

    const late = (KNOT_BY * st.end - spent()) / 1000;
    await live.until(() => live.director.gathered, (late * live.pace) / live.rate);
    await live.halt();
    ran = live.since(from);
    frozenAt = motion.now();
    holding = true;
    await motion.waitSettled("crescendo", i);
    board.freeze();
    hud.pulse();
    theatre.stage("score");
    stamp("flip");

    await until(Math.max(st.plate, spent() + MIN_SCORE_MS));
    theatre.stage("plate");
    stamp("plate");

    await until(Math.max(st.end, spent() + MIN_PLATE_MS));
    theatre.stage(null);
    board.thaw();
    pitch.slowmo(false);
    stamp("end");

    deps.onCrescendo({
      beat: i,
      tier: b.tier,
      big,
      mob: Math.min((b.also ?? []).length, MOB_SIZE[b.tier]),
      clutch: clutch ? clutch.side : null,
      stages,
    });
  }
}

function ballMover(b: SceneBeat): ManId | null {
  switch (b.kind) {
    case "pass":
    case "flightHold":
      return b.to;
    case "carry":
    case "dribble":
      return b.who;
    case "shot":
      return b.who;
    default:
      return null;
  }
}

function hasFootball(b: SceneBeat): boolean {
  switch (b.kind) {
    case "freeze":
    case "gauge":
    case "seam":
    case "say":
    case "panelStrike":
    case "clutchMark":
    case "outcome":
      return (b.also?.length ?? 0) > 0;
    default:
      return true;
  }
}
