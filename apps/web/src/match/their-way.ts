import type { AttackStyle, DefenseStyle } from "@flowfootball/core";

export const THEIR_ATTACK: Readonly<Record<DefenseStyle, string>> = {
  COUNTER: "Most of it comes down the left, and it feeds the man in the centre.",
  DIRECT: "Long balls to a big man in the centre, and the knock-down falls at the edge.",
  OVERLOAD: "Two of them on the left, and the ball cut back to the centre.",
};

export const THEIR_DEFENCE: Readonly<Record<AttackStyle, string>> = {
  LOWBLOCK: "They sit deep: thickest in the centre, thinnest at the edge.",
  HIGHPRESS: "A high line, and much the same in all three lanes.",
  MIDBLOCK: "Four across the centre, and thinner on the left and at the edge.",
};

export interface TheirWay {
  readonly withBall: string;
  readonly without: string;
}

export function theirWay(match: {
  readonly theirAttackStyle: DefenseStyle;
  readonly theirDefenceStyle: AttackStyle;
}): TheirWay {
  return {
    withBall: THEIR_ATTACK[match.theirAttackStyle],
    without: THEIR_DEFENCE[match.theirDefenceStyle],
  };
}
