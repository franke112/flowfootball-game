import type { MarriedPlay } from "../engine/married";
import { type RulesProfile, choicesLive } from "../engine/setpiece";
import type { Card } from "../types";

export function calledUp(
  cfg: { readonly rules?: RulesProfile },
  play: MarriedPlay,
  hand: readonly Card[],
): { called?: string[] } {
  if (!choicesLive(cfg) || play.kind !== "attack" || play.fold) return {};
  const names = play.build.flatMap((id) => hand.find((c) => c.id === id)?.playerName ?? []);
  return { called: [...new Set(names)] };
}
