export type {
  CareerPhase,
  CareerResult,
  CareerState,
  NewCareerOptions,
  OffseasonNews,
  Risen,
  SeasonSummary,
} from "./state";
export {
  careerIsComplete,
  careerXI,
  isTopTitle,
  runSeasons,
  titlesRunning,
  cloneState,
  divisionFixtures,
  divisionStandings,
  goldenBoot,
  isCareerError,
  newCareer,
  newGamePlus,
  opponentId,
  playingAtHome,
  positionOf,
  startingDivisions,
  takenNames,
  yourFixture,
  yourPosition,
} from "./state";

export * from "./story";
export type { LastDayGoal, LastDayNeeds } from "./last-day";
export { lastDay, lastDayLine } from "./last-day";

export type { Difficulty, DifficultyDials } from "./difficulty";
export {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  DIFFICULTY_LINE,
  dialledSignature,
  dialsOf,
  isDifficulty,
  tieredAdjust,
} from "./difficulty";

export type { CareerRevival, CareerRevivalOutcome } from "./save";
export {
  CAREER_REVIVE_AXIS,
  CAREER_SAVE_VERSION,
  MAX_REPAIRS_REPORTED,
  reviveCareer,
  serializeCareer,
} from "./save";

export type { CareerAxis } from "./constants";
export {
  ACADEMY_BASE_INTAKE,
  ACADEMY_EXTRA_CHANCE,
  ACADEMY_MAX_INTAKE,
  BOTTOM_DIVISION,
  CAREER_AXES,
  CLUBS_PER_DIVISION,
  COHESION_COST_DEPARTURE,
  COHESION_COST_SIGNING,
  COHESION_MAX,
  COHESION_PER_MATCH,
  COINS_DRAW,
  COINS_LOSS,
  COINS_WIN,
  DEALER_SALE_BONUS,
  DIVISIONS,
  POINTS_DRAW,
  POINTS_WIN,
  POSITION_PAYOUT,
  PROMOTED_PER_SEASON,
  RELEGATED_PER_SEASON,
  ROUNDS_PER_SEASON,
  SELL_FRACTION,
  STARTING_COHESION,
  STARTING_COINS,
  TOP_DIVISION,
  TRAIN_COST,
  TRAIN_PER_ROUND_CAP,
  TRAIN_XP,
  TRANSFER_PRICES,
  TREAT_COST,
  TREAT_FITNESS,
  clampCohesion,
  divisionMultiplier,
  isPayablePosition,
  matchPurse,
  seasonPurse,
} from "./constants";

export type { FarewellError } from "./farewell";
export { oneMoreYear, yearPrice } from "./farewell";

export type { Fixture, TableRow } from "./league";
export {
  applyResult,
  emptyTable,
  fixturesForSeason,
  paperGoals,
  paperSimFixture,
  paperStrength,
  tableOrder,
} from "./league";

export type { DerbyRail } from "./opponent";
export {
  derbyRailFor,
  identityOf,
  kitOf,
  opponentFor,
  opponentKeeperLevel,
  penSaverAt,
  strengthOf,
} from "./opponent";

export type { FormationError, MatchResult, SheetError } from "./season";
export {
  advanceRound,
  canFieldFormation,
  careerDeck,
  careerMatchConfig,
  dressingRoomIsAMachine,
  isFielded,
  matchSeed,
  resultFromSummary,
  rotateTiredLegs,
  seasonCalendar,
  setFormation,
  startNewSeason,
  suggestXI,
  swapMen,
  trySetFormation,
} from "./season";

export type { OffseasonOutcome } from "./offseason";
export {
  ACADEMY_MAX_AGE,
  ACADEMY_MIN_AGE,
  BAND_MINIMUM,
  squadIsWhole,
  DECLINE_AGE,
  DECLINE_P_MAX,
  DECLINE_P_PER_YEAR,
  OUTFIELD_MINIMUM,
  RETIRE_AGE,
  RETIRE_EARLY_AGE,
  RETIRE_EARLY_CHANCE,
  ACADEMY_CEILINGS,
  WONDERKID_RATE,
  runOffseason,
  thinnestNeed,
} from "./offseason";

export type { TrainingError } from "./training";
export { sessionsLeftThisRound, trainPlayer, trainable, treatPlayer } from "./training";

export type { Coach, CoachType } from "./coaches";
export {
  COACHES,
  COACH_BY_ID,
  COACH_SLOTS,
  DOC_DRAIN_RELIEF,
  YOUTH_AGE,
  YOUTH_XP_BONUS,
  coachById,
  coachTags,
  hasCoach,
} from "./coaches";
export type { AcademyError, AcademyStep } from "./academy";
export { ACADEMY_STEPS, academyStep, buildAcademy } from "./academy";
export type { GroundError, GroundStep } from "./ground";
export { GROUND_STEPS, buildGround, groundStep, groundTags } from "./ground";
export type { StaffError } from "./staff";
export { hireCoach, sackCoach, staffOf } from "./staff";

export type {
  CareerViolation,
  DriveFinding,
  DriveOptions,
  DrivePolicy,
  DrivePolicyName,
  DriveResult,
  DriveTally,
} from "./drive";
export {
  DRIVE_AXIS,
  DRIVE_POLICIES,
  DRIVE_POLICY_NAMES,
  careerViolations,
  driveCareer,
  drivePolicy,
  driveRound,
  driveSummer,
  firstDifference,
  playFixture,
  saveViolations,
} from "./drive";

export type { MarketError } from "./market";
export {
  buyPack,
  canPartWith,
  dismissPack,
  keepFromPack,
  marketOpen,
  playerPrice,
  releasePlayer,
  saleReceipt,
  feeCeiling,
  sellPlayer,
  sellValue,
} from "./market";
