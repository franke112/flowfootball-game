import type { Band, GkType, PlayStyle, Player, Position, SubPosition } from "../types";
import { derive, makeRng, stream } from "../rng";
import { mintName } from "../world/names";

export const SUB_POSITIONS: readonly SubPosition[] = [
  "GK",
  "CB",
  "FB",
  "DM",
  "CM",
  "AM",
  "W",
  "ST",
];

export const BAND_OF_SUBPOS: Record<SubPosition, Position> = {
  GK: "GK",
  CB: "DEF",
  FB: "DEF",
  DM: "MID",
  CM: "MID",
  AM: "MID",
  W: "ATT",
  ST: "ATT",
};

export const SUBPOS_BY_BAND: Record<Band, readonly SubPosition[]> = {
  DEF: ["CB", "FB"],
  MID: ["DM", "CM", "AM"],
  ATT: ["ST", "W"],
};

export function bandOf(subPos: SubPosition): Position {
  return BAND_OF_SUBPOS[subPos];
}

export const GK_TYPES: readonly GkType[] = ["STOPPER", "COMMANDER", "PENSAVER"];

export const GK_TYPE_LABEL: Record<GkType, string> = {
  STOPPER: "Shot-stopper",
  COMMANDER: "the Commander",
  PENSAVER: "Penalty killer",
};

export const STYLES_BY_BAND: Record<Band, readonly PlayStyle[]> = {
  DEF: ["ANCHOR", "BALL_PLAYER", "WARHORSE", "ENFORCER"],
  MID: ["HONEST_PRO", "ENGINE", "METRONOME", "MAVERICK", "DESTROYER"],
  ATT: ["FORWARD", "POACHER", "TARGET_MAN", "FLYER"],
};

export const STYLES_BY_SUBPOS: Record<Exclude<SubPosition, "GK">, readonly PlayStyle[]> = {
  CB: ["ANCHOR", "WARHORSE", "ENFORCER", "BALL_PLAYER"],
  FB: ["BALL_PLAYER", "WARHORSE", "ANCHOR"],
  DM: ["DESTROYER", "HONEST_PRO", "METRONOME"],
  CM: ["ENGINE", "HONEST_PRO", "METRONOME", "MAVERICK"],
  AM: ["MAVERICK", "METRONOME", "ENGINE"],
  W: ["FLYER", "FORWARD", "POACHER"],
  ST: ["POACHER", "TARGET_MAN", "FORWARD", "FLYER"],
};

export const PLAY_STYLE_LABEL: Record<PlayStyle, string> = {
  ANCHOR: "the Anchor",
  BALL_PLAYER: "Ball-Player",
  WARHORSE: "the Warhorse",
  ENFORCER: "the Enforcer",
  HONEST_PRO: "Honest Pro",
  ENGINE: "the Engine",
  METRONOME: "the Metronome",
  MAVERICK: "the Maverick",
  DESTROYER: "the Destroyer",
  FORWARD: "Forward",
  POACHER: "the Poacher",
  TARGET_MAN: "Target Man",
  FLYER: "the Flyer",
};

export const PLAY_STYLE_BLURB: Record<PlayStyle, string> = {
  ANCHOR: "Holds the line. No frills.",
  BALL_PLAYER: "Starts the attack — dangerous in the build.",
  WARHORSE: "Legs last. Still there at ninety.",
  ENFORCER: "Defends as a unit — better beside another defender.",
  HONEST_PRO: "Does his job in the middle.",
  ENGINE: "Box to box — matters in the build AND the break.",
  METRONOME: "Never a monster, never a dud.",
  MAVERICK: "Genius or disaster. Nothing between.",
  DESTROYER: "Kills the counter before it starts.",
  FORWARD: "Leads the line.",
  POACHER: "Invisible until the box. Then lethal.",
  TARGET_MAN: "Holds it up and brings others in.",
  FLYER: "Frightening for an hour.",
};

export function isStyleForBand(band: Band, x: unknown): x is PlayStyle {
  return STYLES_BY_BAND[band].includes(x as PlayStyle);
}

export const FITNESS_MAX = 100;

export const FITNESS_DRAIN_OUTFIELD = 15;
export const FITNESS_DRAIN_GK = 5;
export const FITNESS_RECOVER = 30;
export const FITNESS_TIRED_AT = 60;
export const FITNESS_SPENT_AT = 30;

export function fitnessMalus(fitness: number): number {
  if (fitness < FITNESS_SPENT_AT) return 2;
  if (fitness < FITNESS_TIRED_AT) return 1;
  return 0;
}

export const LEVEL_CAP = 5;

export const XP_THRESHOLDS = [0, 0, 6, 14, 26, 42];

export function levelForXp(xp: number): number {
  let lvl = 1;
  for (let l = 2; l <= LEVEL_CAP; l++) {
    if (xp >= XP_THRESHOLDS[l]) lvl = l;
  }
  return lvl;
}

export const FACE_AGE_BANDS = ["YOUTH", "PRIME", "VETERAN"] as const;
export const FACE_SKIN_CLASSES = ["I", "II", "III", "IV", "V", "VI"] as const;
export const FACE_HAIR_CLASSES = ["CROP", "SHORT", "MID", "LONG", "BALD", "BEARD"] as const;
export const FACE_BUILDS = ["LEAN", "ATHLETIC", "POWER"] as const;

export type FaceAgeBand = (typeof FACE_AGE_BANDS)[number];
export type FaceSkinClass = (typeof FACE_SKIN_CLASSES)[number];
export type FaceHairClass = (typeof FACE_HAIR_CLASSES)[number];
export type FaceBuild = (typeof FACE_BUILDS)[number];

export type FaceBucket = {
  ageBand: FaceAgeBand;
  skin: FaceSkinClass;
  hair: FaceHairClass;
  build: FaceBuild;

  ordinal: number;
};

export function faceAgeBand(age: number): FaceAgeBand {
  if (age <= 21) return "YOUTH";
  if (age <= 29) return "PRIME";
  return "VETERAN";
}

export function faceIdOf(bucket: FaceBucket): string {
  return `${bucket.ageBand}-${bucket.skin}-${bucket.hair}-${bucket.build}-${bucket.ordinal}`;
}

export function faceBucketOf(faceId: string): FaceBucket | null {
  const parts = faceId.split("-");
  if (parts.length !== 5) return null;
  const [ageBand, skin, hair, build, ord] = parts;
  const ordinal = Number.parseInt(ord, 10);
  if (!Number.isFinite(ordinal)) return null;
  if (!(FACE_AGE_BANDS as readonly string[]).includes(ageBand)) return null;
  if (!(FACE_SKIN_CLASSES as readonly string[]).includes(skin)) return null;
  if (!(FACE_HAIR_CLASSES as readonly string[]).includes(hair)) return null;
  if (!(FACE_BUILDS as readonly string[]).includes(build)) return null;
  return {
    ageBand: ageBand as FaceAgeBand,
    skin: skin as FaceSkinClass,
    hair: hair as FaceHairClass,
    build: build as FaceBuild,
    ordinal,
  };
}

export function claimFace(seed: number, key: string, age: number, subPos: SubPosition): string {
  const rng = stream(seed, "face", key);
  const skin = rng.pick(FACE_SKIN_CLASSES);
  const hair = rng.pick(FACE_HAIR_CLASSES);

  const buildBias = subPos === "GK" || subPos === "CB" || subPos === "ST" ? 1 : 0;
  const build = FACE_BUILDS[Math.min(FACE_BUILDS.length - 1, rng.int(0, 1) + buildBias)];
  const ordinal = makeRng(derive(seed, "claim", key)).int(0, 0xffff);
  return faceIdOf({ ageBand: faceAgeBand(age), skin, hair, build, ordinal });
}

export type PlayerSpec = {
  subPos: SubPosition;

  minAge?: number;
  maxAge?: number;

  minLevel?: number;
  maxLevel?: number;

  minCeiling?: number;
};

export const AGE_MIN = 17;
export const AGE_MAX = 34;

export function mintPlayer(
  seed: number,
  key: string,
  spec: PlayerSpec,
  taken?: ReadonlySet<string>,
): Player {
  const mint = stream(seed, "mint", key);
  const subPos = spec.subPos;
  const pos = BAND_OF_SUBPOS[subPos];

  const loAge = spec.minAge ?? AGE_MIN;
  const hiAge = spec.maxAge ?? AGE_MAX;

  const age = Math.round((mint.int(loAge, hiAge) + mint.int(loAge, hiAge)) / 2);

  const loLevel = Math.max(1, spec.minLevel ?? 1);
  const hiLevel = Math.min(LEVEL_CAP, spec.maxLevel ?? 4);
  const level = Math.max(loLevel, Math.min(hiLevel, mint.int(loLevel, hiLevel)));

  const room = age <= 23 ? mint.int(0, 2) : age <= 28 ? mint.int(0, 1) : 0;
  const ceiling = Math.max(spec.minCeiling ?? 1, Math.min(LEVEL_CAP, level + room));

  const scoutErr = mint.next() < 0.55 ? 0 : mint.next() < 0.5 ? -1 : 1;
  const potential = Math.max(level, Math.min(LEVEL_CAP, ceiling + scoutErr));

  const name = mintName(stream(seed, "name", key), taken);
  const id = `p-${derive(seed, "mint", key).toString(36)}`;

  const base: Player = {
    id,
    name,
    pos,
    subPos,
    level,
    potential,
    ceiling,
    age,
    xp: XP_THRESHOLDS[level] ?? 0,
    fitness: FITNESS_MAX,
    faceId: claimFace(seed, key, age, subPos),
  };

  if (subPos === "GK") return { ...base, gkType: mint.pick(GK_TYPES) };
  const styles = STYLES_BY_SUBPOS[subPos as Exclude<SubPosition, "GK">];
  return { ...base, style: mint.pick(styles) };
}

export function applyMatchFitness(
  roster: readonly Player[],
  fielded: ReadonlySet<string>,
  drainReduction = 0,
): Player[] {
  return roster.map((p) => {
    if (fielded.has(p.id)) {
      const drain = p.pos === "GK" ? FITNESS_DRAIN_GK : FITNESS_DRAIN_OUTFIELD - drainReduction;
      return { ...p, fitness: Math.max(0, p.fitness - Math.max(0, drain)) };
    }
    return { ...p, fitness: Math.min(FITNESS_MAX, p.fitness + FITNESS_RECOVER) };
  });
}

export function applyMatchXp(
  roster: readonly Player[],
  fielded: ReadonlySet<string>,
  won: boolean,
): Player[] {
  return roster.map((p) => {
    if (!fielded.has(p.id)) return p;
    const xp = p.xp + 1 + (won ? 1 : 0);
    return { ...p, xp, level: Math.min(p.ceiling, Math.max(p.level, levelForXp(xp))) };
  });
}
