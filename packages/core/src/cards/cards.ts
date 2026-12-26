import type { Band, Card, CardBand, PhaseName, Player, Role } from "../types";
import {
  CARDS_PER_PLAYER,
  CLUB_CARDS_BASE,
  CLUB_CARDS_BONUS,
  COHESION_FOURTH_CLUB_CARD,
  COHESION_NEUTRAL,
  LINK_BONUS_2,
  LINK_BONUS_3,
  MAX_COMBO_BONUS,
  RUN_BONUS,
} from "../engine/constants";
import { fitnessMalus } from "../squad/player";
import type { Rng } from "../rng";
import { shuffle } from "../rng";

export {
  CARDS_PER_PLAYER,
  COHESION_NEUTRAL,
  LINK_BONUS_2,
  LINK_BONUS_3,
  MAX_COMBO_BONUS,
  RUN_BONUS,
};

export function clubCardSpec(cohesion: number): { count: number; value: number } {
  const value =
    cohesion >= 80 ? 5 : cohesion >= 60 ? 4 : cohesion >= 40 ? 3 : cohesion >= 20 ? 2 : 1;
  return {
    count: cohesion >= COHESION_FOURTH_CLUB_CARD ? CLUB_CARDS_BONUS : CLUB_CARDS_BASE,
    value,
  };
}

export function cardValues(level: number, malus = 0): number[] {
  const out: number[] = [];
  for (let i = 1; i <= CARDS_PER_PLAYER; i++) out.push(Math.max(1, level + i - malus));
  return out;
}

export function matchDeck(fielded: readonly Player[], cohesion = COHESION_NEUTRAL): Card[] {
  const cards: Card[] = [];
  for (const p of fielded) {
    if (p.pos === "GK") continue;
    cardValues(p.level, fitnessMalus(p.fitness)).forEach((v, i) => {
      cards.push({
        id: `${p.id}#${i}`,
        band: p.pos as Band,
        value: v,
        playerId: p.id,
        playerName: p.name,
        playerAge: p.age,
        ...(p.style ? { playerStyle: p.style } : {}),
      });
    });
  }
  const spirit = clubCardSpec(cohesion);
  for (let i = 0; i < spirit.count; i++) {
    cards.push({ id: `club#${i}`, band: "CLUB", value: spirit.value });
  }
  return cards;
}

export function atHome(band: CardBand, phase: PhaseName, role: Role): boolean {
  if (band === "CLUB") return true;
  if (role === "attack") {
    if (band === "MID") return phase === "BUILD";
    if (band === "ATT") return phase === "BREAK" || phase === "FINISH";
    return false;
  }

  if (band === "DEF") return true;
  if (band === "MID") return phase === "BUILD";
  return false;
}

export function effectiveValue(card: Card, phase: PhaseName, role: Role, fatigue: number): number {
  const tired = Math.max(1, card.value - fatigue);
  return atHome(card.band, phase, role) ? tired : Math.ceil(tired / 2);
}

export type Combo = { kind: "LINK" | "RUN" | "NONE"; bonus: number };

export function combo(cards: readonly Card[]): Combo {
  let link = 0;
  if (cards.length >= 2) {
    const counts: Record<string, number> = { DEF: 0, MID: 0, ATT: 0 };
    let clubs = 0;
    for (const c of cards) {
      if (c.band === "CLUB") clubs++;
      else counts[c.band]++;
    }
    const best = Math.max(counts.DEF, counts.MID, counts.ATT) + clubs;
    if (best >= 3) link = LINK_BONUS_3;
    else if (best >= 2) link = LINK_BONUS_2;
  }
  let run = 0;
  if (cards.length === 3) {
    const vals = cards.map((c) => c.value).sort((a, b) => a - b);
    if (vals[1] === vals[0] + 1 && vals[2] === vals[1] + 1) run = RUN_BONUS;
  }
  const bonus = Math.min(Math.max(link, run), MAX_COMBO_BONUS);
  if (bonus === 0) return { kind: "NONE", bonus: 0 };
  return { kind: run > link ? "RUN" : "LINK", bonus };
}

export function commitValue(
  cards: readonly Card[],
  phase: PhaseName,
  role: Role,
  fatigue: number,
): number {
  const base = cards.reduce((s, c) => s + effectiveValue(c, phase, role, fatigue), 0);
  return base + combo(cards).bonus;
}

export function shuffledDeck(
  fielded: readonly Player[],
  rng: Rng,
  cohesion = COHESION_NEUTRAL,
): Card[] {
  return shuffle(matchDeck(fielded, cohesion), rng);
}

export function deckBandMix(deck: readonly Card[]): Record<CardBand, number> {
  const mix: Record<CardBand, number> = { DEF: 0, MID: 0, ATT: 0, CLUB: 0 };
  for (const card of deck) mix[card.band] += 1;
  return mix;
}
