import type { MatchdayPossession, PossessionRecord } from "@flowfootball/core";
import { MAX_BREAKS, SCHEDULED_POSSESSIONS } from "@flowfootball/core";
import type {
  BoundCast,
  BoundaryFacts,
  Lane,
  ManId,
  PatternBook,
  ScenePlan,
  Spot,
} from "@flowfootball/broadcast";
import {
  EMPTY_LEDGER,
  GOAL,
  keeperCover,
  ordersOf,
  ownerAfter,
  postOf,
  postsOf,
  restartKindOf,
  restoresLattice,
  whistleOf,
} from "@flowfootball/broadcast";
import { type MatchMoment, matchSound, preloadMatchAudio } from "../audio/match-audio";
import { thirdOf } from "./frame";
import { foldPlanLedger, isOff, ledgers, publishSettle } from "./ledgers";
import { type ReelResult, playReel, stageAMs } from "./reel";
import type { RunMark } from "./runs";
import { Stage } from "./stage";
import {
  type Begun,
  type BroadcastThread,
  type MatchFacts,
  advanceThread,
  castViews,
  compilePossession,
  compileRestart,
  endingOf,
  laneOfTell,
  openThread,
} from "./plan";
import type { Ending } from "../match/session";

export interface PossessionHooks {
  readonly onSeam?: (at: number, rung: string) => Promise<void>;
}

export interface Placement {
  readonly men: readonly {
    readonly id: string;
    readonly lane: Lane | null;
    readonly late?: boolean;
  }[];

  readonly sent: string | null;
}

type Stop = "break" | "whistle";

const stopOf = (plan: ScenePlan, stop: Stop): number =>
  stop === "break" ? (plan.seams.find((x) => x.rung === "break")?.at ?? 0) : whistleOf(plan) + 1;

const SHORT_OF_YOURS = 6;

export interface PlayedPossession {
  readonly plan: ScenePlan;
  readonly reel: ReelResult;

  readonly score: { you: number; them: number };

  readonly ending: Ending | null;

  readonly kick: boolean;
}

const heard = (moment: MatchMoment): void => {
  matchSound(moment);
};

const realSleep = (ms: number): Promise<void> =>
  ms <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));

export class Broadcast {
  readonly stage: Stage;
  cast: BoundCast;

  book: PatternBook;
  private thread: BroadcastThread;
  private readonly seed: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private opened = false;

  private prevBoundary: BoundaryFacts | null = null;

  private shown: {
    readonly index: number;
    readonly thread: BroadcastThread;
    readonly kick: boolean;
    readonly reel: Pick<ReelResult, "beats" | "startedAt" | "playMs">;
    readonly stop: Stop;

    readonly begun: Begun | undefined;
  } | null = null;
  constructor(facts: MatchFacts, sleep: (ms: number) => Promise<void> = realSleep) {
    this.seed = facts.seed;
    this.sleep = sleep;
    this.book = facts.book;
    this.cast = facts.cast;
    this.thread = openThread(this.book.lattice);
    preloadMatchAudio();
    this.stage = new Stage({
      names: { you: facts.names.you, them: facts.names.them },
      cast: castViews(this.cast.names, this.book.lattice, facts.looks),
      lattice: this.book.lattice,
      sleep,
      venue: facts.venue,
    });
    ledgers().book = {
      asked: facts.asked,
      used: this.book.id,
      complete: facts.complete,
      cast: this.book.lattice.you.length + this.book.lattice.them.length,
    };
  }

  async attach(): Promise<void> {
    const grass = this.stage.mount();
    if (!this.opened) this.openBoard();
    await grass;
  }

  unmount(): void {
    this.stage.unmount();
  }

  recast(facts: MatchFacts): void {
    this.book = facts.book;
    this.cast = facts.cast;
    this.stage.board.rename(castViews(this.cast.names, this.book.lattice, facts.looks));
  }

  private openBoard(): void {
    this.opened = true;
    const centre: Spot = { x: 50, y: 50 };
    this.stage.board.lineUp();
    this.stage.hud.setScore(0, 0);
    this.stage.pitch.focus(thirdOf(centre.y));
  }

  liveBoard(): Record<ManId, Spot> {
    return this.stage.board.snapshot();
  }

  rest(mp: MatchdayPossession, placed: Placement | null = null): void {
    const tell = laneOfTell(mp.effThreats, mp.poss.tell);
    this.still(
      mp.hand.map((u) => u.id),
      tell,
      { index: mp.index, side: mp.side, isBreak: mp.isBreak },
      null,
      placed ? this.runsFor(placed, mp.side === "you", tell) : [],
    );
  }

  fouled(mp: MatchdayPossession): void {
    const pill = { index: mp.index, side: mp.side, isBreak: mp.isBreak };
    this.still([], laneOfTell(mp.effThreats, mp.poss.tell), pill, this.thread.owner);
  }

  settled(mp: MatchdayPossession, goal = false): void {
    this.still(goal ? [] : mp.hand.map((u) => u.id), laneOfTell(mp.effThreats, mp.poss.intent), {
      index: mp.index,
      side: mp.side,
      isBreak: mp.isBreak,
    });
  }

  private runsFor(placed: Placement, attacking: boolean, tell: Lane): RunMark[] {
    const l = this.book.lattice;
    const { board } = this.stage;
    const men = placed.men.flatMap((m) => {
      const dot = l.slotDot[m.id];
      return dot ? [{ dot, lane: m.lane, late: m.late }] : [];
    });
    const { posts, sent } = postsOf(
      men,
      attacking,
      (placed.sent && l.slotDot[placed.sent]) || null,
    );
    const marks: RunMark[] = [];
    const [x, y] = postOf(tell, attacking);
    if (attacking) marks.push({ kind: "guarded", at: { x, y } });
    else {
      const from = board.spotOf(l.carrier[tell]);
      if (from) marks.push({ kind: "believed", from, to: { x, y: y - SHORT_OF_YOURS } });
    }
    for (const p of posts) {
      const from = board.spotOf(p.id);
      if (from) marks.push({ kind: "order", from, to: p });
    }
    const goes = sent ? board.spotOf(sent) : null;
    if (goes) marks.push({ kind: "order", from: goes, to: board.ballSpot, onBall: true });
    return marks;
  }

  restRecorded(p: PossessionRecord): void {
    this.still(
      p.boxMen.map((m) => m.id),
      laneOfTell(p.threats, p.tell),
      { index: p.index, side: p.side, isBreak: p.break === true },
    );
  }

  private still(
    slotIds: readonly string[],
    lane: Lane,
    pill: BadgeFacts,
    down: ManId | null = null,
    runs: readonly RunMark[] = [],
  ): void {
    const l = this.book.lattice;

    this.stage.board.runs.draw(runs);
    const cast: ManId[] = down ? [down] : [];
    for (const id of slotIds) {
      const dot = l.slotDot[id];
      if (dot) cast.push(dot);
    }
    const carrier = l.carrier[lane];
    cast.push(l.tackler[lane], carrier, l.yourGK, l.theirGK);
    this.stage.hud.badge({ text: badgeText(pill), side: pill.side, isBreak: pill.isBreak });
    this.stage.board.setCast(cast, thirdOf(this.stage.board.ballSpot.y), { mustInclude: carrier });
    this.stage.pitch.focus(thirdOf(this.stage.board.ballSpot.y));
    this.publishCastFocus(carrier);
  }

  private publishCastFocus(carrier: ManId): void {
    const g = globalThis as unknown as {
      __castFocusLog?: { total: number; carrierExcluded: number };
    };
    if (!g.__castFocusLog) g.__castFocusLog = { total: 0, carrierExcluded: 0 };
    const log = g.__castFocusLog;
    log.total++;
    if (this.stage.board.tierOf(carrier) !== 1) log.carrierExcluded++;
  }

  seedBoundary(prev: BoundaryFacts | null): void {
    this.prevBoundary = prev;
  }

  async lineUpFor(side: "you" | "them"): Promise<void> {
    const board = this.stage.board;
    board.setCast([], thirdOf(board.ballSpot.y), { close: true });
    board.setPlaced([]);
    await board.recover(side, true);
    await board.live.halt();
    this.thread = { ...this.thread, board: this.liveBoard() };
  }

  async play(record: PossessionRecord, hooks: PossessionHooks = {}): Promise<PlayedPossession> {
    this.stage.board.runs.draw([]);
    this.stage.hud.hush();

    const shown = this.shown?.index === record.index ? this.shown : null;
    this.shown = null;
    const kick = shown?.kick ?? this.fromTheSpot(record);
    const plan = this.compiled(record, shown?.thread ?? this.thread, kick, shown?.begun);
    await this.open(record, shown ? false : kick);

    this.prevBoundary = record;

    const before = shown?.reel;
    const reel = await this.film(plan, record, hooks, shown ? stopOf(plan, shown.stop) : 0);

    ledgers().tempo.push({
      poss: record.index,

      beats: reel.beats + (before?.beats ?? 0),
      at: before?.startedAt ?? reel.startedAt,
      playMs: reel.playMs + (before?.playMs ?? 0),
      seams: reel.seams,
    });
    foldPlanLedger(plan.ledger);
    publishSettle(this.stage.motion.log);

    await this.stage.board.live.halt();
    this.thread = advanceThread(this.thread, plan, this.liveBoard());
    this.stage.setPhase("still");

    return {
      plan,
      reel,
      score: this.stage.hud.score,
      kick,
      ending: endingOf(plan, this.cast.names),
    };
  }

  build(record: PossessionRecord): Promise<void> {
    return this.part(record, "break");
  }

  foul(record: PossessionRecord): Promise<void> {
    return this.part(record, "whistle");
  }

  private async part(record: PossessionRecord, stop: Stop): Promise<void> {
    const seen = this.shown?.index === record.index ? this.shown : null;
    const thread = seen?.thread ?? this.thread;
    const kick = seen?.kick ?? this.fromTheSpot(record);
    this.stage.board.runs.draw([]);
    this.stage.hud.hush();
    const whole = this.compiled(record, thread, kick);
    const beats = whole.beats.slice(0, stopOf(whole, stop));
    const from = seen ? stopOf(whole, seen.stop) : 0;
    if (beats.length <= from) return;
    await this.open(record, seen ? false : kick);
    const reel = await this.film({ ...whole, beats, seams: [] }, record, {}, from);
    await this.stage.board.live.halt();
    this.shown = {
      index: record.index,
      thread,
      kick,
      reel: {
        beats: reel.beats + (seen?.reel.beats ?? 0),
        startedAt: seen?.reel.startedAt ?? reel.startedAt,
        playMs: reel.playMs + (seen?.reel.playMs ?? 0),
      },
      stop,
      begun: stop === "whistle" ? { way: record.way, pattern: whole.pattern } : undefined,
    };
    this.thread = {
      ...thread,
      board: this.liveBoard(),
      owner: ownerAfter(beats, thread.owner),
    };
    this.stage.setPhase("still");
  }

  private fromTheSpot(record: PossessionRecord): boolean {
    return restoresLattice(this.prevBoundary, record);
  }

  private compiled(
    record: PossessionRecord,
    thread: BroadcastThread,
    kick: boolean,
    begun?: Begun,
  ): ScenePlan {
    try {
      return compilePossession(record, this.cast, thread, {
        seed: this.seed,
        kick,
        book: this.book,
        begun,
      });
    } catch (err) {
      ledgers().failures.push({
        poss: record.index,
        side: record.side,
        outcome: record.outcome,
        book: this.book.id,
        message: err instanceof Error ? err.message : String(err),
      });
      console.error(
        `the scene compiler refused possession ${record.index} (${record.side}, ` +
          `${record.outcome}) against book ${this.book.id}:`,
        err,
      );
      return {
        beats: [],
        seams: [],
        pattern: "refused",
        used: thread.used,
        ledger: EMPTY,
        keeper: this.cover(record),
      };
    }
  }

  private async open(record: PossessionRecord, kick: boolean): Promise<void> {
    const pill = badgeFacts(record);
    this.stage.setPhase("watch");
    this.stage.hud.badge({ text: badgeText(pill), side: pill.side, isBreak: pill.isBreak });

    if (kick) {
      await this.stage.board.recover(record.side);
      heard("whistle");
    }
  }

  private film(
    plan: ScenePlan,
    record: PossessionRecord,
    hooks: PossessionHooks,
    from: number,
  ): Promise<ReelResult> {
    const atk = record.side === "you";
    return playReel(
      plan,
      {
        board: this.stage.board,
        pitch: this.stage.pitch,
        motion: this.stage.motion,
        hud: this.stage.hud,
        sleep: this.sleep,
        sound: heard,

        theatre: this.stage.theatre,
        cover: this.stage.cover,
        onSeam: hooks.onSeam,
        onCrossing: (beat, ours, big) => {
          const turned = this.stage.hud.goal(ours);
          ledgers().crescendo.push({
            poss: record.index,
            beat,
            scoreYou: turned.you,
            scoreThem: turned.them,
            turnedAtCrossing: true,

            ceremonyMs: isOff("crescendo") ? 0 : stageAMs(plan),
            you: ours,
            big,
            tier: null,
            mob: 0,
            clutch: null,
            stages: [],
          });
        },
        onBeat: (entry) => {
          ledgers().beats.push(entry);
        },

        onCrescendo: (entry) => {
          const log = ledgers().crescendo;
          const at = log.findIndex((e) => e.poss === record.index && e.stages.length === 0);
          if (at < 0) return;
          log[at] = { ...log[at], ...entry, beat: log[at].beat };
        },
      },
      {
        atk,
        poss: record.index,
        big: record.big,
        orders: ordersOf(record, this.book.lattice, this.cast.names),
        from,
      },
    );
  }

  async restart(record: PossessionRecord, next?: "you" | "them"): Promise<void> {
    this.stage.board.setPlaced([]);
    const scene = compileRestart(record, this.cast, this.thread, {
      seed: this.seed,
      book: this.book,
      ...(next ? { next } : {}),
    });
    const { beats } = scene;
    if (beats.length === 0) return;
    this.stage.setPhase("watch");
    await playReel(
      {
        beats,
        seams: [],
        pattern: "restart",

        used: scene.thread.used,
        ledger: EMPTY,
        keeper: this.cover(record),
      },
      {
        board: this.stage.board,
        pitch: this.stage.pitch,
        motion: this.stage.motion,
        hud: this.stage.hud,
        theatre: this.stage.theatre,
        cover: this.stage.cover,
        sleep: this.sleep,
        sound: heard,
        onCrossing: () => undefined,
        onBeat: (entry) => ledgers().beats.push(entry),
        onCrescendo: () => undefined,
      },
      { atk: record.side === "you", poss: record.index, big: false },
    );

    await this.stage.board.live.halt();
    this.thread = { ...scene.thread, board: this.liveBoard() };
    this.stage.setPhase("still");
  }

  async breather(opts: { line: string; note: string; goal: boolean; poss: number }): Promise<void> {
    const board = this.stage.board;
    board.setCast([], thirdOf(board.ballSpot.y), { close: true });
    await this.stage.breather(opts);
    this.thread = { ...this.thread, board: this.liveBoard() };
  }

  minute(minute: number, label: string): number {
    return this.stage.hud.setMinute(minute, label);
  }

  private cover(record: PossessionRecord): ScenePlan["keeper"] {
    return keeperCover({
      eff: record.keeperEff,
      atk: record.attack,
      yourGK: this.book.lattice.yourGK,
      theirGK: this.book.lattice.theirGK,
    });
  }
}

const EMPTY = EMPTY_LEDGER;

interface BadgeFacts {
  readonly index: number;
  readonly side: "you" | "them";
  readonly isBreak: boolean;
}

function badgeFacts(p: PossessionRecord): BadgeFacts {
  return { index: p.index, side: p.side, isBreak: p.break === true };
}

function badgeText(mp: BadgeFacts): string {
  if (mp.isBreak) return mp.side === "you" ? "YOU BREAK" : "THEY BREAK";
  const of = SCHEDULED_POSSESSIONS + MAX_BREAKS;

  return `${mp.index + 1}/${of} — ${mp.side === "you" ? "YOU ATTACK" : "THEY ATTACK"}`;
}

export { GOAL, restartKindOf as restartKind };
