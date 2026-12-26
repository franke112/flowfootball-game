import type { Player, SubPosition } from "../types";
import { BAND_OF_SUBPOS, mintPlayer } from "./player";
import { BENCH_COUNT, OUTFIELD_COUNT } from "./formations";

export const SQUAD_SIZE = 23;
export const SQUAD_MIN = 20;
export const SQUAD_MAX = 26;

export const MIN_KEEPERS = 2;

export const DEFAULT_SQUAD_SHAPE: readonly SubPosition[] = [
  "GK",
  "GK",
  "GK",
  "CB",
  "CB",
  "CB",
  "CB",
  "FB",
  "FB",
  "FB",
  "DM",
  "DM",
  "DM",
  "CM",
  "CM",
  "CM",
  "AM",
  "AM",
  "W",
  "W",
  "ST",
  "ST",
  "ST",
];

export type MintSquadOptions = {
  shape?: readonly SubPosition[];

  club?: string;
  minLevel?: number;
  maxLevel?: number;

  taken?: Set<string>;
};

export function mintSquad(seed: number, opts: MintSquadOptions = {}): Player[] {
  const shape = opts.shape ?? DEFAULT_SQUAD_SHAPE;
  const club = opts.club ?? "club";
  const taken = opts.taken ?? new Set<string>();
  const out: Player[] = [];
  shape.forEach((subPos, i) => {
    const player = mintPlayer(
      seed,
      `${club}/${i}/${subPos}`,
      { subPos, minLevel: opts.minLevel, maxLevel: opts.maxLevel },
      taken,
    );
    taken.add(player.name);
    out.push(player);
  });
  return out;
}

export type SquadError =
  | "SQUAD_TOO_SMALL"
  | "SQUAD_TOO_LARGE"
  | "NOT_ENOUGH_KEEPERS"
  | "NOT_ENOUGH_OUTFIELD"
  | "DUPLICATE_PLAYER";

export function validateSquad(roster: readonly Player[]): SquadError[] {
  const errs: SquadError[] = [];
  if (roster.length < SQUAD_MIN) errs.push("SQUAD_TOO_SMALL");
  if (roster.length > SQUAD_MAX) errs.push("SQUAD_TOO_LARGE");
  if (keepers(roster).length < MIN_KEEPERS) errs.push("NOT_ENOUGH_KEEPERS");
  if (outfielders(roster).length < OUTFIELD_COUNT) errs.push("NOT_ENOUGH_OUTFIELD");
  const ids = new Set<string>();
  for (const p of roster) {
    if (ids.has(p.id)) {
      errs.push("DUPLICATE_PLAYER");
      break;
    }
    ids.add(p.id);
  }
  return errs;
}

export function keepers(roster: readonly Player[]): Player[] {
  return roster.filter((p) => p.pos === "GK");
}

export function outfielders(roster: readonly Player[]): Player[] {
  return roster.filter((p) => p.pos !== "GK");
}

export function canFieldXI(roster: readonly Player[]): boolean {
  return keepers(roster).length >= 1 && outfielders(roster).length >= OUTFIELD_COUNT;
}

export function benchCapacity(roster: readonly Player[]): number {
  return Math.max(0, Math.min(BENCH_COUNT, roster.length - OUTFIELD_COUNT - 1));
}

export function squadShape(roster: readonly Player[]): Record<SubPosition, number> {
  const counts: Record<SubPosition, number> = {
    GK: 0,
    CB: 0,
    FB: 0,
    DM: 0,
    CM: 0,
    AM: 0,
    W: 0,
    ST: 0,
  };
  for (const p of roster) {
    const sub = p.subPos ?? defaultSubPos(p);
    counts[sub] += 1;
  }
  return counts;
}

export function defaultSubPos(p: Player): SubPosition {
  if (p.pos === "GK") return "GK";
  if (p.pos === "DEF") return "CB";
  if (p.pos === "MID") return "CM";
  return "ST";
}

export function removePlayer(roster: readonly Player[], id: string): Player[] {
  return roster.filter((p) => p.id !== id);
}

export function subPosMatchesBand(p: Player): boolean {
  const sub = p.subPos;
  if (!sub) return true;
  return BAND_OF_SUBPOS[sub] === p.pos;
}
