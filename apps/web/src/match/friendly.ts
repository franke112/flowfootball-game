import {
  CLUBS,
  type Card,
  type CardBand,
  type Club,
  DEFAULT_ATTACK_PARAMS,
  DEFAULT_FORMATION,
  DEFAULT_MATCHDAY_TUNING,
  DEFAULT_ODDS_PARAMS,
  type FormationName,
  type Lineup,
  PRODUCT_RULES,
  type FormationTag,
  type Player,
  type V3Kit,
  type V3MatchConfig,
  YOU_ID,
  autoLineup,
  benchOf,
  buildMatchConfig,
  clubBase,
  clubById,
  deckBandMix,
  fieldedPlayers,
  hashSeed,
  keepers,
  mintSquad,
  shapeLabel,
} from "@flowfootball/core";

const KICKOFF = "you" as const;

const STYLE_SHAPES = {
  PRESS: { attack: "OVERLOAD", defence: "HIGHPRESS" },
  LOW_BLOCK: { attack: "COUNTER", defence: "LOWBLOCK" },
  DIRECT: { attack: "DIRECT", defence: "MIDBLOCK" },
  FLAIR: { attack: "OVERLOAD", defence: "MIDBLOCK" },
  BALANCED: { attack: "DIRECT", defence: "MIDBLOCK" },
} as const;

const TIER_SPEND = { PUSHOVER: "rotate", MID: "balanced", WALL: "grind" } as const;

const kitOf = (club: Club): V3Kit => ({
  name: club.name,
  primary: club.colors[0],
  secondary: club.colors[1],
});

function theirKeeper(club: Club, seed: number): Player {
  const squad = mintSquad(hashSeed(seed, "friendly.opponent", club.id), { club: club.id });
  const gk = keepers(squad)[0];
  if (!gk) throw new Error(`${club.short} minted a squad with no keeper`);
  return gk;
}

export function opponentFor(seed: number, division: number): Club {
  const field = CLUBS.filter((club) => club.division === division && club.id !== YOU_ID);
  if (field.length === 0) throw new Error(`no opponent in division ${division}`);
  return field[hashSeed(seed, "friendly.fixture") % field.length];
}

export interface Friendly {
  seed: number;
  you: Club;
  them: Club;
  formation: FormationName;
  roster: Player[];
  lineup: Lineup;

  fielded: Player[];
  bench: Player[];

  yourKeeper: Player;

  theirKeeper: { readonly name: string; readonly level: number };

  deck: Card[];
  bandMix: Record<CardBand, number>;

  shape: string;

  formationTags: readonly FormationTag[];
  cfg: V3MatchConfig;

  home?: boolean;

  division?: number;
}

export function yourRoster(seed: number): Player[] {
  const you = clubById(YOU_ID);
  if (!you) throw new Error("the club you manage is missing from the world");
  return mintSquad(hashSeed(seed, "friendly.squad"), { club: you.id });
}

export function buildFriendly(
  seed: number,
  formation: FormationName = DEFAULT_FORMATION,
  rosterOverride?: readonly Player[],
): Friendly {
  const you = clubById(YOU_ID);
  if (!you) throw new Error("the club you manage is missing from the world");
  const them = opponentFor(seed, you.division);

  const roster = rosterOverride ? [...rosterOverride] : yourRoster(seed);
  const lineup = autoLineup(roster, formation);
  const { gk, all } = fieldedPlayers(roster, lineup);
  if (!gk) throw new Error("the auto lineup fielded no keeper");
  const bench = benchOf(roster, lineup);
  const keeper = theirKeeper(them, seed);
  const base = clubBase(them);
  const shapes = STYLE_SHAPES[them.style];

  const cfg = buildMatch({
    seed,
    you,
    them,
    fielded: all,
    bench,
    formation,
    base,
    shapes,
    keeper,
  });

  return {
    seed,
    you,
    them,
    formation,
    roster,
    lineup,
    fielded: all,
    bench,
    yourKeeper: gk,
    theirKeeper: keeper,
    deck: cfg.deck,
    bandMix: deckBandMix(cfg.deck),
    shape: shapeLabel(roster, lineup),

    formationTags: cfg.matchday.yourFormationTags ?? [],
    cfg,
  };
}

function buildMatch(input: {
  seed: number;
  you: Club;
  them: Club;
  fielded: readonly Player[];
  bench: readonly Player[];
  formation: FormationName;
  base: number;
  shapes: (typeof STYLE_SHAPES)[keyof typeof STYLE_SHAPES];
  keeper: Player;
}): V3MatchConfig {
  return buildMatchConfig({
    seed: input.seed,
    yourName: input.you.name,
    fielded: input.fielded,
    bench: input.bench,
    formation: input.formation,
    yourKit: kitOf(input.you),
    opponent: {
      name: input.them.name,
      short: input.them.short,
      attackStyle: input.shapes.attack,
      defenceStyle: input.shapes.defence,
      atkBase: input.base + (input.them.sig?.thrust ?? 0),
      defBase: input.base + (input.them.sig?.challenge ?? 0),
      keeper: {
        name: input.keeper.name,
        level: Math.min(5, input.keeper.level + (input.them.sig?.gk ?? 0)),
        ...(input.keeper.gkType ? { type: input.keeper.gkType } : {}),
      },
      kit: kitOf(input.them),
      spendStyle: TIER_SPEND[input.them.tier],
    },
    division: input.them.division,
    kickoff: KICKOFF,
    rules: PRODUCT_RULES,
    defParams: DEFAULT_ODDS_PARAMS,
    atkParams: DEFAULT_ATTACK_PARAMS,
    counterScale: DEFAULT_MATCHDAY_TUNING.counterScale,
    counterMax: DEFAULT_MATCHDAY_TUNING.counterMax,
  });
}

export { PRODUCT_RULES };
