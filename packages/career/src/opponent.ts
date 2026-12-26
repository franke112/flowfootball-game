import type {
  BuildMatchInput,
  Club,
  ClubSignature,
  ClubStyle,
  ClubTier,
  V3Kit,
} from "@flowfootball/core";
import { DERBY_ID, DIVISION_BASE, TIER_ADJUST, mintPlayer } from "@flowfootball/core";
import {
  DEFAULT_DIFFICULTY,
  type Difficulty,
  dialledSignature,
  dialsOf,
  tieredAdjust,
} from "./difficulty";

type OpponentInput = BuildMatchInput["opponent"];

const STYLE_SHAPES: Record<
  ClubStyle,
  {
    attack: OpponentInput["attackStyle"];
    defence: OpponentInput["defenceStyle"];
    shape: { def: number; mid: number; att: number };
  }
> = {
  PRESS: { attack: "DIRECT", defence: "HIGHPRESS", shape: { def: 4, mid: 3, att: 3 } },
  LOW_BLOCK: { attack: "COUNTER", defence: "LOWBLOCK", shape: { def: 5, mid: 3, att: 2 } },
  DIRECT: { attack: "DIRECT", defence: "LOWBLOCK", shape: { def: 4, mid: 4, att: 2 } },
  FLAIR: { attack: "OVERLOAD", defence: "HIGHPRESS", shape: { def: 3, mid: 5, att: 2 } },
  BALANCED: { attack: "COUNTER", defence: "MIDBLOCK", shape: { def: 4, mid: 4, att: 2 } },
};

const CLUB_WAYS: Readonly<
  Record<string, readonly [OpponentInput["attackStyle"], OpponentInput["defenceStyle"]]>
> = {
  wyckham: ["DIRECT", "MIDBLOCK"],
  ashbrook: ["OVERLOAD", "MIDBLOCK"],

  netherfold: ["COUNTER", "HIGHPRESS"],
  draymoor: ["DIRECT", "MIDBLOCK"],
  haldenmoor: ["OVERLOAD", "LOWBLOCK"],
  saltcote: ["OVERLOAD", "MIDBLOCK"],

  hazelwick: ["OVERLOAD", "HIGHPRESS"],
  thornden: ["OVERLOAD", "MIDBLOCK"],
  cranfell: ["OVERLOAD", "LOWBLOCK"],
  westhollow: ["DIRECT", "MIDBLOCK"],
  kilnhurst: ["COUNTER", "HIGHPRESS"],

  aldergate: ["COUNTER", "HIGHPRESS"],
  northgate: ["DIRECT", "MIDBLOCK"],
  ebberley: ["OVERLOAD", "MIDBLOCK"],
  dunsmoor: ["OVERLOAD", "LOWBLOCK"],

  grandhaven: ["DIRECT", "MIDBLOCK"],
  valebridge: ["OVERLOAD", "MIDBLOCK"],
  casselden: ["OVERLOAD", "LOWBLOCK"],
  carrowgate: ["COUNTER", "HIGHPRESS"],
};

export type DerbyRail = { style: ClubStyle; tier: ClubTier; sig?: ClubSignature };

export function derbyRailFor(division: number): DerbyRail {
  switch (division) {
    case 5:
      return { style: "FLAIR", tier: "MID" };
    case 4:
      return { style: "FLAIR", tier: "MID", sig: { thrust: 1 } };
    case 3:
      return { style: "BALANCED", tier: "WALL" };
    case 2:
      return { style: "PRESS", tier: "WALL", sig: { thrust: 1 } };
    default:
      return {
        style: "BALANCED",
        tier: "WALL",
        sig: { challenge: 1, thrust: 2, gk: 1, penSaver: true },
      };
  }
}

export function identityOf(
  club: Club,
  division: number,
): { style: ClubStyle; tier: ClubTier; sig: ClubSignature | undefined } {
  if (club.id !== DERBY_ID) return { style: club.style, tier: club.tier, sig: club.sig };
  const rail = derbyRailFor(division);
  return { style: rail.style, tier: rail.tier, sig: rail.sig };
}

export function strengthOf(club: Club, division: number): number {
  const { tier } = identityOf(club, division);
  return Math.max(3, (DIVISION_BASE[division] ?? 8) + TIER_ADJUST[tier]);
}

export function opponentKeeperLevel(
  club: Club,
  division: number,
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
): number {
  const { tier, sig } = identityOf(club, division);
  const dialled = dialledSignature(sig, difficulty);
  return Math.max(
    1,
    Math.min(5, 1 + (5 - division) + (tier === "WALL" ? 1 : 0) + (dialled?.gk ?? 0)),
  );
}

export function kitOf(club: Club): V3Kit {
  return { name: club.short, primary: club.colors[0], secondary: club.colors[1] };
}

export function opponentFor(
  seed: number,
  club: Club,
  division: number,
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
): OpponentInput {
  const { style, sig: authored, tier } = identityOf(club, division);
  const dials = dialsOf(difficulty);
  const sig = dialledSignature(authored, difficulty);
  const shapes = STYLE_SHAPES[style];
  const [attack, defence] = CLUB_WAYS[club.id] ?? [shapes.attack, shapes.defence];

  const base = Math.max(
    3,
    strengthOf(club, division) -
      TIER_ADJUST[tier] +
      tieredAdjust(TIER_ADJUST[tier], difficulty) +
      dials.topEnd,
  );
  const level = opponentKeeperLevel(club, division, difficulty);
  const keeper = mintPlayer(seed, `opp/${club.id}/GK`, {
    subPos: "GK",
    minLevel: level,
    maxLevel: level,
  });
  return {
    name: club.name,
    short: club.short,
    attackStyle: attack,
    defenceStyle: defence,
    atkBase: base + (sig?.thrust ?? 0),
    defBase: base + (sig?.challenge ?? 0),
    keeper: {
      name: keeper.name,
      level: keeper.level,
      ...(keeper.gkType ? { type: keeper.gkType } : {}),
    },
    kit: kitOf(club),
    shape: shapes.shape,
    spendStyle: identityOf(club, division).tier === "WALL" ? "grind" : "balanced",
  };
}

export function penSaverAt(
  club: Club,
  division: number,
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
): boolean {
  return dialledSignature(identityOf(club, division).sig, difficulty)?.penSaver ?? false;
}
