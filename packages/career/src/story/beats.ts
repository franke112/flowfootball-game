import {
  DERBY_ID,
  HOUSE_WORDS,
  type HouseWords,
  LEVEL_CAP,
  mintPlayer,
  type Player,
  YOU_ID,
} from "@flowfootball/core";
import {
  BOTTOM_DIVISION,
  PROMOTED_PER_SEASON,
  RELEGATED_PER_SEASON,
  TOP_DIVISION,
} from "../constants";
import {
  isTopTitle,
  positionOf,
  titlesRunning,
  type CareerState,
  type SeasonSummary,
} from "../state";
import {
  CROWN_LOST,
  DERBY_AFTER,
  DERBY_MOVES,
  DIV_SPOKEN,
  EPILOGUE,
  EPILOGUE_GROWN,
  FOOT_OF_LADDER,
  HOLDERS,
  MIDTABLE,
  NEAR_PROMOTION,
  NEAR_TITLE,
  NOBODY_MOVES,
  PROMOTION_AGAIN,
  PROMOTION_BACK,
  PROMOTION_FIRST,
  RELEGATION,
  SURVIVAL,
  TITLE_BEAT,
  TITLE_DIV1_AGAIN,
  TITLE_DIV5_AGAIN,
  TITLE_THREE,
  TOWN_BEATS,
  VOSS_BEATS,
  WELCOME_AGAIN,
  WELCOME_FIRST,
  WORLD_CARD,
  WORLD_INTRO,
} from "./bank";
import { fill, numberWord, ordinalOf } from "./select";

export type StoryVars = Record<string, string | number>;

export type StoryBeat = { id: string; vars?: StoryVars };

export const MAX_BEATS = 24;

export function tell(state: CareerState, id: string, vars?: StoryVars): void {
  if (state.storyFlags.includes(id)) return;
  state.storyFlags.push(id);
  state.beats = [...(state.beats ?? []), vars ? { id, vars } : { id }].slice(-MAX_BEATS);
}

export function untoldBeat(state: CareerState): StoryBeat | null {
  return state.beats?.[0] ?? null;
}

export function readBeat(state: CareerState): CareerState {
  if (!state.beats?.length) return state;
  const next = structuredClone(state);
  next.beats = (next.beats ?? []).slice(1);
  return next;
}

export function withoutBeats(state: CareerState): CareerState {
  return state.beats?.length ? { ...state, beats: [] } : state;
}

export const VOSS_ID = "p-voss";
export const VOSS_NAME = "Danny Voss";

export const VOSS_AGE = 16;

export const VOSS_FACE = "YOUTH-II-SHORT-LEAN-0";

export function mintVoss(seed: number): Player {
  const key = `${YOU_ID}/voss`;
  const lad = mintPlayer(seed, key, { subPos: "ST", minLevel: 1, maxLevel: 1 });
  return {
    ...lad,
    id: VOSS_ID,
    name: VOSS_NAME,
    age: VOSS_AGE,
    level: 1,
    potential: LEVEL_CAP,
    ceiling: LEVEL_CAP,
    xp: 0,
    style: "FORWARD",
    faceId: VOSS_FACE,
  };
}

const VOSS_MAN_LEVEL = LEVEL_CAP - 1;

const VOSS_STANDARD_SEASONS = 3;

export function withVoss(
  roster: readonly Player[],
  eleven: ReadonlySet<string>,
  seed: number,
): Player[] {
  const spare = roster
    .filter((p) => p.pos === "ATT" && !eleven.has(p.id))
    .sort((a, b) => a.level - b.level || a.potential - b.potential || (a.id < b.id ? -1 : 1))[0];
  if (!spare) return [...roster];
  return roster.map((p) => (p.id === spare.id ? mintVoss(seed) : p));
}

export function tellOpening(state: CareerState): void {
  const run = state.plus ?? 0;
  tell(state, run > 0 ? `welcome.${run}` : "welcome");
  tell(state, `world.${state.division}`);
}

export function tellNewSeason(state: CareerState): void {
  tell(state, `world.${state.division}`);
  const running = titlesRunning(state);
  if (running === 1 || running === 2) tell(state, `holders.${state.plus ?? 0}.${running}`);
}

export function tellDerby(
  state: CareerState,
  facts: { said: keyof typeof DERBY_AFTER; high: number; low: number; from: number },
): void {
  tell(state, `derby.${state.plus ?? 0}.${state.season}`, {
    said: facts.said,
    score: `${facts.high}-${facts.low}`,
    from: facts.from,
    to: state.cohesion,
    season: state.season,
  });
}

export function tellMatch(
  state: CareerState,
  facts: {
    fielded: ReadonlySet<string>;
    scorers: readonly string[];
    margin: number;
    won: boolean;
    oppName: string;
  },
): void {
  const voss = state.roster.find((p) => p.id === VOSS_ID);

  if (voss && (state.plus ?? 0) === 0 && state.storyFlags.includes("welcome"))
    tell(state, "voss.arrives");
  if (!voss || !facts.fielded.has(VOSS_ID)) return;
  const scored = facts.scorers.includes(VOSS_NAME);
  const hadScored = state.storyFlags.includes("voss.goal");
  tell(state, "voss.debut");
  if (scored) tell(state, "voss.goal");

  if (scored && hadScored && facts.won && facts.margin === 1 && voss.level >= VOSS_MAN_LEVEL) {
    tell(state, "voss.man", { opp: facts.oppName });
  }
}

export function homegrownInXI(state: CareerState): number | null {
  if (!state.bought) return null;
  const bought = new Set(state.bought);
  return [...state.lineup.out, state.lineup.gk].filter((id) => id && !bought.has(id)).length;
}

export function tellSeason(state: CareerState, summary: SeasonSummary): void {
  const voss = state.roster.find((p) => p.id === VOSS_ID);

  if (
    voss &&
    voss.level >= LEVEL_CAP &&
    state.history.length >= VOSS_STANDARD_SEASONS &&
    state.storyFlags.includes("voss.man")
  ) {
    tell(state, "voss.standard");
  }
  if (summary.position < 1) return;

  const before = state.history.slice(0, -1);
  const thisRun = before.slice(before.length - (summary.season - 1));
  const size = state.clubsByDivision[state.division]?.length ?? 8;
  const row = (place: number) => {
    const order = Object.entries(state.tables[state.division] ?? {})
      .map(([, r]) => r.pts)
      .sort((a, b) => b - a);
    return order[place - 1] ?? 0;
  };
  const clearOfDrop = summary.points - row(summary.position + 1);
  const offTheClimb = row(PROMOTED_PER_SEASON) - summary.points;
  const vars: StoryVars = {
    kind: seasonKind(summary, {
      size,
      clearOfDrop,
      offTheClimb,
      promotedBefore: before.some((s) => s.promoted),
      wentUpFromHere: thisRun.filter((s) => s.promoted && s.division === summary.division).length,
      titleBefore: before.some((s) => s.champion),
      topTitleBefore: before.some(isTopTitle),
      running: titlesRunning(state),
      heldBefore: thisRun.length > 0 && isTopTitle(thisRun[thisRun.length - 1]),
      threeBefore: before.some((_, i) => i > 1 && before.slice(i - 2, i + 1).every(isTopTitle)),
    }),
    season: summary.season,
    division: summary.division,
    position: summary.position,
  };
  const rival = positionOf(state, DERBY_ID);
  if (rival !== null && (summary.promoted || summary.relegated || movesOn(rival, summary.division)))
    vars.rival = rival;
  else if (stayedPut(summary) && before.filter(stayedPut).length < NOBODY_MOVES.length)
    vars.stayed = before.filter(stayedPut).length;
  if (vars.kind === "title-again") vars.again = before.filter(isTopTitle).length;
  if (vars.kind === "ending" || vars.kind === "title-three") {
    const { w, d, l } = state.derbyRecord;
    vars.derby = `${w}-${d}-${l}`;
    const grown = homegrownInXI(state);
    if (grown !== null) vars.grown = grown;

    vars.eleven = [state.lineup.gk, ...state.lineup.out]
      .map((id) => state.roster.find((p) => p.id === id)?.name)
      .filter((name) => name !== undefined)
      .join(NAME_BREAK);
  }
  const id = seasonId(state.plus ?? 0, summary.season);

  if (!state.storyFlags.includes(id)) state.kept = [...(state.kept ?? []), { id, vars }];
  tell(state, id, vars);
}

const seasonId = (run: number, season: number) => `season.${run}.${season}`;

export function bookRuns(history: readonly SeasonSummary[]): SeasonSummary[][] {
  const runs: SeasonSummary[][] = [];
  for (const s of history) {
    if (s.season === 1 || runs.length === 0) runs.push([]);
    runs[runs.length - 1].push(s);
  }
  return runs;
}

export function keptBeat(state: CareerState, run: number, season: number): StoryBeat | null {
  const id = seasonId(run, season);
  const kept = state.kept?.find((b) => b.id === id);
  if (kept) return kept;
  const first = state.history.find(isTopTitle);
  const line = bookRuns(state.history)[run]?.find((s) => s.season === season);
  if (!line || line !== first) return null;
  return {
    id,
    vars: { kind: "ending", season, division: line.division, position: line.position },
  };
}

const stayedPut = (s: SeasonSummary): boolean => !s.promoted && !s.relegated && !s.champion;

const NAME_BREAK = "|";

export type SeasonKind =
  | "ending"
  | "title-three"
  | "title-again"
  | "crown-lost"
  | "title"
  | "title-foot-again"
  | "promotion-first"
  | "promotion-back"
  | "promotion"
  | "relegation"
  | "survival"
  | "near-title"
  | "near-promotion"
  | "foot"
  | "midtable";

export function seasonKind(
  s: SeasonSummary,
  f: {
    size: number;

    clearOfDrop: number;

    offTheClimb: number;
    promotedBefore: boolean;
    wentUpFromHere: number;
    titleBefore: boolean;
    topTitleBefore: boolean;

    running?: number;

    heldBefore?: boolean;

    threeBefore?: boolean;
  },
): SeasonKind {
  if (isTopTitle(s)) {
    if (!f.topTitleBefore) return "ending";
    return f.running === 3 && !f.threeBefore ? "title-three" : "title-again";
  }
  if (s.champion)
    return s.division === BOTTOM_DIVISION && f.titleBefore ? "title-foot-again" : "title";
  if (s.promoted) {
    if (!f.promotedBefore) return "promotion-first";
    return f.wentUpFromHere === 1 ? "promotion-back" : "promotion";
  }
  if (s.relegated) return "relegation";
  if (f.heldBefore) return "crown-lost";
  if (s.division === TOP_DIVISION && s.position === 2) return "near-title";
  if (s.position === PROMOTED_PER_SEASON + 1 && s.division > TOP_DIVISION && f.offTheClimb <= 3)
    return "near-promotion";
  const lastSafe = f.size - RELEGATED_PER_SEASON;
  if (s.division < BOTTOM_DIVISION && s.position === lastSafe && f.clearOfDrop <= 3)
    return "survival";
  if (s.division === BOTTOM_DIVISION && s.position > lastSafe) return "foot";
  return "midtable";
}

export type StoryPicture =
  | "silverware"
  | "title-mud"
  | "title-long-road"
  | "title-bright-lights"
  | "promotion"
  | "champions"
  | "home-end"
  | "floodlights"
  | "river-stand";

export type StoryPerson = "chairman" | "chairman-glum" | "knight" | "knight-cross" | "groundsman";

export const GROUND_PICTURE: readonly StoryPicture[] = ["home-end", "floodlights", "river-stand"];

const TITLE_PICTURE: Readonly<Record<number, StoryPicture>> = {
  4: "title-mud",
  3: "title-long-road",
  2: "title-bright-lights",
};

export type StoryCard = {
  id: string;
  kind: "welcome" | "world" | "season" | "voss" | "derby" | "town" | "ending";

  kicker: string;
  title: string;
  body: string;

  after?: string;

  rule?: HouseWords;

  division: number;

  picture?: StoryPicture;

  playerId?: string;

  person?: StoryPerson;

  eleven?: string[];

  grown?: number;

  climb?: SeasonSummary[];

  derby?: CareerState["derbyRecord"];
};

const DIVISION_WORD: Record<number, string> = {
  5: "Five",
  4: "Four",
  3: "Three",
  2: "Two",
  1: "One",
};

export function storyCard(beat: StoryBeat, state: CareerState): StoryCard | null {
  const v = beat.vars ?? {};
  const num = (k: string) => (typeof v[k] === "number" ? (v[k] as number) : 0);
  const [head, tail] = beat.id.split(".");
  if (head === "welcome") {
    return {
      id: beat.id,
      kind: "welcome",
      kicker: "Elderwick Athletic",
      title: tail ? "Back at the bottom" : "Welcome to Holm Park",
      body: tail ? WELCOME_AGAIN : WELCOME_FIRST,
      division: state.division,
      person: "chairman",
    };
  }
  if (head === "world") {
    const d = Number(tail);
    const world = WORLD_CARD[d];
    if (!world) return null;
    return {
      id: beat.id,
      kind: "world",
      kicker: `Division ${DIVISION_WORD[d]}`,
      title: world.title,
      body: WORLD_INTRO[d],
      after: world.tag,

      ...(d < 5 && HOUSE_WORDS[d] ? { rule: HOUSE_WORDS[d] } : {}),
      division: d,
    };
  }
  if (head === "voss") {
    const b = VOSS_BEATS[tail as keyof typeof VOSS_BEATS];
    if (!b) return null;
    return {
      id: beat.id,
      kind: "voss",
      kicker: "Danny Voss",
      title: b.title,
      body: fill(b.text, v),
      ...(num("to") > num("from")
        ? { after: `${VOSS_NAME} goes from level ${num("from")} to level ${num("to")}.` }
        : {}),
      division: state.division,
      playerId: VOSS_ID,
    };
  }
  if (head === "holders") {
    const said = HOLDERS[Number(beat.id.split(".")[2]) as keyof typeof HOLDERS];
    if (!said) return null;
    return {
      id: beat.id,
      kind: "season",
      kicker: "The Apex",
      title: said.title,
      body: said.text,
      division: TOP_DIVISION,
      picture: "silverware",
      person: "chairman",
    };
  }
  if (head === "derby") {
    const said = v.said as keyof typeof DERBY_AFTER;
    const bank = DERBY_AFTER[said];
    if (!bank) return null;
    return {
      id: beat.id,
      kind: "derby",
      kicker: "The Sallow derby",
      title: DERBY_TITLE[said],
      body: fill(bank[num("season") % bank.length], v),
      after:
        num("from") === num("to")
          ? `Dressing room ${num("to")} of 100, as it was.`
          : `Dressing room ${num("from")} to ${num("to")} of 100.`,
      division: state.division,
      person: said === "win" || said === "draw" ? "knight-cross" : "knight",
    };
  }
  if (head === "town") {
    const said = TOWN_BEATS[tail as keyof typeof TOWN_BEATS];
    if (!said) return null;
    return {
      id: beat.id,
      kind: "town",
      kicker: said.kicker,
      title: said.title,
      body: fill(said.text, v),
      after: fill(said.after, v),
      division: state.division,

      ...(tail?.startsWith("ground")
        ? { picture: GROUND_PICTURE[Number(tail.slice(6)) - 1], person: "groundsman" as const }
        : {}),
      ...(tail === "meeting" ? { person: "chairman" as const } : {}),
      ...(typeof v.playerId === "string" ? { playerId: v.playerId } : {}),
    };
  }
  if (head !== "season") return null;

  const d = num("division");
  const kind = v.kind as SeasonKind;
  const place = ordinalOf(num("position"));
  const said = SEASON_WORDS[kind];
  if (!said || !DIV_SPOKEN[d]) return null;
  const vars = {
    place,
    division: DIV_SPOKEN[d],
    below: DIV_SPOKEN[Math.min(BOTTOM_DIVISION, d + 1)],
    grown: typeof v.grown === "number" ? grownLine(v.grown) : EPILOGUE_GROWN.unknown,
  };
  return {
    id: beat.id,
    kind: isEnding(kind) ? "ending" : "season",
    kicker: `Season ${num("season")}, ${DIV_SPOKEN[d]}`,
    title: fill(said.title, vars),
    body: fill(seasonBody(said.body, d, v.again ? num("again") - 1 : num("season")), vars),
    after: rivalLine(v, kind, d),
    division: d,
    person: GOOD_YEAR.test(kind) ? "chairman" : "chairman-glum",
    ...(kind.startsWith("title") ? { picture: TITLE_PICTURE[d] ?? "silverware" } : {}),
    ...(isEnding(kind) ? { picture: "champions" as const, ...climbOf(beat, state) } : {}),
    ...(kind.startsWith("promotion") ? { picture: "promotion" as const } : {}),
    ...(typeof v.eleven === "string" && v.eleven ? { eleven: v.eleven.split(NAME_BREAK) } : {}),
    ...(typeof v.grown === "number" ? { grown: v.grown } : {}),
  };
}

const GOOD_YEAR = /^(ending|title|promotion|survival)/;

const isEnding = (kind: SeasonKind) => kind === "ending" || kind === "title-three";

function climbOf(beat: StoryBeat, state: CareerState): Pick<StoryCard, "climb" | "derby"> {
  const [, run, season] = beat.id.split(".").map(Number);
  const seasons = bookRuns(state.history)[run] ?? [];
  const [w, d, l] = `${beat.vars?.derby ?? ""}`.split("-").map(Number);
  return {
    climb: seasons.filter((s) => s.season <= season),
    ...(l === undefined ? {} : { derby: { w, d, l } }),
  };
}

const DERBY_TITLE: Record<keyof typeof DERBY_AFTER, string> = {
  win: "The right side of the river",
  draw: "Nobody's river",
  loss: "The wrong side of the river",
  hiding: "A long way home",
};

const TITLE = "Champions";

type SeasonBody = string | readonly string[] | Record<number, string>;
const SEASON_WORDS: Record<SeasonKind, { title: string; body: SeasonBody }> = {
  ending: { title: TITLE, body: EPILOGUE },
  "title-three": { title: "Three", body: TITLE_THREE },
  "title-again": { title: "Champions again", body: TITLE_DIV1_AGAIN },
  "crown-lost": { title: "The empty shelf", body: CROWN_LOST },
  title: { title: TITLE, body: TITLE_BEAT },
  "title-foot-again": { title: TITLE, body: TITLE_DIV5_AGAIN },
  "promotion-first": { title: "Promoted", body: PROMOTION_FIRST },
  "promotion-back": { title: "Back up", body: PROMOTION_BACK },
  promotion: { title: "Promoted", body: PROMOTION_AGAIN },
  relegation: { title: "Down", body: RELEGATION },
  survival: { title: "Safe", body: SURVIVAL },
  "near-title": { title: "One place short", body: NEAR_TITLE },
  "near-promotion": { title: "One place short", body: NEAR_PROMOTION },
  foot: { title: "A long year", body: FOOT_OF_LADDER },
  midtable: { title: "Next year", body: MIDTABLE },
};

function seasonBody(body: SeasonBody, division: number, season: number): string {
  if (typeof body === "string") return body;
  return isTellings(body) ? body[season % body.length] : body[division];
}
const isTellings = (body: SeasonBody): body is readonly string[] => Array.isArray(body);

function grownLine(n: number): string {
  if (n >= 11) return EPILOGUE_GROWN.all;
  const bank = n >= 6 ? EPILOGUE_GROWN.most : n >= 1 ? EPILOGUE_GROWN.some : EPILOGUE_GROWN.none;
  return fill(bank, { n: numberWord(n) });
}

function movesOn(place: number, division: number): boolean {
  return (
    (division > TOP_DIVISION && place <= PROMOTED_PER_SEASON) ||
    (division < BOTTOM_DIVISION && place > 8 - RELEGATED_PER_SEASON)
  );
}

function rivalLine(v: StoryVars, kind: SeasonKind, division: number): string | undefined {
  if (isEnding(kind)) return undefined;
  if (typeof v.rival !== "number")
    return typeof v.stayed === "number" ? NOBODY_MOVES[v.stayed] : undefined;
  const up = division > TOP_DIVISION && (kind.startsWith("title") || kind.startsWith("promotion"));
  if (!up && kind !== "relegation") {
    if (!movesOn(v.rival, division)) return undefined;
    const wentUp = v.rival <= PROMOTED_PER_SEASON;
    const bank = wentUp ? DERBY_MOVES.heldBack : DERBY_MOVES.boughtBack;
    const season = typeof v.season === "number" ? v.season : 0;
    const said = fill(bank[season % bank.length], { rival: ordinalOf(v.rival) });
    const next = wentUp && division > TOP_DIVISION && v.position === PROMOTED_PER_SEASON + 1;
    return next ? `${said} ${DERBY_MOVES.nextInLine[season % 2]}` : said;
  }
  const earned = up ? v.rival <= PROMOTED_PER_SEASON : v.rival > 8 - RELEGATED_PER_SEASON;
  const bank = up
    ? earned
      ? DERBY_MOVES.upBoth
      : DERBY_MOVES.upBought
    : earned
      ? DERBY_MOVES.downBoth
      : DERBY_MOVES.downDocked;
  return fill(bank[division % bank.length], { rival: ordinalOf(v.rival) });
}
