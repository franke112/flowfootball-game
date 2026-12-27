import type {
  Club,
  FormationName,
  PackError,
  PackReveal,
  PackTier,
  Player,
  Position,
} from "@flowfootball/core";
import {
  AGE_MAX,
  BRIEF_POSITIONS,
  DERBY_ID,
  DIVISION_NAME,
  FORMATION_NAMES,
  MID_WINDOW_ROUND,
  PACKS,
  PACK_ROSTER_CAP,
  PACK_TIERS,
  SQUAD_MIN,
  XP_THRESHOLDS,
  YOU_ID,
  briefedSlots,
  clubById,
  hashSeed,
  packPrice,
} from "@flowfootball/core";
import type {
  FarewellError,
  CareerResult,
  CareerState,
  Coach,
  MarketError,
  SheetError,
  Difficulty,
  SeasonSummary,
  StaffError,
  StoryBeat,
  StoryCard,
  TableRow,
  TrainingError,
} from "@flowfootball/career";
import {
  COACHES,
  COACH_SLOTS,
  COHESION_COST_SIGNING,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  DIFFICULTY_LINE,
  PROMOTED_PER_SEASON,
  numberWord,
  RELEGATED_PER_SEASON,
  ROUNDS_PER_SEASON,
  TOP_DIVISION,
  TRAIN_COST,
  TRAIN_PER_ROUND_CAP,
  TREAT_COST,
  advanceRound,
  bloomLine,
  bookRuns,
  buyPack,
  canFieldFormation,
  careerMatchConfig,
  careerIsComplete,
  careerXI,
  declineLine,
  departureLine,
  coachTags,
  dismissPack,
  divisionStandings,
  feeCeiling,
  goldenBoot,
  hasCoach,
  hireCoach,
  ACADEMY_STEPS,
  type AcademyError,
  type GroundError,
  GROUND_STEPS,
  groundStep,
  buildGround,
  academyStep,
  buildAcademy,
  homegrownInXI,
  lastDayLine,
  isCareerError,
  isFielded,
  isTopTitle,
  keepFromPack,
  keptBeat,
  marketOpen,
  packFlavour,
  matchSeed,
  newCareer,
  newGamePlus,
  opponentId,
  oneMoreYear,
  playerPrice,
  positionOf,
  readBeat,
  releasePlayer,
  retirementLine,
  staysLine,
  rotateTiredLegs,
  sackCoach,
  saleReceipt,
  sellPlayer,
  sessionsLeftThisRound,
  staffOf,
  signingLine,
  startNewSeason,
  storyCard,
  suggestXI,
  summerNews,
  swapMen,
  titlesRunning,
  trainPlayer,
  trainable,
  treatPlayer,
  trySetFormation,
  untoldBeat,
  withoutBeats,
  yourFixture,
  youthLine,
  yearPrice,
} from "@flowfootball/career";
import type { ScreenDef } from "./registry";
import { assetUrl } from "../assets";
import { buttonIcon, clear, el, routeButton, stillMounted } from "../shell/dom";
import { isAddressed } from "../shell/hash";
import {
  careerFor,
  clearMatchAbandoned,
  clearSaveNotices,
  peekSaveNotices,
  writeCareer,
} from "../shell/save";
import { layAhead } from "../broadcast/pitch";
import { yourRoster } from "../match/friendly";
import { fixtureGround, ordinal, roundLine, venueWord } from "../match/career";
import { theirWay } from "../match/their-way";
import { clubCrest } from "../ui/club-crest";
import { menThere, roomAfterSigning } from "../ui/squad-facts";
import { storyCardEl } from "../ui/story-card";
import { styleRows, styleWord } from "../ui/tag-words";
import { kitOf, manId, showPortrait } from "../ui/portrait";
import { type PitchTap, standing, teamPitch } from "../ui/team-pitch";
import { groundPanel, personUrl, worldAttr } from "../ui/world";

import { codeOf } from "./exhibition";

import { packetEl, pityLine, windowLine } from "./pack";

export { windowLine };

import { action, careerMatchUnderWay, forgetCareerMatch } from "./match";

import { noticeBlock } from "./menu";

const OPENING_WORLD = hashSeed(0, "career.opening");

export function nextWorld(from: number): number {
  return hashSeed(from, "career.another");
}

function pinnedCareer(rounds: number): CareerState {
  return playedOut(newCareer(OPENING_WORLD), rounds);
}

function playedOut(from: CareerState, rounds: number): CareerState {
  let state = from;
  for (let i = 0; i < rounds && state.phase === "SEASON"; i++) {
    state = advanceOnPaper(state);
  }
  return state;
}

const JOURNEY_SEASONS = 5;

function walkedSeasons(seasons: number): CareerState {
  let state = newCareer(OPENING_WORLD);
  for (let s = 0; s < seasons; s++) {
    state = playedOut(state, ROUNDS_PER_SEASON);
    if (state.phase !== "OFFSEASON") break;
    state = startNewSeason(state);
  }
  return playedOut(state, 2);
}

function finishedBook(state: CareerState): CareerState {
  const last = state.history[state.history.length - 1];
  return {
    ...state,

    division: TOP_DIVISION,
    history: [
      ...state.history,
      {
        season: (last?.season ?? 0) + 1,
        division: TOP_DIVISION,
        position: 1,
        points: 44,
        champion: true,
        promoted: false,
        relegated: false,
        topScorerName: last?.topScorerName ?? null,
        topScorerGoals: last?.topScorerGoals ?? 0,
      },
    ],
  };
}

function advanceOnPaper(state: CareerState): CareerState {
  if (!yourFixture(state)) return state;
  const you = paperScore(state, 0);
  const them = paperScore(state, 1);
  const result = you > them ? "win" : you < them ? "loss" : "draw";
  return advanceRound(state, {
    scoreYou: you,
    scoreOpp: them,
    result,
    scorers: you > 0 ? [nameOfScorer(state)] : [],
  });
}

function paperScore(state: CareerState, side: number): number {
  return hashSeed(state.seed, `career.pinned.${state.season}.${state.round}.${side}`) % 4;
}

function nameOfScorer(state: CareerState): string {
  const { all } = careerXI(state);
  return (all.find((p) => p.pos === "ATT") ?? all[0])?.name ?? "";
}

export type CareerRoom = "training" | "market" | "backroom";

export type CareerOpened = CareerRoom | "journey" | "sheet";

export type CareerFace = "start" | "hub" | "summer" | "story" | CareerOpened;

export const ROOMS: readonly CareerRoom[] = ["training", "market", "backroom"];

export function isRoom(id: string): id is CareerRoom {
  return (ROOMS as readonly string[]).includes(id);
}

export function faceOf(state: CareerState | null): CareerFace {
  if (!state) return "start";
  return state.phase === "OFFSEASON" ? "summer" : "hub";
}

interface CareerAddress {
  readonly id: string;

  readonly label: string;

  readonly opens: CareerOpened | null;

  readonly mint: () => CareerState | null;

  readonly tells?: true;
}

const CAREER_ADDRESSES: readonly CareerAddress[] = [
  { id: "hub", label: "The club between fixtures", opens: null, mint: () => pinnedCareer(3) },
  {
    id: "summer",
    label: "The season closed, and the summer",
    opens: null,
    mint: () => pinnedCareer(ROUNDS_PER_SEASON),
  },
  { id: "start", label: "Before there is a career", opens: null, mint: () => null },
  {
    id: "training",
    label: "The training ground, with the round's sessions half spent",
    opens: "training",
    mint: () => spentSessions(pinnedCareer(3)),
  },
  {
    id: "market",
    label: "The market, in an open window",
    opens: "market",
    mint: () => pinnedCareer(3),
  },
  {
    id: "backroom",
    label: "The backroom, one man hired and a slot still free",
    opens: "backroom",
    mint: () => withStaff(pinnedCareer(6)),
  },
  {
    id: "scouting",
    label: "The market, with a scouting delivery on the table",
    opens: "market",
    mint: () => withDelivery(pinnedCareer(3)),
  },
  {
    id: "journey",
    label: "The book, five seasons in and one of them a promotion",
    opens: "journey",
    mint: () => walkedSeasons(JOURNEY_SEASONS),
  },
  {
    id: "journey-done",
    label: "The book, finished — a title in the Apex, and the ladder offered again",
    opens: "journey",
    mint: () => finishedBook(walkedSeasons(JOURNEY_SEASONS)),
  },
  {
    id: "sheet",
    label: "The team sheet, three rounds in, holding nobody",
    opens: "sheet",
    mint: () => pinnedCareer(3),
  },
  {
    id: "story",
    label: "The first story card of a new career",
    opens: null,
    mint: () => newCareer(OPENING_WORLD),
    tells: true,
  },
  {
    id: "story-ending",
    label: "The ending, with the roll of honour",
    opens: null,
    mint: () => toldEnding(finishedBook(walkedSeasons(JOURNEY_SEASONS))),
    tells: true,
  },
];

function toldEnding(state: CareerState): CareerState {
  const last = state.history[state.history.length - 1];
  if (!last) return state;
  const names = careerXI(state).all.map((p) => p.name);
  return {
    ...withoutBeats(state),
    beats: [
      {
        id: `season.0.${last.season}`,
        vars: {
          kind: "ending",
          season: last.season,
          division: last.division,
          position: last.position,
          grown: homegrownInXI(state) ?? names.length,
          eleven: names.join("|"),
          derby: `${state.derbyRecord.w}-${state.derbyRecord.d}-${state.derbyRecord.l}`,
        },
      },
    ],
  };
}

function addressFor(stateId: string): CareerAddress | null {
  return CAREER_ADDRESSES.find((a) => a.id === stateId) ?? null;
}

export const ROOM_TITLE: Record<CareerRoom, string> = {
  training: "The training ground",
  market: "The market",
  backroom: "The backroom",
};

export function roomStandfirst(room: CareerRoom, state: CareerState): string {
  if (room === "training") {
    return `${sessionsLeftThisRound(state)} of ${TRAIN_PER_ROUND_CAP} sessions left`;
  }

  if (room === "market") {
    if (state.pendingPack) return `${state.pendingPack.candidates.length} in the room`;
    return marketOpen(state) ? "The window is open" : "The window is shut";
  }

  const stands = groundStep(state);
  if (state.coaches.length >= COACH_SLOTS && stands < GROUND_STEPS.length)
    return `Holm Park, ${stands} of ${GROUND_STEPS.length} built`;
  return `${state.coaches.length} of ${COACH_SLOTS} slots filled`;
}

export function journeyStandfirst(state: CareerState): string {
  const seasons = state.history.length;
  if (seasons === 0) return "No seasons yet";
  return seasons === 1 ? "1 season written" : `${seasons} seasons written`;
}

export function sheetStandfirst(state: CareerState): string {
  const resting = state.roster.filter((p) => !isFielded(state, p.id)).length;
  return resting === 1 ? "1 man not playing" : `${resting} men not playing`;
}

export function grownWord(state: CareerState): string {
  const grown = homegrownInXI(state);
  return grown === null ? "not counted" : `${grown} of ${careerXI(state).all.length}`;
}

export function sheetRefusal(error: SheetError): string {
  if (error === "SAME_MAN") return "Already him";
  if (error === "NOT_ON_ROSTER") return "Not in the squad";
  if (error === "BOTH_PLAYING") return "Both are playing";
  if (error === "NEITHER_PLAYING") return "Neither is playing";
  if (error === "KEEPER_SLOT") return "Only a keeper goes in goal";
  return "A different band";
}

export function trainingRefusal(error: TrainingError): string {
  switch (error) {
    case "NOT_ENOUGH_COINS":
      return "Not enough coins";
    case "ALREADY_THIS_ROUND":
      return "Booked this round";
    case "ROUND_CAP_REACHED":
      return "No sessions left this round";
    case "ALREADY_FRESH":
      return "Legs are fresh";
    case "AT_HIS_CEILING":
      return "At his ceiling";
    default:
      return "Not on the books";
  }
}

export function marketRefusal(error: MarketError): string {
  switch (error) {
    case "MARKET_CLOSED":
      return "The window is shut";
    case "SQUAD_AT_THE_FLOOR":
      return `The squad is at ${SQUAD_MIN}`;
    case "SQUAD_WOULD_COLLAPSE":
      return "The sheet would not stand up";
    default:
      return "Not on the books";
  }
}

export function farewellRefusal(error: FarewellError): string {
  switch (error) {
    case "NOT_ENOUGH_COINS":
      return "Not enough coins";
    case "ROSTER_FULL":
      return `The books are full at ${PACK_ROSTER_CAP}`;
    case "TOO_OLD":
      return `Nobody is asked past ${AGE_MAX}`;
    case "NOT_SUMMER":
      return "Only in the summer";
    default:
      return "Not on the books";
  }
}

export function packRefusal(error: PackError): string {
  switch (error) {
    case "MARKET_CLOSED":
      return "The window is shut";
    case "NOT_ENOUGH_COINS":
      return "Not enough coins";
    case "ROSTER_FULL":
      return `The books are full at ${PACK_ROSTER_CAP}`;
    case "PACK_ALREADY_OPEN":
      return "A delivery is already on the table";
    case "NO_PACK_OPEN":
      return "No delivery on the table";
    default:
      return "Not in this delivery";
  }
}

export function staffRefusal(error: StaffError): string {
  switch (error) {
    case "NOT_ENOUGH_COINS":
      return "Not enough coins";
    case "STAFF_FULL":
      return "Every slot is taken";
    case "ALREADY_HIRED":
      return "Already on the staff";
    case "NOT_ON_STAFF":
      return "Not on the staff";
    default:
      return "Nobody of that name";
  }
}

export function academyRefusal(error: AcademyError | GroundError): string {
  return error === "NOT_ENOUGH_COINS" ? "Not enough coins" : "All of it is built";
}

export function academyTitle(built: number): string {
  if (built === 0) return "The academy, nothing built yet";
  return built === ACADEMY_STEPS.length
    ? "The academy, all of it built"
    : `The academy, ${built} of ${ACADEMY_STEPS.length} steps built`;
}

export function groundTitle(built: number): string {
  if (built === 0) return "Holm Park, as you found it";
  return built === GROUND_STEPS.length
    ? "Holm Park, all of it built"
    : `Holm Park, ${built} of ${GROUND_STEPS.length} built`;
}

export function refusalOf<E extends string>(result: CareerResult<E>): E | null {
  return isCareerError(result) ? result.error : null;
}

function divisionWord(division: number): string {
  return DIVISION_NAME[division] ?? `Division ${division}`;
}

function bandOf(state: CareerState, position: number, size: number): "up" | "down" | "" {
  if (position <= PROMOTED_PER_SEASON && state.division > 1) return "up";
  if (position > size - RELEGATED_PER_SEASON && state.division < 5) return "down";
  return "";
}

const BAND_WORD: Record<string, string> = {
  up: "Promotion place",
  down: "Relegation place",
  "": "",
};

export function seasonVerdict(state: CareerState): string {
  const last = state.history[state.history.length - 1];
  if (!last) return "";

  if (last.champion) return last.promoted ? "Champions, and promoted." : "Champions.";
  if (last.promoted) return "Promoted.";
  if (last.relegated) return "Relegated.";
  return "You stay where you are.";
}

function crest(club: Club, size: "lg" | "sm"): HTMLElement {
  return clubCrest(club, `ccrest ccrest--${size}`);
}

function section(
  label: string,
  children: readonly Node[],

  extraClass?: string,
): HTMLElement {
  return el("section", {
    class: extraClass ? `csec ${extraClass}` : "csec",
    children: [el("h2", { class: "csec__label t-chrome-sm", text: label }), ...children],
  });
}

function fact(label: string, value: string, note = ""): HTMLElement {
  return el("div", {
    class: "cfact",
    children: [
      el("span", { class: "cfact__label t-note", text: label }),
      el("span", { class: "cfact__value t-chrome-lg", text: value }),
      ...(note ? [el("span", { class: "cfact__note t-caption", text: note })] : []),
    ],
  });
}

function factRow(children: readonly HTMLElement[]): HTMLElement {
  return el("div", { class: "cfacts", children });
}

function clubPlate(you: Club): HTMLElement {
  return el("section", {
    class: "cplate",
    children: [
      groundPanel({ club: you.id }),
      crest(you, "lg"),
      el("p", { class: "cplate__world t-chrome-sm", text: "Elderwick" }),
      el("h1", { class: "cplate__club t-display-2", text: you.name }),
      el("p", {
        class: "cplate__line t-chrome",
        text: `${divisionWord(you.division)} · a new career`,
      }),
      el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
      el("p", { class: "cplate__blurb t-caption", text: you.blurb }),
    ],
  });
}

function hubHead(state: CareerState, you: Club, underWay: boolean): HTMLElement {
  const oppId = opponentId(state);
  const them = oppId ? clubById(oppId) : null;
  const standing = [
    el("h1", { class: "ctie__you t-chrome-lg", text: you.name }),
    el("p", {
      class: "ctie__standing t-chrome-sm",
      text: [
        divisionWord(state.division),
        ...(titlesRunning(state) > 0 ? ["holders"] : []),
        roundLine(state),
      ].join(" · "),
    }),
    el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
  ];
  if (!them) {
    return el("section", {
      class: "ctie ctie--head",
      children: [
        ...standing,
        el("p", { class: "ctie__kind t-chrome-sm", text: "The season" }),
        el("p", { class: "ctie__clubs t-body-sm", text: "Every fixture is played." }),
      ],
    });
  }
  const cfg = careerMatchConfig(state);
  const weather = cfg?.matchday.weather?.label ?? "";
  const derby = them.id === DERBY_ID;
  const d = state.derbyRecord;
  const closing = lastDayLine(state);
  const ground = fixtureGround(state);
  layAhead({ club: ground.club, division: state.division });
  return el("section", {
    class: "ctie ctie--head",
    attrs: { "data-tie": `${you.id}-${them.id}` },
    children: [
      groundPanel(ground),
      ...standing,
      el("p", {
        class: "ctie__kind t-chrome-sm",
        text: `${venueWord(state)} · ${underWay ? "under way" : "next fixture"}`,
      }),
      el("div", {
        class: "ctie__crests",
        children: [
          crest(you, "sm"),
          el("p", { class: "ctie__shorts t-display-3", text: `${you.short} v ${them.short}` }),
          crest(them, "sm"),
        ],
      }),
      el("p", { class: "ctie__clubs t-body-sm", text: them.name }),

      ...(weather
        ? [el("p", { class: "ctie__meta t-chrome-sm", text: `The pitch: ${weather}` })]
        : []),
      ...(closing ? [el("p", { class: "ctie__close t-body-sm", text: closing })] : []),
      ...(derby
        ? [
            el("p", {
              class: "ctie__derby t-caption",
              text:
                d.w + d.d + d.l === 0
                  ? "The derby. Your first."
                  : `The derby. All time: ${d.w} won, ${d.d} drawn, ${d.l} lost.`,
            }),
          ]
        : []),
    ],
  });
}

function tableBlock(state: CareerState): HTMLElement {
  const rows = divisionStandings(state);
  const size = rows.length;

  const played = rows.some(({ row }) => row.p > 0);
  const head = ["", "Club", "P", "W", "D", "L", "GF", "GA", "Pts"];
  const body = rows.map(({ clubId, row }, i) => {
    const club = clubById(clubId);
    const position = i + 1;
    const band = played ? bandOf(state, position, size) : "";
    const mine = clubId === YOU_ID;
    return el("tr", {
      class: "ctable__row",
      attrs: {
        "data-band": band,
        "data-you": mine ? "true" : "false",
      },
      children: [
        el("td", { class: "ctable__pos t-num", text: `${position}` }),
        el("td", {
          class: "ctable__club",
          children: [
            ...(club ? [clubCrest(club, "ctable__crest", false)] : []),
            el("span", { class: "ctable__name t-body-sm", text: club?.name ?? clubId }),
            el("span", {
              class: "ctable__mark t-note",
              text: mine ? "You" : (BAND_WORD[band] ?? ""),
            }),
          ],
        }),
        ...numberCells(row),
      ],
    });
  });
  return el("section", {
    class: "csec",
    children: [
      el("h2", { class: "csec__label t-chrome-sm", text: `The ${divisionWord(state.division)}` }),
      el("table", {
        class: "ctable",
        children: [
          el("thead", {
            children: [
              el("tr", {
                children: head.map((h) =>
                  el("th", { class: "ctable__head t-note", attrs: { scope: "col" }, text: h }),
                ),
              }),
            ],
          }),
          el("tbody", { children: body }),
        ],
      }),
    ],
  });
}

function numberCells(row: TableRow): HTMLElement[] {
  return [row.p, row.w, row.d, row.l, row.gf, row.ga, row.pts].map((n, i) =>
    el("td", {
      class: i === 6 ? "ctable__num ctable__num--pts t-num" : "ctable__num t-num",
      text: `${n}`,
    }),
  );
}

function shapesRow(state: CareerState, onChange: (next: CareerState) => void): HTMLElement {
  return el("div", {
    class: "cshapes",
    children: FORMATION_NAMES.map((name: FormationName) => {
      const picked = name === state.formation;

      const canFill = canFieldFormation(state, name);
      const button = el("button", {
        class: "cshape t-chrome-sm",
        attrs: {
          type: "button",
          "aria-pressed": picked ? "true" : "false",
          "data-shape": name,
          "data-fillable": canFill ? "true" : "false",
          ...(picked || canFill ? {} : { disabled: "", "aria-disabled": "true" }),
        },
        children: [
          el("span", { class: "cshape__name", text: name }),
          el("span", {
            class: "cshape__state t-note",

            text: picked
              ? canFill
                ? "Playing"
                : "Playing · short of men"
              : canFill
                ? ""
                : "Not enough men",
          }),
        ],
      });

      button.addEventListener("click", () => {
        if (picked) return;
        const next = trySetFormation(state, name);
        if (!isCareerError(next)) onChange(next);
      });
      return button;
    }),
  });
}

let picked: { mark: string; sheet: string; said: string } | null = null;

const eleven = (state: CareerState): string => [state.lineup.gk, ...state.lineup.out].join(" ");

export function changesSaid(before: CareerState, after: CareerState): string {
  const was = new Set([before.lineup.gk, ...before.lineup.out]);
  const n = [after.lineup.gk, ...after.lineup.out].filter((id) => !was.has(id)).length;
  return n === 0 ? "The same eleven" : n === 1 ? "One man changed" : `${n} men changed`;
}

function pickRow(state: CareerState, onChange: (next: CareerState) => void): HTMLElement {
  const sheet = eleven(state);
  const pick = (label: string, mark: string, fn: () => CareerState): HTMLElement => {
    const answer = picked?.mark === mark && picked.sheet === sheet ? picked.said : null;
    const button = el("button", {
      class: "btn btn--secondary t-chrome-lg",
      attrs: { type: "button", "data-pick": mark },
      children: [
        el("span", {
          class: "btn__label btn__label--stacked",
          children: [
            el("span", { text: label }),
            ...(answer ? [el("span", { class: "btn__price t-caption", text: answer })] : []),
          ],
        }),
      ],
    });
    button.addEventListener("click", () => {
      const next = fn();
      picked = { mark, sheet: eleven(next), said: changesSaid(state, next) };
      onChange(next);
    });
    return button;
  };
  return el("div", {
    class: "panel__row",
    children: [
      pick("Pick by rating", "rating", () => suggestXI(state)),
      pick("Pick freshest", "legs", () => rotateTiredLegs(state)),
    ],
  });
}

export function bookBadge(s: SeasonSummary): string {
  if (s.champion) return s.promoted ? "Champions · promoted" : "Champions";
  if (s.promoted) return "Promoted";
  if (s.relegated) return "Relegated";
  return "";
}

function bookBlock(state: CareerState, onRead: (beat: StoryBeat) => void): HTMLElement {
  if (state.history.length === 0) {
    return section("The book", [
      el("p", {
        class: "cbook__empty t-body-sm",
        text:
          "No season has finished yet, so there is nothing written. The first line goes in the day " +
          "this one ends — where you finished, how many points, and whether the club went up or down.",
      }),
    ]);
  }

  const runs = bookRuns(state.history);
  return section("The book", [
    ...runs
      .map((run, i) => [
        ...(runs.length > 1
          ? [el("h3", { class: "cbook__run t-chrome-sm", text: climbName(i) })]
          : []),
        el("ul", {
          class: "cbook",
          children: run
            .slice()
            .reverse()
            .map((s) => bookRow(s, keptBeat(state, i, s.season), onRead)),
        }),
      ])
      .reverse()
      .flat(),
  ]);
}

const CLIMB_WORDS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"];

export function climbName(run: number): string {
  const word = CLIMB_WORDS[run];
  return word ? `The ${word} climb` : `Climb ${run + 1}`;
}

function bookRow(
  s: SeasonSummary,
  kept: StoryBeat | null,
  onRead: (beat: StoryBeat) => void,
): HTMLElement {
  const facts = [
    el("span", { class: "cbook__season t-chrome-sm", text: `Season ${s.season}` }),
    el("span", {
      class: "cbook__where t-body-sm",
      text: `${ordinal(s.position)} in the ${divisionWord(s.division)} · ${s.points} pts`,
    }),

    el("span", {
      class: "cbook__facts",
      children: [
        ...(bookBadge(s) ? [el("span", { class: "cbook__note t-note", text: bookBadge(s) })] : []),
        ...(s.topScorerName
          ? [
              el("span", {
                class: "cbook__scorer",
                children: [
                  el("span", {
                    class: "cbook__scorer-label t-note",
                    text: "Leading scorer",
                  }),
                  el("span", {
                    class: "cbook__scorer-value t-body-sm",
                    text: `${s.topScorerName}, ${s.topScorerGoals}`,
                  }),
                ],
              }),
            ]
          : []),
      ],
    }),
  ];
  if (!kept) return el("li", { class: "cbook__line", children: facts });
  const open = el("button", {
    class: "cbook__line cbook__line--opens",
    attrs: { type: "button", "data-read": kept.id },
    children: facts,
  });
  open.addEventListener("click", () => onRead(kept));
  return el("li", { children: [open] });
}

function bestRunning(history: readonly SeasonSummary[]): number {
  let best = 0;
  for (const run of bookRuns(history)) {
    let n = 0;
    for (const s of run) {
      n = isTopTitle(s) ? n + 1 : 0;
      best = Math.max(best, n);
    }
  }
  return best;
}

export function stillToWrite(history: readonly SeasonSummary[]): [string, string][] {
  if (!history.some(isTopTitle)) return [];
  const running = bestRunning(history);
  const grown = history.filter(isTopTitle).flatMap((s) => (s.grown === undefined ? [] : [s.grown]));
  const lost = history
    .filter((s) => s.division === TOP_DIVISION)
    .flatMap((s) => (s.lost === undefined ? [] : [s.lost]));
  const best = grown.length > 0 ? Math.max(...grown) : null;
  const fewest = lost.length > 0 ? Math.min(...lost) : null;
  return [
    ["Three titles running", running >= 3 ? "Written" : `${running} so far`],
    [
      "A title with eleven the club never bought",
      best === null ? "Not counted yet" : best >= 11 ? "Written" : `Best so far ${best} of 11`,
    ],
    [
      "A season in the Apex without losing",
      fewest === null
        ? "Not counted yet"
        : fewest === 0
          ? "Written"
          : `Fewest lost so far ${fewest}`,
    ],
  ];
}

function stillToWriteBlock(state: CareerState): HTMLElement[] {
  const lines = stillToWrite(state.history);
  if (lines.length === 0) return [];
  return [
    section(
      "Still to write",
      [
        el("ul", {
          class: "cbook",
          children: lines.map(([what, how]) =>
            el("li", {
              class: "cbook__line",
              children: [
                el("span", { class: "cbook__where t-body-sm", text: what }),
                el("span", {
                  class: "cbook__facts",
                  children: [el("span", { class: "cbook__note t-note", text: how })],
                }),
              ],
            }),
          ),
        }),
      ],
      "ctowrite",
    ),
  ];
}

const NO_LAD = "Nobody this summer. The squad had no place left for a lad.";

function climbs(state: CareerState): { name: string; from: number; to: number }[] {
  const now = new Map(state.roster.map((p) => [p.id, p.level]));
  const slower = new Set((state.offseasonNews?.declined ?? []).map((m) => m.name));
  return (state.risen ?? [])
    .map((m) => ({ name: m.name, from: m.from, to: now.get(m.id) ?? 0 }))
    .filter((m) => m.to > m.from && !slower.has(m.name));
}

function summerBlock(state: CareerState, apply: (next: CareerState) => void): HTMLElement {
  const news = state.offseasonNews && summerNews(state.offseasonNews);
  const { seed, season } = state;
  type Line = { readonly text: string; readonly fact?: string; readonly act?: HTMLElement };
  const list = (label: string, lines: readonly Line[]): HTMLElement | null =>
    lines.length === 0
      ? null
      : el("div", {
          class: "cnews",
          children: [
            el("h3", { class: "cnews__label t-note", text: label }),
            el("ul", {
              class: "cnews__list",
              children: lines.map((l) =>
                el("li", {
                  class: "cnews__line t-body-sm",
                  children: [
                    document.createTextNode(l.text),
                    ...(l.fact ? [el("span", { class: "cnews__fact t-facts", text: l.fact })] : []),
                    ...(l.act ? [l.act] : []),
                  ],
                }),
              ),
            }),
          ],
        });

  const before = state.retiredNames.length - (news?.retired ?? []).filter((r) => !r.stays).length;
  const who = (stays: boolean) =>
    (news?.retired ?? []).flatMap((r, i) =>
      (r.stays ?? false) === stays ? [[r, i] as const] : [],
    );

  const told = new Set((news?.bloomed ?? []).map((m) => m.name));
  const climbed = new Map(climbs(state).map((m) => [m.name, `Level ${m.from} to ${m.to}`]));
  const blocks = news
    ? [
        list(
          "Hung up the boots",

          who(false).map(([r, i]) => ({
            text: retirementLine(seed, before + i, r.name, r.age),
            ...(r.man
              ? {
                  fact: `Level ${r.man.level} · ${r.man.subPos}`,
                  act: roomAction(
                    `One more year · ${yearPrice(r.man)}`,
                    "stay",
                    oneMoreYear(state, r.man.id),
                    farewellRefusal,
                    apply,
                    `Pay ${yearPrice(r.man)}?`,
                  ),
                }
              : {}),
          })),
        ),
        list("One more season", [
          ...news.stayedOn.map((n) => ({ text: n })),
          ...who(true).map(([r, i]) => ({ text: staysLine(seed, before + i, r.name) })),
        ]),
        list(
          "Legs going",
          news.declined.map((d, i) => ({
            text: declineLine(seed, season, i, d.name),
            fact: `Level ${d.level} now`,
          })),
        ),
        list(
          "Up from the academy",

          news.academy.length === 0
            ? [{ text: NO_LAD }]
            : news.academy.map((a, i) => ({
                text: youthLine(seed, season, i, a.name, a.subPos),
                fact: `Level ${a.level ?? 1} · potential ${a.potential} of 5`,
              })),
        ),
        list(
          "The scouts had them low",
          news.bloomed.map((b, i) => ({
            text: bloomLine(seed, season, i, b.name),
            fact: climbed.get(b.name) ?? `Level ${b.level}`,
          })),
        ),
        list(
          "Better for the season",
          [...climbed].flatMap(([text, fact]) => (told.has(text) ? [] : [{ text, fact }])),
        ),
      ].filter((n): n is HTMLElement => n !== null)
    : [];
  return section("The summer", [
    ...(blocks.length > 0
      ? blocks
      : [el("p", { class: "cnews__quiet t-body-sm", text: "A quiet summer at the Wick." })]),
  ]);
}

interface Face {
  face: CareerFace;

  world?: number;
  stage: HTMLElement[];
  title: string;

  stake?: HTMLElement;

  row?: HTMLElement;
  controls: HTMLElement[];
}

function stakeStrip(items: readonly (readonly [string, string])[]): HTMLElement {
  return el("dl", {
    class: "cstake",
    children: items.map(([label, value]) =>
      el("div", {
        class: "cstake__item",
        children: [
          el("dt", { class: "cstake__label t-note", text: label }),
          el("dd", { class: "cstake__value t-chrome", text: value }),
        ],
      }),
    ),
  });
}

export const HALL_DOORS = [
  "training",
  "market",
  "backroom",
  "journey",
  "sheet",
] as const satisfies readonly CareerOpened[];

type UnreachableFace = Exclude<CareerOpened, (typeof HALL_DOORS)[number]>;
const _everyOpenableFaceHasADoor: [UnreachableFace] extends [never] ? true : false = true;
void _everyOpenableFaceHasADoor;

export function doorTitle(id: CareerOpened): string {
  if (isRoom(id)) return ROOM_TITLE[id];
  return id === "journey" ? "The book" : "The team sheet";
}

export function doorLine(id: CareerOpened, state: CareerState): string {
  if (isRoom(id)) return roomStandfirst(id, state);
  return id === "journey" ? journeyStandfirst(state) : sheetStandfirst(state);
}

function hall(
  state: CareerState,
  onOpen: (face: CareerOpened) => void,
  last: readonly HTMLElement[] = [],
  label = "The week",
): HTMLElement {
  return section(label, [
    el("div", {
      class: "crooms",
      children: [
        ...HALL_DOORS.map((id) => {
          const door = roomDoor(id, doorTitle(id), doorLine(id, state), {
            ...(isRoom(id) ? { "data-room": id } : { "data-open": id }),
          });
          door.addEventListener("click", () => onOpen(id));
          return door;
        }),
        ...last,
      ],
    }),
  ]);
}

function roomDoor(
  sign: string,
  name: string,
  line: string,
  attrs: Readonly<Record<string, string>>,
): HTMLElement {
  const short = name.replace(/^The /, "");
  return el("button", {
    class: "btn btn--secondary crooms__door",
    attrs: { type: "button", ...attrs },
    children: [
      el("img", {
        class: "crooms__sign",
        attrs: { src: assetUrl(`icon.door-${sign}`), alt: "", width: "96", height: "96" },
      }),
      el("span", {
        class: "btn__label btn__label--stacked",
        children: [
          el("span", {
            class: "crooms__name",
            text: short.charAt(0).toUpperCase() + short.slice(1),
          }),
          el("span", { class: "btn__price t-note", text: line }),
        ],
      }),
    ],
  });
}

export function tableLine(state: CareerState): string {
  const rows = divisionStandings(state);
  const place = positionOf(state, YOU_ID);
  const own = rows.find(({ clubId }) => clubId === YOU_ID)?.row;
  if (place === null || !own || rows.every(({ row }) => row.p === 0)) return "No matches yet";
  const rival = rows[place === 1 ? 1 : 0]?.row;
  const gap = Math.abs((rival?.pts ?? own.pts) - own.pts);
  const top = place === 1 ? `${gap} clear` : `${gap} off the top`;
  return `${ordinal(place)}, ${gap === 0 ? "level on points" : top}`;
}

function tableDoor(state: CareerState): HTMLElement {
  return doorDown("table", "The table", tableLine(state), ".ctable");
}

function doorDown(goes: string, name: string, line: string, target: string): HTMLElement {
  const door = roomDoor(goes, name, line, { "data-goes": goes });
  door.addEventListener("click", () => {
    const stage = door.closest(".stage");
    const block = stage?.querySelector(target)?.closest(".csec");
    if (!stage || !block) return;

    const top =
      stage.scrollTop + block.getBoundingClientRect().top - stage.getBoundingClientRect().top - 12;
    stage.scrollTo({
      top,
      behavior: document.body.classList.contains("no-motion") ? "auto" : "smooth",
    });
  });
  return door;
}

function roomAction<E extends string>(
  label: string,
  mark: string,
  probe: CareerResult<E>,
  say: (error: E) => string,
  onOk: (next: CareerState) => void,
  sure?: string,
): HTMLElement {
  const refused = isCareerError(probe);

  const button = el("button", {
    class: "caction",
    attrs: {
      type: "button",
      "data-act": mark,
      "data-live": refused ? "false" : "true",
      ...(refused ? { disabled: "", "aria-disabled": "true" } : {}),
    },
    children: [
      el("span", { class: "caction__name t-chrome-sm", text: label }),
      el("span", { class: "caction__why t-note", text: refused ? say(probe.error) : "" }),
    ],
  });
  if (!refused) {
    const next: CareerState = probe;
    const name = button.querySelector(".caction__name");
    if (sure === undefined || !name) button.addEventListener("click", () => onOk(next));
    else askTwice(button, name, sure, () => onOk(next));
  }
  return button;
}

const ASK_MS = 700;

function askTwice(button: HTMLElement, name: Element, sure: string, onOk: () => void): void {
  const label = name.textContent;
  let deafUntil = 0;
  button.addEventListener("click", () => {
    if (performance.now() < deafUntil) return;
    if (button.dataset.sure === "true") {
      asked = null;
      onOk();
      return;
    }
    asked?.();
    const put = (text: string | null, on: boolean) => {
      name.textContent = text;
      button.dataset.sure = `${on}`;
    };
    put(sure, true);
    asked = () => put(label, false);
    deafUntil = performance.now() + ASK_MS;
    button.style.pointerEvents = "none";
    setTimeout(() => button.style.removeProperty("pointer-events"), ASK_MS);
  });
}

function panelAsk(
  label: string,
  rank: "primary" | "secondary",
  mark: Record<string, string>,
  price: string,
  sure: string,
  onOk: () => void,
): HTMLElement {
  const button = action(label, rank, () => {}, mark, price);
  const name = button.querySelector(".btn__label > span");
  if (name) askTwice(button, name, sure, onOk);
  return button;
}

let asked: (() => void) | null = null;

const roundel = (p: Player): HTMLElement | undefined => portraitOf(p, "crow__man");

function portraitOf(p: Player, cls: string): HTMLElement | undefined {
  if (!p.faceId) return undefined;
  const img = el("img", { class: cls, attrs: { alt: "" } });
  showPortrait(img, manId(p.faceId, "in-hand", kitOf(p)));
  return img;
}

function roomRow(
  key: string,
  head: string,
  name: string,
  facts: string,
  actions: readonly HTMLElement[],
  picture?: string | HTMLElement,
): HTMLElement {
  return rowOfFacts(key, head, name, [facts], actions, picture);
}

function rowOfFacts(
  key: string,
  head: string,
  name: string,
  facts: readonly string[],
  actions: readonly HTMLElement[],
  picture?: string | HTMLElement,
): HTMLElement {
  const shape = picture instanceof HTMLElement && picture.matches(".crow__man") ? "man" : "face";
  return el("li", {
    class: picture ? `crow crow--${shape}` : "crow",
    attrs: { "data-row": key },
    children: [
      ...(typeof picture === "string"
        ? [el("img", { class: "crow__face", attrs: { src: personUrl(picture), alt: "" } })]
        : picture
          ? [picture]
          : []),
      el("span", { class: "crow__head t-note", text: head }),
      el("span", { class: "crow__name t-body-sm", text: name }),
      ...facts.map((line) => el("span", { class: "crow__facts t-facts", text: line })),
      el("div", { class: "crow__acts", children: actions }),
    ],
  });
}

function roomList(children: readonly HTMLElement[]): HTMLElement {
  return el("ul", { class: "crows", children });
}

function difficultyPicker(chosen: Difficulty, onPick: (d: Difficulty) => void): HTMLElement {
  return el("ul", {
    class: "cdiffs",
    children: DIFFICULTIES.map((d) => {
      const btn = el("button", {
        class: "btn btn--secondary t-chrome",
        attrs: {
          type: "button",
          "data-difficulty": d,
          ...(d === chosen ? { "data-picked": "1" } : {}),
          "aria-pressed": d === chosen ? "true" : "false",
        },
        children: [el("span", { class: "btn__label", text: DIFFICULTY_LABEL[d] })],
      });
      btn.addEventListener("click", () => onPick(d));
      return el("li", {
        class: "cdiff",
        children: [btn, el("p", { class: "cdiff__line t-caption", text: DIFFICULTY_LINE[d] })],
      });
    }),
  });
}

function startFace(
  you: Club,
  world: number,
  chosen: Difficulty,
  onStart: () => void,
  onAnother: () => void,
  onDifficulty: (d: Difficulty) => void,
): Face {
  const code = codeOf(world);
  const begin = el("button", {
    class: "btn btn--primary t-chrome-lg",
    attrs: { type: "button", "data-start": "career" },
    children: [buttonIcon("career"), el("span", { class: "btn__label", text: "Start a career" })],
  });
  begin.addEventListener("click", onStart);
  const another = el("button", {
    class: "btn btn--secondary t-chrome-lg",
    attrs: { type: "button", "data-world": "another" },
    children: [el("span", { class: "btn__label", text: "Another world" })],
  });
  another.addEventListener("click", onAnother);
  return {
    face: "start",
    title: `${you.short} · world ${code}`,
    stage: [
      clubPlate(you),

      section("How strong the others are", [
        difficultyPicker(chosen, onDifficulty),
        el("p", {
          class: "cworld__note t-caption",
          text: "This can be changed later, in Settings. It moves the other thirty-nine clubs, never your own men.",
        }),
      ]),
      section("What a career is", [
        factRow([
          fact("Divisions", "Five", "The Foundation up to the Apex."),
          fact("The season", `${ROUNDS_PER_SEASON} rounds`, "Everyone plays everyone once."),

          fact(
            "To go up",
            `Top ${numberWord(PROMOTED_PER_SEASON).toLowerCase()}`,
            `Bottom ${numberWord(RELEGATED_PER_SEASON).toLowerCase()}, and you go down.`,
          ),
        ]),
        el("p", {
          class: "cnote t-caption",
          text:
            "You pick the shape and the eleven; the cards do the football. Every other fixture in " +
            "every division is played on the same day, so four tables move while you play one match.",
        }),
      ]),
      section("The world", [
        el("div", {
          class: "cworld",
          children: [el("p", { class: "cworld__code t-display-3", text: code }), another],
        }),
        el("p", {
          class: "cworld__note t-caption",
          text: "Every world has a code. The same code mints the same squad and the same summer.",
        }),
      ]),
    ],
    controls: [begin, routeButton("/menu", "Back to the menu", "secondary")],
  };
}

function hubFace(
  state: CareerState,
  you: Club,
  onChange: (next: CareerState) => void,
  onOpen: (face: CareerOpened) => void,
): Face {
  const place = positionOf(state, YOU_ID);
  const placeWord = place === null ? "—" : ordinal(place);
  const row = state.tables[state.division]?.[YOU_ID];
  const boot = goldenBoot(state);

  const score = careerMatchUnderWay(matchSeed(state));

  if (score) clearMatchAbandoned();
  const play = el("a", {
    class: "btn btn--primary t-chrome-lg",
    attrs: { href: "#/match?career=1", "data-route": "/match", "data-kickoff": "career" },
    children: [
      buttonIcon("kickoff"),
      el("span", {
        class: "btn__label",
        text: score ? `Back to the match, ${score}` : "Play the fixture",
      }),
    ],
  });
  return {
    face: "hub",

    title: "Where you are",

    stake: stakeStrip([
      [
        "Position",
        row && row.w + row.d + row.l === 0
          ? "No matches yet"
          : `${placeWord} of ${divisionStandings(state).length}`,
      ],
      ["Points", `${row?.pts ?? 0} · ${row?.w ?? 0}W ${row?.d ?? 0}D ${row?.l ?? 0}L`],
      ["Coins", `${state.coins}`],
      ["Dressing room", `${state.cohesion} of 100`],

      ["Opponents", DIFFICULTY_LABEL[state.difficulty ?? DEFAULT_DIFFICULTY]],
      ...(boot ? ([["Leading scorer", `${boot.name}, ${boot.goals}`]] as [string, string][]) : []),
    ]),

    row: pickRow(state, onChange),

    stage: [
      hubHead(state, you, score !== null),
      hall(state, onOpen, [tableDoor(state)]),
      tableBlock(state),
    ],
    controls: [play, routeButton("/menu", "Back to the menu", "secondary")],
  };
}

export function summerCount(state: CareerState): string {
  const n = state.offseasonNews;
  const low = new Set((n?.bloomed ?? []).map((m) => m.name));
  const parts = n
    ? [
        [n.retired.filter((r) => !r.stays).length, "gone"],
        [n.academy.length, "up"],
        [n.bloomed.length + climbs(state).filter((m) => !low.has(m.name)).length, "better"],
        [n.declined.length, "slower"],
      ]
        .filter(([count]) => count !== 0)

        .slice(0, 2)
        .map(([count, word]) => `${count} ${word}`)
    : [];
  return parts.length > 0 ? parts.join(" · ") : "Nobody came or went";
}

function summerFace(
  state: CareerState,
  you: Club,
  apply: (next: CareerState) => void,
  onOpen: (face: CareerOpened) => void,
): Face {
  const onNext = () => apply(startNewSeason(state));
  const last = state.history[state.history.length - 1];

  const name = `Begin season ${state.season + 1}`;
  const price = `The market shuts until round ${MID_WINDOW_ROUND + 1}`;
  const mark = { "data-season": "next" };
  const begin =
    state.coins >= PACKS.SCOUTING.price
      ? panelAsk(name, "primary", mark, price, `Begin with ${state.coins} unspent?`, onNext)
      : action(name, "primary", onNext, mark, price);
  const news = summerCount(state);
  return {
    face: "summer",
    title: `Season ${state.season} · the summer`,

    stake: stakeStrip([
      ["Points", `${last?.points ?? 0}`],
      ["Prize money", `${state.lastPayout}`],
      ["Coins", `${state.coins}`],
      ...(last?.topScorerName
        ? ([["Golden boot", `${last.topScorerName}, ${last.topScorerGoals}`]] as [string, string][])
        : []),
    ]),
    stage: [
      el("section", {
        class: "ctie ctie--head ctie--verdict",
        children: [
          groundPanel({ club: YOU_ID, steps: groundStep(state) }),
          el("h1", { class: "ctie__you t-chrome-lg", text: you.name }),
          el("p", {
            class: "ctie__standing t-chrome-sm",
            text: `Season ${state.season}, finished`,
          }),
          el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
          el("p", {
            class: "ctie__shorts t-display-3",
            text: last ? `${ordinal(last.position)} in the ${divisionWord(last.division)}` : "",
          }),
          el("p", { class: "ctie__clubs t-body-sm", text: seasonVerdict(state) }),
        ],
      }),

      hall(
        state,
        onOpen,
        [doorDown("news", "The summer's news", news, ".cnews, .cnews__quiet")],
        "Before the season",
      ),
      summerBlock(state, apply),
    ],
    controls: [begin, routeButton("/menu", "Back to the menu", "secondary")],
  };
}

export function staffTagLines(coachIds: readonly string[]): string[] {
  const seen = new Map<string, { value: number; count: number }>();
  for (const tag of coachTags(coachIds)) {
    const found = seen.get(tag.name);
    if (found) found.count += 1;
    else seen.set(tag.name, { value: tag.value, count: 1 });
  }
  return [...seen].map(([name, { value, count }]) =>
    count > 1 ? `${name} ${signed(value)} · ${count} places` : `${name} ${signed(value)}`,
  );
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

function trainingFace(
  state: CareerState,
  you: Club,
  apply: (next: CareerState) => void,
  back: () => void,
): Face {
  const rows = state.roster.map((p) => {
    const session = trainPlayer(state, p.id);
    const physio = treatPlayer(state, p.id);
    const next = XP_THRESHOLDS[p.level + 1];
    const ceiling =
      trainable(p) && next !== undefined
        ? `level ${p.level} of ${p.ceiling} · ${next - p.xp} to level ${p.level + 1}`
        : `level ${p.level}, his ceiling`;
    const acts = [
      roomAction(`Session · ${TRAIN_COST}`, "train", session, trainingRefusal, apply),
      roomAction(`Physio · ${TREAT_COST}`, "treat", physio, trainingRefusal, apply),
    ];
    const facts = `${ceiling} · legs ${p.fitness}%`;
    return roomRow(p.id, p.subPos ?? p.pos, p.name, facts, acts, roundel(p));
  });
  return {
    face: "training",
    title: you.name,
    stake: stakeStrip([
      ["Sessions left", `${sessionsLeftThisRound(state)} of ${TRAIN_PER_ROUND_CAP}`],
      ["Coins", `${state.coins}`],
      ["A session", `${TRAIN_COST}`],
      ["The physio", `${TREAT_COST}`],
    ]),
    stage: [
      roomPlate(
        ROOM_TITLE.training,
        `${sessionsLeftThisRound(state)} of ${TRAIN_PER_ROUND_CAP} sessions left this round`,
        "An extra session is four experience toward the next level, and it is capped per round " +
          "rather than by the purse. The physio puts forty back into a pair of legs, once each.",
      ),

      section("Every man on the books", [roomList(rows)]),
    ],
    controls: [wayOut(back)],
  };
}

function marketFace(
  state: CareerState,
  you: Club,
  apply: (next: CareerState) => void,
  back: () => void,
): Face {
  if (state.pendingPack) return deliveryFace(state, you, state.pendingPack, apply, back);
  const open = marketOpen(state);
  const dealt = hasCoach(state.coaches, "dealer");
  const capped = state.roster.some((p) => feeCeiling(state, p) !== null);
  const parted = (p: Player, coins: number) => (next: CareerState) => {
    const warm = p.age >= 30 || (state.bought !== undefined && !state.bought.includes(p.id));
    marketWord = departureLine(state.seed, p.name, coins, warm);
    apply(next);
  };
  const rows = state.roster.map((p) => {
    const sale = sellPlayer(state, p.id);
    const free = releasePlayer(state, p.id);
    const cost = feeCeiling(state, p);
    const facts = [
      `level ${p.level} · age ${p.age} · asking ${playerPrice(p)} · you take ${saleReceipt(state, p)}`,
      ...(cost === null
        ? []
        : [`cost you ${state.fees?.[p.id]?.paid}, and fetches ${cost} until he goes up a level`]),
    ];
    const acts = [
      roomAction(
        `Sell · ${saleReceipt(state, p)}`,
        "sell",
        sale,
        marketRefusal,
        parted(p, saleReceipt(state, p)),
        `He goes for ${saleReceipt(state, p)}?`,
      ),
      roomAction(
        "Let him go",
        "release",
        free,
        marketRefusal,
        parted(p, 0),
        "He goes for nothing?",
      ),
    ];
    return rowOfFacts(p.id, p.subPos ?? p.pos, p.name, facts, acts, roundel(p));
  });
  return {
    face: "market",
    title: you.name,
    stake: stakeStrip([
      ["The window", open ? "Open" : "Shut"],
      ["Coins", `${state.coins}`],

      ["On the books", `${state.roster.length} of ${PACK_ROSTER_CAP}`],
      ["The floor", `${SQUAD_MIN}`],
    ]),
    stage: [
      roomPlate(
        ROOM_TITLE.market,
        windowLine(state),

        [
          "Scouts cost coins and bring back names. A sale fetches less than the asking price",
          dealt ? ", with Ernie Cobb's cut already in the figure, and" : " and",
          " never breaks the shape you play.",

          capped
            ? " A man you scouted fetches six tenths of what he cost until he has gone up a level."
            : "",
        ].join(""),
        marketWord ?? undefined,
      ),

      section("The scouting counter", [
        briefPicker(),

        roomList(
          counterRows(state, (next) => {
            apply(next);
            if (!isAddressed()) window.location.hash = "#/pack";
          }),
        ),
      ]),
      section("Every man on the books", [roomList(rows)]),
    ],
    controls: [wayOut(back)],
  };
}

function counterRows(state: CareerState, sent: (next: CareerState) => void): HTMLElement[] {
  return PACK_TIERS.map((tier) => {
    const spec = PACKS[tier];
    return rowOfFacts(
      `tier-${tier}`,
      `${spec.reveal} up`,
      spec.copy,
      [
        `${feeLine(tier)} · level ${spec.floor} floor · ages ${spec.minAge}–${spec.maxAge} · keep at most one`,

        pityLine(state, tier),

        ...(brief === null
          ? []
          : [
              `The brief names ${brief}: ${briefedSlots(tier)} of ${spec.reveal} candidates are scouted for it.`,
            ]),
      ],
      [
        roomAction(
          `Send the scouts · ${packPrice(tier, brief)}`,
          "buy",
          buyPack(state, tier, brief),
          packRefusal,
          sent,
        ),
      ],
      packetEl(tier),
    );
  });
}

export function feeLine(tier: PackTier): string {
  return `fee ${packPrice(tier, null)} · briefed ${packPrice(tier, BRIEF_POSITIONS[0])}`;
}

function briefPicker(): HTMLElement {
  const chip = (label: string, value: Position | null): HTMLElement => {
    const button = el("button", {
      class: "cbrief",
      attrs: {
        type: "button",
        "data-brief": value ?? "none",
        "aria-pressed": brief === value ? "true" : "false",
      },
      children: [el("span", { class: "cbrief__label t-chrome-sm", text: label })],
    });
    button.addEventListener("click", () => {
      brief = value;
      repaint();
    });
    return button;
  };
  return el("div", {
    class: "cbriefs",
    attrs: { role: "group", "aria-label": "Scouting brief" },
    children: [chip("None", null), ...BRIEF_POSITIONS.map((pos) => chip(pos, pos))],
  });
}

function deliveryFace(
  state: CareerState,
  you: Club,
  reveal: PackReveal,
  apply: (next: CareerState) => void,
  back: () => void,
): Face {
  const others = reveal.candidates.length - 1;
  const rows = reveal.candidates.map((c) =>
    rowOfFacts(
      c.id,
      c.subPos ?? c.pos,
      c.name,
      [
        `level ${c.level} · potential ${c.potential} of 5 · age ${c.age}`,
        menThere(state.roster, c.subPos ?? c.pos),
      ],
      [
        roomAction(
          `Sign him · dressing room ${signed(-COHESION_COST_SIGNING)}`,
          "sign",
          keepFromPack(state, c.id),
          packRefusal,
          (next) => {
            marketWord = signingLine(state.seed, c.name);
            apply(next);
          },
        ),
      ],
      portraitOf(c, "crow__face"),
    ),
  );
  const walk = el("button", {
    class: "btn btn--secondary t-chrome-lg",
    attrs: { type: "button", "data-act": "walk" },
    children: [el("span", { class: "btn__label", text: "Walk away" })],
  });
  walk.addEventListener("click", () => {
    const next = dismissPack(state);
    marketWord = null;
    if (!isCareerError(next)) apply(next);
  });
  return {
    face: "market",
    title: you.name,
    stake: stakeStrip([
      ["In the room", `${reveal.candidates.length}`],
      ["Coins", `${state.coins}`],
      ["On the books", `${state.roster.length} of ${PACK_ROSTER_CAP}`],
      ["Dressing room", `${state.cohesion} of 100`],
    ]),

    stage: [
      roomPlate(
        ROOM_TITLE.market,
        `${reveal.candidates.length} in the room`,
        `${packFlavour(reveal.tier, state.seed + state.packsBought)} Keep at most one; the other ${others} go back to their clubs and the fee is ` +
          `spent whichever way it goes. ${roomAfterSigning(state.cohesion)}`,

        reveal.pitySlot === null ? undefined : "The board expects a special one in this delivery.",
      ),

      section("In the room", [roomList(rows)]),
    ],

    controls: [walk, wayOut(back)],
  };
}

function backroomFace(
  state: CareerState,
  you: Club,
  apply: (next: CareerState) => void,
  back: () => void,
): Face {
  const staff = staffOf(state);
  const tagLines = staffTagLines(state.coaches);
  const onStaff = staff.map((c: Coach) =>
    roomRow(
      c.id,
      c.type === "TACTICAL" ? "Pitch" : "Club",
      `${c.name}, ${c.nickname}`,
      c.effect,
      [
        roomAction(
          "Sack him",
          "sack",
          sackCoach(state, c.id),
          staffRefusal,
          apply,
          "He goes today?",
        ),
      ],
      c.id,
    ),
  );
  const available = COACHES.filter((c) => !state.coaches.includes(c.id)).map((c) =>
    roomRow(
      c.id,
      c.type === "TACTICAL" ? "Pitch" : "Club",
      `${c.name}, ${c.nickname}`,
      c.effect,
      [
        roomAction(
          `Hire · ${c.price}`,
          "hire",
          hireCoach(state, c.id),
          staffRefusal,
          apply,
          `Pay ${c.price}?`,
        ),
      ],
      c.id,
    ),
  );
  const built = academyStep(state);
  const stands = groundStep(state);

  const steps = (
    key: string,
    done: number,
    all: readonly { name: string; effect: string; price: number }[],
    next: CareerResult<AcademyError | GroundError>,
  ): HTMLElement[] =>
    all.map((step, i) =>
      rowOfFacts(
        `${key}-${i + 1}`,
        `Step ${i + 1}`,
        step.name,
        i < done
          ? [step.effect, "Built"]
          : i === done
            ? [step.effect]
            : [step.effect, `${step.price} coins, after step ${i}`],
        i === done
          ? [
              roomAction(
                `Build · ${step.price}`,
                "build",
                next,
                academyRefusal,
                apply,
                `Pay ${step.price}?`,
              ),
            ]
          : [],
      ),
    );
  const men = available.length > 0 ? [section("Looking for a club", [roomList(available)])] : [];
  const ground = [
    section(groundTitle(stands), [
      groundPanel({ club: YOU_ID, steps: stands }),
      roomList(steps("ground", stands, GROUND_STEPS, buildGround(state))),
    ]),
  ];
  return {
    face: "backroom",
    title: you.name,
    stake: stakeStrip([
      ["Slots filled", `${state.coaches.length} of ${COACH_SLOTS}`],
      ["Coins", `${state.coins}`],
      ["Matchday tags", `${tagLines.length}`],
    ]),

    stage: [
      roomPlate(
        ROOM_TITLE.backroom,
        `${state.coaches.length} of ${COACH_SLOTS} slots filled`,
        "Staff are hired at any time — they are not transfers — and sacking is free, because the " +
          "price already covered his tenure. A tactical man's effect is a named point on the " +
          "matchday receipt; a backroom man bends the week between matches. Each step of the " +
          "academy is paid once and changes the lads who come up every summer. What is built at " +
          "Holm Park counts in the matches played there, and stands for good.",
      ),

      ...(onStaff.length > 0 ? [section("On the staff", [roomList(onStaff)])] : []),
      ...(tagLines.length > 0
        ? [
            section("What they do on a matchday", [
              el("ul", {
                class: "ctags",
                children: tagLines.map((line) =>
                  el("li", { class: "ctags__line t-body-sm", text: line }),
                ),
              }),
            ]),
          ]
        : []),
      section(academyTitle(built), [
        roomList(steps("academy", built, ACADEMY_STEPS, buildAcademy(state))),
      ]),

      ...(state.coaches.length < COACH_SLOTS ? [men, ground] : [ground, men]).flat(),
    ],
    controls: [wayOut(back)],
  };
}

function newGamePlusExplainer(): HTMLElement {
  return section(
    "The ladder, again",
    [
      el("p", {
        class: "cbook__empty t-body-sm",
        text:
          "The book is finished — a title in the Apex. The ladder can be climbed again from its " +
          "foot with the men you built. Every season written here stays, and so do Holm Park " +
          "and the academy as you built them.",
      }),
    ],
    "cnewgameplus",
  );
}

function climbAgainButton(onBegin: () => void): HTMLElement {
  return panelAsk(
    "Climb it again with these men",
    "secondary",
    { "data-newgame": "plus" },
    "The coins, the dressing room and the coaches stay behind",
    "Sure? This climb ends here",
    onBegin,
  );
}

function journeyFace(
  state: CareerState,
  you: Club,
  back: () => void,
  onPlus: () => void,
  onRead: (beat: StoryBeat) => void,
): Face {
  const ups = state.history.filter((s) => s.promoted).length;
  const downs = state.history.filter((s) => s.relegated).length;
  const titles = state.history.filter((s) => s.champion).length;
  return {
    face: "journey",
    title: you.name,
    stake: stakeStrip([
      ["Seasons", `${state.history.length}`],
      ["Standing", divisionWord(state.division)],
      ["Up", `${ups}`],
      ["Down", `${downs}`],
      ...(titles > 0 ? ([["Titles", `${titles}`]] as [string, string][]) : []),
    ]),
    stage: [
      roomPlate(
        "The journey",
        journeyStandfirst(state),
        "One line for every season, newest at the top, and never rewritten. A season in a frame " +
          "opens on its own page.",
      ),

      ...(careerIsComplete(state) ? [newGamePlusExplainer()] : []),
      bookBlock(state, onRead),
      ...stillToWriteBlock(state),
    ],

    controls: [...(careerIsComplete(state) ? [climbAgainButton(onPlus)] : []), wayOut(back)],
  };
}

function sheetFace(
  state: CareerState,
  you: Club,
  onChange: (next: CareerState) => void,
  back: () => void,
): Face {
  const byId = new Map(state.roster.map((p) => [p.id, p]));
  const heldMan = held ? (byId.get(held) ?? null) : null;
  const { gk, out } = careerXI(state);
  const fielded: Player[] = [...(gk ? [gk] : []), ...out];
  const resting = state.roster.filter((p) => !isFielded(state, p.id));

  const answerFor = (p: Player): PitchTap & { readonly mark: string } => {
    let label = "Choose him";
    let mark = "choose";
    let why = "";
    let onTap: (() => void) | null = () => {
      held = p.id;
      repaint();
    };
    if (held === p.id) {
      label = "Let him go";
      mark = "release";
      onTap = () => {
        held = null;
        repaint();
      };
    } else if (held) {
      const answer = swapMen(state, held, p.id);
      const playing = isFielded(state, p.id);
      label = playing ? "Swap out" : "Swap in";
      mark = playing ? "swap-out" : "swap-in";
      if (isCareerError(answer)) {
        why = sheetRefusal(answer.error);
        onTap = null;
      } else {
        onTap = () => {
          held = null;
          onChange(answer);
        };
      }
    }
    return { label, mark, why, onTap };
  };

  const sheetAction = (p: Player): HTMLElement => {
    const { label, mark, why, onTap } = answerFor(p);
    const button = el("button", {
      class: "caction",
      attrs: {
        type: "button",
        "data-act": mark,
        "data-live": onTap ? "true" : "false",
        ...(onTap ? {} : { disabled: "", "aria-disabled": "true" }),
      },
      children: [
        el("span", { class: "caction__name t-chrome-sm", text: label }),
        el("span", { class: "caction__why t-note", text: why }),
      ],
    });
    if (onTap) button.addEventListener("click", onTap);
    return button;
  };

  const sheetRow = (p: Player): HTMLElement =>
    rowOfFacts(
      `man-${p.id}`,
      p.subPos ?? p.pos,
      p.name,
      [[`L${p.level}`, `${p.fitness}%`, `${p.age}`, styleWord(p)].filter(Boolean).join(" · ")],
      [sheetAction(p)],
      roundel(p),
    );

  const list = (mark: string, men: readonly Player[]): HTMLElement =>
    el("ul", {
      class: "crows",
      attrs: { "data-list": mark },
      children: men.map(sheetRow),
    });

  const heldIsFielded = heldMan ? isFielded(state, heldMan.id) : false;
  const legalFirst = (men: readonly Player[]): readonly Player[] => {
    if (!heldMan) return men;
    const legal: Player[] = [];
    const illegal: Player[] = [];
    for (const p of men) {
      (isCareerError(swapMen(state, heldMan.id, p.id)) ? illegal : legal).push(p);
    }
    return [...legal, ...illegal];
  };
  const playingSection = section("Playing", [
    list("xi", heldMan && !heldIsFielded ? legalFirst(fielded) : fielded),
  ]);
  const restingSection = section("Resting", [
    list("resting", heldMan && heldIsFielded ? legalFirst(resting) : resting),
  ]);
  const stylesOn = styleRows(fielded).filter((r) => r.on);
  const styleSection = section("Two of a kind", stylesBlock(fielded), "csec--styles");
  const nextUp = theirWayBlock(state);
  const wholeTeamSection = section("The whole team at once", [
    shapesRow(state, onChange),
    pickRow(state, onChange),

    teamPitch(standing(state.formation, gk, out), held, answerFor),
  ]);

  return {
    face: "sheet",
    title: you.name,

    stake: stakeStrip([
      ["Shape", state.formation],
      ["Grown here", grownWord(state)],
      ["Styles", stylesOn.length === 1 ? "1 pair" : `${stylesOn.length || "no"} pairs`],
      ["Holding", heldMan ? heldMan.name : "nobody"],
    ]),
    stage: [
      roomPlate(
        "The team sheet",
        sheetStandfirst(state),
        "Choose a man, then choose the man he trades with — nothing here is spent. A keeper only " +
          "trades with a keeper and a defender with a defender; the shape sets how many of each go " +
          "out, so a trade across the lines is refused and says why.",
      ),

      ...(heldMan
        ? heldIsFielded
          ? [restingSection, playingSection, styleSection, ...nextUp, wholeTeamSection]
          : [playingSection, styleSection, ...nextUp, restingSection, wholeTeamSection]
        : [wholeTeamSection, playingSection, styleSection, ...nextUp, restingSection]),
    ],
    controls: [wayOut(back)],
  };
}

function theirWayBlock(state: CareerState): HTMLElement[] {
  const id = opponentId(state);
  const them = id ? clubById(id) : null;
  const match = them ? careerMatchConfig(state)?.matchday : null;
  if (!them || !match) return [];
  const way = theirWay(match);
  return [
    section(`Next: ${them.name}`, [
      el("p", { class: "cnote t-caption", text: `With the ball: ${lowerFirst(way.withBall)}` }),
      el("p", { class: "cnote t-caption", text: `Without it: ${lowerFirst(way.without)}` }),
    ]),
  ];
}

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

function stylesBlock(fielded: readonly Player[]): HTMLElement[] {
  const rows = styleRows(fielded);
  const on = rows.filter((r) => r.on);
  const short = rows.filter((r) => !r.on);
  return [
    el("p", {
      class: "cnote t-caption",
      text: "Two starters with the same style change how the team plays. Anchors, Honest Pros, Metronomes and Forwards never do.",
    }),
    ...(on.length > 0
      ? [
          el("ul", {
            class: "cstyles",
            attrs: { "data-list": "styles" },
            children: on.map((r) =>
              el("li", {
                class: "cstyle",
                attrs: { "data-style": r.style },
                children: [
                  el("span", { class: "cstyle__name t-body-sm", text: r.name }),
                  el("span", { class: "cstyle__does t-caption", text: r.does }),
                  el("span", { class: "cstyle__men t-facts", text: r.men.join(", ") }),
                ],
              }),
            ),
          }),
        ]
      : [el("p", { class: "cnote t-caption", text: "Nobody in this eleven shares one." })]),
    ...(short.length > 0
      ? [
          el("p", {
            class: "cnote t-caption",
            text: `One man short: ${short.map((r) => `${r.name} (${r.men[0]})`).join(", ")}.`,
          }),
        ]
      : []),
  ];
}

function roomPlate(
  title: string,
  standfirst: string,
  body: string,

  extra?: string,
): HTMLElement {
  return el("section", {
    class: "croom",
    children: [
      el("h1", { class: "croom__title t-display-3", text: title }),
      el("p", { class: "croom__line t-chrome-sm", text: standfirst }),
      el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
      el("p", { class: "croom__body t-caption", text: body }),
      ...(extra ? [el("p", { class: "croom__body t-caption", text: extra })] : []),
    ],
  });
}

function backToClub(back: () => void): HTMLElement {
  const button = el("button", {
    class: "btn btn--secondary t-chrome-lg",
    attrs: { type: "button", "data-exit": "club" },
    children: [buttonIcon("back"), el("span", { class: "btn__label", text: "Back to the club" })],
  });
  button.addEventListener("click", back);
  return button;
}

function wayOut(back: () => void): HTMLElement {
  return el("div", {
    class: "panel__row",
    children: [backToClub(back), routeButton("/menu", "Back to the menu", "secondary")],
  });
}

let offered = OPENING_WORLD;

let chosenDifficulty: Difficulty = DEFAULT_DIFFICULTY;

let surface: HTMLElement | null = null;

let pinned: CareerState | null = null;

let opened: CareerOpened | null = null;

let brief: Position | null = null;

let held: string | null = null;

let marketWord: string | null = null;

let saidWord: string | null = null;

let underCard: { readonly face: string; readonly at: number } | null = null;

function panel(
  title: string,
  controls: readonly HTMLElement[],
  stake?: HTMLElement,
  row?: HTMLElement,
): HTMLElement {
  return el("section", {
    class: "panel",
    attrs: { "data-panel": "career", "aria-label": "Career controls" },
    children: [
      el("p", { class: "panel__title t-chrome", text: title }),
      ...(stake ? [stake] : []),
      ...(row ? [row] : []),
      el("div", { class: "panel__actions", children: controls }),
    ],
  });
}

function commit(next: CareerState): void {
  writeCareer(next, () => yourRoster(next.seed));
  repaint();
}

function apply(next: CareerState): void {
  if (pinned) {
    pinned = next;
    repaint();
    return;
  }
  commit(next);
}

function beginCareer(next: CareerState): void {
  if (isAddressed()) {
    pinned = next;
    repaint();
    return;
  }
  const landed = writeCareer(next, () => yourRoster(next.seed));
  if (landed) forgetCareerMatch();
  if (landed) clearSaveNotices();
  repaint();
}

function openFace(next: CareerOpened | null): void {
  opened = next;
  reading = null;
  marketWord = null;

  held = null;
  repaint();
}

function repaint(): void {
  const host = surface;
  if (!host || !stillMounted("career")) return;
  const you = clubById(YOU_ID);
  if (!you) return;

  const state = pinned ?? careerFor(isAddressed());

  if (!state) opened = null;
  const drawn: Face = state
    ? faceFor(state, you)
    : startFace(
        you,
        offered,
        chosenDifficulty,
        () => beginCareer(newCareer(offered, { difficulty: chosenDifficulty })),
        () => {
          offered = nextWorld(offered);
          repaint();
        },
        (d) => {
          chosenDifficulty = d;
          repaint();
        },
      );

  const was = host.querySelector<HTMLElement>(".screen--career");
  const from = was?.dataset.face ?? "";
  const down = was?.querySelector(".stage")?.scrollTop ?? 0;
  if (drawn.face === "story" && from !== "story") underCard = { face: from, at: down };
  const keep = from === drawn.face && marketWord === saidWord;
  const at = keep ? down : from === "story" && underCard?.face === drawn.face ? underCard.at : 0;
  if (drawn.face !== "story") underCard = null;
  saidWord = marketWord;
  asked = null;
  clear(host);
  host.appendChild(
    el("div", {
      class: "screen screen--career",

      attrs: { "data-face": drawn.face, ...worldAttr(drawn.world ?? (state ?? you).division) },
      children: [
        el("div", { class: "stage", children: [...seatbelt(drawn.face), ...drawn.stage] }),
        panel(drawn.title, drawn.controls, drawn.stake, drawn.row),
      ],
    }),
  );
  const stage = host.querySelector(".stage");
  if (at > 0 && stage) stage.scrollTop = at;
}

function seatbelt(face: CareerFace): HTMLElement[] {
  if (isAddressed()) return [];
  if (face !== "hub" && face !== "summer" && face !== "start") return [];
  const block = noticeBlock(peekSaveNotices(), false);
  return block ? [block] : [];
}

function nextStory(state: CareerState): { state: CareerState; card: StoryCard | null } {
  let at = state;
  for (let beat = untoldBeat(at); beat; beat = untoldBeat(at)) {
    const card = storyCard(beat, at);
    if (card) return { state: at, card };
    at = readBeat(at);
  }
  return { state: at, card: null };
}

function storyFace(card: StoryCard, state: CareerState): Face {
  const turn = (after: () => void) => () => {
    after();
    apply(readBeat(state));
  };
  const carryOn = (label: string, rank: "primary" | "secondary") =>
    action(
      label,
      rank,
      turn(() => {}),
      { "data-story": "next" },
    );
  return {
    face: "story",
    world: card.division,
    title: card.kicker,
    stage: [storyCardEl(card, state, divisionWord)],
    controls:
      card.kind === "ending"
        ? [
            action(
              "Open the book",
              "secondary",
              turn(() => {
                opened = "journey";
              }),
              { "data-story": "book" },
            ),
            carryOn("On to the summer", "primary"),
          ]
        : [carryOn("Continue", "primary")],
  };
}

let reading: StoryBeat | null = null;

function pageFace(card: StoryCard, state: CareerState): Face {
  return {
    face: "story",
    world: card.division,
    title: "From the book",
    stage: [storyCardEl(card, state, divisionWord)],
    controls: [
      action(
        "Back to the book",
        "primary",
        () => {
          reading = null;
          repaint();
        },
        { "data-story": "shut" },
      ),
    ],
  };
}

function faceFor(saved: CareerState, you: Club): Face {
  const { state, card } = nextStory(saved);
  if (card) return storyFace(card, state);
  if (opened === "training") return trainingFace(state, you, apply, () => openFace(null));
  if (opened === "market") return marketFace(state, you, apply, () => openFace(null));
  if (opened === "backroom") return backroomFace(state, you, apply, () => openFace(null));

  if (opened === "journey") {
    const page = reading && storyCard(reading, state);
    if (page) return pageFace(page, state);
    return journeyFace(
      state,
      you,
      () => openFace(null),
      () => {
        opened = null;
        beginCareer(newGamePlus(state, nextWorld(state.seed)));
      },
      (beat) => {
        reading = beat;
        repaint();
      },
    );
  }

  if (opened === "sheet") return sheetFace(state, you, apply, () => openFace(null));
  if (state.phase === "OFFSEASON") {
    return summerFace(state, you, apply, openFace);
  }
  return hubFace(state, you, apply, openFace);
}

export function pinnedFor(stateId: string): CareerState | null {
  const address = addressFor(stateId);
  if (!address) {
    throw new Error(
      `career: '${stateId}' is not a declared address. Add it to CAREER_ADDRESSES or do not register it.`,
    );
  }
  const state = address.mint();
  return state && !address.tells ? withoutBeats(state) : state;
}

function withDelivery(state: CareerState): CareerState {
  let out = state;
  for (const tier of PACK_TIERS) {
    const next = buyPack(state, tier);
    if (!isCareerError(next)) out = next;
  }
  return out;
}

function spentSessions(state: CareerState): CareerState {
  let out = state;
  for (const p of state.roster) {
    if (sessionsLeftThisRound(out) <= 1) break;
    const next = trainPlayer(out, p.id);
    if (!isCareerError(next)) out = next;
  }
  for (const p of state.roster) {
    if (out.trainedIds.includes(p.id)) continue;
    const next = treatPlayer(out, p.id);
    if (!isCareerError(next)) {
      out = next;
      break;
    }
  }
  return out;
}

function withStaff(state: CareerState): CareerState {
  let out = state;
  for (const coach of COACHES) {
    if (out.coaches.length >= COACH_SLOTS - 1) break;
    const next = hireCoach(out, coach.id);
    if (isCareerError(next)) continue;
    if (!COACHES.some((c) => !isCareerError(hireCoach(next, c.id)))) continue;
    out = next;
  }
  return out;
}

export const careerScreen: ScreenDef = {
  id: "career",
  route: "/career",
  title: "Your career",

  states: CAREER_ADDRESSES.map(({ id, label }) => ({ id, label })),
  async mount(host, state) {
    await Promise.all([import("../styles/career.css"), import("../styles/story.css")]);
    if (!stillMounted("career")) return;
    surface = host;

    opened = null;

    brief = null;

    held = null;
    marketWord = null;

    if (isAddressed()) {
      offered = OPENING_WORLD;

      pinned = pinnedFor(state);
      opened = addressFor(state)?.opens ?? null;
    } else {
      pinned = null;
    }
    repaint();
  },
};
