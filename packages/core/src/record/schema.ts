import type { MatchdaySide } from "../types";
import type { MatchdayLogEntry } from "../engine/box";
import type { MarriedPlay } from "../engine/married";
import type {
  CornerBeatOutcome,
  CornerDelivery,
  CornerLane,
  CornerSource,
  FoulZone,
  FreeKickChoice,
  RulesProfile,
  SpotLane,
} from "../engine/setpiece";

export const SCHEMA_VERSION = 3;

export function schemaVersionOf(header: { schemaVersion?: number }): number {
  return header.schemaVersion ?? SCHEMA_VERSION;
}

export function breakFlagOf(p: PossessionRecord): boolean | null {
  return typeof p.break === "boolean" ? p.break : null;
}

export function rulesProfileOf(header: { rules?: RulesProfile }): RulesProfile {
  return header.rules ?? "v3";
}

export const PRODUCT_RULES: RulesProfile = "choices";

export type FoulRecord = {
  zone: FoulZone;
  offensive: boolean;

  restart: "quick" | "freekick" | "penalty" | null;
};

export type FreeKickRecord = {
  choice: FreeKickChoice;

  wall: number;
  quality: number | null;
  trueP: number | null;
  drawnPip: number | null;
  pipCount: number | null;
  goal: boolean;
  scorer: string | null;
};

export type PenaltyRecord = {
  quality: number;
  placement: SpotLane;
  dive: SpotLane;
  read: boolean;
  trueP: number;
  drawnPip: number;
  pipCount: number;
  goal: boolean;
  scorer: string | null;
};

export type CornerBeatRecord = {
  target: CornerLane;

  arriver: string | null;
  quality: number;

  claimed: boolean;
  trueP: number;
  drawnPip: number;
  pipCount: number;
  outcome: CornerBeatOutcome;
};

export type CornerRecord = {
  from: CornerSource;
  delivery: CornerDelivery;
  taker: string | null;
  quality: number;
  claimRange: CornerLane;
  first: CornerBeatRecord;

  second: CornerBeatRecord | null;
  goal: boolean;
  scorer: string | null;
};

export type RecordedCard = {
  id: string;
  band: string;
  value: number;
  playerName?: string;
  age?: number;
  style?: string;
};

export type HeaderRecord = {
  t: "header";

  schemaVersion?: number;
  yourName: string;
  opp: string;
  kickoff: MatchdaySide;
  seed: number;
  theirAttackStyle: string;
  theirDefenceStyle: string;
  theirAtkBase: number;
  theirDefBase: number;
  yourGK: { name: string; level: number; type?: string };

  theirGK: { name: string; level: number; type?: string };
  counterScale: number;
  counterMax: number;
  yourKit: string;
  theirKit: string;

  yourFormation?: string;
  formationTags?: { name: string; value: number }[];

  weather?: {
    kind: string;
    label: string;
    sky: string;
    lanes: { zone: string; value: number }[];
  };

  rules?: RulesProfile;

  deck: RecordedCard[];
  build: string;
};

export type PossessionRecord = {
  t: "poss";
  index: number;
  side: MatchdaySide;
  half: 1 | 2;
  attack: boolean;
  big: boolean;

  break?: boolean;

  tell: string;
  intent: string;

  cards: { id: string; band: string; value: number }[];

  threats: { id: string; label: string; zone: string; strength: number }[];

  boxMen: { id: string; name: string; zone: string; base: number }[];
  keeperEff: number;

  play: MarriedPlay;

  journey: {
    arrival: number;

    arrivalTags?: { name: string; value: number }[];
    duelP: number | null;
    duelWon: boolean | null;
    duelPip: number | null;
  };

  box: {
    trueP: number;
    shownBlend: number;
    drawnPip: number;
    pipCount: number;
    goal: boolean;
    scorer: string | null;
  } | null;

  foul?: FoulRecord;
  freeKick?: FreeKickRecord;
  penalty?: PenaltyRecord;

  corner?: CornerRecord;

  way?: string;

  called?: string[];
  outcome: "box" | "turnover" | "bank" | "fold";
  goal: boolean;

  scoredP: number;

  scorer: string | null;
  flagged: boolean;
  comments?: CommentEntry[];
  score: { you: number; them: number };
};

export type SubEvent = { off: string; on: string } | null;

export type HalfTimeRecord = {
  t: "halftime";
  score: { you: number; them: number };
  yourSub: SubEvent;
  theirSub: SubEvent;
};

export type FullTimeRecord = {
  t: "fulltime";
  score: { you: number; them: number };
  firstHalf: { you: number; them: number };
  secondHalf: { you: number; them: number };
  goals: MatchdayLogEntry[];
  reads: { right: number; total: number };
  flags: number[];

  xg: { you: number; them: number };
  comments?: CommentEntry[];
};

export type TranscriptRecord = HeaderRecord | PossessionRecord | HalfTimeRecord | FullTimeRecord;

export type CommentStage = "setup" | "reveal" | "halftime" | "fulltime";

export type Comment = {
  index: number;
  stage: CommentStage;
  text: string;

  ref?: string;
};

export type CommentEntry = { stage: CommentStage; text: string; ref?: string };
