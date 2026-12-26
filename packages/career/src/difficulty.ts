import type { ClubSignature } from "@flowfootball/core";

export type Difficulty = "ground" | "game" | "coming";

export const DIFFICULTIES: readonly Difficulty[] = ["ground", "game", "coming"] as const;

export const DEFAULT_DIFFICULTY: Difficulty = "game";

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTIES as readonly string[]).includes(v);
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  ground: "They give ground",
  game: "They play their game",
  coming: "They come for you",
};

export const DIFFICULTY_LINE: Record<Difficulty, string> = {
  ground: "Weaker sides all round. The big clubs carry less.",
  game: "Every club at its own strength, no more or less.",
  coming: "A harder top, a wider gap, big clubs at full weight.",
};

export type DifficultyDials = { topEnd: number; tier: number; sig: number };

const DIALS: Record<Difficulty, DifficultyDials> = {
  ground: { topEnd: -2, tier: 0.5, sig: 0 },
  game: { topEnd: 0, tier: 1, sig: 1 },
  coming: { topEnd: 3, tier: 1.5, sig: 2 },
};

export function dialsOf(d: Difficulty): DifficultyDials {
  return DIALS[d] ?? DIALS[DEFAULT_DIFFICULTY];
}

export function tieredAdjust(adjust: number, d: Difficulty): number {
  return Math.round(adjust * dialsOf(d).tier);
}

export function dialledSignature(
  sig: ClubSignature | undefined,
  d: Difficulty,
): ClubSignature | undefined {
  if (!sig) return undefined;
  const k = dialsOf(d).sig;
  if (k === 1) return sig;
  if (k === 0) return undefined;
  const out: ClubSignature = {};
  if (sig.thrust !== undefined) out.thrust = Math.round(sig.thrust * k);
  if (sig.challenge !== undefined) out.challenge = Math.round(sig.challenge * k);
  if (sig.gk !== undefined) out.gk = Math.round(sig.gk * k);
  if (sig.penSaver !== undefined) out.penSaver = sig.penSaver;
  return out;
}
