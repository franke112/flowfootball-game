import type { Card } from "../types";
import {
  ackHalfTime,
  applyHalfTimeSub,
  currentPossession,
  fullTimeSummary,
  initMatchday,
  isFullTime,
  matchdayRollSeed,
  needsHalfTime,
} from "../engine/box";
import type { DefenderState } from "../types";
import {
  type MarriedPlay,
  type V3MatchConfig,
  deckInPlay,
  resolveMarriedPossession,
  wayTaken,
} from "../engine/married";
import { defaultPlay } from "../engine/match";
import { calledUp } from "./called";
import {
  SCHEMA_VERSION,
  type Comment,
  type CommentEntry,
  type SubEvent,
  type TranscriptRecord,
} from "./schema";

function subDiff(before: readonly DefenderState[], after: readonly DefenderState[]): SubEvent {
  for (let k = 0; k < before.length; k++) {
    const b = before[k];
    const a = after[k];
    if (!b || !a) continue;
    const bn = b.name ?? b.role;
    if (b.id !== a.id) return { off: bn, on: a.name ?? a.role };
    if (a.fresh > b.fresh + 1e-9) return { off: bn, on: `${bn} (fresh legs)` };
  }
  return null;
}

function commentEntry(c: Comment): CommentEntry {
  return c.ref ? { stage: c.stage, text: c.text, ref: c.ref } : { stage: c.stage, text: c.text };
}

export type BuildTranscriptOptions = {
  build?: string;

  yourSub?: string | null;

  formation?: string;
};

export function buildTranscript(
  config: V3MatchConfig,
  plays: readonly MarriedPlay[],
  flags: readonly number[] = [],
  comments: readonly Comment[] = [],
  opts: BuildTranscriptOptions = {},
): TranscriptRecord[] {
  const c = config.matchday;
  const build = opts.build ?? "dev";
  let state = initMatchday(c);
  const flagSet = new Set(flags);
  const records: TranscriptRecord[] = [];
  const formationTags = c.yourFormationTags ?? [];
  records.push({
    t: "header",
    schemaVersion: SCHEMA_VERSION,
    yourName: c.yourName,
    opp: c.oppName,
    kickoff: state.kickoff,
    seed: c.seed,
    theirAttackStyle: c.theirAttackStyle,
    theirDefenceStyle: c.theirDefenceStyle,
    theirAtkBase: c.theirAtkBase,
    theirDefBase: c.theirDefBase,
    yourGK: { name: c.yourGK.name, level: c.yourGK.level, type: c.yourGK.type },
    theirGK: { name: c.theirGK.name, level: c.theirGK.level, type: c.theirGK.type },
    counterScale: c.counterScale,
    counterMax: c.counterMax,
    yourKit: config.yourKit.name,
    theirKit: config.theirKit.name,
    ...(opts.formation ? { yourFormation: opts.formation } : {}),
    ...(formationTags.length
      ? { formationTags: formationTags.map((t) => ({ name: t.name, value: t.value })) }
      : {}),
    ...(c.weather
      ? {
          weather: {
            kind: c.weather.kind,
            label: c.weather.label,
            sky: c.weather.sky,
            lanes: c.weather.lanes.map((l) => ({ zone: l.zone, value: l.value })),
          },
        }
      : {}),

    ...(c.rules ? { rules: c.rules } : {}),
    deck: config.deck.map((card: Card) => ({
      id: card.id,
      band: card.band,
      value: card.value,
      ...(card.playerName ? { playerName: card.playerName } : {}),
      ...(card.playerAge === undefined ? {} : { age: card.playerAge }),
      ...(card.playerStyle ? { style: card.playerStyle } : {}),
    })),
    build,
  });

  let right = 0;
  let total = 0;
  let i = 0;
  let xgYou = 0;
  let xgThem = 0;
  while (!isFullTime(state)) {
    if (needsHalfTime(state)) {
      const before = state;
      state = applyHalfTimeSub(ackHalfTime(state), opts.yourSub);
      records.push({
        t: "halftime",
        score: { you: state.scoreYou, them: state.scoreThem },
        yourSub: subDiff(
          [...before.yourDef, ...before.yourAtk],
          [...state.yourDef, ...state.yourAtk],
        ),
        theirSub: subDiff(
          [...before.theirAtk, ...before.theirDef],
          [...state.theirAtk, ...state.theirDef],
        ),
      });
      continue;
    }
    const mp = currentPossession(state);
    if (!mp) break;
    const play = plays[i] ?? defaultPlay(mp.isAttackModel);
    const rollSeed = matchdayRollSeed(c.seed, mp.index);
    const { result, state: next } = resolveMarriedPossession(
      state,
      deckInPlay(config, state),
      play,
      rollSeed,
    );
    total += 1;
    if (mp.poss.tell === mp.poss.intent) right += 1;
    if (mp.side === "you") xgYou += result.scoredP;
    else xgThem += result.scoredP;

    const posComments = comments
      .filter((cm) => cm.index === mp.index && (cm.stage === "setup" || cm.stage === "reveal"))
      .map(commentEntry);
    records.push({
      t: "poss",
      index: mp.index,
      side: mp.side,
      half: mp.half,
      attack: mp.isAttackModel,
      big: mp.bigMoment,
      break: mp.isBreak,
      tell: mp.poss.tell,
      intent: mp.poss.intent,
      cards: result.hand.map((card) => ({ id: card.id, band: card.band, value: card.value })),
      threats: mp.effThreats.map((t) => ({
        id: t.id,
        label: t.label,
        zone: t.zone,
        strength: t.strength,
      })),
      boxMen: mp.hand.map((d) => ({
        id: d.id,
        name: d.name ?? d.role,
        zone: d.zone,
        base: d.base,
      })),
      keeperEff: mp.keeperEff,
      play,
      journey: {
        arrival: result.arrival,
        arrivalTags: result.arrivalTags.map((t) => ({ name: t.name, value: t.value })),
        duelP: result.duelP,
        duelWon: result.duelWon,
        duelPip: result.duelPip,
      },

      box: result.receipt,
      ...(result.setPiece
        ? {
            foul: result.setPiece.foul,
            ...(result.setPiece.freeKick ? { freeKick: result.setPiece.freeKick } : {}),
            ...(result.setPiece.penalty ? { penalty: result.setPiece.penalty } : {}),
          }
        : {}),

      ...(result.corner ? { corner: result.corner } : {}),
      ...wayTaken(state.cfg, mp, play, result),
      ...calledUp(state.cfg, play, result.hand),
      outcome: result.outcome,
      goal: result.goal,
      scoredP: result.scoredP,
      scorer: result.scorer,
      flagged: flagSet.has(mp.index),
      ...(posComments.length ? { comments: posComments } : {}),
      score: { you: next.scoreYou, them: next.scoreThem },
    });
    state = next;
    i += 1;
  }

  const ft = fullTimeSummary(state);
  const matchComments = comments
    .filter((cm) => cm.stage === "halftime" || cm.stage === "fulltime")
    .map(commentEntry);
  records.push({
    t: "fulltime",
    score: { you: ft.scoreYou, them: ft.scoreThem },
    firstHalf: ft.firstHalf,
    secondHalf: ft.secondHalf,
    goals: ft.goals,
    reads: { right, total },
    flags: [...flags].sort((a, b) => a - b),
    xg: { you: xgYou, them: xgThem },
    ...(matchComments.length ? { comments: matchComments } : {}),
  });
  return records;
}

export function transcriptToJSONL(records: readonly TranscriptRecord[]): string {
  return `${records.map((r) => JSON.stringify(r)).join("\n")}\n`;
}

export function runFilename(config: V3MatchConfig): string {
  const opp = config.matchday.oppShort.replace(/[^a-z0-9]/gi, "").toLowerCase() || "opp";
  return `v3-${opp}-seed${config.matchday.seed}.jsonl`;
}

export function parseTranscript(jsonl: string): TranscriptRecord[] {
  const lines = jsonl.split("\n").filter((l) => l.trim().length > 0);
  const out: TranscriptRecord[] = [];
  for (const line of lines) {
    const rec = JSON.parse(line) as TranscriptRecord;
    if (rec.t !== "header" && rec.t !== "poss" && rec.t !== "halftime" && rec.t !== "fulltime") {
      throw new Error(`unrecognised transcript record: ${JSON.stringify(rec)}`);
    }
    if (rec.t === "header") {
      const v = rec.schemaVersion ?? SCHEMA_VERSION;
      if (v > SCHEMA_VERSION) {
        throw new Error(`transcript schema v${v} is newer than this build (v${SCHEMA_VERSION})`);
      }
    }
    out.push(rec);
  }
  if (out.length === 0 || out[0].t !== "header") {
    throw new Error("transcript does not start with a header record");
  }
  return out;
}
