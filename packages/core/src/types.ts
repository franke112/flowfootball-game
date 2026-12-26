export type Band = "DEF" | "MID" | "ATT";

export type Position = Band | "GK";

export type SubPosition = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST";

export type GkType = "STOPPER" | "COMMANDER" | "PENSAVER";

export type PlayStyle =
  | "ANCHOR"
  | "BALL_PLAYER"
  | "WARHORSE"
  | "ENFORCER"
  | "HONEST_PRO"
  | "ENGINE"
  | "METRONOME"
  | "MAVERICK"
  | "DESTROYER"
  | "FORWARD"
  | "POACHER"
  | "TARGET_MAN"
  | "FLYER";

export type Player = {
  id: string;
  name: string;

  pos: Position;

  subPos?: SubPosition;

  level: number;

  potential: number;

  ceiling: number;
  age: number;
  xp: number;

  fitness: number;

  gkType?: GkType;

  style?: PlayStyle;

  faceId?: string;
};

export type Lineup = { gk: string; out: string[] };

export type CardBand = Band | "CLUB";

export const CLUB_CARD_NAME = "The dressing room";

export type Card = {
  id: string;
  band: CardBand;

  value: number;
  playerId?: string;
  playerName?: string;

  playerAge?: number;
  playerStyle?: PlayStyle;
};

export type PhaseName = "BUILD" | "BREAK" | "FINISH";
export type Role = "attack" | "defend";

export type Zone = string;

export type BoxZone = "LEFT" | "CENTRE" | "EDGE";

export type Threat = {
  id: string;
  label: string;
  zone: Zone;
  strength: number;
  funnels: { to: string; amount: number }[];

  from?: Zone;
};

export type HouseRule = {
  legs?: { cost: number; rest: number };

  startFresh?: { you?: number; them?: number };

  star?: { name: string; zone: BoxZone; value: number };

  memory?: number;
};

export type Answer = {
  id: string;
  label: string;
  zone: Zone;
  value: number;
};

export type Allocation = Record<string, string | null>;

export type AllocationParams = {
  offZone: number;

  link: number;

  funnelFires: "engage" | "neutralize";

  crowd?: number;

  pile?: number;
};

export type ThreatOutcome = {
  id: string;
  coverage: number;
  effectiveStrength: number;
  firesFunnel: boolean;
  stopped: boolean;
  margin: number;
};

export type AllocationOutcome = {
  threats: ThreatOutcome[];

  danger: number;
  breachId: string | null;
};

export type OddsParams = {
  readLeverage: number;
  tellReliability: number;
  intentSharp: number;
  depletion: number;
  restRestore: number;
  freshMin: number;
  clampLo: number;
  clampHi: number;
  sideWeight: number;
  dangerScale: number;
  psychCurve: number;
  ordLo: number;
  ordHi: number;
  bigIntensity: number;

  crowd?: number;
  pile?: number;
  link?: number;
  second?: number;
};

export type DefenderState = {
  id: string;
  role: string;
  zone: string;
  base: number;
  fresh: number;

  name?: string;
};

export type IntentPossession = {
  index: number;
  threats: Threat[];
  intent: string;
  tell: string;
  push: number;
  big: boolean;
};

export type PossessionOdds = {
  pGoal: number;
  chanceStrength: number;
  intentResidual: number;
  sideResidual: number;
  residual: Record<string, number>;
};

export type AttackOdds = {
  pGoal: number;
  chanceStrength: number;
  softOpening: number;
  intentOpening: number;
  opening: Record<string, number>;
};

export type OddsBreakdown = {
  blend: number;
  posterior: Record<string, number>;
  holds: { p: number; odds: number };
  wrongFooted: { p: number; odds: number };
};

export type DefenseStyle = "COUNTER" | "DIRECT" | "OVERLOAD";

export type AttackStyle = "LOWBLOCK" | "HIGHPRESS" | "MIDBLOCK";

export type NumberTag = { name: string; value: number };

export type TaggedUnit = {
  id: string;
  base: number;
  tags: NumberTag[];
  eff: number;
};

export type MatchdaySide = "you" | "them";

export type NamedUnit = { id: string; name: string; role: string; zone: string; base: number };

export type KeeperProfile = {
  name: string;

  level: number;
  type?: GkType;
};

export type SpendStyle = {
  label: string;
  baseCommit: number;
  recovery: number;
  subBelow: number;
};

export type FormationName = "4-4-2" | "4-3-3" | "3-5-2" | "4-2-3-1" | "5-3-2";

export type FormationTagTarget =
  | { kind: "lane"; phase: "atk" | "def"; zone: BoxZone }
  | { kind: "build" }
  | { kind: "arrival" };

export type FormationTag = NumberTag & { target: FormationTagTarget };

export type Formation = {
  name: FormationName;

  split: { def: number; mid: number; att: number };

  slots: SubPosition[];

  tags: FormationTag[];
};

export type WeatherKind = "CLEAR" | "GREY" | "RAIN" | "WIND" | "FROST";

export type WeatherLane = { zone: BoxZone; value: 1 | -1 };

export type Weather = {
  kind: WeatherKind;
  label: string;
  sky: string;
  lanes: readonly WeatherLane[];
};
