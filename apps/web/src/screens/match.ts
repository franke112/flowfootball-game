import type { ScreenDef, ScreenState } from "./registry";
import { buttonIcon, clear, el, routeButton, scoredProse, stillMounted } from "../shell/dom";
import {
  type BoxView,
  type BreakView,
  type BuildView,
  type CardChipView,
  type DefendView,
  type FullTimeView,
  type HalfTimeChoice,
  type HalfTimeView,
  type LaneView,
  type ManView,
  type PlanView,
  type MatchView,
  type PreKickoffView,
  type Built,
  type FreeKickFork,
  type FreeKickStrike,
  type ReceiptRow,
  type Rung,
  type ScoutView,
  type VerdictView,
  bank,
  chooseHalfTimeSub,
  callLine,
  commitBox,
  commitBuild,
  commitDefend,
  buildLine,
  builtSoFar,
  freeKickFork,
  inTen,
  kickOff,
  minuteOf,
  next,
  nextSeed,
  push,
  recycle,
  sessionFrom,
  setAlloc,
  startSession,
  toggleCard,
  togglePress,
  view,
} from "../match/session";
import type { Session } from "../match/session";
import { playTo } from "../match/script";
import type { Friendly } from "../match/friendly";
import type { CareerFixtureRef, FixtureEve, RoundReport } from "../match/career";
import {
  awaitingResult,
  careerFixture,
  fixtureEve,
  fixtureRef,
  roundLine,
  roundReport,
  nextLine,
  RISEN_NAMED,
  risenLine,
  worthLine,
} from "../match/career";
import { advanceRound, resultFromSummary, seasonHeadline } from "@flowfootball/career";
import { PIPS, pipState } from "../ui/pips";
import { type CardFace, faceArtId } from "../ui/card";
import { CREW, kitOf, manId, showFigure, showPortrait } from "../ui/portrait";
import { sheetRow } from "../ui/sheet";
import { tagLines } from "../ui/tag-words";
import { PLAYED, isAddressed } from "../shell/hash";
import {
  careerFor,
  clearMatchAbandoned,
  noteMatchAbandoned,
  rosterFor,
  writeCareer,
} from "../shell/save";
import { yourRoster } from "../match/friendly";
import { type Door, storeMatch, storedMatch } from "../match/keep";
import type { CrestSubject } from "../ui/crest";
import { clubCrest } from "../ui/club-crest";
import { handFan } from "../ui/hand";
import { groundPanel, personUrl, worldAttr } from "../ui/world";
import {
  MAX_BREAKS,
  SCHEDULED_POSSESSIONS,
  YOU_ID,
  clubById,
  currentPossession,
  fullTimeSummary,
  isFullTime,
  needsHalfTime,
} from "@flowfootball/core";
import type {
  FormationTag,
  MatchdayPossession,
  Player,
  PossessionRecord,
} from "@flowfootball/core";
import { type BoundaryFacts, asLane } from "@flowfootball/broadcast";
import { matchSound } from "../audio/match-audio";
import { Broadcast, type Placement } from "../broadcast/broadcast";
import { factsFromFriendly, possessionRecord } from "../broadcast/plan";
import { ledgers, resetLedgers } from "../broadcast/ledgers";
import { breatherLines, endFamily, openCursor } from "../match/breather";

const OPENING_SEED = 20260729;

const STATES: readonly (ScreenState & { rung: Rung })[] = [
  { id: "pre-kickoff", label: "The team sheet", rung: "pre-kickoff" },
  { id: "build", label: "The build — commit at the first gate", rung: "build" },
  { id: "break", label: "The break — push or bank, both prices shown", rung: "break" },
  { id: "box", label: "The box — where your men stand", rung: "box" },
  { id: "seam", label: "The seam — the reel paused, the board handed back", rung: "box" },
  { id: "defend", label: "The defend rung — press or hold", rung: "defend" },
  { id: "verdict", label: "The verdict and its odds receipt", rung: "verdict" },
  { id: "half-time", label: "The half-time beat", rung: "half-time" },
  { id: "full-time", label: "The full-time card", rung: "full-time" },
];

const RUNG_OF: Record<string, Rung> = Object.fromEntries(STATES.map((s) => [s.id, s.rung]));

let seed = OPENING_SEED;
let session: Session | null = null;
let surface: HTMLElement | null = null;
let show: Broadcast | null = null;

let openSub: string | null = null;

let emptyAsked = false;

let lastDisclosureRung: string | null = null;

let lastQuestion = "";

const DEAF_MS = 450;
let deafUntil = 0;

let careerAt: CareerFixtureRef | null = null;

let careerNote = "";

let careerEve: FixtureEve | null = null;

let careerRecorded = false;

let careerReport: RoundReport | null = null;

type Phase = "decide" | "watch" | "seam";
let phase: Phase = "decide";

let showing: {
  readonly on: Broadcast;
  readonly title: string;
  readonly call: string | null;
} | null = null;

let between: Broadcast | null = null;
let seamGo: (() => void) | null = null;
let seamRung = "";

let driving: string | null = null;

let fork: FreeKickFork | null = null;

function oddsApart(price: string): Node[] {
  const parts = price.split(" · ");
  if (parts.length < 2 || !parts.every((p) => p.endsWith(" in 10")))
    return [document.createTextNode(price)];
  return parts.flatMap((text, i) => [
    ...(i > 0 ? [document.createTextNode(" ")] : []),
    el("span", { class: "btn__odds", text: i < parts.length - 1 ? `${text} ·` : text }),
  ]);
}

const DRAWN: Readonly<Record<string, string>> = { "Kick off": "kickoff", Continue: "on" };

export function action(
  label: string,
  variant: "primary" | "secondary",
  onClick: () => void,
  attrs: Record<string, string> = {},

  price?: string,
): HTMLButtonElement {
  const button = el("button", {
    class: `btn btn--${variant} t-chrome-lg`,
    attrs: { type: "button", ...attrs },
    children: [
      ...(DRAWN[label] ? [buttonIcon(DRAWN[label])] : []),
      price
        ? el("span", {
            class: "btn__label btn__label--stacked",
            children: [
              el("span", { text: label }),
              el("span", { class: "btn__price t-chrome-sm", children: oddsApart(price) }),
            ],
          })
        : el("span", { class: "btn__label", text: label }),
    ],
  });
  button.addEventListener("click", onClick);
  return button;
}

export function actionRow(controls: readonly HTMLElement[], modifier?: string): HTMLElement {
  return el("div", {
    class: modifier ? `panel__row ${modifier}` : "panel__row",
    children: controls,
  });
}

interface PanelWord {
  text: string;
  tone: "ours" | "theirs" | "plain";
}

export function panel(
  title: string,
  controls: readonly HTMLElement[],
  word?: PanelWord,
  note?: string | null,
): HTMLElement {
  return el("section", {
    class: "panel",
    attrs: { "data-panel": "match", "aria-label": "Match controls" },
    children: [
      el("p", {
        class: "panel__title t-chrome",
        children: word
          ? [
              el("span", {
                class: "panel__word",
                attrs: { "data-tone": word.tone },
                text: word.text,
              }),
              el("span", { text: title }),
            ]
          : [el("span", { text: title })],
      }),

      ...(note === undefined
        ? []
        : [el("p", { class: "panel__call t-caption", text: note ?? "" })]),
      el("div", { class: "panel__actions", children: controls }),
    ],
  });
}

export function block(label: string, children: readonly Node[]): HTMLElement {
  return el("section", {
    class: "mblock",
    children: [el("h2", { class: "mblock__label t-chrome-sm", text: label }), ...children],
  });
}

export function stat(
  label: string,
  value: string,
  note?: string,
  variant: "numeral" | "prose" = "numeral",
): HTMLElement {
  const face = variant === "prose" ? "mstat__value--prose t-body-sm" : "t-display-3";
  return el("div", {
    class: "mstat",
    children: [
      el("p", { class: "mstat__label t-chrome-sm", text: label }),
      el("p", { class: `mstat__value ${face}`, text: value }),
      ...(note ? [el("p", { class: "mstat__note t-caption", text: note })] : []),
    ],
  });
}

export function statRow(cells: readonly HTMLElement[]): HTMLElement {
  return el("div", { class: "mstats", children: cells });
}

function sumRow(cells: readonly HTMLElement[]): HTMLElement {
  return el("div", { class: `mstats mstats--sum mstats--${cells.length}`, children: cells });
}

const cardWord = (n: number): string => (n === 1 ? "1 card" : `${n} cards`);

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

const menWord = (n: number): string => (n === 1 ? "1 man" : `${n} men`);

function tags(list: readonly { name: string; value: number }[]): HTMLElement[] {
  if (list.length === 0) return [];
  return [
    el("ul", {
      class: "mtags",
      children: list.map((t) =>
        el("li", { class: "mtag t-chrome-sm", text: `${t.name} ${signed(t.value)}` }),
      ),
    }),
  ];
}

function tagsAt(list: readonly FormationTag[]): HTMLElement[] {
  if (list.length === 0) return [];
  return [
    el("ul", {
      class: "mtraits",
      children: tagLines(list).map((t) =>
        el("li", {
          class: "mtrait",
          children: [
            el("span", { class: "mtag t-chrome-sm", text: t.name }),
            el("span", { class: "mtrait__does t-caption", text: t.does }),
          ],
        }),
      ),
    }),
  ];
}

export const TICKS = 16;

export function litTicks(value: number): number {
  return Math.max(0, Math.min(TICKS, Math.round(value)));
}

function strengthBar(value: number, side: "you" | "them", moved = 0): HTMLElement {
  const lit = litTicks(value);
  const own = litTicks(value - moved);
  const bar = el("div", {
    class: "mbar",
    attrs: {
      "data-side": side,
      "data-lit": `${lit}`,

      ...(value > TICKS ? { "data-over": "true" } : {}),

      "aria-hidden": "true",
    },
  });
  for (let i = 0; i < TICKS; i++) {
    bar.appendChild(
      el("span", {
        class: "mtick",
        attrs: {
          "data-tick": i < lit ? "lit" : "empty",

          ...(i >= own && i < lit ? { "data-moved": "true" } : {}),
        },
      }),
    );
  }
  return bar;
}

function strengthCell(value: number, side: "you" | "them", moved = 0): HTMLElement {
  return el("div", {
    class: "mstrength",
    children: [
      el("p", { class: "mstrength__value t-chrome t-num", text: `${value}` }),
      strengthBar(value, side, moved),
    ],
  });
}

function scoutLine(read: ScoutView): HTMLElement {
  return el("section", {
    class: "mscout",
    children: [
      el("p", { class: "mscout__label t-chrome-sm", text: "The scout" }),
      el("p", { class: "mscout__line t-caption", text: read.line }),
    ],
  });
}

function laneList(lanes: readonly LaneView[], caption: string): HTMLElement {
  return block(caption, [
    el("ul", {
      class: "mlanes",
      children: lanes.map((lane) =>
        el("li", {
          class: "mlane",
          attrs: { "data-zone": lane.zone },
          children: [
            el("p", { class: "mlane__zone t-chrome-sm", text: lane.head }),
            el("p", { class: "mlane__label t-body-sm", text: lane.label }),

            strengthCell(lane.strength, "them"),
            ...tags(lane.tags),
          ],
        }),
      ),
    }),
  ]);
}

export type Scouting = ReadonlyMap<string, number>;

export function scoutingOf(roster: readonly Player[]): Scouting {
  return new Map(roster.map((p) => [p.id, p.potential]));
}

export type Faces = ReadonlyMap<string, string>;

export function facesOf(roster: readonly Player[]): Faces {
  return new Map(
    roster.flatMap((p) => (p.faceId === undefined ? [] : [[p.id, p.faceId] as [string, string]])),
  );
}

export interface HandContext {
  readonly scouting: Scouting;
  readonly faces: Faces;
  readonly club: CrestSubject;

  readonly clubPipCount: number;
}

function handContext(live: Session): HandContext {
  const club = clubById(live.friendly.you.id) ?? clubById(YOU_ID);
  return {
    scouting: scoutingOf(live.friendly.roster),
    faces: facesOf(live.friendly.roster),
    clubPipCount: live.friendly.cfg.deck.filter((c) => c.band === "CLUB").length,
    club: club
      ? { id: club.id, style: club.style, tier: club.tier }
      : { id: YOU_ID, style: "BALANCED", tier: "MID" },
  };
}

export function pipOf(cardId: string): number {
  const hash = cardId.lastIndexOf("#");
  if (hash < 0) return 1;
  const n = Number.parseInt(cardId.slice(hash + 1), 10);
  return Number.isFinite(n) ? n + 1 : 1;
}

export function playerOf(cardId: string): string {
  const hash = cardId.lastIndexOf("#");
  return hash < 0 ? cardId : cardId.slice(0, hash);
}

export function cardFaceOf(
  card: CardChipView,
  scouting: Scouting,
  club: CrestSubject,
  faces: Faces,
  clubPipCount: number,
): CardFace {
  const isClub = card.band === "CLUB";
  const pip = pipOf(card.id);
  const potential = scouting.get(playerOf(card.id));

  const artId = isClub ? CREW : faceArtId(faces.get(playerOf(card.id)) ?? "", "in-hand");
  return {
    id: card.id,
    band: card.band as CardFace["band"],
    value: card.effective,
    offPhase: card.offPhase,
    surname: card.shortName,
    pip,

    pipCount: isClub ? clubPipCount : 4,
    kind: isClub ? "club" : "player",
    club,
    ...(potential === undefined ? {} : { potential }),
    ...(artId === undefined ? {} : { artId }),
  };
}

function handRow(
  cards: readonly CardChipView[],
  onPick: (id: string) => void,
  scouting: Scouting,
  club: CrestSubject,
  faces: Faces,
  clubPipCount: number,
): HTMLElement {
  return handFan(
    cards.map((card) => ({
      face: cardFaceOf(card, scouting, club, faces, clubPipCount),
      selected: card.selected,
      spent: card.spent,
      ariaName: card.playerName,
    })),
    { onPick },
  );
}

function surname(full: string): string {
  return full.trim().split(/\s+/).pop() ?? full;
}

function planGrid(
  plan: PlanView,
  men: readonly ManView[],

  shots: { by: "You score" | "They score"; once: string },
  onPick: (unitId: string, laneId: string | null) => void,

  away: string | null = null,
): HTMLElement {
  const square = (man: ManView, laneId: string | null, zone: string): HTMLElement => {
    const worth = laneId === null ? null : (plan.worth[man.id]?.[laneId] ?? 0);
    const button = el("button", {
      class: "mchip",
      attrs: {
        type: "button",
        "aria-pressed": man.assigned === laneId ? "true" : "false",
        "aria-label":
          worth === null ? `${man.name}: rest him` : `${man.name}: ${zone}, worth ${worth}`,
        "data-alloc": `${man.id}:${laneId ?? "hold"}`,
      },
      children: [
        worth === null
          ? el("span", { class: "t-chrome-sm", text: "Rest" })
          : strengthCell(worth, "you"),
      ],
    });
    button.addEventListener("click", () => onPick(man.id, laneId));
    return button;
  };
  return el("section", {
    class: "mplan",

    attrs: { "aria-label": "Your men and the ways in", "data-lanes": `${plan.lanes.length}` },
    children: [
      el("div", {
        class: "mplan__head",
        children: [
          el("div", {
            class: "mplan__key t-chrome-sm",
            children: [
              el("p", { text: "Way in" }),
              el("p", { text: "You" }),
              el("p", { text: "Them" }),
            ],
          }),
          ...plan.lanes.map((lane) =>
            el("div", {
              class: "mplan__lane",
              attrs: lane.scouted
                ? {
                    "data-scouted": "true",
                    role: "group",
                    "aria-label": `${lane.head}, the scout's lane`,
                  }
                : { role: "group", "aria-label": lane.head },
              children: [
                el("p", {
                  class: "mplan__zone t-chrome-sm",
                  children: lane.head
                    .split(/(?= )/)
                    .map((word, i) => el("span", { class: i > 0 ? "mplan__run" : "", text: word })),
                }),
                el("div", {
                  class: "mplan__yours",
                  children: [strengthCell(Math.round(lane.yours), "you")],
                }),
                el("div", {
                  class: "mlane mlane--bare",
                  attrs: { "data-zone": lane.zone },
                  children: [strengthCell(Math.round(lane.theirs), "them", lane.moved)],
                }),
              ],
            }),
          ),
        ],
      }),
      el("ul", {
        class: "mmen",
        children: men.map((man) =>
          el("li", {
            class: "mman",
            children: [
              el("div", {
                class: "mman__who",
                children: [
                  manFace(man.faceId ? { faceId: man.faceId, wears: "home" } : undefined),
                  el("p", {
                    class: `mman__name${man.called.length > 14 ? " mman__name--long mman__name--longest" : man.called.length > 12 ? " mman__name--long" : ""} t-chrome-lg`,
                    text: man.called,
                  }),
                  el("p", {
                    class: "mman__role t-caption",
                    text: roleLine(man, man.id === away),
                  }),
                ],
              }),
              el("div", {
                class: "mman__chips",
                children:
                  man.id === away
                    ? [
                        el("p", {
                          class: "mman__away t-chrome-sm",
                          attrs: { "data-away": man.id },
                          text: "Off to win the ball",
                        }),
                      ]
                    : [
                        ...plan.lanes.map((lane) => square(man, lane.id, lane.head)),
                        square(man, null, "Rest"),
                      ],
              }),
            ],
          }),
        ),
      }),

      el("div", {
        class: "mplan__from",
        children: [
          el("p", { class: "mplan__key t-chrome-sm", text: shots.by }),
          ...plan.lanes.map((lane) =>
            el("p", {
              class: "mplan__chance t-chrome-sm",
              attrs: { "data-from": lane.id },
              text: lane.fromInTen === null ? "–" : `${lane.fromInTen} in 10`,
            }),
          ),
        ],
      }),
      el("p", {
        class: "mplan__all t-caption",
        text:
          plan.wrongInTen === null
            ? `${shots.once}: ${plan.rightInTen} in 10, in plain sight.`
            : plan.wrongInTen === plan.rightInTen
              ? `${shots.once}: ${plan.rightInTen} in 10, scout right or wrong.`
              : `${shots.once}: scout right ${plan.rightInTen} in 10, scout wrong ${plan.wrongInTen} in 10.`,
      }),
    ],
  });
}

function roleLine(man: ManView, pressing: boolean): string {
  if ((man.assigned !== null || pressing) && man.spends > 0) return `Next time −${man.spends}`;
  return man.tired ? `Tired, ${man.tired.from} to ${man.tired.to}` : man.role;
}

const tiredTo = (base: number, fresh: number): number => Math.max(1, Math.round(base * fresh));

function menTags(men: readonly ManView[]): HTMLElement[] {
  const marked = men.filter((m) => m.tags.length > 0);
  if (marked.length === 0) return [];
  return [
    block(
      "What is on your men",
      marked.map((m) =>
        el("div", {
          class: "mtagged",
          children: [el("p", { class: "t-body-sm", text: m.name }), ...tags(m.tags)],
        }),
      ),
    ),
  ];
}

function pipStrip(lit: number, drawn: number, hit: boolean): HTMLElement {
  const row = el("div", { class: "mpips", attrs: { "aria-hidden": "true" } });
  for (let i = 0; i < PIPS; i++) {
    row.appendChild(
      el("span", {
        class: "mpip",
        attrs: {
          "data-pip": pipState(i, lit, drawn, hit),
          ...(i === drawn ? { "data-drawn": "true" } : {}),
        },
      }),
    );
  }
  return row;
}

export function receiptRow(row: ReceiptRow): HTMLElement {
  const head = [
    el("p", { class: "mreceipt__label t-chrome-sm", text: row.label }),
    el("p", { class: "mreceipt__odds t-display-3", text: `${row.inTen} in 10` }),
  ];
  if (row.kind === "flat") {
    return el("li", {
      class: "mreceipt",
      children: [...head, el("p", { class: "mreceipt__note t-caption", text: row.note })],
    });
  }
  if (row.kind === "duel") {
    return el("li", {
      class: "mreceipt",
      children: [
        ...head,
        pipStrip(row.inTen, row.drawn, row.won),
        el("p", {
          class: "mreceipt__note t-caption",
          text: `It fell on ${row.drawn + 1}. ${row.won ? "You won it" : row.fouled ? "They fouled him" : "You lost it"}.`,
        }),
      ],
    });
  }
  return el("li", {
    class: "mreceipt",
    children: [
      ...head,
      pipStrip(row.inTen, row.drawn, row.goal),
      el("p", {
        class: "mreceipt__note t-caption",
        text: `It fell on ${row.drawn + 1}. ${row.goal ? "It goes in" : "It stays out"}.`,
      }),
    ],
  });
}

export interface StakePossession {
  index: number;

  side: "you" | "them" | null;
  state: "goal" | "played" | "now" | "ahead";

  minute: number | null;

  score: string | null;
}

export interface StakeView {
  badge: string;
  minute: string;
  half: 1 | 2;
  you: string;
  them: string;
  scoreYou: number;
  scoreThem: number;
  slots: readonly StakePossession[];
}

function worthOf(scoreYou: number, scoreThem: number): string {
  if (scoreYou > scoreThem) return "You are holding three points.";
  if (scoreYou < scoreThem) return "You are holding nothing.";
  return "You are holding a point.";
}

function swingOf(scoreYou: number, scoreThem: number): string {
  const d = Math.abs(scoreYou - scoreThem);
  if (d === 0) return "A goal either way turns it.";
  if (d === 1) return "One goal turns it.";
  return `${d} goals between them.`;
}

const SLOT_WORD: Record<StakePossession["state"], string> = {
  goal: "Goal",
  played: "No goal",
  now: "Playing",
  ahead: "To come",
};

function stakeLedger(v: StakeView): HTMLElement {
  return el("ol", {
    class: "mledger",
    children: v.slots.map((slot) => {
      const who = slot.side === "you" ? v.you : slot.side === "them" ? v.them : "—";
      const word = SLOT_WORD[slot.state];
      return el("li", {
        class: "mledger__row",
        attrs: {
          "data-state": slot.state,
          "data-side": slot.side ?? "none",

          "aria-label": `Possession ${slot.index + 1}: ${
            slot.state === "ahead" ? "still to play" : `${who}, ${word.toLowerCase()}`
          }`,
        },
        children: [
          el("span", { class: "mledger__pip", attrs: { "aria-hidden": "true" } }),
          el("span", { class: "mledger__no t-chrome-sm", text: `${slot.index + 1}` }),
          el("span", {
            class: "mledger__at t-chrome-sm",
            text: slot.minute === null ? "" : `${slot.minute}'`,
          }),
          el("span", { class: "mledger__who t-chrome-sm", text: who }),
          el("span", { class: "mledger__word t-body-sm", text: word }),
          el("span", { class: "mledger__score t-chrome-sm", text: slot.score ?? "" }),
        ],
      });
    }),
  });
}

export function stakeBand(v: StakeView, moment = "as this one kicked off"): HTMLElement {
  return el("section", {
    class: "mstake",
    attrs: { "aria-label": `What is at stake — ${v.badge}` },
    children: [
      el("p", { class: "mstake__head t-chrome-sm", text: `At stake · ${moment}` }),
      el("p", {
        class: "mstake__worth t-display-3",
        text: worthOf(v.scoreYou, v.scoreThem),
      }),
      el("p", {
        class: "mstake__swing t-caption",
        text: `${v.you} ${v.scoreYou}–${v.scoreThem} ${v.them}, ${v.minute}, ${halfWord(
          v.half,
        )}. ${swingOf(v.scoreYou, v.scoreThem)}`,
      }),
      stakeLedger(v),
    ],
  });
}

function stakeOf(live: Session, walkingOut = false): StakeView | null {
  const mp = (walkingOut ? null : live.last?.mp) ?? currentPossession(live.state) ?? null;
  if (!mp) return null;

  const settled = live.state.log.filter((e) => e.index < mp.index).at(-1);
  const shown = { you: settled?.scoreYou ?? 0, them: settled?.scoreThem ?? 0 };
  const total = SCHEDULED_POSSESSIONS + MAX_BREAKS;
  const log = live.state.log;
  const slots: StakePossession[] = [];
  for (let i = 0; i < total; i++) {
    const done = i < mp.index ? log.find((e) => e.index === i) : undefined;
    if (done) {
      slots.push({
        index: i,
        side: done.side,
        state: done.goal ? "goal" : "played",
        minute: live.minutes.get(i) ?? null,
        score: `${done.scoreYou}–${done.scoreThem}`,
      });
      continue;
    }
    const now = i === mp.index;
    slots.push({
      index: i,
      side: now ? mp.side : null,
      state: now ? "now" : "ahead",
      minute: now ? (live.minutes.get(i) ?? null) : null,
      score: null,
    });
  }
  return {
    badge: mp.isBreak
      ? mp.side === "you"
        ? "Fast break — you go"
        : "Fast break — they come"
      : `Possession ${mp.index + 1}/${total} — ${mp.side === "you" ? "you attack" : "they attack"}`,

    minute: `${live.minutes.get(mp.index) || minuteOf(live.state.sched, mp.isBreak, mp.half)}'`,
    half: mp.half,
    you: live.friendly.you.short,
    them: live.friendly.them.short,
    scoreYou: shown.you,
    scoreThem: shown.them,
    slots,
  };
}

function howItGoes(): HTMLElement {
  const step = (name: string, says: string): HTMLElement =>
    el("li", {
      class: "mhow__step",
      children: [
        el("strong", { class: "mhow__name t-chrome-sm", text: name }),
        el("span", { class: "mhow__says t-caption", text: says }),
      ],
    });
  return el("ol", {
    class: "mblock mhow",
    attrs: { "aria-label": "How an attack goes" },
    children: [
      step("Cards", "Up to three go up the pitch. The rest wait for the duel."),
      step("The duel", "Push, or bank it for one cross: weak with no cards up the pitch."),
      step("The box", "Win it and three men go in. One way in of three is guarded."),
      step("The break", "Miss with many men forward and they come straight back at you."),
    ],
  });
}

function preKickoffStage(v: PreKickoffView): HTMLElement[] {
  const how = howItGoes();
  const met = careerAt !== null && !(careerAt.season === 1 && careerAt.round === 0);
  const mix = `${v.bandMix.DEF} def · ${v.bandMix.MID} mid · ${v.bandMix.ATT} att · ${v.bandMix.CLUB} club`;
  return [
    ...(met ? [] : [how]),
    el("section", {
      class: "msheet msheet--eve",
      children: [
        groundPanel(careerEve?.at ?? { club: v.themId }, careerEve?.at.says),

        el("p", {
          class: "msheet__kind t-chrome-sm",
          text: careerAt ? careerNote : "Friendly",
        }),
        betweenCrests(
          v,
          el("p", { class: "msheet__tie t-display-2", text: `${v.yourShort} v ${v.theirShort}` }),
          false,
        ),
        el("p", { class: "msheet__clubs t-body-sm", text: `${v.you} against ${v.them}` }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
        el("p", { class: "msheet__blurb t-caption", text: careerEve?.derby ?? v.blurb }),

        ...(careerEve?.lastDay
          ? [el("p", { class: "msheet__worth t-body-sm", text: careerEve.lastDay })]
          : []),
        ...(careerEve?.voice
          ? [
              el("blockquote", {
                class: "msheet__voice t-body-sm",
                children: [
                  el("img", {
                    class: "msheet__face",
                    attrs: { src: personUrl(careerEve.voice.club), alt: "" },
                  }),
                  el("p", { text: `“${careerEve.voice.quote}”` }),
                  el("cite", { class: "t-caption", text: careerEve.voice.manager }),
                ],
              }),
            ]
          : []),

        el("p", {
          class: "msheet__meta t-chrome-sm",
          text: careerEve ? careerEve.place : `${v.division} · seed ${v.seed}`,
        }),
        el("p", {
          class: "msheet__meta t-chrome-sm",
          text: v.kickoff === "you" ? "You kick off" : "They kick off",
        }),
      ],
    }),
    ...(met ? [how] : []),
    block("How they play", [
      statRow([
        stat("With the ball", v.way.withBall, undefined, "prose"),
        stat("Without it", v.way.without, undefined, "prose"),
      ]),
    ]),
    block("Your shape", [
      el("p", { class: "mline t-display-3", text: v.shape }),
      ...tagsAt(v.formationTags),
      el("ul", {
        class: "mxi",

        children: v.xi.map((p) => sheetRow({ band: p.band, name: p.name, level: p.level })),
      }),
    ]),
    block("Your cards for this one", [
      statRow([
        stat(
          "Cards",
          `${v.deckSize}`,
          "Four from every outfielder you field, and a few from the dressing room.",
        ),
        stat(
          "What they are",
          mix,
          "The shape decides the mix. A defender's card counts half going forward.",
        ),
      ]),
    ]),
    block("Between the posts", [
      statRow([
        stat("Yours", v.keeper.name, `Level ${v.keeper.level}`, "prose"),
        stat("Theirs", v.theirKeeper.name, `Level ${v.theirKeeper.level}`, "prose"),
      ]),
    ]),
  ];
}

function pushSpan(v: BuildView): string {
  if (v.pushBareInTen === v.pushInTen) return `${v.pushInTen} in 10`;
  return v.pushBareInTen > 0
    ? `${v.pushBareInTen}–${v.pushInTen} in 10`
    : `up to ${v.pushInTen} in 10`;
}

function buildStage(v: BuildView, onPick: (id: string) => void, hand: HandContext): HTMLElement[] {
  return [
    handRow(v.hand, onPick, hand.scouting, hand.club, hand.faces, hand.clubPipCount),

    block("The build", [
      sumRow([
        stat(
          "You commit",
          `${v.commit.value}`,
          v.commit.comboBonus > 0
            ? `${v.commit.comboKind === "RUN" ? "in a row" : "same line"} ${signed(v.commit.comboBonus)}`
            : `${v.commit.count} of ${v.commit.max} cards`,
        ),
        stat("They press", `${v.pressure}`, "comes off it"),

        stat(
          "Head start",
          `${signed(v.arrival)}${v.arrival === v.arrivalCeiling ? " max" : v.arrival === v.arrivalFloor ? " worst" : ""}`,
          `push ${pushSpan(v)}`,
        ),
        stat("You keep", cardWord(v.keptCount), `cross ${v.crossInTen} in 10`),
      ]),
      ...tags(v.arrivalTags),
    ]),
    scoutLine(v.scout),
    laneList(v.lanes, "How they are set against you"),
  ];
}

function breakStage(v: BreakView, onPick: (id: string) => void, hand: HandContext): HTMLElement[] {
  return [
    handRow(v.hand, onPick, hand.scouting, hand.club, hand.faces, hand.clubPipCount),
    block("Both prices, in goals", [
      el("div", {
        class: "mprices",
        children: [
          el("div", {
            class: "mprice",
            attrs: { "data-price": "push" },
            children: [
              el("p", { class: "mprice__label t-chrome-sm", text: "Push for the box" }),
              el("p", {
                class: "mprice__odds t-display-2",
                text: v.odds.pushInTen > 0 ? `Up to ${v.odds.pushInTen} in 10` : "Under 1 in 10",
              }),

              el("p", {
                class: "mprice__note t-caption",
                text: `Duel ${v.odds.pushDuelInTen} in 10, then the shot, up to ${v.odds.pushBoxInTen} in 10.`,
              }),
            ],
          }),
          el("div", {
            class: "mprice",
            attrs: { "data-price": "bank" },
            children: [
              el("p", { class: "mprice__label t-chrome-sm", text: "Bank the cross" }),
              el("p", { class: "mprice__odds t-display-2", text: `${v.odds.bankInTen} in 10` }),
              el("p", {
                class: "mprice__note t-caption",
                text:
                  v.arrival < 0
                    ? "One ball in from deep. Nobody is forward."
                    : v.odds.crossesSeen >= 2
                      ? "One ball in, off the best card you kept. They have seen it before."
                      : "One ball in, off the best card you kept.",
              }),
            ],
          }),
        ],
      }),
      el("p", {
        class: "mcounter t-caption",
        attrs: { "data-counter": v.odds.counter.armed ? "armed" : "none" },
        text: v.odds.counter.line,
      }),
      el("p", { class: "mline t-caption", text: v.odds.stake }),
      ...tags(v.odds.bankTags),
    ]),
    block("What you are holding", [
      sumRow([
        stat("Head start", signed(v.arrival), "from the build"),
        stat("You push", `${v.commit.value}`, `${v.commit.count} of ${v.commit.max} cards`),
        stat("You keep", `${v.savedValue}`, `${cardWord(v.savedCount)} for the shot`),
      ]),
    ]),
    scoutLine(v.scout),
    laneList(v.lanes, "How they are set against you"),
  ];
}

function boxStage(
  v: BoxView,
  onAlloc: (unitId: string, laneId: string | null) => void,
): HTMLElement[] {
  return [
    planGrid(v.plan, v.men, { by: "You score", once: "Duel won" }, onAlloc),
    scoutLine(v.scout),
    laneList(v.lanes, "Their cover, before you place anyone"),
    ...menTags(v.men),
    block("What you carry in", [
      statRow([
        stat("The duel", `${v.duelInTen} in 10`, "Lose it, and nobody gets to shoot."),

        stat(
          "Saved edge",
          signed(v.edge),
          `${v.savedCount} cards worth ${v.savedValue}, capped at ${v.edgeCap}.`,
        ),
        stat(
          "Head start",
          signed(v.arrival),
          v.shapeTag
            ? `${v.shapeTag.name} ${signed(v.shapeTag.value)}`
            : "No shape tag at this margin.",
        ),

        stat(
          "Their keeper",
          v.keeper.name,
          `Takes about ${v.keeper.effInTen} in 10 off you.`,
          "prose",
        ),
      ]),

      el("p", {
        class: "mline t-caption",
        text: "The edge and the shape fold onto your men before the odds are struck.",
      }),
    ]),
  ];
}

function defendStage(
  v: DefendView,
  onAlloc: (unitId: string, laneId: string | null) => void,
): HTMLElement[] {
  return [
    planGrid(
      v.plan,
      v.men,
      { by: "They score", once: "Once they are there" },
      onAlloc,
      v.press ? (v.presser?.id ?? null) : null,
    ),
    scoutLine(v.scout),
    laneList(v.lanes, "What is coming at you, before you place anyone"),
    ...menTags(v.men),
    block("The press valve", [
      statRow([
        stat("Sit in", `${v.holdReachInTen} in 10`, "They reach your box if you sit in."),
        stat("Press", `${v.pressReachInTen} in 10`, "They reach your box if you go and get it."),
        stat(
          "Your keeper",
          v.keeper.name,
          `Takes about ${v.keeper.effInTen} in 10 off them.`,
          "prose",
        ),
      ]),
      el("p", { class: "mline t-caption", text: v.pressLine }),
      el("p", { class: "mline t-caption", text: v.pressCostLine }),
    ]),
  ];
}

function verdictStage(v: VerdictView): HTMLElement[] {
  return [
    el("section", {
      class: "mverdict",
      attrs: { "data-goal": v.goal ? "true" : "false", "data-side": v.mine ? "you" : "them" },
      children: [
        el("p", {
          class: "mverdict__line t-display-2",
          text: v.goal ? (v.mine ? "Goal" : "They score") : v.headline,
        }),
        el("p", { class: "mverdict__prose t-body-sm", text: v.line }),
        el("ul", { class: "mreceipts", children: v.receipt.map(receiptRow) }),
      ],
    }),
    block("The scout, marked", [
      statRow([
        stat("He said", v.scout.said, undefined, "prose"),
        ...(v.scout.right ? [] : [stat("It was", v.scout.truth, undefined, "prose")]),

        stat("Verdict", v.scout.right ? "Right" : "Wrong"),
      ]),
    ]),
  ];
}

function worthNow(c: HalfTimeChoice): string {
  const now = tiredTo(c.base, c.fresh);
  return now === c.base ? `${c.base}, fresh` : `${c.base}, tired to ${now}`;
}

function subRow(c: HalfTimeChoice, live: Session): HTMLElement {
  const open = openSub === c.id;
  const men = () =>
    el("span", {
      class: "msub__faces",
      attrs: { "aria-hidden": "true" },
      children: [c.off, c.on].map((name) => {
        const faceId = live.friendly.roster.find((p) => p.name === name)?.faceId;
        return manFace(faceId ? { faceId, wears: "home" } : undefined);
      }),
    });
  const toggle = el("button", {
    class: "msub__toggle",
    attrs: { type: "button", "aria-expanded": open ? "true" : "false" },
    children: [
      men(),
      el("span", {
        class: "msub__toggleWho t-body-sm",
        children: [
          el("span", { class: "msub__line", text: `${c.off} off` }),
          el("span", { class: "msub__line", text: `${c.on} on` }),
        ],
      }),

      el("span", {
        class: "msub__toggleLabel t-caption",
        children: open
          ? [el("span", { class: "msub__line", text: "Close" })]
          : [
              el("span", { class: "msub__line", text: worthNow(c) }),
              el("span", { class: "msub__line", text: `${c.onBase}, fresh` }),
            ],
      }),
    ],
  });
  toggle.addEventListener("click", () => {
    openSub = open ? null : c.id;
    repaint();
  });
  const detail = el("div", {
    class: "msub__detail",
    children: [
      men(),
      el("span", { class: "msub__man t-body-sm", text: `${c.off} off` }),

      el("span", { class: "msub__legs t-chrome-sm t-num", text: worthNow(c) }),
      el("span", { class: "msub__man msub__man--on t-body-sm", text: `${c.on} on` }),
      el("span", { class: "msub__legs t-chrome-sm t-num", text: `${c.onBase}, fresh` }),
      action(`Bring on ${c.on}`, "secondary", () => {
        chooseHalfTimeSub(live, c.id);
        repaint();
      }),
    ],
  });
  return el("li", {
    class: "msub",
    attrs: { "data-open": open ? "true" : "false" },
    children: [toggle, detail],
  });
}

function halfTimeStage(v: HalfTimeView, live: Session): HTMLElement[] {
  return [
    el("section", {
      class: "msheet",
      attrs: v.decided ? { "data-decided": "true" } : {},
      children: [
        el("p", { class: "msheet__kind t-chrome-sm", text: `${v.headline} · ${v.header.minute}` }),
        el("p", {
          class: "msheet__tie t-display-2",
          text: `${v.header.you} ${v.header.scoreYou} – ${v.header.scoreThem} ${v.header.them}`,
        }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
        ...(v.decided
          ? [
              el("p", {
                class: "msheet__worth t-body-sm",
                text: v.yourSub
                  ? `${v.yourSub.on} on for ${v.yourSub.off}.`
                  : "You make no change.",
              }),
            ]
          : []),
        el("p", { class: "msheet__blurb t-caption", text: v.line }),
      ],
    }),

    v.decided
      ? null
      : el("section", {
          class: "mblock mhtchoice",
          children: [
            el("h2", { class: "mblock__label t-chrome-sm", text: "Your call" }),
            el("p", {
              class: "mline t-body-sm",

              text: "One change is yours. Tired men count for less, and cards leave with the man.",
            }),
            el("ul", { class: "msubs", children: v.choices.map((c) => subRow(c, live)) }),
          ],
        }),
    block("Where it stands", [
      statRow([
        stat("Scout", `${v.reads.right} of ${v.reads.total}`, "Reads he called right."),
        stat("Your chance", v.xg.you.toFixed(2), "Expected goals created."),
        stat("Theirs", v.xg.them.toFixed(2), "Expected goals conceded."),
      ]),
    ]),
  ].filter((part) => part !== null);
}

function roundBlocks(r: RoundReport): HTMLElement[] {
  const next = r.next
    ? stat("Next", r.next.home ? "At home" : "Away", r.next.club)
    : stat("The season", "Over", "Every fixture is played.");
  return [
    block("What it was worth", [
      statRow([
        stat("Points", signed(r.points), `${r.pointsNow} in all.`),
        stat("Coins", signed(r.coins + r.prize), `${r.coinsNow} in hand.`),
        next,
      ]),
      ...(r.prize > 0
        ? [
            el("p", {
              class: "mline t-caption",
              text: `${r.prize} of the coins are the season's prize money.`,
            }),
          ]
        : []),
      ...(r.room
        ? [
            el("p", {
              class: "mline t-caption",
              text: `The dressing room goes from ${r.room.from} to ${r.room.to} of 100, for another match together.`,
            }),
          ]
        : []),
    ]),

    ...(r.risen.length > RISEN_NAMED
      ? [
          block("Up a level", [
            el("ul", {
              class: "mgoals",
              children: r.risen.map((m) =>
                el("li", {
                  class: "mgoal mgoal--ground",
                  children: [
                    el("span", { class: "mgoal__scorer t-body-sm", text: m.name }),
                    el("span", { class: "mgoal__score t-chrome-sm", text: `Level ${m.level}` }),
                  ],
                }),
              ),
            }),
          ]),
        ]
      : []),
    block("Elsewhere this round", [
      el("ul", {
        class: "mgoals",
        children: r.elsewhere.map((g) =>
          el("li", {
            class: "mgoal mgoal--ground",
            children: [
              el("span", { class: "mgoal__scorer t-body-sm", text: `${g.home} v ${g.away}` }),
              el("span", { class: "mgoal__score t-chrome-sm", text: g.score }),
            ],
          }),
        ),
      }),
    ]),
  ];
}

function betweenCrests(
  v: { youId: string; you: string; themId: string; them: string },
  line: HTMLElement,
  named: boolean,
): HTMLElement {
  return el("div", {
    class: "msheet__crests",
    children: [
      clubCrest({ id: v.youId, name: v.you }, "msheet__crest", named),
      line,
      clubCrest({ id: v.themId, name: v.them }, "msheet__crest", named),
    ],
  });
}

function paperOf(v: FullTimeView): FullTimeView["paper"] {
  const finish = careerReport?.finish;
  const text = finish ? seasonHeadline(finish, v.result, v.seed) : null;
  return text ? { kind: "headline", text } : v.paper;
}

function risenStrip(r: RoundReport): HTMLElement[] {
  const said = risenLine(r);
  if (!said) return [];
  const faces = r.risen.slice(0, 3).flatMap(({ faceId, pos }) => {
    if (!faceId) return [];
    const img = el("img", { class: "msheet__up", attrs: { alt: "" } });
    showPortrait(img, manId(faceId, "in-hand", kitOf({ pos })));
    return [img];
  });
  return [
    el("div", {
      class: "msheet__risen",
      children: [
        el("span", { class: "msheet__ups", children: faces }),
        el("p", { class: "t-body-sm", text: said }),
      ],
    }),
  ];
}

function manFace(look: FullTimeView["goalLines"][number]["look"]): HTMLElement {
  const face = el("span", { class: "mface", attrs: { "aria-hidden": "true" } });
  if (look) {
    const img = el("img", { attrs: { alt: "" } });
    showFigure(img, look.faceId, look.wears);
    face.append(img);
  }
  return face;
}

function fullTimeStage(v: FullTimeView): HTMLElement[] {
  const paper = paperOf(v);
  return [
    el("section", {
      class: "msheet",
      attrs: { "data-result": v.result },
      children: [
        betweenCrests(
          v,
          el("p", { class: "msheet__tie t-display-1", text: `${v.scoreYou} – ${v.scoreThem}` }),
          true,
        ),
        el("p", {
          class: paper.kind === "derby" ? "msheet__derby t-body-sm" : "msheet__paper t-display-3",
          children: scoredProse(paper.text),
        }),
        ...(careerReport ? risenStrip(careerReport) : []),
        ...(v.goalLines.length === 0
          ? []
          : [
              el("div", {
                class: "msheet__scorers t-caption",
                children: [v.scorers.you, v.scorers.them].map((men) =>
                  el("div", { children: men.map((text) => el("p", { text })) }),
                ),
              }),
            ]),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),

        ...(careerReport
          ? [
              el("p", { class: "msheet__worth t-body-sm", text: worthLine(careerReport) }),
              el("p", { class: "msheet__blurb t-caption", text: nextLine(careerReport) }),
            ]
          : []),
      ],
    }),
    block("The goals", [
      v.goalLines.length === 0
        ? el("p", { class: "mline t-body-sm", text: "Nobody scored." })
        : el("ul", {
            class: "mgoals",
            children: v.goalLines.map((g) =>
              el("li", {
                class: "mgoal mgoal--man",
                attrs: { "data-side": g.side },
                children: [
                  el("span", { class: "mgoal__minute t-chrome-sm", text: g.minute }),
                  manFace(g.look),
                  el("span", {
                    class: "mgoal__scorer t-body-sm",
                    text: g.tag ? `${g.scorer} ${g.tag}` : g.scorer,
                  }),
                  el("span", { class: "mgoal__score t-chrome-sm", text: g.score }),
                ],
              }),
            ),
          }),
    ]),
    ...(careerReport ? roundBlocks(careerReport) : []),
    block("The halves", [
      statRow([
        stat("First", `${v.firstHalf.you} – ${v.firstHalf.them}`),
        stat("Second", `${v.secondHalf.you} – ${v.secondHalf.them}`),
        stat("Possessions", `${v.possessions}`, "Eight scheduled, plus the breaks."),
      ]),
    ]),
    block("The card", [
      statRow([
        stat("Scout right", `${v.reads.right} of ${v.reads.total}`),
        stat("Your xG", v.xg.you.toFixed(2)),
        stat("Their xG", v.xg.them.toFixed(2)),
      ]),

      el("p", {
        class: "mline t-caption",
        text: careerAt
          ? careerRecorded
            ? `${careerNote}. Recorded in the table.`
            : `${careerNote}. This result could not be saved.`
          : `Seed ${v.seed}. Run it again and the next friendly is seed ${v.nextSeed}.`,
      }),
    ]),
  ];
}

interface Painted {
  title: string;
  word?: PanelWord;

  note?: string | null;
  stage: HTMLElement[];
  controls: HTMLElement[];
}

type ChargedView = BuildView | BoxView | DefendView;

function chargeOf(v: ChargedView): string {
  switch (v.rung) {
    case "build":
      return `With ${v.commit.value}: push ${pushSpan(v)}, cross ${v.crossInTen} in 10`;

    case "box": {
      const up = v.exposed.extraMen > 1 ? "two" : "one";
      return `Duel ${v.duelInTen} in 10 · ${v.exposed.armed ? `shot missed: they break ${up} up` : "shot missed: no break"}`;
    }

    case "defend":
      return `They arrive ${v.holdReachInTen} in 10 · pressed ${v.pressReachInTen} in 10`;
  }
}

function rollOf(receipt: readonly ReceiptRow[]): string {
  const decided = receipt.at(-1);
  if (!decided || decided.kind === "flat") return "";
  return decided.kind === "duel"
    ? ` · a duel of ${decided.inTen} in 10`
    : ` · a shot of ${decided.inTen} in 10`;
}

function placementOf(v: MatchView): Placement | null {
  if (v.rung !== "box" && v.rung !== "defend") return null;
  const zoneOf = new Map(v.lanes.map((l) => [l.id, l.zone]));
  return {
    men: v.men.map((m) => {
      const zone = m.assigned === null ? undefined : zoneOf.get(m.assigned);
      return {
        id: m.id,
        lane: zone === undefined ? null : asLane(zone),
        late: m.assigned === "surge",
      };
    }),
    sent: v.rung === "defend" && v.press ? (v.presser?.id ?? null) : null,
  };
}

export function askOf(v: MatchView): string {
  switch (v.rung) {
    case "pre-kickoff":
      if (v.house)
        return `${v.house.name}. ${v.house.line} ${v.kickoff === "you" ? "You attack first." : "They attack first."}`;
      return `${v.attacksEach} attacks each, and breaks between. On yours, play cards and then place men. On theirs, place men to stop it. ${v.kickoff === "you" ? "You attack first." : "They attack first."}`;
    case "build":
      if (v.commit.count === v.commit.max)
        return "Three cards is the most you can play up the pitch. Tap one to take it back. The rest are kept for the duel.";

      if (v.commit.count > 0)
        return "The cross goes off the best card you keep, and counts for more the further up the pitch you get.";
      return v.header.last
        ? `The last attack of the match is yours${v.header.lastBut ? ", unless they break" : ""}. Cards played take you up the pitch, cards kept count in the duel.`
        : v.header.isBreak
          ? "They had men forward, so you break. Cards played take you up the pitch, cards kept count in the duel."
          : `Cards played take you up the pitch, cards kept count in the duel. Midfielders count in full here, ${v.hand.some((c) => c.band === "CLUB") ? "a club card everywhere" : "forwards in the duel"}.`;
    case "break":
      if (v.commit.count === 0)
        return `Push with no card: ${v.odds.pushInTen > 0 ? v.odds.pushInTen : "under 1"} in 10. Every card you add lifts it. Bank: one cross, and your men rest.${v.hand.some((c) => c.offPhase && !c.spent) ? " A card marked ½ counts half." : ""}`;
      if (v.commit.count === v.commit.max)
        return "Three cards is the most you can push with. Win the duel, then send three men in. Lose it and they can break.";
      return v.hand.some((c) => c.offPhase && !c.spent)
        ? "Push: add cards, win the duel, then send three men in. Bank: one cross, and your men rest. A card marked ½ counts half."
        : "Push: add cards, win the duel, then send three men in. Lose it and they can break. Bank: one cross, and your men rest.";
    case "box":
      if (v.plan.flat !== null)
        return `${v.header.isBreak ? `You can see they guard the ${zoneOf(v)}.` : `Scout: they guard the ${zoneOf(v)}, right ${v.scout.holdsInTen} in 10.`} ${flatly(v.plan.flat)}`;
      if (v.header.isBreak)
        return `You can see they guard the ${zoneOf(v)}. A chance there counts a third. ${movedOf(v.plan, true) ?? togetherOf(v.plan) ?? v.plan.house ?? "Two lanes, not three. Tap a square to send a man."}`;
      return `Scout: they guard the ${zoneOf(v)}, right ${v.scout.holdsInTen} in 10. A chance there counts a third. ${movedOf(v.plan, true) ?? togetherOf(v.plan) ?? (v.men.some((m) => m.assigned !== null) ? "Two lanes won count together. Out of his lane a man counts half." : v.plan.house !== null ? v.plan.house : v.lanes.length < 3 ? "Two lanes, not three. Tap a square to send a man." : "Tap a square to send a man.")}`;
    case "defend":
      if (v.press && v.presser)
        return `${readOf(v)} ${v.presser.called} goes to win it. ${v.pressLine}`;
      if (v.plan.flat !== null) return `${readOf(v)} ${flatly(v.plan.flat)}`;
      return `${readOf(v)} ${movedOf(v.plan, false) ?? togetherOf(v.plan) ?? (v.lanes.length > 3 ? "A fourth man runs late, and you have three." : (wanderedOf(v.plan) ?? v.plan.house) !== null ? (wanderedOf(v.plan) ?? v.plan.house) : v.header.last ? `The last attack of the match${v.header.lastBut ? ", unless you break" : ""}.` : v.men.length < 3 ? "Two of you are back. Tap a square to place a man." : "Tap a square to place a man.")}${v.presser ? ` Press, and ${v.presser.called} leaves the box.` : ""}`;

    case "verdict":
      return v.why;

    case "half-time":
      return v.decided
        ? "Half time."
        : `Half time. ${v.star ? `${v.star} ` : ""}Change one man, or send the same eleven out again.`;

    case "full-time":
      return v.turn ?? "Full time.";
  }
}

const flatly = (inTen: number): string =>
  `The shot is ${inTen > 0 ? inTen : "under 1"} in 10 wherever your men stand, and with nobody sent.`;

function zoneOf(v: { plan: PlanView }): string {
  return v.plan.lanes.find((l) => l.scouted)?.called ?? "";
}

function readOf(v: DefendView): string {
  return v.header.isBreak
    ? `They break by the ${zoneOf(v)}, plain to see.`
    : `Scout: they come by the ${zoneOf(v)}, right ${v.scout.holdsInTen} in 10.`;
}

function movedOf(plan: PlanView, attacking: boolean): string | null {
  const full = plan.lanes.find((l) => l.crowd > 0);
  if (full)
    return full.men > 2
      ? `Three in the ${full.called} draw a crowd across: they guard it ${full.crowd} stronger.`
      : `Two in the ${full.called} draw a man across: they guard it ${full.crowd} stronger.`;
  const to = plan.lanes.find((l) => l.moved > 0);
  if (!to) return null;
  const from = plan.lanes.find((l) => l !== to && l.yours > 0 && l.yours >= l.theirs);
  const done = from ? `the ${from.called}` : "one way in";
  const lane = to.called;
  return attacking
    ? `With ${done} won, they guard the ${lane} ${to.moved} stronger.`
    : `With ${done} covered, they come ${to.moved} stronger by the ${lane}.`;
}

function wanderedOf(plan: PlanView): string | null {
  const gone = plan.lanes.find((l) => l.from !== null);
  if (!gone) return null;
  return gone.zone === "CENTRE"
    ? "Their winger has come inside: nobody is on the left."
    : "Their runner has gone out wide: nobody is at the edge.";
}

function togetherOf(plan: PlanView): string | null {
  const lane = plan.lanes.find((l) => l.together > 0);
  return lane
    ? `Side by side ${lane.called.endsWith("run") ? "on" : "in"} the ${lane.called} they add ${lane.together}.`
    : null;
}

function sendWord(v: BoxView | DefendView): { label: string; lit: boolean } {
  const pressing = v.rung === "defend" && v.press ? (v.presser?.id ?? null) : null;
  const men = v.men.filter((m) => m.id !== pressing);
  const placed = men.filter((m) => m.assigned !== null).length;
  const lit = placed > 0 || v.plan.flat !== null;
  if (placed === men.length && placed > 0) {
    return { label: v.rung === "box" ? "Play it" : v.press ? "Press them" : "Stand up to it", lit };
  }
  const some = ["nobody", "one", "two"][placed] ?? "two";
  if (v.rung === "box") return { label: `Go in with ${some}`, lit };
  return { label: v.press ? `Press, ${some} back` : `Stand with ${some}`, lit };
}

function compose(live: Session, v: MatchView, again: () => void): Painted {
  const out = careerAt ? CAREER_ROUTE : "/menu";
  const outWord = careerAt ? "The club" : "The menu";

  const leave = (label: string): HTMLElement => {
    const door = routeButton(out, label, "secondary");
    if (label === "Leave") door.setAttribute("aria-label", "Leave the match");
    return door;
  };
  const step = (fn: (s: Session) => void) => () => {
    fn(live);
    repaint();
  };

  const commit = (fn: (s: Session) => void) => () => {
    void playPossession(live, fn);
  };

  const playBox = (): void => {
    const f = freeKickFork(live);
    void (f ? showFoul(live, f) : playPossession(live, commitBox));
  };

  const send = (at: BoxView | DefendView, go: () => void): HTMLElement => {
    const { label, lit } = sendWord(at);
    if (lit) emptyAsked = false;
    if (lit || emptyAsked)
      return action(
        emptyAsked ? `Sure? Nobody ${at.rung === "box" ? "in" : "back"}` : label,
        lit ? "primary" : "secondary",
        go,
        {},
        chargeOf(at),
      );
    const ask = (): void => {
      emptyAsked = true;
      deafUntil = performance.now() + DEAF_MS;
      repaint();
    };
    return action(label, "secondary", ask, {}, chargeOf(at));
  };

  switch (v.rung) {
    case "pre-kickoff":
      return {
        title: "Team sheet",
        stage: preKickoffStage(v),
        controls: [actionRow([action("Kick off", "primary", step(kickOff)), leave(outWord)])],
      };
    case "build":
      return {
        title: `Build · ${v.commit.count} of ${v.commit.max} committed`,
        stage: buildStage(
          v,
          (id) => {
            toggleCard(live, id);
            repaint();
          },
          handContext(live),
        ),
        controls: [
          action(
            v.commit.count === 0 ? "Go without a card" : "Commit the build",
            "primary",
            () => void playBuild(live),
            {},
            chargeOf(v),
          ),

          actionRow(
            [
              action(
                "Recycle it",
                "secondary",
                commit(recycle),
                {},
                v.header.last ? "no shot · full time" : "no shot · men rest",
              ),
              leave("Leave"),
            ],
            "panel__row--low",
          ),
        ],
      };
    case "break":
      return {
        title: `Push or bank · up to ${v.commit.max} cards in the duel`,
        stage: breakStage(
          v,
          (id) => {
            toggleCard(live, id);
            repaint();
          },
          handContext(live),
        ),
        controls: [
          actionRow(
            [
              action(
                "Push for the box",
                "secondary",
                step(push),
                { "data-choice": "push" },
                v.odds.pushInTen > 0 ? `up to ${v.odds.pushInTen} in 10` : "under 1 in 10",
              ),
              action(
                "Bank the cross",
                "secondary",
                commit(bank),
                { "data-choice": "bank" },
                `${v.odds.bankInTen} in 10`,
              ),
              leave("Leave"),
            ],
            "panel__row--fork",
          ),
        ],
      };
    case "box":
      if (fork) return freeKickPanel(live, fork);
      return {
        title: `The box · ${menWord(v.men.length)} to place`,
        stage: boxStage(v, (unit, lane) => {
          setAlloc(live, unit, lane);
          repaint();
        }),
        controls: [actionRow([send(v, playBox), leave("Leave")], "panel__row--commit")],
      };
    case "defend":
      return {
        title: `They attack · ${menWord(v.men.length)} to place`,
        stage: defendStage(v, (unit, lane) => {
          setAlloc(live, unit, lane);
          repaint();
        }),
        controls: [
          actionRow(
            [
              send(v, commit(commitDefend)),
              action(
                "Press",
                "secondary",
                step(togglePress),
                {
                  "aria-pressed": v.press ? "true" : "false",
                  "data-press": v.press ? "on" : "off",
                },
                v.press ? "on" : "off",
              ),
              leave("Leave"),
            ],
            "panel__row--three",
          ),
        ],
      };
    case "verdict":
      return {
        title: rollOf(v.receipt),
        word: v.goal
          ? { text: v.mine ? "Goal" : "They score", tone: v.mine ? "ours" : "theirs" }
          : { text: v.headline, tone: "plain" },
        stage: verdictStage(v),
        controls: [
          actionRow([
            action(v.atFullTime ? "The full-time card" : "Next possession", "primary", () => {
              void advance(live);
            }),
            leave("Leave"),
          ]),
        ],
      };
    case "half-time": {
      const asked = v.decided ? undefined : v.choices.find((c) => c.id === openSub);
      return {
        title: "Half time",
        stage: halfTimeStage(v, live),
        controls: [
          actionRow([
            asked
              ? action(`Bring on ${surname(asked.on)}`, "secondary", () => {
                  chooseHalfTimeSub(live, asked.id);
                  repaint();
                })
              : action(
                  v.decided ? "Out for the second half" : "Out with no change",
                  v.decided ? "primary" : "secondary",
                  () => {
                    void advance(live);
                  },
                ),
            leave("Leave"),
          ]),
        ],
      };
    }
    case "full-time":
      return {
        title: "Full time",
        stage: fullTimeStage(v),

        controls: careerAt
          ? [routeButton(CAREER_ROUTE, "Back to the club", "primary")]
          : [actionRow([action("Run it again", "primary", again), leave("The menu")])],
      };
  }
}

function watchPanel(live: Session): Painted {
  if (showing && showing.on === show) {
    const at = stakeOf(live, true);
    return {
      title: `${showing.title} — playing`,
      note: showing.call,
      stage: at ? [stakeBand(at)] : [],
      controls: [],
    };
  }

  if (between !== null && between === show && live.rung === "verdict") {
    const over = isFullTime(live.state);
    const interval = !over && needsHalfTime(live.state);
    const at = stakeOf(live, !over);
    const moment = over
      ? undefined
      : interval
        ? "as the second half starts"
        : "as the next one kicks off";
    return {
      title: over ? "Full time" : interval ? "Half time" : "Between attacks",
      stage: at ? [stakeBand(at, moment)] : [],
      controls: [],
    };
  }
  const mp = live.last?.mp;
  const who = mp ? (mp.side === "you" ? "You attack" : "They attack") : "Playing";

  const walkingOut = live.last !== null && (live.rung === "build" || live.rung === "defend");
  const stake = stakeOf(live, walkingOut);
  const change = live.halfTimeSub;
  const call = walkingOut
    ? change
      ? `${change.off} off, ${change.on} on.`
      : "You make no change."
    : callLine(live);
  const moment = walkingOut ? "as the second half starts" : undefined;
  return {
    title: walkingOut ? "The second half" : `${who} — playing`,
    note: call,
    stage: stake ? [stakeBand(stake, moment)] : [],
    controls: [],
  };
}

function seamPanel(live: Session, rung: string): Painted {
  const word =
    rung === "break"
      ? "The ball is out of the back"
      : rung === "box"
        ? "The duel is won — the box is next"
        : "The board is yours";
  const stake = stakeOf(live);
  return {
    title: word,
    stage: stake ? [stakeBand(stake)] : [],
    controls: [
      action(
        "Play on",
        "primary",
        () => {
          const go = seamGo;
          seamGo = null;
          go?.();
        },
        { "data-seam": rung },
      ),
    ],
  };
}

const STRIKE_WORDS: Record<
  FreeKickStrike,
  { title: string; button: string; stat: string; note: string; ask: string }
> = {
  direct: {
    title: "Free kick · on the edge of the box",
    button: "Shoot",
    stat: "Straight at it",
    note: "Over the wall, from the best card you kept.",
    ask: "Your man is brought down in the duel. Shoot from the edge of the box, or play it short to the men you sent.",
  },

  delivery: {
    title: "Free kick · out on the touchline",
    button: "Swing it in",
    stat: "Into the mixer",
    note: "Off the touchline, onto a head in the six-yard box.",
    ask: "Your man is brought down out wide. Swing it in from the touchline, or play it short to the men you sent.",
  },
};

function freeKickPanel(live: Session, f: FreeKickFork): Painted {
  const tap = (choice: FreeKickStrike | "short") => () => {
    fork = null;
    void playPossession(live, (s) => commitBox(s, choice));
  };
  const words = STRIKE_WORDS[f.strike];
  return {
    title: words.title,

    stage: [
      block("What each one is worth", [
        statRow([
          stat(words.stat, `${inTen(f.strikeP)} in 10`, words.note),
          stat(
            "Played short",
            `${inTen(f.short)} in 10`,
            "To the men you sent, each three weaker: their defence is set.",
          ),
        ]),
      ]),
    ],
    controls: [
      actionRow([
        action(
          words.button,
          "primary",
          tap(f.strike),
          { "data-fk": f.strike },
          `${inTen(f.strikeP)} in 10`,
        ),
        action(
          "Play it short",
          "primary",
          tap("short"),
          { "data-fk": "short" },
          `${inTen(f.short)} in 10`,
        ),
      ]),
    ],
  };
}

let screenEl: HTMLElement | null = null;
let feltEl: HTMLElement | null = null;
let panelEl: HTMLElement | null = null;
let mountedStage: HTMLElement | null = null;
let foldSizes: ResizeObserver | null = null;

function markFold(stage: HTMLElement): void {
  const slack = stage.scrollHeight - stage.clientHeight;

  const below = slack > 1 && stage.scrollTop < slack - 1;
  const above = slack > 1 && stage.scrollTop > 1;
  const cue = below && above ? "above below" : below ? "below" : above ? "above" : "";
  if (cue) stage.setAttribute("data-fold", cue);
  else stage.removeAttribute("data-fold");
}

function syncFold(): void {
  const felt = feltEl;
  if (!felt) return;
  if (phase !== "decide")
    bandRoom((room) => {
      felt.setAttribute("data-room", room);
      return felt.scrollHeight <= felt.clientHeight + 1;
    });
  markFold(felt);
}

const BAND_ROOMS = ["full", "short", "none"] as const;
type BandRoom = (typeof BAND_ROOMS)[number];

export function bandRoom(fits: (room: BandRoom) => boolean): BandRoom {
  return BAND_ROOMS.find(fits) ?? "none";
}

function mountScreen(host: HTMLElement, stageEl: HTMLElement | null): HTMLElement {
  if (screenEl && screenEl.parentElement === host && mountedStage === stageEl) return screenEl;
  clear(host);
  feltEl = el("div", { class: "stage stage--felt" });
  feltEl.addEventListener("scroll", syncFold, { passive: true });

  foldSizes?.disconnect();
  if (typeof ResizeObserver !== "undefined") {
    foldSizes = new ResizeObserver(syncFold);
    foldSizes.observe(feltEl);
  }
  panelEl = panel("", []);
  screenEl = el("div", {
    class: "screen screen--match",

    attrs: careerEve ? worldAttr(careerEve.division) : {},

    children: stageEl ? [stageEl, feltEl, panelEl] : [feltEl, panelEl],
  });
  mountedStage = stageEl;
  host.appendChild(screenEl);
  return screenEl;
}

function repaint(): void {
  const host = surface;
  const live = session;
  if (!host || !live) return;

  if (!stillMounted("match")) return;
  const watching = phase !== "decide";
  const v = view(live);

  if (v.rung !== lastDisclosureRung) {
    openSub = null;
    lastDisclosureRung = v.rung;
  }

  const question = `${phase}:${v.rung}${v.rung === "half-time" && v.decided ? ":settled" : ""}`;
  const fresh = question !== lastQuestion;
  lastQuestion = question;
  if (fresh) emptyAsked = false;
  if (fresh && phase === "decide") deafUntil = performance.now() + DEAF_MS;

  if (careerAt && phase === "decide" && v.rung === "full-time") recordCareerResult(live);
  keep(live);
  const painted =
    phase === "watch"
      ? watchPanel(live)
      : phase === "seam"
        ? seamPanel(live, seamRung)
        : compose(live, v, () => {
            void newMatch(nextSeed(seed));
          });

  const screen = mountScreen(host, show?.stage.el ?? null);
  screen.setAttribute("data-rung", v.rung);
  screen.setAttribute("data-phase", phase);
  if (watching) screen.setAttribute("data-watching", "true");
  else screen.removeAttribute("data-watching");
  if (watching && (between === null || between !== show)) screen.setAttribute("data-near", "true");
  else screen.removeAttribute("data-near");
  if (feltEl) {
    clear(feltEl);
    for (const node of painted.stage) feltEl.appendChild(node);
    if (fresh) feltEl.scrollTop = 0;
  }
  if (panelEl) {
    const next = panel(painted.title, painted.controls, painted.word, painted.note);
    screen.replaceChild(next, panelEl);
    panelEl = next;
    const deaf = deafUntil - performance.now();
    if (deaf > 0) {
      next.style.pointerEvents = "none";
      setTimeout(() => next.style.removeProperty("pointer-events"), deaf);
    }
  }

  if (show && phase === "decide") {
    const mp = currentPossession(live.state);
    if (v.rung === "verdict" && live.last) show.settled(live.last.mp, live.last.result.goal);
    else if (mp && fork) show.fouled(mp);
    else if (mp && v.rung !== "full-time" && v.rung !== "half-time") show.rest(mp, placementOf(v));
    const line = fork ? STRIKE_WORDS[fork.strike].ask : askOf(v);
    show.stage.hud.say(line);

    if (v.rung === "half-time" || v.rung === "full-time") {
      show.stage.board.relayout(true);
      show.stage.hud.whistle();

      if (fresh && v.rung === "full-time") matchSound("final-whistle");
      else if (fresh && v.rung === "half-time" && !v.decided) matchSound("whistle");
    }
  }

  syncFold();
  if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(syncFold);
  syncAddress(phase === "seam" ? "seam" : (driving ?? v.rung));
}

function syncAddress(rung: string): void {
  if (!stillMounted("match")) return;
  const shell = document.getElementById("shell");
  if (shell) {
    shell.setAttribute("data-state", rung);

    shell.setAttribute("data-phase", phase);
  }

  const raw = window.location.hash.replace(/^#/, "");
  const [path = "/match", query = ""] = raw.split("?");
  const params = new URLSearchParams(query);
  params.set("state", rung);

  if (params.has("seed")) params.set("seed", `${seed}`);
  const want = `#${path.startsWith("/") ? path : `/${path}`}?${params.toString()}`;
  if (window.location.hash !== want) {
    const { pathname, search } = window.location;
    const mine = isAddressed() || careerAt ? null : PLAYED;
    window.history.replaceState(mine, "", `${pathname}${search}${want}`);
  }
}

const halfWord = (half: 1 | 2): string => (half === 1 ? "first half" : "second half");

function nextMinute(live: Session, on: Broadcast): void {
  const mp = currentPossession(live.state);
  if (mp) on.minute(live.minutes.get(mp.index) ?? 0, halfWord(mp.half));
}

async function playPossession(live: Session, fn: (s: Session) => void): Promise<void> {
  if (phase !== "decide") return;
  fn(live);
  const last = live.last;
  if (!last || !show) {
    repaint();
    return;
  }

  phase = "watch";
  repaint();

  const record = possessionRecord(last.mp, last.play, last.result, live.state);
  show.minute(last.minute, halfWord(last.mp.half));

  const on = show;
  const played = await show.play(record);
  if (show !== on) return;
  last.ending = played.ending;

  phase = "decide";
  await show.stage.motion.uiGate();
  repaint();
}

async function playBuild(live: Session): Promise<void> {
  if (phase !== "decide" || live.rung !== "build") return;
  commitBuild(live);
  await showBuild(live);
}

function showBuild(live: Session): Promise<void> {
  const built = builtSoFar(live);
  if (!built) {
    repaint();
    return Promise.resolve();
  }
  return showPart(live, "You build", buildLine(live), (on) => on.build(recordOf(built)));
}

async function showFoul(live: Session, f: FreeKickFork): Promise<void> {
  if (phase !== "decide") return;
  live.sentAt = f.fouled.mp.index;
  await showPart(
    live,
    "You attack",
    callLine(live, f.fouled),
    (on) => on.foul(recordOf(f.fouled)),
    () => {
      fork = f;
    },
  );
}

const recordOf = (b: Built): PossessionRecord => possessionRecord(b.mp, b.play, b.result, b.state);

async function showPart(
  live: Session,
  title: string,
  call: string | null,
  film: (on: Broadcast) => Promise<void>,
  then: () => void = () => {},
): Promise<void> {
  if (!show) {
    then();
    repaint();
    return;
  }
  const on = show;
  phase = "watch";
  showing = { on, title, call };
  repaint();
  nextMinute(live, on);
  try {
    await film(on);
  } finally {
    if (showing?.on === on) showing = null;
  }
  if (show !== on) return;
  phase = "decide";
  then();
  await show.stage.motion.uiGate();
  repaint();
}

function seamPause(at: number, rung: string): Promise<void> {
  return new Promise<void>((resolve) => {
    seamRung = rung;
    seamGo = () => {
      phase = "watch";
      repaint();
      resolve();
    };
    phase = "seam";
    repaint();

    ledgers().seams.push({
      poss: session?.last?.mp.index ?? -1,
      at,
      rung,
      phase: `${phase}:${document.querySelector(".panel .btn[data-seam]") ? "button" : "NO-BUTTON"}`,
    });
  });
}

async function advance(live: Session): Promise<void> {
  if (phase !== "decide") return;
  const last = live.last;
  const wasVerdict = live.rung === "verdict";
  if (show && last && wasVerdict) {
    const record = possessionRecord(last.mp, last.play, last.result, live.state);
    const ours = last.mp.side === "you";
    const family = endFamily({
      goal: record.goal,
      ours,
      outcome: record.outcome,
      duelWon: record.journey.duelWon,
      hadBox: record.box !== null,
      counterNext: false,

      foul: record.foul ?? null,
      spotOffTarget: record.penalty ? !record.penalty.goal && !record.penalty.read : false,

      boxOutcomeWord: show.stage.hud.lastOutcome,
      boxMech: show.stage.hud.lastMech,
    });
    const score = show.stage.hud.score;

    const nextUp = isFullTime(live.state) || needsHalfTime(live.state) ? "" : "Play resumes.";
    const lines = breatherLines(cursor, {
      family,
      minute: show.stage.hud.shownMinute,
      you: score.you,
      them: score.them,
      nextUp,
    });
    phase = "watch";
    const on = show;
    between = on;
    repaint();
    await show.breather({ ...lines, goal: record.goal, poss: record.index });
    if (show !== on) return;

    if (!isFullTime(live.state) && !needsHalfTime(live.state))
      await show.restart(record, currentPossession(live.state)?.side);
    if (show !== on) return;
    between = null;
    phase = "decide";
  }

  const interval = live.rung === "half-time";
  next(live);
  if (show && interval) {
    const mp = currentPossession(live.state);
    const on = show;
    phase = "watch";
    between = on;

    repaint();
    show.stage.hud.say("Out for the second half.");
    if (live.halfTimeSub) show.recast(factsFromFriendly(live.friendly, live.state));
    if (mp) await show.lineUpFor(mp.side);
    if (show !== on) return;
    between = null;
    phase = "decide";
  }
  if (show) {
    if (live.rung === "half-time") show.minute(45, "half time");
    else if (live.rung === "full-time") show.minute(90, "full time");
    else nextMinute(live, show);
  }
  await show?.stage.motion.uiGate();
  repaint();
}

function seedFromHash(fallback: number): number {
  const raw = globalThis.location?.hash ?? "";
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  const asked = new URLSearchParams(query).get("seed");
  if (asked === null) return fallback;
  const n = Number.parseInt(asked, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const CAREER_PARAM = "career";

function careerAsked(): boolean {
  const raw = globalThis.location?.hash ?? "";
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  return new URLSearchParams(query).get(CAREER_PARAM) === "1";
}

function careerFixtureNow(): Friendly | null {
  const career = careerFor(isAddressed());
  if (!career) return null;
  const fixture = careerFixture(career);
  if (!fixture) return null;
  careerAt = fixtureRef(career);
  careerNote = roundLine(career);
  careerEve = fixtureEve(career);
  return fixture;
}

function bounceToCareer(): void {
  const view = globalThis.location;
  if (!view) return;
  view.replace(`${view.pathname}${view.search}#${CAREER_ROUTE}`);
}

const CAREER_ROUTE = "/career";

function recordCareerResult(live: Session): void {
  const at = careerAt;
  if (!at) return;
  const current = careerFor(isAddressed());
  if (!awaitingResult(current, at) || !current) return;
  const advanced = advanceRound(current, resultFromSummary(fullTimeSummary(live.state)));
  careerRecorded = writeCareer(advanced, () => yourRoster(seed));
  careerReport = careerRecorded ? roundReport(current, advanced) : null;
}

async function newMatch(
  next: number,
  fixture?: Friendly,
  to: Rung = "pre-kickoff",
): Promise<Session> {
  seed = fixture ? fixture.seed : next;
  resetLedgers(seed);
  cursor = openCursor();
  phase = "decide";
  seamGo = null;

  fork = null;
  show?.unmount();

  const live = fixture
    ? sessionFrom(fixture)
    : startSession(
        seed,
        rosterFor(isAddressed(), () => yourRoster(seed)),
      );
  session = live;
  if (!isAddressed()) {
    lookedFor[fixture ? "career" : "friendly"] = true;
    kept[fixture ? "career" : "friendly"] = live;
  }
  const on = new Broadcast(factsFromFriendly(live.friendly, live.state));
  show = on;
  playTo(live, to);
  const { last } = live;
  const { scoreYou, scoreThem } = live.state;
  repaint();
  const grass = on.attach();

  if (last) {
    on.minute(last.minute, halfWord(last.mp.half));
    on.stage.hud.setScore(scoreYou, scoreThem);
  }
  repaint();
  await grass;
  return live;
}

const kept: { career: Session | null; friendly: Session | null } = {
  career: null,
  friendly: null,
};

const lookedFor: Record<Door, boolean> = { career: false, friendly: false };

function keptFor(door: Door): Session | null {
  if (isAddressed()) return null;
  if (!lookedFor[door]) {
    lookedFor[door] = true;
    kept[door] ??= storedMatch(door);
  }
  return kept[door];
}

function keep(live: Session): void {
  const door: Door | null =
    live === kept.career ? "career" : live === kept.friendly ? "friendly" : null;
  if (!door || isAddressed() || live.rung === "pre-kickoff") return;
  const over = phase === "decide" && live.rung === "full-time";
  if (over && door === "career" && !careerRecorded) return;
  storeMatch(door, over ? null : live);
}

export function careerMatchUnderWay(seed: number): string | null {
  const live = keptFor("career");
  if (!live || live.friendly.seed !== seed || live.rung === "pre-kickoff") return null;
  return `${live.state.scoreYou}–${live.state.scoreThem}`;
}

export function forgetCareerMatch(): void {
  kept.career = null;
  storeMatch("career", null);
}

function matchUnderWay(fixture: Friendly | null): Session | null {
  if (isAddressed()) return null;
  if (fixture) return careerMatchUnderWay(fixture.seed) === null ? null : kept.career;
  const live = keptFor("friendly");
  if (!live || live.rung === "pre-kickoff" || live.rung === "full-time") return null;
  return seedFromHash(live.friendly.seed) === live.friendly.seed ? live : null;
}

async function takeUp(live: Session): Promise<void> {
  seed = live.friendly.seed;
  resetLedgers(seed);
  cursor = openCursor();
  phase = "decide";
  seamGo = null;
  fork = null;
  lastQuestion = "";
  show?.unmount();
  session = live;
  const on = new Broadcast(factsFromFriendly(live.friendly, live.state));
  show = on;
  const { last } = live;

  const unseen = last !== null && live.rung === "verdict" && last.ending === undefined;
  on.seedBoundary(
    unseen ? boundaryBefore(live, last.mp) : (live.state.log[live.state.log.length - 1] ?? null),
  );
  repaint();
  const grass = on.attach();
  const goal = unseen && last.result.goal ? last.mp.side : null;
  on.stage.hud.setScore(
    live.state.scoreYou - (goal === "you" ? 1 : 0),
    live.state.scoreThem - (goal !== null && goal !== "you" ? 1 : 0),
  );
  await grass;
  if (show !== on) return;
  if (unseen) {
    await playPossession(live, () => {});
    return;
  }

  if (live.rung === "break" || live.rung === "box") {
    const asked = live.sentAt === currentPossession(live.state)?.index ? freeKickFork(live) : null;
    await (asked ? showFoul(live, asked) : showBuild(live));
    return;
  }
  if (live.rung === "half-time") on.minute(45, "half time");
  else if (live.rung === "full-time") on.minute(90, "full time");
  else if (live.rung === "verdict" && last) on.minute(last.minute, halfWord(last.mp.half));
  else nextMinute(live, on);
  repaint();
}

let cursor = openCursor();

export const matchScreen: ScreenDef = {
  id: "match",
  route: "/match",
  title: "Match",
  states: STATES.map((state) => ({ id: state.id, label: state.label })),
  async mount(host, state) {
    surface = host;

    careerAt = null;
    careerNote = "";
    careerEve = null;
    careerRecorded = false;
    careerReport = null;
    const asked = careerAsked();
    const fixture = asked ? careerFixtureNow() : null;
    if (asked && !fixture) {
      if (isAddressed() && !kept.career) noteMatchAbandoned();
      bounceToCareer();
      return;
    }

    if (asked) clearMatchAbandoned();
    const waiting = matchUnderWay(fixture);
    if (waiting) {
      void takeUp(waiting);
      return;
    }
    const to = RUNG_OF[state] ?? "pre-kickoff";
    const whistle = state === "half-time" || state === "full-time" ? state : null;

    driving = whistle ? "verdict" : null;
    const live = await newMatch(seedFromHash(seed), fixture ?? undefined, to);

    if (session !== live || live.rung !== to) {
      if (session === live) driving = null;
      return;
    }
    if (state === "seam") await driveToSeam(live);
    else if (whistle) await driveToWhistle(live, whistle);
    repaint();
  },
};

function boundaryBefore(live: Session, mp: MatchdayPossession): BoundaryFacts | null {
  const log = live.state.log;
  const here = log.findIndex((l) => l.index === mp.index);
  const prev = here > 0 ? log[here - 1] : null;
  return prev ? { half: prev.half, goal: prev.goal } : null;
}

async function driveToSeam(live: Session): Promise<void> {
  if (!show) return;
  const commit = commitBox;
  commit(live);
  const last = live.last;
  if (!last) return;
  const record = possessionRecord(last.mp, last.play, last.result, live.state);
  show.minute(last.minute, halfWord(last.mp.half));
  phase = "watch";

  show.seedBoundary(boundaryBefore(live, last.mp));
  void show.play(record, { onSeam: seamPause });
  await waitForPhase("seam");
}

async function driveToWhistle(live: Session, state: "half-time" | "full-time"): Promise<void> {
  const last = live.last;
  if (!show || !last) return;
  const record = possessionRecord(last.mp, last.play, last.result, live.state);

  const ours = record.side === "you";
  show.stage.hud.setScore(
    record.score.you - (record.goal && ours ? 1 : 0),
    record.score.them - (record.goal && !ours ? 1 : 0),
  );
  show.minute(last.minute, halfWord(last.mp.half));

  driving = "verdict";
  phase = "watch";
  repaint();
  try {
    show.seedBoundary(boundaryBefore(live, last.mp));
    last.ending = (await show.play(record)).ending;

    await show.stage.motion.uiGate();
    if (state !== "full-time" && state !== "half-time") await show.restart(record);
  } finally {
    driving = null;
    phase = "decide";
  }

  await show.stage.motion.uiGate();

  if (state === "half-time") show.minute(45, "half time");
  else show.minute(90, "full time");
}

function waitForPhase(want: Phase, timeoutMs = 20_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (phase === want) resolve();
      else if (Date.now() - started > timeoutMs)
        reject(new Error(`the reel never reached the ${want} phase`));
      else window.setTimeout(tick, 30);
    };
    tick();
  });
}
