export type ClubStyle = "PRESS" | "LOW_BLOCK" | "DIRECT" | "FLAIR" | "BALANCED";
export type ClubTier = "PUSHOVER" | "MID" | "WALL";

export type ClubSignature = {
  challenge?: number;

  thrust?: number;

  gk?: number;

  penSaver?: boolean;
};

export type Club = {
  id: string;
  name: string;
  short: string;
  style: ClubStyle;
  tier: ClubTier;

  division: number;
  colors: [string, string];

  blurb: string;
  sig?: ClubSignature;
};

export const YOU_ID = "elderwick";
export const DERBY_ID = "pelham";

export const DIVISION_BASE: Record<number, number> = { 5: 8, 4: 11, 3: 14, 2: 16, 1: 18 };
export const TIER_ADJUST: Record<ClubTier, number> = { PUSHOVER: -2, MID: 0, WALL: 3 };

export const DIVISION_NAME: Record<number, string> = {
  5: "Foundation",
  4: "Mud",
  3: "Long Road",
  2: "Bright Lights",
  1: "Apex",
};

const c = (
  id: string,
  name: string,
  short: string,
  style: ClubStyle,
  tier: ClubTier,
  division: number,
  colors: [string, string],
  blurb: string,
  sig?: ClubSignature,
): Club =>
  sig
    ? { id, name, short, style, tier, division, colors, blurb, sig }
    : { id, name, short, style, tier, division, colors, blurb };

export const CLUBS: readonly Club[] = [
  c(
    YOU_ID,
    "Elderwick Athletic",
    "ELD",
    "BALANCED",
    "MID",
    5,
    ["#2e7d4f", "#f5f2e8"],
    "The Wick. Green and white, broke and proud — eleven local lads and a hundred years of doing it right.",
  ),

  c(
    DERBY_ID,
    "Pelham City",
    "PEL",
    "FLAIR",
    "MID",
    5,
    ["#f5f2e8", "#c9a227"],
    "Across the Sallow they were Rovers once — until they took the money. Beat your neighbour. Remind them what they sold.",
  ),
  c(
    "brindlow",
    "Brindlow Colliery Welfare",
    "BRI",
    "BALANCED",
    "MID",
    5,
    ["#7b2d3b", "#5a6570"],
    "Eleven lads off the same streets. They won't dazzle you and they won't make a single mistake.",
  ),
  c(
    "coldbarrow",
    "Coldbarrow Town",
    "COL",
    "LOW_BLOCK",
    "MID",
    5,
    ["#8a8d91", "#5a5d61"],
    "Ninety minutes of cold and a back line that gives you nothing. Crack the lock, or go home with nowt.",
    { penSaver: true },
  ),
  c(
    "stonefall",
    "Stonefall Rovers",
    "STO",
    "PRESS",
    "MID",
    5,
    ["#274472", "#f5f2e8"],
    "They hunt in packs from the first whistle. Keep your head while they're at your heels.",
  ),
  c(
    "millhaven",
    "Millhaven Town",
    "MIL",
    "DIRECT",
    "MID",
    5,
    ["#a04b23", "#f5f2e8"],
    "Long balls out of the fog off the estuary. It isn't pretty and they don't care.",
  ),
  c(
    "wyckham",
    "Wyckham Vale",
    "WYC",
    "BALANCED",
    "PUSHOVER",
    5,
    ["#c9b458", "#274472"],
    "Willing lads, thin squad. A fair afternoon's football, most weeks.",
  ),
  c(
    "ashbrook",
    "Ashbrook United",
    "ASH",
    "FLAIR",
    "PUSHOVER",
    5,
    ["#4f7ba6", "#f5f2e8"],
    "Brilliant one week, hopeless the next. Which Ashbrook turns up today?",
  ),

  c(
    "netherfold",
    "Netherfold Albion",
    "NET",
    "PRESS",
    "MID",
    4,
    ["#3d5a3d", "#e8e5d8"],
    "A pit-town side that runs all day and then some.",
  ),
  c(
    "draymoor",
    "Draymoor Corinthians",
    "DRA",
    "BALANCED",
    "MID",
    4,
    ["#6b4a7a", "#e8e5d8"],
    "Old amateur grandeur gone hard-nosed. They still bow before kick-off.",
  ),
  c(
    "fenwick",
    "Fenwick Harriers",
    "FEN",
    "DIRECT",
    "PUSHOVER",
    4,
    ["#b5502a", "#2a2a2a"],
    "Hoof it, chase it, hoof it again. Bring a helmet.",
  ),
  c(
    "ketterby",
    "Ketterby Works",
    "KET",
    "LOW_BLOCK",
    "MID",
    4,
    ["#4a4f54", "#c9a227"],
    "The factory team. Clock in, shut up shop, clock out with a point.",
  ),
  c(
    "haldenmoor",
    "Halden Moor",
    "HAL",
    "BALANCED",
    "PUSHOVER",
    4,
    ["#7a6a4f", "#e8e5d8"],
    "Windswept and stubborn, like the hill they play on.",
  ),
  c(
    "grimsholm",
    "Grimsholm United",
    "GRI",
    "PRESS",
    "MID",
    4,
    ["#8a2d2d", "#e8e5d8"],
    "Dockers and welders. They press like the tide coming in.",
  ),
  c(
    "saltcote",
    "Saltcote Mariners",
    "SAL",
    "FLAIR",
    "MID",
    4,
    ["#2d6a8a", "#e8e5d8"],
    "Sea air and mad wingers. Anything can happen and usually does.",
  ),
  c(
    "redwyn",
    "Redwyn Borough",
    "RED",
    "BALANCED",
    "WALL",
    4,
    ["#a03b3b", "#f5f2e8"],
    "The division's grown-ups. Organised, seasoned, quietly ruthless.",
    { challenge: 1 },
  ),

  c(
    "barrowclough",
    "Barrowclough Town",
    "BAR",
    "LOW_BLOCK",
    "MID",
    3,
    ["#37474f", "#e8e5d8"],
    "A wall with a scoreboard behind it.",
  ),
  c(
    "hazelwick",
    "Hazelwick Rangers",
    "HAZ",
    "PRESS",
    "MID",
    3,
    ["#2e5d3e", "#c9a227"],
    "Young legs, old grudges. They come at you in waves.",
  ),
  c(
    "thornden",
    "Thornden Forest",
    "THO",
    "FLAIR",
    "MID",
    3,
    ["#1d4d33", "#e8e5d8"],
    "Pretty football in ugly weather. On their day, untouchable.",
  ),
  c(
    "ludmoor",
    "Ludmoor United",
    "LUD",
    "DIRECT",
    "PUSHOVER",
    3,
    ["#5d4a37", "#e8e5d8"],
    "Route one, twice a minute.",
  ),
  c(
    "cranfell",
    "Cranfell Athletic",
    "CRA",
    "BALANCED",
    "MID",
    3,
    ["#4a6741", "#f5f2e8"],
    "Mid-table made flesh — and proud of it.",
  ),
  c(
    "westhollow",
    "Westhollow Albion",
    "WES",
    "BALANCED",
    "MID",
    3,
    ["#37424f", "#c9b458"],
    "Nothing flash. Everything earned.",
  ),
  c(
    "oxcroft",
    "Oxcroft Town",
    "OXC",
    "PRESS",
    "MID",
    3,
    ["#28527a", "#e8e5d8"],
    "The manager was a sergeant-major. It shows.",
  ),
  c(
    "kilnhurst",
    "Kilnhurst AFC",
    "KIL",
    "BALANCED",
    "WALL",
    3,
    ["#7a3b2d", "#e8e5d8"],
    "Champions-in-waiting, they'll tell you. They may be right.",
    { gk: 1, penSaver: true },
  ),

  c(
    "ravensmere",
    "Ravensmere City",
    "RAV",
    "FLAIR",
    "MID",
    2,
    ["#2a2a3d", "#c9a227"],
    "Floodlights, a band, and a number ten who thinks he's on television.",
  ),
  c(
    "aldergate",
    "Aldergate FC",
    "ALD",
    "PRESS",
    "MID",
    2,
    ["#8a2d4f", "#e8e5d8"],
    "City-centre club, terraced ground, no patience whatsoever.",
  ),
  c(
    "silverstrand",
    "Silverstrand Marine",
    "SIL",
    "BALANCED",
    "MID",
    2,
    ["#4f8a8a", "#f5f2e8"],
    "The seaside aristocrats. Older money than Pelham's, quieter about it.",
  ),
  c(
    "hollowbrook",
    "Hollowbrook Wanderers",
    "HOL",
    "LOW_BLOCK",
    "MID",
    2,
    ["#3d3d3d", "#a0a0a0"],
    "They've kept more clean sheets than the town laundry.",
  ),
  c(
    "marlton",
    "Marlton & Dyce",
    "MAR",
    "DIRECT",
    "PUSHOVER",
    2,
    ["#6a5a2d", "#e8e5d8"],
    "Two mill towns, one team, zero frills.",
  ),
  c(
    "northgate",
    "Northgate Victoria",
    "NOR",
    "BALANCED",
    "MID",
    2,
    ["#28427a", "#c9b458"],
    "Victorian name, modern legs.",
  ),
  c(
    "ebberley",
    "Ebberley Town",
    "EBB",
    "FLAIR",
    "MID",
    2,
    ["#8a6a2d", "#2a2a2a"],
    "A chairman with a chequebook and a scarf he bought last week.",
  ),
  c(
    "dunsmoor",
    "Dunsmoor County",
    "DUN",
    "BALANCED",
    "WALL",
    2,
    ["#3d2a4f", "#e8e5d8"],
    "The best side you've never heard of. About to fix that.",
    { thrust: 2 },
  ),

  c(
    "grandhaven",
    "Grandhaven FC",
    "GRA",
    "BALANCED",
    "WALL",
    1,
    ["#1a1a2e", "#c9a227"],
    "The establishment. They've forgotten more finals than you've seen.",
    { challenge: 1, thrust: 1, gk: 1 },
  ),
  c(
    "kingsferrow",
    "King's Ferrow",
    "KIN",
    "PRESS",
    "MID",
    1,
    ["#6a1a2e", "#e8e5d8"],
    "Champions the hard way — by running everyone into the ground.",
  ),
  c(
    "valebridge",
    "Valebridge City",
    "VAL",
    "FLAIR",
    "MID",
    1,
    ["#2e4a6a", "#f5f2e8"],
    "Ball-players to a man. The crowd purrs and the scoreboard spins.",
  ),
  c(
    "mortcliffe",
    "Mortcliffe United",
    "MOR",
    "LOW_BLOCK",
    "MID",
    1,
    ["#2a2a2a", "#8a2d2d"],
    "Grim, giant, and almost never beaten at home.",
  ),
  c(
    "casselden",
    "St. Casselden",
    "CAS",
    "BALANCED",
    "MID",
    1,
    ["#4a6a8a", "#e8e5d8"],
    "The cathedral city's pride. Plays like it has somewhere better to be.",
  ),
  c(
    "wrenfield",
    "Wrenfield FC",
    "WRE",
    "DIRECT",
    "MID",
    1,
    ["#5a4a2d", "#e8e5d8"],
    "Top-flight football by force of will alone.",
  ),
  c(
    "loxbury",
    "Loxbury Park",
    "LOX",
    "FLAIR",
    "MID",
    1,
    ["#3d6a4f", "#c9b458"],
    "The entertainers. Four up front and devil take the hindmost.",
  ),
  c(
    "carrowgate",
    "Carrowgate FC",
    "CAR",
    "PRESS",
    "MID",
    1,
    ["#7a2d5a", "#e8e5d8"],
    "New money, new methods, no sentiment.",
  ),
];

const BY_ID = new Map(CLUBS.map((club) => [club.id, club]));

export function clubById(id: string): Club | null {
  return BY_ID.get(id) ?? null;
}

export function clubsInDivision(division: number): Club[] {
  return CLUBS.filter((club) => club.division === division);
}

export function clubBase(club: Club): number {
  return Math.max(3, (DIVISION_BASE[club.division] ?? 8) + TIER_ADJUST[club.tier]);
}
