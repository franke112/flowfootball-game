import type {
  Allocation,
  Card,
  DefenderState,
  FormationTag,
  MatchdaySide,
  NumberTag,
  Player,
} from "../types";
import { hashSeed, makeRng, shuffle } from "../rng";
import { SP, CHOICES, V3 } from "./constants";
import {
  boxEdge,
  breakDuelP,
  buildArrival,
  duelPipOf,
  duelRule,
  journeyTags,
  savedCards,
} from "./duel";
import { bankOdds, bankScorer } from "./bank";
import {
  type CornerResolution,
  type FoulAward,
  type FreeKickChoice,
  type FreeKickResolution,
  type PenaltyResolution,
  type RulesProfile,
  chooseFreeKick,
  chooseWideFreeKick,
  cornerGoalP,
  deliveryCard,
  deliveryPreviewP,
  drawBoxFoul,
  drawCorner,
  drawFoul,
  foulChance,
  freeKickP,
  resolveCorner,
  resolveDirectFreeKick,
  resolvePenalty,
  resolvingBeat,
  setPieceBands,
  setPiecesLive,
  choicesLive,
  shortFreeKick,
  takerCard,
  targetCards,
} from "./setpiece";
import {
  type MatchdayConfig,
  type MatchdayLogEntry,
  type MatchdayPossession,
  type MatchdayResult,
  type MatchdayState,
  type PossessionArrival,
  boxOddsPreview,
  boxScored,
  boxScorer,
  changeMade,
  currentPossession,
  matchdayDirector,
  resolveMatchday,
  wayIn,
  withArrival,
  restLegs,
} from "./box";

export { V3 };

export function dealHand(deck: readonly Card[], seed: number, index: number): Card[] {
  return shuffle(deck, makeRng(hashSeed(seed, "v3deal", index))).slice(0, V3.HAND);
}

export type MarriedAttackPlay = {
  kind: "attack";

  build: string[];

  breakChoice: "push" | "bank";

  push: string[];

  boxAlloc: Allocation;

  fold?: boolean;

  freeKick?: FreeKickChoice;
};

export type MarriedDefendPlay = {
  kind: "defend";

  press: boolean;

  boxAlloc: Allocation;
};

export type MarriedPlay = MarriedAttackPlay | MarriedDefendPlay;

export type MarriedOutcome = "box" | "turnover" | "bank" | "fold";

export type VerdictReceipt = {
  trueP: number;
  shownBlend: number;
  drawnPip: number;
  pipCount: number;
  goal: boolean;
  scorer: string | null;
};

export type SetPieceOutcome = {
  foul: FoulAward;
  freeKick: FreeKickResolution | null;
  penalty: PenaltyResolution | null;
};

export type MarriedResult = {
  outcome: MarriedOutcome;

  hand: Card[];

  arrival: number;

  arrivalTags: NumberTag[];

  duelP: number | null;
  duelWon: boolean | null;

  duelPip: number | null;

  box: MatchdayResult | null;

  receipt: VerdictReceipt | null;

  setPiece: SetPieceOutcome | null;

  corner: CornerResolution | null;

  freeKickStrikeP: number | null;

  goal: boolean;

  scorer: string | null;

  scoredP: number;
};

export function wayTaken(
  cfg: { rules?: RulesProfile },
  mp: MatchdayPossession,
  play: MarriedPlay,
  result: MarriedResult,
): { way?: string } {
  if (play.kind !== "attack" || result.box === null) return {};
  const spent = new Set([...play.build, ...play.push]);
  const arrived = withArrival(mp, boxEdge(savedCards(result.hand, spent), result.arrival));
  const way = wayIn(cfg, arrived, play.boxAlloc);
  return way === null ? {} : { way };
}

export type V3Kit = { name: string; primary: string; secondary: string };

export type V3FormationMan = {
  id: string;
  num: number;
  name: string;

  row: 0 | 1 | 2 | 3;
  channel: "L" | "C" | "R";

  x: number;
};
export type V3Formation = V3FormationMan[];

const V3_ROW_OF = { DEF: 1, MID: 2, ATT: 3 } as const;
const channelOfX = (x: number): "L" | "C" | "R" => (x < 0.4 ? "L" : x > 0.6 ? "R" : "C");

const spreadX = (i: number, n: number): number => (i + 1) / (n + 1);

export function v3Formation(fielded: readonly Player[]): V3Formation {
  const gk = fielded.find((p) => p.pos === "GK") ?? null;
  const out: V3FormationMan[] = [];
  let num = 2;
  for (const band of ["DEF", "MID", "ATT"] as const) {
    const men = fielded.filter((p) => p.pos === band);
    men.forEach((p, i) => {
      const x = spreadX(i, men.length);
      out.push({
        id: p.id,
        num: num++,
        name: p.name,
        row: V3_ROW_OF[band],
        channel: channelOfX(x),
        x,
      });
    });
  }
  const gkMan: V3FormationMan = {
    id: gk?.id ?? "gk",
    num: 1,
    name: gk?.name ?? "Keeper",
    row: 0,
    channel: "C",
    x: 0.5,
  };
  return [gkMan, ...out];
}

export function v3OpponentFormation(
  shape: { def: number; mid: number; att: number } = { def: 4, mid: 4, att: 2 },
): V3Formation {
  const rows: Array<{ row: 1 | 2 | 3; label: string; n: number }> = [
    { row: 1, label: "Defender", n: shape.def },
    { row: 2, label: "Midfielder", n: shape.mid },
    { row: 3, label: "Forward", n: shape.att },
  ];
  const out: V3FormationMan[] = [];
  let num = 2;
  for (const r of rows) {
    for (let i = 0; i < r.n; i++) {
      const x = spreadX(i, r.n);
      out.push({
        id: `opp-${r.row}-${i}`,
        num: num++,
        name: r.label,
        row: r.row,
        channel: channelOfX(x),
        x,
      });
    }
  }
  return [{ id: "opp-gk", num: 1, name: "Keeper", row: 0, channel: "C", x: 0.5 }, ...out];
}

export type V3MatchConfig = {
  matchday: MatchdayConfig;
  deck: Card[];

  benchDeck?: Card[];
  yourKit: V3Kit;
  theirKit: V3Kit;
  yourShape: V3Formation;
  theirShape: V3Formation;
};

export function deckInPlay(cfg: V3MatchConfig, state: MatchdayState): Card[] {
  const bench = cfg.benchDeck;
  const change = bench ? changeMade(state) : null;
  if (!bench || !change) return cfg.deck;
  const of = (cards: readonly Card[], name: string | undefined): Card[] => {
    const id = cards.find((c) => c.playerName === name)?.playerId;
    return id === undefined ? [] : cards.filter((c) => c.playerId === id);
  };
  const gone = of(cfg.deck, change.off.name);
  const come = of(bench, change.on.name);
  if (gone.length !== come.length) return cfg.deck;
  return cfg.deck.map((c) => {
    const i = gone.indexOf(c);
    return i < 0 ? c : come[i];
  });
}

const pickCards = (hand: readonly Card[], ids: readonly string[]): Card[] => {
  const set = new Set(ids);
  return hand.filter((c) => set.has(c.id));
};

const formationTagsOf = (state: MatchdayState): readonly FormationTag[] | undefined =>
  state.cfg.yourFormationTags;

function pressLegs(line: readonly DefenderState[]): DefenderState[] {
  return line.map((u) => ({ ...u, fresh: Math.max(0, u.fresh - V3.PRESS_FATIGUE) }));
}

export function pressCost(cfg: Pick<MatchdayConfig, "house">): number {
  return CHOICES.PRESS_LEGS * (cfg.house?.legs?.cost ?? 1);
}

function afterPress(
  state: MatchdayState,
  mp: MatchdayPossession,
  after: readonly DefenderState[],
  rested: boolean,
): DefenderState[] {
  const man = pressMan(state, mp);
  if (!man) return pressLegs(after);
  const was = state.yourDef.find((u) => u.id === man.id)?.fresh ?? 1;
  return after.map((u) =>
    u.id === man.id
      ? { ...u, fresh: Math.max(0, (rested ? u.fresh : was) - pressCost(state.cfg)) }
      : u,
  );
}

export function reachOdds(cfg: { rules?: RulesProfile }, press: boolean): number {
  const cut = choicesLive(cfg) ? CHOICES.PRESS_CUT : V3.PRESS_CUT;
  return Math.max(V3.THEIR_REACH_LO, V3.THEIR_REACH_BASE - (press ? cut : 0));
}

export function arriveOdds(cfg: { rules?: RulesProfile }, press: boolean): number {
  const reach = reachOdds(cfg, press);
  return setPiecesLive(cfg) ? reach + (1 - reach) * foulChance(reach, press) : reach;
}

function advanceNonBox(
  state: MatchdayState,
  mp: MatchdayPossession,
  o: {
    goal: boolean;
    scorer: string | null;
    forward: number;
    pressFatigue?: boolean;

    crossed?: boolean;
  },
): MatchdayState {
  const dir = matchdayDirector(state, mp.side, {
    goal: o.goal,
    attackerForward: o.forward,
    isBreak: mp.isBreak,
    bigMoment: mp.bigMoment,
  });
  const legs = restLegs(state);

  const yourDef = o.pressFatigue ? afterPress(state, mp, legs.yourDef, true) : legs.yourDef;
  const scoreYou = state.scoreYou + (o.goal && mp.side === "you" ? 1 : 0);
  const scoreThem = state.scoreThem + (o.goal && mp.side === "them" ? 1 : 0);
  const log: MatchdayLogEntry = {
    index: mp.index,
    side: mp.side,
    half: mp.half,
    scorer: o.scorer,
    goal: o.goal,
    big: mp.bigMoment,
    counterActive: mp.counterActive,
    scoreYou,
    scoreThem,
  };
  return {
    ...state,
    index: state.index + 1,
    sched: mp.isBreak ? state.sched : state.sched + 1,
    queue: dir.counterOut,
    refractory: dir.refractory,
    bigArmed: dir.bigArmed,
    crossesTaken: o.crossed
      ? { ...state.crossesTaken, [mp.side]: state.crossesTaken[mp.side] + 1 }
      : state.crossesTaken,
    breaks: dir.breaks,
    breaksThisHalf: dir.breaksThisHalf,
    ...legs,
    yourDef,
    scoreYou,
    scoreThem,
    log: [...state.log, log],
  };
}

function boxReceipt(box: MatchdayResult): VerdictReceipt {
  return {
    trueP: box.odds.trueP,
    shownBlend: box.odds.breakdown.blend,
    drawnPip: box.drawnPip,
    pipCount: box.pipCount,
    goal: box.goal,
    scorer: box.scorer,
  };
}

function setPieceReceipt(v: {
  trueP: number;
  drawnPip: number;
  pipCount: number;
  goal: boolean;
  scorer: string | null;
}): VerdictReceipt {
  return {
    trueP: v.trueP,
    shownBlend: v.trueP,
    drawnPip: v.drawnPip,
    pipCount: v.pipCount,
    goal: v.goal,
    scorer: v.scorer,
  };
}

function boxScoredP(box: MatchdayResult): number {
  return box.corner ? 1 - (1 - box.odds.trueP) * (1 - cornerGoalP(box.corner)) : box.odds.trueP;
}

function boxOut(box: MatchdayResult): {
  box: MatchdayResult;
  receipt: VerdictReceipt;
  corner: CornerResolution | null;
  freeKickStrikeP: number | null;
  goal: boolean;
  scorer: string | null;
  scoredP: number;
} {
  return {
    box,

    receipt: boxReceipt(box),
    corner: box.corner,

    freeKickStrikeP: null,
    goal: boxScored(box),
    scorer: boxScorer(box),
    scoredP: boxScoredP(box),
  };
}

function shortEdge(arr: PossessionArrival, live: boolean): PossessionArrival {
  if (live) return { ...arr, set: CHOICES.FK_SET };
  return { ...arr, handEdge: Math.min(V3.EDGE_CAP, arr.handEdge + SP.SHORT_EDGE) };
}

function resolveAttack(
  state: MatchdayState,
  mp: MatchdayPossession,
  deck: readonly Card[],
  play: MarriedAttackPlay,
  rollSeed: number,
): { result: MarriedResult; state: MatchdayState } {
  const hand = dealHand(deck, state.cfg.seed, mp.index);
  const theirDef = state.cfg.theirDefBase;
  const fTags = formationTagsOf(state);
  const arrivalTags = [...journeyTags(fTags, "build"), ...journeyTags(fTags, "arrival")];

  if (play.fold) {
    return {
      result: {
        outcome: "fold",
        hand,
        arrival: 0,
        arrivalTags: [],
        duelP: null,
        duelWon: null,
        duelPip: null,
        box: null,
        receipt: null,
        setPiece: null,
        corner: null,
        freeKickStrikeP: null,
        goal: false,
        scorer: null,
        scoredP: 0,
      },
      state: advanceNonBox(state, mp, { goal: false, scorer: null, forward: 0 }),
    };
  }

  const rule = duelRule(state.cfg);
  const arrival = buildArrival(pickCards(hand, play.build), theirDef, 0, fTags, rule);
  const committed = new Set(play.build);

  if (play.breakChoice === "bank") {
    const saved = savedCards(hand, committed);

    const p = bankOdds(state, saved, arrival).p;
    const goal = makeRng(hashSeed(rollSeed, "v3bank")).next() < p;
    const scorer = goal ? bankScorer(saved) : null;
    return {
      result: {
        outcome: "bank",
        hand,
        arrival,
        arrivalTags,
        duelP: null,
        duelWon: null,
        duelPip: null,
        box: null,
        receipt: null,
        setPiece: null,
        corner: null,
        freeKickStrikeP: null,
        goal,
        scorer,
        scoredP: p,
      },
      state: advanceNonBox(state, mp, {
        goal,
        scorer,
        forward: 0,
        crossed: true,
      }),
    };
  }

  const pushCards = pickCards(hand, play.push);
  for (const id of play.push) committed.add(id);
  const duelP = breakDuelP(pushCards, arrival, theirDef, 0, rule);
  const duelRoll = makeRng(hashSeed(rollSeed, "v3duel")).next();
  const duelWon = duelRoll < duelP;

  const duelPip = duelPipOf(duelP, duelWon, hashSeed(rollSeed, "v3duelpip"));
  const forward = play.build.length + play.push.length;
  const saved = savedCards(hand, committed);
  const rules = setPiecesLive(state.cfg);
  const bands = setPieceBands(state.cfg);

  const arr: PossessionArrival = boxEdge(saved, arrival);
  const journey = { hand, arrival, arrivalTags, duelP, duelPip };
  const keeperLevel = state.cfg.theirGK.level;

  const cornerIn: CornerResolution | null =
    rules && drawCorner(rollSeed, bands.corner)
      ? resolveCorner(rollSeed, { saved, keeperLevel })
      : null;

  if (!duelWon) {
    const foul = rules ? drawFoul(rollSeed, { contestP: duelP, arrival }) : null;

    if (foul?.restart === "quick") {
      const { result: box, state: next } = resolveMatchday(
        state,
        play.boxAlloc,
        rollSeed,
        arr,
        cornerIn,
      );
      return {
        result: {
          outcome: "box",
          ...journey,
          duelWon: false,
          ...boxOut(box),
          setPiece: { foul, freeKick: null, penalty: null },
        },
        state: next,
      };
    }

    if (foul?.restart === "freekick") {
      const live = choicesLive(state.cfg);
      const shortArr = shortEdge(arr, live);
      const shortP = boxOddsPreview(state, play.boxAlloc, shortArr).breakdown.blend;

      const wide = wideRung(mp);
      const strikeP = wide
        ? deliveryPreviewP({
            delivery: deliveryCard(saved)?.value ?? 0,
            target: targetCards(saved)[0]?.value ?? 0,
            keeperLevel,
            from: "wide",
            live,
          })
        : freeKickP(takerCard(saved)?.value ?? 0, keeperLevel, live);

      const menu: FreeKickChoice[] = wide ? ["delivery", "short"] : ["direct", "short"];
      const priced = wide ? chooseWideFreeKick(strikeP, shortP) : chooseFreeKick(strikeP, shortP);
      const choice = play.freeKick && menu.includes(play.freeKick) ? play.freeKick : priced;

      const offer = strikeP;

      if (choice === "short") {
        const { result: box, state: next } = resolveMatchday(
          state,
          play.boxAlloc,
          rollSeed,
          shortArr,
          cornerIn,
        );
        return {
          result: {
            outcome: "box",
            ...journey,
            duelWon: false,
            ...boxOut(box),
            setPiece: { foul, freeKick: shortFreeKick(rollSeed), penalty: null },
            freeKickStrikeP: offer,
          },
          state: next,
        };
      }

      if (choice === "delivery") {
        const swing = resolveCorner(rollSeed, { saved, keeperLevel, from: "wide", live });
        const beat = resolvingBeat(swing);
        return {
          result: {
            outcome: "box",
            ...journey,
            duelWon: false,
            box: null,
            receipt: setPieceReceipt({
              trueP: beat.trueP,
              drawnPip: beat.drawnPip,
              pipCount: beat.pipCount,
              goal: swing.goal,
              scorer: swing.scorer,
            }),
            setPiece: {
              foul,
              freeKick: { ...shortFreeKick(rollSeed), choice: "delivery" },
              penalty: null,
            },
            corner: swing,
            freeKickStrikeP: offer,
            goal: swing.goal,
            scorer: swing.scorer,
            scoredP: cornerGoalP(swing),
          },
          state: advanceNonBox(state, mp, {
            goal: swing.goal,
            scorer: swing.scorer,
            forward,
          }),
        };
      }

      const fk = resolveDirectFreeKick(rollSeed, { saved, keeperLevel, live });
      return {
        result: {
          outcome: "box",
          ...journey,
          duelWon: false,
          box: null,
          receipt: setPieceReceipt({
            trueP: fk.trueP ?? 0,
            drawnPip: fk.drawnPip ?? 0,
            pipCount: fk.pipCount ?? 1,
            goal: fk.goal,
            scorer: fk.scorer,
          }),
          setPiece: { foul, freeKick: fk, penalty: null },
          corner: null,
          freeKickStrikeP: offer,
          goal: fk.goal,
          scorer: fk.scorer,
          scoredP: fk.trueP ?? 0,
        },
        state: advanceNonBox(state, mp, { goal: fk.goal, scorer: fk.scorer, forward }),
      };
    }

    return {
      result: {
        outcome: "turnover",
        ...journey,
        duelWon: false,
        box: null,
        receipt: null,
        setPiece: foul ? { foul, freeKick: null, penalty: null } : null,
        corner: null,
        freeKickStrikeP: null,
        goal: false,
        scorer: null,
        scoredP: 0,
      },
      state: advanceNonBox(state, mp, { goal: false, scorer: null, forward }),
    };
  }

  const boxFoul = rules ? drawBoxFoul(rollSeed, false, bands.penalty) : null;
  if (boxFoul?.restart === "penalty") {
    const pen = resolvePenalty(rollSeed, { saved, keeperLevel: state.cfg.theirGK.level });
    return {
      result: {
        outcome: "box",
        ...journey,
        duelWon: true,
        box: null,
        receipt: setPieceReceipt(pen),
        setPiece: { foul: boxFoul, freeKick: null, penalty: pen },
        corner: null,
        freeKickStrikeP: null,
        goal: pen.goal,
        scorer: pen.scorer,
        scoredP: pen.trueP,
      },
      state: advanceNonBox(state, mp, { goal: pen.goal, scorer: pen.scorer, forward }),
    };
  }

  const { result: box, state: next } = resolveMatchday(
    state,
    play.boxAlloc,
    rollSeed,
    arr,
    cornerIn,
  );
  return {
    result: {
      outcome: "box",
      ...journey,
      duelWon: true,
      ...boxOut(box),
      setPiece: boxFoul ? { foul: boxFoul, freeKick: null, penalty: null } : null,
    },
    state: next,
  };
}

function wideRung(mp: MatchdayPossession): boolean {
  return mp.effThreats.find((t) => t.id === mp.poss.tell)?.zone === "LEFT";
}

function theirScorer(state: MatchdayState, mp: MatchdayPossession): string {
  return mp.oppEntities.find((e) => e.id === mp.poss.intent)?.role ?? state.cfg.oppShort;
}

export function pressMan(state: MatchdayState, mp: MatchdayPossession): DefenderState | null {
  if (mp.isAttackModel || !choicesLive(state.cfg)) return null;
  return mp.hand.find((u) => u.zone === "EDGE") ?? mp.hand[0] ?? null;
}

export function allocAsPlayed(
  state: MatchdayState,
  mp: MatchdayPossession,
  play: MarriedDefendPlay,
): Allocation {
  const gone = play.press ? pressMan(state, mp) : null;
  return gone ? { ...play.boxAlloc, [gone.id]: null } : play.boxAlloc;
}

function resolveDefend(
  state: MatchdayState,
  mp: MatchdayPossession,
  asked: MarriedDefendPlay,
  rollSeed: number,
): { result: MarriedResult; state: MatchdayState } {
  const play = { ...asked, boxAlloc: allocAsPlayed(state, mp, asked) };
  const reachP = reachOdds(state.cfg, play.press);
  const reached = makeRng(hashSeed(rollSeed, "v3reach")).next() < reachP;
  const rules = setPiecesLive(state.cfg);
  const bands = setPieceBands(state.cfg);
  const journey = {
    hand: [] as Card[],
    arrival: 0,
    arrivalTags: [] as NumberTag[],
    duelP: reachP,
    duelPip: null,
  };

  const arr: PossessionArrival = {
    handEdge: 0,
    shape: mp.bigMoment ? { name: "Settled build-up", value: 1 } : null,
  };

  const cornerIn: CornerResolution | null =
    rules && drawCorner(rollSeed, bands.corner)
      ? resolveCorner(rollSeed, {
          saved: [],
          keeperLevel: state.cfg.yourGK.level,
          cast: mp.oppEntities.map((e) => e.role),
          quality: SP.PEN_NEUTRAL_QUALITY,
        })
      : null;

  if (!reached) {
    const foul = rules
      ? drawFoul(rollSeed, { contestP: reachP, lunge: play.press, arrival: 0 })
      : null;
    if (foul?.restart === "quick") {
      const { result: box, state: boxed } = resolveMatchday(
        state,
        play.boxAlloc,
        rollSeed,
        arr,
        cornerIn,
      );
      const next = play.press
        ? { ...boxed, yourDef: afterPress(state, mp, boxed.yourDef, false) }
        : boxed;
      return {
        result: {
          ...journey,
          outcome: "box",
          duelWon: false,
          ...boxOut(box),
          setPiece: { foul, freeKick: null, penalty: null },
        },
        state: next,
      };
    }
    return {
      result: {
        ...journey,
        outcome: "turnover",
        duelWon: false,
        box: null,
        receipt: null,
        setPiece: foul ? { foul, freeKick: null, penalty: null } : null,
        corner: null,
        freeKickStrikeP: null,
        goal: false,
        scorer: null,
        scoredP: 0,
      },
      state: advanceNonBox(state, mp, {
        goal: false,
        scorer: null,

        forward:
          play.press && pressMan(state, mp)
            ? Math.max(mp.oppForward, CHOICES.PRESS_BREAK)
            : mp.oppForward,
        pressFatigue: play.press,
      }),
    };
  }

  const boxFoul = rules ? drawBoxFoul(rollSeed, play.press, bands.penalty) : null;
  if (boxFoul?.restart === "penalty") {
    const pen = resolvePenalty(rollSeed, {
      saved: [],
      keeperLevel: state.cfg.yourGK.level,
      scorer: theirScorer(state, mp),
      quality: SP.PEN_NEUTRAL_QUALITY,
    });
    return {
      result: {
        ...journey,
        outcome: "box",
        duelWon: true,
        box: null,
        receipt: setPieceReceipt(pen),
        setPiece: { foul: boxFoul, freeKick: null, penalty: pen },
        corner: null,
        freeKickStrikeP: null,
        goal: pen.goal,
        scorer: pen.scorer,
        scoredP: pen.trueP,
      },
      state: advanceNonBox(state, mp, {
        goal: pen.goal,
        scorer: pen.scorer,
        forward: mp.oppForward,
        pressFatigue: play.press,
      }),
    };
  }

  const { result: box, state: boxed } = resolveMatchday(
    state,
    play.boxAlloc,
    rollSeed,
    arr,
    cornerIn,
  );

  const next = play.press
    ? { ...boxed, yourDef: afterPress(state, mp, boxed.yourDef, false) }
    : boxed;
  return {
    result: {
      ...journey,
      outcome: "box",
      duelWon: true,
      ...boxOut(box),
      setPiece: boxFoul ? { foul: boxFoul, freeKick: null, penalty: null } : null,
    },
    state: next,
  };
}

export type PushGoalOdds = {
  readonly duelP: number;

  readonly boxP: number;

  readonly goalP: number;

  readonly arrival: number;
};

export type PushGoalInput = {
  readonly hand: readonly Card[];

  readonly build: readonly string[];

  readonly push: readonly string[];

  readonly boxAlloc: Allocation;
};

export function pushGoalOdds(state: MatchdayState, input: PushGoalInput): PushGoalOdds {
  const mp = currentPossession(state);
  if (!mp) throw new Error("pushGoalOdds called at full time");
  const theirDef = state.cfg.theirDefBase;
  const fTags = formationTagsOf(state);
  const buildIds = new Set(input.build);
  const rule = duelRule(state.cfg);
  const arrival = buildArrival(pickCards(input.hand, input.build), theirDef, 0, fTags, rule);
  const duelP = breakDuelP(pickCards(input.hand, input.push), arrival, theirDef, 0, rule);
  const committed = new Set(buildIds);
  for (const id of input.push) committed.add(id);
  const boxP = boxOddsPreview(
    state,
    input.boxAlloc,
    boxEdge(savedCards(input.hand, committed), arrival),
  ).breakdown.blend;
  return { duelP, boxP, goalP: duelP * boxP, arrival };
}

export function pushCeiling(
  state: MatchdayState,
  input: Omit<PushGoalInput, "boxAlloc">,
): { odds: PushGoalOdds; alloc: Allocation } {
  const mp = currentPossession(state);
  if (!mp) throw new Error("pushCeiling called at full time");
  const spots = [null, ...mp.effThreats.map((t) => t.id)];
  let placements: Allocation[] = [{}];
  for (const man of mp.hand)
    placements = placements.flatMap((a) => spots.map((spot) => ({ ...a, [man.id]: spot })));
  let best: { odds: PushGoalOdds; alloc: Allocation } | null = null;
  for (const alloc of placements) {
    const odds = pushGoalOdds(state, { ...input, boxAlloc: alloc });
    if (!best || odds.goalP > best.odds.goalP) best = { odds, alloc };
  }
  if (!best) throw new Error("pushCeiling found no placement");
  return best;
}

export function bestPushGoal(
  state: MatchdayState,
  input: Omit<PushGoalInput, "push">,
): { odds: PushGoalOdds; ids: string[] } {
  const buildIds = new Set(input.build);
  const remaining = savedCards(input.hand, buildIds);
  let bestIds: string[] = [];
  let best = pushGoalOdds(state, { ...input, push: [] });
  const walk = (start: number, chosen: string[]): void => {
    if (chosen.length > 0) {
      const odds = pushGoalOdds(state, { ...input, push: chosen });
      if (odds.goalP > best.goalP) {
        best = odds;
        bestIds = [...chosen];
      }
    }
    if (chosen.length === V3.MAX_COMMIT) return;
    for (let i = start; i < remaining.length; i++) walk(i + 1, [...chosen, remaining[i].id]);
  };
  walk(0, []);
  return { odds: best, ids: bestIds };
}

export function resolveMarriedPossession(
  state: MatchdayState,
  deck: readonly Card[],
  play: MarriedPlay,
  rollSeed: number,
): { result: MarriedResult; state: MatchdayState } {
  const mp = currentPossession(state);
  if (!mp) throw new Error("resolveMarriedPossession called at full time");
  if (mp.isAttackModel) {
    if (play.kind !== "attack") throw new Error("attack possession needs an attack play");
    return resolveAttack(state, mp, deck, play, rollSeed);
  }
  if (play.kind !== "defend") throw new Error("defence possession needs a defend play");
  return resolveDefend(state, mp, play, rollSeed);
}

export function possessionSide(mp: MatchdayPossession): MatchdaySide {
  return mp.side;
}

export type PlayError =
  | "BUILD_OVER_COMMIT"
  | "PUSH_OVER_COMMIT"
  | "CARD_COMMITTED_TWICE"
  | "CARD_NOT_IN_HAND"
  | "PUSH_ON_A_BANK";

export function validatePlay(play: MarriedPlay, hand: readonly Card[]): PlayError[] {
  if (play.kind !== "attack") return [];
  const errs: PlayError[] = [];
  if (play.fold) return errs;
  if (play.build.length > V3.MAX_COMMIT) errs.push("BUILD_OVER_COMMIT");
  if (play.push.length > V3.MAX_COMMIT) errs.push("PUSH_OVER_COMMIT");
  if (play.breakChoice === "bank" && play.push.length > 0) errs.push("PUSH_ON_A_BANK");
  const seen = new Set<string>();
  const inHand = new Set(hand.map((c) => c.id));
  for (const id of [...play.build, ...play.push]) {
    if (seen.has(id)) errs.push("CARD_COMMITTED_TWICE");
    seen.add(id);
    if (hand.length > 0 && !inHand.has(id)) errs.push("CARD_NOT_IN_HAND");
  }
  return errs;
}

export function isLegalPlay(play: MarriedPlay, hand: readonly Card[]): boolean {
  return validatePlay(play, hand).length === 0;
}
