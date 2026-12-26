import {
  CLUBS,
  type Club,
  type HeaderRecord,
  type PossessionRecord,
  type RulesProfile,
  YOU_ID,
  clubById,
  theirMan,
} from "@flowfootball/core";
import type { ScreenDef, ScreenState } from "./registry";
import { clear, el, routeButton, stillMounted } from "../shell/dom";
import type { StakePossession, StakeView } from "./match";
import { action, actionRow, block, panel, receiptRow, stakeBand, stat, statRow } from "./match";
import type { ReceiptRow } from "../match/session";
import { crossNote, halfEndMinute, inTen, minuteOf, wayUpRow } from "../match/session";
import { breatherLines, endFamily, openCursor } from "../match/breather";
import type { BreatherCursor } from "../match/breather";
import { Broadcast } from "../broadcast/broadcast";
import { factsFromRecord } from "../broadcast/plan";
import { resetLedgers } from "../broadcast/ledgers";
import { type LoadedRecord, defaultRecord, loadRecord, recordIds } from "./records";

import { surnameOf } from "./pack";
import { clubCrest } from "../ui/club-crest";

const STATES: readonly ScreenState[] = [
  { id: "records", label: "The archive — every pinned record, by name" },
  { id: "watching", label: "A recorded match, playing through the broadcast" },

  { id: "not-found", label: "A record the archive does not have" },
];

type Phase = "picking" | "missing" | "still" | "watch" | "verdict" | "half-time" | "full-time";

let surface: HTMLElement | null = null;
let show: Broadcast | null = null;
let loaded: LoadedRecord | null = null;

let picked = "";
const pickedRecord = (): string => {
  if (!picked) picked = defaultRecord();
  return picked;
};
let phase: Phase = "picking";

let shorts: { you: string; them: string } = { you: "", them: "" };
let at = 0;
let cursor: BreatherCursor = openCursor();

let minutes = new Map<number, number>();

export function recordFromHash(hash: string): string {
  const q = hash.slice(hash.indexOf("?") + 1);
  const asked = new URLSearchParams(hash.includes("?") ? q : "").get("record");
  if (asked && recordIds().includes(asked)) return asked;
  return defaultRecord();
}

export function absentRecordFromHash(hash: string): string | null {
  const q = hash.slice(hash.indexOf("?") + 1);
  const asked = new URLSearchParams(hash.includes("?") ? q : "").get("record");
  if (!asked) return null;
  return recordIds().includes(asked) ? null : asked;
}

export const ADDRESSED_MISSING = "xi-steady-d2-seed77";

let missingId: string = ADDRESSED_MISSING;

export function addressFor(phase: string, record: string): string | null {
  if (phase === "missing") return null;
  if (phase === "picking") return "#/replay?state=records";
  return `#/replay?state=watching&record=${record}`;
}

function syncAddress(state: "records" | "watching"): void {
  if (!stillMounted("replay")) return;
  const shell = document.getElementById("shell");

  const want = phase === "missing" ? null : addressFor(phase, pickedRecord());
  if (shell) {
    if (want !== null) shell.setAttribute("data-state", state);
    shell.setAttribute("data-phase", phase);
  }
  if (want !== null && window.location.hash !== want) {
    const { pathname, search } = window.location;
    window.history.replaceState(null, "", `${pathname}${search}${want}`);
  }
}

interface RecordFixture {
  readonly opp: string;

  readonly setup: string;

  readonly keeper: string;

  readonly label: string;

  readonly club: Club | null;
}

function setupOf(rec: LoadedRecord): string {
  const shape = rec.header.yourFormation ?? null;
  const conditions = rec.header.weather?.label ?? null;
  if (shape && conditions) return `${shape} · ${conditions}`;
  return shape ?? conditions ?? "";
}

function fixtureOf(rec: LoadedRecord): RecordFixture {
  const h = rec.header;
  const keeper = surnameOf(h.theirGK.name);
  const setup = setupOf(rec);
  return {
    opp: h.opp,
    setup,

    keeper: `GK ${keeper}`,
    label: `${yourClub()} v ${h.opp}.${setup ? ` ${setup}.` : ""} ${keeper} in their goal.`,
    club: CLUBS.find((c) => c.name === h.opp) ?? null,
  };
}

const UNREAD: RecordFixture = Object.freeze({
  opp: "A match this build cannot read",
  setup: "",
  keeper: "",
  label: "A recorded match whose transcript this build cannot read",
  club: null,
});

function recordRow(id: string, fix: RecordFixture, onPick: (id: string) => void): HTMLElement {
  const button = el("button", {
    class: "rrec",
    attrs: {
      type: "button",
      "data-record": id,

      "aria-label": fix.label,
      "aria-pressed": pickedRecord() === id ? "true" : "false",
    },
    children: [
      ...(fix.club ? [clubCrest(fix.club, "rrec__crest", false)] : []),
      el("p", { class: "rrec__opp t-body-sm", text: fix.opp }),

      ...(fix.setup ? [el("p", { class: "rrec__setup t-chrome-sm", text: fix.setup })] : []),
      ...(fix.keeper ? [el("p", { class: "rrec__keeper t-chrome-sm", text: fix.keeper })] : []),

      ...(pickedRecord() === id
        ? [el("p", { class: "rrec__state t-chrome-sm", text: "Picked" })]
        : []),
    ],
  });
  button.addEventListener("click", () => onPick(id));
  return button;
}

function yourClub(): string {
  return clubById(YOU_ID)?.name ?? "Your club";
}

function tieOf(rec: LoadedRecord): string {
  const you = clubById(YOU_ID)?.name ?? rec.header.yourName;
  return `${you} v ${rec.header.opp}`;
}

const doorTies = new Map<string, string>();
const doorFixtures = new Map<string, RecordFixture>();

async function warmDoor(id: string): Promise<void> {
  if (!id || doorTies.has(id)) return;
  try {
    const rec = await loadRecord(id);
    doorTies.set(id, tieOf(rec));
    doorFixtures.set(id, fixtureOf(rec));
  } catch {}
}

async function warmEveryDoor(): Promise<void> {
  await Promise.all(recordIds().map((id) => warmDoor(id)));
}

function fixtureOrder(a: string, b: string): number {
  const x = doorFixtures.get(a) ?? UNREAD;
  const y = doorFixtures.get(b) ?? UNREAD;
  return (
    x.opp.localeCompare(y.opp) || x.setup.localeCompare(y.setup) || x.keeper.localeCompare(y.keeper)
  );
}

function shownIds(): readonly string[] {
  return [...recordIds()].sort(fixtureOrder);
}

function archiveStage(onPick: (id: string) => void): HTMLElement[] {
  const shown = shownIds();
  return [
    el("section", {
      class: "msheet",
      children: [
        el("p", { class: "msheet__kind t-chrome-sm", text: "The archive" }),
        el("p", {
          class: "msheet__tie t-display-2",
          text: `${recordIds().length} recorded matches`,
        }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
        el("p", {
          class: "msheet__blurb t-caption",

          text: `Eleven a side, played out and written down. ${yourClub()} in every one of them, and every one replays exactly as it was recorded — the same football, the same roll of the dots, the same scoreboard.`,
        }),
      ],
    }),
    block("Every match, by club", [
      el("ul", {
        class: "rrecs",
        children: shown.map((id) =>
          el("li", { children: [recordRow(id, doorFixtures.get(id) ?? UNREAD, onPick)] }),
        ),
      }),
    ]),
  ];
}

const halfWord = (half: 1 | 2): string => (half === 1 ? "first half" : "second half");

function stakeOfRecord(rec: LoadedRecord, index: number): StakeView {
  const p = rec.poss[Math.min(index, rec.poss.length - 1)];
  if (!p) throw new Error("a record with no possessions cannot be replayed");
  const before = index > 0 ? rec.poss[index - 1]?.score : undefined;
  const shown = { you: before?.you ?? 0, them: before?.them ?? 0 };
  const slots: StakePossession[] = rec.poss.map((q, i) => ({
    index: q.index,
    side: i <= index ? q.side : null,
    state: i < index ? (q.goal ? "goal" : "played") : i === index ? "now" : "ahead",
    minute: i <= index ? (minutes.get(q.index) ?? null) : null,
    score: i < index ? `${q.score.you}–${q.score.them}` : null,
  }));
  return {
    badge: `Possession ${p.index + 1}/${rec.poss.length} — ${
      p.side === "you" ? "you attack" : "they attack"
    }`,

    minute: `${minutes.get(p.index) ?? 0}'`,
    half: p.half,
    you: shorts.you,
    them: shorts.them,
    scoreYou: shown.you,
    scoreThem: shown.them,
    slots,
  };
}

function stillStage(p: PossessionRecord, rec: LoadedRecord): HTMLElement[] {
  const tell = p.threats.find((t) => t.id === p.tell);

  return [
    block(p.side === "you" ? "You have the ball" : "They have the ball", [
      statRow([
        stat("Minute", `${minutes.get(p.index) ?? 0}'`, halfWord(p.half)),
        stat(
          "Possession",
          `${p.index + 1} of ${rec.poss.length}`,
          p.break ? "A fast break." : "A scheduled possession.",
        ),
        stat("Cards dealt", `${p.cards.length}`, "The hand this possession was played on."),
      ]),
    ]),
    el("section", {
      class: "mscout",
      children: [
        el("p", { class: "mscout__label t-chrome-sm", text: "The read" }),
        el("p", {
          class: "mscout__line t-caption",
          text: tell ? `${tell.label} — the ${tell.zone.toLowerCase()}.` : "Nobody is telegraphed.",
        }),
      ],
    }),
  ];
}

export function receiptOf(p: PossessionRecord, cfg: { rules?: RulesProfile }): ReceiptRow[] {
  const rows: ReceiptRow[] = [];
  const j = p.journey;
  if (p.attack && j.duelP !== null && j.duelPip !== null) {
    rows.push({
      kind: "duel",
      label: "The duel",
      p: j.duelP,
      inTen: inTen(j.duelP),
      drawn: j.duelPip,
      won: j.duelWon === true,
    });
  }
  if (!p.attack && j.duelP !== null) {
    const press = p.play.kind === "defend" && p.play.press;
    rows.push(wayUpRow(cfg, press, j.duelWon === true, p.outcome === "box"));
  }
  if (p.outcome === "bank") {
    rows.push({
      kind: "flat",
      label: "The cross",
      p: p.scoredP,
      inTen: inTen(p.scoredP),
      hit: p.goal,
      note: crossNote(p.goal, j.arrival),
    });
  }
  if (p.box) {
    rows.push({
      kind: "box",
      label: "The shot",
      p: p.box.trueP,
      shown: p.box.shownBlend,
      inTen: p.box.pipCount,
      drawn: p.box.drawnPip,
      goal: p.box.goal,
    });
  }
  return rows;
}

export function verdictHeadline(p: PossessionRecord): string {
  if (p.goal) return p.side === "you" ? "It goes in" : "They score";
  if (p.outcome === "bank") return "The cross is banked";
  if (p.outcome === "fold") return "It is folded";
  if (p.outcome === "turnover")
    return p.side === "you" ? "The move breaks down" : "You win it back";
  return p.side === "you" ? "The box says no" : "Your line holds";
}

function scorerName(scorer: string, header: HeaderRecord): string {
  return header.rules === "choices" ? theirMan(header.opp, scorer) : scorer;
}

export function verdictLine(p: PossessionRecord, header: HeaderRecord): string {
  if (p.scorer) return `${scorerName(p.scorer, header)} is the name on it.`;
  const ours = p.side === "you";
  if (p.outcome === "fold") return "The ball goes back and the possession is spent.";
  if (p.outcome === "bank") return "One ball in, and their keeper behind it.";
  if (p.outcome === "turnover") {
    if (p.journey.duelWon === false && ours) return "The duel is lost and it is gone.";
    return ours ? "It breaks down before the box." : "It never reaches your box.";
  }
  return ours
    ? "The box was reached and it stayed out."
    : "They reached your box and it stayed out.";
}

function verdictStage(p: PossessionRecord, header: HeaderRecord): HTMLElement[] {
  const rows = receiptOf(p, header);
  return [
    el("section", {
      class: "mverdict",
      attrs: { "data-goal": p.goal ? "true" : "false" },
      children: [
        el("p", { class: "mverdict__kind t-chrome-sm", text: `${minutes.get(p.index) ?? 0}'` }),
        el("p", { class: "mverdict__line t-display-2", text: verdictHeadline(p) }),
        el("p", { class: "mverdict__prose t-body-sm", text: verdictLine(p, header) }),
      ],
    }),
    ...(rows.length > 0
      ? [
          block("The odds receipt", [
            el("ul", { class: "mreceipts", children: rows.map(receiptRow) }),
          ]),
        ]
      : []),
  ];
}

function halfTimeStage(rec: LoadedRecord): HTMLElement[] {
  const ht = rec.halftime;
  return [
    el("section", {
      class: "msheet",
      children: [
        el("p", {
          class: "msheet__kind t-chrome-sm",

          text: `Half time · ${halfEndMinute(1)}'`,
        }),
        el("p", {
          class: "msheet__tie t-display-2",
          text: ht ? `${ht.score.you} – ${ht.score.them}` : "The interval",
        }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
        el("p", {
          class: "msheet__blurb t-caption",
          text: ht?.yourSub ? `${ht.yourSub.off} off, ${ht.yourSub.on} on.` : "No change was made.",
        }),
      ],
    }),
  ];
}

function fullTimeStage(rec: LoadedRecord): HTMLElement[] {
  const ft = rec.fulltime;
  const last = rec.poss[rec.poss.length - 1];
  const you = ft?.score.you ?? last.score.you;
  const them = ft?.score.them ?? last.score.them;
  return [
    el("section", {
      class: "msheet",
      children: [
        el("p", { class: "msheet__kind t-chrome-sm", text: "Full time" }),
        el("p", { class: "msheet__tie t-display-1", text: `${you} – ${them}` }),
        el("p", { class: "msheet__clubs t-body-sm", text: tieOf(rec) }),
        el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),

        el("p", { class: "msheet__blurb t-caption", text: setupOf(rec) }),
      ],
    }),
    block("The goals", [
      !ft || ft.goals.length === 0
        ? el("p", { class: "mline t-body-sm", text: "Nobody scored." })
        : el("ul", {
            class: "mgoals",
            children: ft.goals.map((g) =>
              el("li", {
                class: "mgoal",
                attrs: { "data-side": g.side },
                children: [
                  el("span", {
                    class: "mgoal__minute t-chrome-sm",
                    text: `${minutes.get(g.index) ?? 0}'`,
                  }),
                  el("span", {
                    class: "mgoal__scorer t-body-sm",
                    text: g.scorer
                      ? scorerName(g.scorer, rec.header)
                      : g.side === "you"
                        ? "Your man"
                        : rec.header.opp,
                  }),
                  el("span", {
                    class: "mgoal__score t-chrome-sm",
                    text: `${g.scoreYou}–${g.scoreThem}`,
                  }),
                ],
              }),
            ),
          }),
    ]),
    block("The card", [
      statRow([
        stat("Possessions", `${rec.poss.length}`),
        stat("Your xG", (ft?.xg.you ?? 0).toFixed(2)),
        stat("Their xG", (ft?.xg.them ?? 0).toFixed(2)),
      ]),

      el("p", {
        class: "mline t-caption",
        text: "Recorded once and replayed byte for byte. Every possession here was played exactly this way.",
      }),
    ]),
  ];
}

interface Painted {
  title: string;
  stage: HTMLElement[];
  controls: HTMLElement[];
}

let screenEl: HTMLElement | null = null;
let feltEl: HTMLElement | null = null;
let panelEl: HTMLElement | null = null;
let mountedStage: HTMLElement | null = null;

function mountScreen(host: HTMLElement, stageEl: HTMLElement | null): HTMLElement {
  if (screenEl && screenEl.parentElement === host && mountedStage === stageEl) return screenEl;
  clear(host);
  feltEl = el("div", { class: "stage stage--felt" });
  panelEl = panel("", []);
  screenEl = el("div", {
    class: "screen screen--match screen--replay",
    children: stageEl ? [stageEl, feltEl, panelEl] : [feltEl, panelEl],
  });
  mountedStage = stageEl;
  host.appendChild(screenEl);
  return screenEl;
}

function missingStage(id: string): HTMLElement[] {
  return [
    el("section", {
      class: "sheet",
      children: [
        el("h1", { class: "sheet__title t-display-3", text: "Not in the archive" }),
        el("p", {
          class: "sheet__alert t-body-sm",
          attrs: { role: "status", "data-testid": "replay-missing", "data-record": id },
          text: `This link asks for ${id}, and the archive does not have that record. Nothing has been played.`,
        }),
        el("p", {
          class: "sheet__note t-caption",
          text:
            "Every record here is pinned to the build it shipped in, so a link kept from another " +
            "one can name a match this archive was never cut with.",
        }),
      ],
    }),
  ];
}

function compose(): Painted {
  const rec = loaded;
  const leave = routeButton("/menu", "Back to the menu", "secondary");

  if (phase === "missing") {
    return {
      title: "Nothing is playing",
      stage: missingStage(missingId),
      controls: [routeButton("/replay", "The archive", "secondary"), leave],
    };
  }
  if (phase === "picking" || !rec) {
    const tie = doorTies.get(pickedRecord());
    return {
      title: tie ? `The archive · ${tie}` : "The archive",

      stage: archiveStage((id) => {
        picked = id;
        repaint();
      }),
      controls: [
        el("a", {
          class: "btn btn--primary t-chrome-lg",
          attrs: {
            href: `#/replay?state=watching&record=${pickedRecord()}`,
            "data-route": "/replay",
          },

          children: [el("span", { class: "btn__label", text: "Watch it played out" })],
        }),
        leave,
      ],
    };
  }
  const p = rec.poss[Math.min(at, rec.poss.length - 1)];
  switch (phase) {
    case "watch":
      return {
        title: p.side === "you" ? "You attack — playing" : "They attack — playing",
        stage: [stakeBand(stakeOfRecord(rec, at))],
        controls: [],
      };
    case "verdict": {
      const last = at >= rec.poss.length - 1;
      return {
        title: verdictHeadline(p),
        stage: verdictStage(p, rec.header),
        controls: [
          actionRow([
            action(last ? "The full-time card" : "Next possession", "primary", () => {
              void advance();
            }),
            leave,
          ]),
        ],
      };
    }
    case "half-time":
      return {
        title: "Half time",
        stage: halfTimeStage(rec),
        controls: [
          actionRow([
            action("Out for the second half", "primary", () => {
              void toStill();
            }),
            leave,
          ]),
        ],
      };
    case "full-time":
      return {
        title: "Full time",
        stage: fullTimeStage(rec),
        controls: [
          actionRow([
            el("a", {
              class: "btn btn--primary t-chrome-lg",
              attrs: { href: "#/replay?state=records", "data-route": "/replay" },
              children: [el("span", { class: "btn__label", text: "Back to the archive" })],
            }),
            leave,
          ]),
        ],
      };
    default:
      return {
        title: `${p.index + 1}/${rec.poss.length} · ${minutes.get(p.index) ?? 0}'`,
        stage: stillStage(p, rec),
        controls: [
          actionRow([
            action("Play the possession", "primary", () => {
              void playOne();
            }),
            leave,
          ]),
        ],
      };
  }
}

function repaint(): void {
  const host = surface;
  if (!host) return;
  const painted = compose();
  const stageEl = show?.stage.el ?? null;
  const screen = mountScreen(host, stageEl);
  screen.setAttribute("data-phase", phase);

  screen.setAttribute("data-broadcast", stageEl ? "true" : "false");
  if (phase === "watch") screen.setAttribute("data-watching", "true");
  else screen.removeAttribute("data-watching");
  if (feltEl) {
    clear(feltEl);
    for (const node of painted.stage) feltEl.appendChild(node);
  }
  if (panelEl) {
    const next = panel(painted.title, painted.controls);
    screen.replaceChild(next, panelEl);
    panelEl = next;
  }
  syncAddress(phase === "picking" ? "records" : "watching");
}

export function minutesOf(poss: readonly PossessionRecord[]): Map<number, number> {
  const out = new Map<number, number>();
  let sched = 0;
  for (const p of poss) {
    const brk = p.break === true;

    out.set(p.index, minuteOf(sched, brk, p.half));
    if (!brk) sched += 1;
  }
  return out;
}

async function playOne(): Promise<void> {
  const rec = loaded;
  if (!rec || !show || phase !== "still") return;
  const p = rec.poss[at];
  phase = "watch";
  repaint();
  show.minute(minutes.get(p.index) ?? 0, halfWord(p.half));

  show.seedBoundary(rec.poss[at - 1] ?? null);
  const on = show;
  await show.play(p);
  if (show !== on) return;
  phase = "verdict";
  await show.stage.motion.uiGate();
  repaint();
}

async function advance(): Promise<void> {
  const rec = loaded;
  if (!rec || !show || phase !== "verdict") return;
  const p = rec.poss[at];
  const ours = p.side === "you";
  const family = endFamily({
    goal: p.goal,
    ours,
    outcome: p.outcome,
    duelWon: p.journey.duelWon,
    hadBox: p.box !== null,
    counterNext: rec.poss[at + 1]?.break === true,

    foul: p.foul ?? null,
    spotOffTarget: p.penalty ? !p.penalty.goal && !p.penalty.read : false,
  });

  const next = rec.poss[at + 1];
  const halfBoundary = next !== undefined && p.half === 1 && next.half === 2;
  const score = show.stage.hud.score;
  const lines = breatherLines(cursor, {
    family,
    minute: show.stage.hud.shownMinute,
    you: score.you,
    them: score.them,

    nextUp: !next || halfBoundary ? "" : "Play resumes.",
  });
  phase = "watch";
  repaint();

  const on = show;
  await show.breather({ ...lines, goal: p.goal, poss: p.index });
  if (show !== on) return;

  if (next && !halfBoundary) await show.restart(p, next.side);
  if (show !== on) return;

  if (!next) {
    show.minute(90, "full time");
    phase = "full-time";
    await show.stage.motion.uiGate();
    repaint();
    return;
  }
  at += 1;
  if (p.half === 1 && next.half === 2) {
    show.minute(halfEndMinute(1), "half time");
    phase = "half-time";
    await show.stage.motion.uiGate();
    repaint();
    return;
  }
  await toStill();
}

async function toStill(): Promise<void> {
  const rec = loaded;
  if (!rec || !show) return;
  const p = rec.poss[at];
  show.minute(minutes.get(p.index) ?? 0, halfWord(p.half));
  phase = "still";
  const on = show;
  show.restRecorded(p);
  await show.stage.motion.uiGate();
  if (show !== on) return;

  show.stage.board.relayout();
  repaint();
}

async function openRecord(id: string): Promise<void> {
  const rec = await loadRecord(id);
  loaded = rec;
  picked = id;
  at = 0;
  minutes = minutesOf(rec.poss);
  cursor = openCursor();
  resetLedgers(rec.header.seed);
  show?.unmount();
  screenEl = null;
  mountedStage = null;

  shorts = factsFromRecord(rec.header, rec.poss).names;
  show = new Broadcast(factsFromRecord(rec.header, rec.poss));
  phase = "still";
  repaint();
  const on = show;
  await on.attach();

  if (show !== on || phase !== "still") return;
  await toStill();
}

export const replayScreen: ScreenDef = {
  id: "replay",
  route: "/replay",
  title: "The archive",
  states: STATES.map((state) => ({ id: state.id, label: state.label })),
  async mount(host, state) {
    surface = host;

    const absent = absentRecordFromHash(window.location.hash);
    if (state === "not-found" || absent !== null) {
      show?.unmount();
      show = null;
      loaded = null;
      screenEl = null;
      mountedStage = null;
      phase = "missing";
      missingId = absent ?? ADDRESSED_MISSING;
      repaint();
      return;
    }
    if (state === "watching") {
      picked = recordFromHash(window.location.hash);
      await openRecord(picked);
      return;
    }
    show?.unmount();
    show = null;
    loaded = null;
    screenEl = null;
    mountedStage = null;
    phase = "picking";

    await warmEveryDoor();

    if (!picked) picked = shownIds()[0] ?? defaultRecord();
    repaint();
  },
};
