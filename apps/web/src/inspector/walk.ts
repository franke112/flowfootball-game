import { type HeaderRecord, type PossessionRecord, breakFlagOf } from "@flowfootball/core";
import {
  BOOK_7V7,
  EMPTY_LEDGER,
  type BoardState,
  type BoundCast,
  type Lattice,
  type ManId,
  type PatternBook,
  type PlanCtx,
  type SceneBeat,
  type ScenePlan,
  type Spot,
  advanceBoard,
  bindCast,
  bookForHeader,
  computeBreaks,
  openBoard,
  ownerAfter,
  planAttack,
  planDefend,
  restoresLattice,
} from "@flowfootball/broadcast";
import type { CorpusId, LoadedTranscript } from "./corpus";

export type Provenance = "recorded" | "re-derived" | "unrecorded";

export interface Moment {
  readonly at: number;

  readonly poss: number;
  readonly possAt: number;

  readonly beatAt: number;
  readonly beat: SceneBeat | null;

  readonly ms: number;

  readonly holdMs: number;

  readonly board: BoardState;

  readonly owner: ManId | null;
}

export interface WalkedPossession {
  readonly record: PossessionRecord;
  readonly plan: ScenePlan;

  readonly brk: boolean;
  readonly brkFrom: "recorded" | "reconstructed";

  readonly openBoard: BoardState;
  readonly openOwner: ManId | null;

  readonly firstMoment: number;
  readonly moments: number;
}

export interface Walked {
  readonly id: string;
  readonly corpus: CorpusId;
  readonly header: HeaderRecord;
  readonly book: PatternBook;
  readonly lattice: Lattice;
  readonly cast: BoundCast;
  readonly possessions: readonly WalkedPossession[];
  readonly moments: readonly Moment[];
  readonly totalMs: number;

  readonly refusals: readonly { readonly poss: number; readonly message: string }[];
}

function holdOf(b: SceneBeat): number {
  const base = b as { ms?: number; wait?: number; extra?: number };
  return (base.ms ?? 0) + (base.wait ?? 0) + (base.extra ?? 0);
}

export function bookOfTranscript(header: HeaderRecord, corpus: CorpusId): PatternBook {
  if (corpus === "7v7") return BOOK_7V7;
  const asked = bookForHeader(header);
  const complete =
    asked.attack.length > 0 &&
    asked.bank.length > 0 &&
    asked.defend.length > 0 &&
    asked.turnover.length > 0;
  return complete ? asked : BOOK_7V7;
}

const copyBoard = (b: BoardState): BoardState => {
  const out: Record<ManId, Spot> = {};
  for (const id of Object.keys(b)) out[id] = { x: b[id].x, y: b[id].y };
  return out;
};

export function walkTranscript(t: LoadedTranscript): Walked {
  const book = bookOfTranscript(t.header, t.corpus);
  const lattice = book.lattice;
  const cast = bindCast(t.header, t.poss, lattice);
  const reconstructed = computeBreaks(t.header, t.poss);

  const possessions: WalkedPossession[] = [];
  const moments: Moment[] = [];
  const refusals: { poss: number; message: string }[] = [];

  let board: BoardState = openBoard(lattice);
  let owner: ManId | null = null;
  let used: Readonly<Record<string, number>> = {};
  let ms = 0;

  for (let i = 0; i < t.poss.length; i++) {
    const p = t.poss[i];
    const flag = breakFlagOf(p);
    const brk = flag ?? reconstructed[i] === true;
    const openBoardState = copyBoard(board);
    const openOwnerState = owner;

    let plan: ScenePlan;
    try {
      const ctx: PlanCtx = {
        seed: t.header.seed,
        owner,

        kick: restoresLattice(t.poss[i - 1] ?? null, p),
        brk,
        names: cast.names,
        yourGK: cast.yourGK,
        theirGK: cast.theirGK,
        board,
        book,
        used,

        off: {},
      } as PlanCtx;
      plan = p.side === "you" ? planAttack(p, ctx) : planDefend(p, ctx);
    } catch (err) {
      refusals.push({ poss: p.index, message: err instanceof Error ? err.message : String(err) });
      plan = {
        beats: [],
        seams: [],
        pattern: "refused",
        used,
        ledger: EMPTY_LEDGER,
        keeper: null,
      } as unknown as ScenePlan;
    }

    const firstMoment = moments.length;

    let stepBoard = copyBoard(board);
    let stepOwner = owner;
    if (plan.beats.length === 0) {
      moments.push({
        at: moments.length,
        poss: p.index,
        possAt: i,
        beatAt: 0,
        beat: null,
        ms,
        holdMs: 0,
        board: copyBoard(stepBoard),
        owner: stepOwner,
      });
    }
    for (let k = 0; k < plan.beats.length; k++) {
      const b = plan.beats[k];
      const hold = holdOf(b);
      moments.push({
        at: moments.length,
        poss: p.index,
        possAt: i,
        beatAt: k,
        beat: b,
        ms,
        holdMs: hold,
        board: copyBoard(stepBoard),
        owner: stepOwner,
      });
      ms += hold;
      stepBoard = advanceBoard(stepBoard, [b], lattice, { recovered: false });
      stepOwner = ownerAfter([b], stepOwner);
    }

    possessions.push({
      record: p,
      plan,
      brk,
      brkFrom: flag === null ? "reconstructed" : "recorded",
      openBoard: openBoardState,
      openOwner: openOwnerState,
      firstMoment,
      moments: moments.length - firstMoment,
    });

    used = plan.used;
    owner = ownerAfter(plan.beats, owner);

    const nextPoss = t.poss[i + 1];
    board = advanceBoard(board, plan.beats, lattice, {
      recovered: nextPoss != null && restoresLattice(p, nextPoss),
    });
  }

  return {
    id: t.id,
    corpus: t.corpus,
    header: t.header,
    book,
    lattice,
    cast,
    possessions,
    moments,
    totalMs: ms,
    refusals,
  };
}

export function momentAtMs(w: Walked, at: number): number {
  if (w.moments.length === 0) return 0;
  let lo = 0;
  for (let i = 0; i < w.moments.length; i++) {
    if (w.moments[i].ms <= at) lo = i;
    else break;
  }
  return lo;
}
