import type { ScreenDef } from "./registry";
import { type CareerState, careerIsComplete } from "@flowfootball/career";
import { DIVISION_NAME } from "@flowfootball/core";
import { clear, el, routeButton } from "../shell/dom";
import { devEnabled } from "../shell/dev";
import { isAddressed } from "../shell/hash";
import { type SaveNotices, careerFor, readSaveState, takeSaveNotices } from "../shell/save";
import { CLUB, divisionLine } from "../shell/identity";
import { assetUrl } from "../assets";
import { clubCrest } from "../ui/club-crest";

function scene(): HTMLElement {
  return el("picture", {
    class: "menuscene",
    attrs: { "aria-hidden": "true" },
    children: [
      el("source", {
        attrs: { media: "(min-aspect-ratio: 1/1)", srcset: assetUrl("menu.background") },
      }),
      el("img", { attrs: { src: assetUrl("menu.background-tall"), alt: "" } }),
    ],
  });
}

function standing(career: CareerState | null): { division: number; divisionName: string } {
  const name = career ? DIVISION_NAME[career.division] : undefined;
  return career && name ? { division: career.division, divisionName: `The ${name}` } : CLUB;
}

function masthead(career: CareerState | null): HTMLElement {
  return el("section", {
    class: "masthead",
    children: [
      clubCrest(CLUB, "masthead__crest", false),
      el("h1", { class: "masthead__club", text: CLUB.name }),
      el("p", { class: "masthead__division t-chrome", text: divisionLine(standing(career)) }),
      el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
      el("p", { class: "masthead__blurb t-caption", text: CLUB.blurb }),
    ],
  });
}

export interface MenuDoor {
  readonly route: string;

  readonly label: string;
  readonly variant: "primary" | "secondary";
  readonly icon?: string;
}

export type MenuRung = readonly MenuDoor[];

const CAREER: MenuDoor = { route: "/career", label: "Your career", variant: "primary", icon: "career" };

const MATCH_DAY: MenuDoor = { route: "/match", label: "A friendly", variant: "secondary", icon: "friendly" };

const EXHIBITION: MenuDoor = { route: "/exhibition", label: "Exhibition", variant: "secondary", icon: "exhibition" };

const ARCHIVE: MenuDoor = { route: "/replay", label: "The archive", variant: "secondary", icon: "archive" };

const COUNTER: MenuDoor = { route: "/pack", label: "The scouting counter", variant: "secondary", icon: "scouting" };
const SQUAD: MenuDoor = { route: "/squad", label: "The squad", variant: "secondary", icon: "squad" };
const SETTINGS: MenuDoor = { route: "/settings", label: "Settings", variant: "secondary", icon: "settings" };
const INSPECTOR: MenuDoor = {
  route: "/inspector",
  label: "The match inspector",
  variant: "secondary",
};

export function menuRungs(dev: boolean): readonly MenuRung[] {
  return [
    [CAREER],

    [MATCH_DAY, EXHIBITION],
    [ARCHIVE],
    [COUNTER, SQUAD],
    dev ? [INSPECTOR, SETTINGS] : [SETTINGS],
  ];
}

function rungNode(rung: MenuRung): HTMLElement {
  const doors = rung.map((door) => routeButton(door.route, door.label, door.variant, door.icon));
  if (doors.length === 1) return doors[0];
  return el("div", { class: "panel__row", children: doors });
}

function noticeLine(kind: string, headline: string, body: string): HTMLElement {
  return el("li", {
    class: "mnotice__item",
    attrs: { "data-notice": kind },
    children: [
      el("p", { class: "mnotice__head t-chrome-sm", text: headline }),
      el("p", { class: "mnotice__body t-caption", text: body }),
    ],
  });
}

const MENDED: Readonly<Record<string, string>> = {
  lineup: "the team sheet, picked again",
  tables: "the league tables, where a lost row starts from nothing",
  roster: "some of the men's own figures",
  formation: "the formation",
  season: "which season it is",
  round: "how far into the season you are",
  phase: "how far into the season you are",
  division: "which division you are in",
  history: "the book",
  topScorers: "the scorers' list",
  offseasonNews: "the summer's news",
  pendingPack: "a pack that was open",
  packsBought: "the scouting counter",
  packsSinceWonderkid: "the scouting counter",
  trainedIds: "this round's training",
  treatedIds: "this round's training",
  coaches: "the backroom",
  coins: "the coins",
  cohesion: "the dressing room",
  academy: "the academy",
  difficulty: "how the opponents come at you",
};

export function mendedLine(repairs: readonly string[]): string {
  if (repairs.some((r) => r.startsWith("clubsByDivision")))
    return "The league had to be drawn up again, so this season restarts. Your men and your division are kept.";
  const parts = repairs.map((r) => MENDED[r.split(/[.:]/, 1)[0] ?? ""] ?? "a few small things");
  const said = [...new Set(parts)];
  return `Your men are all here. Mended: ${said.length > 0 ? said.join("; ") : "a few small things"}.`;
}

export function noticeBlock(notices: SaveNotices, forced: boolean): HTMLElement | null {
  const items: HTMLElement[] = [];
  if (forced || notices.saveParseFailed) {
    items.push(
      noticeLine(
        "parse",
        "Your save could not be read.",
        "It has been kept exactly as it was. Starting again will not write over it.",
      ),
    );
  }
  if (forced || notices.worldRestoreFailed) {
    items.push(
      noticeLine(
        "world",
        "The career inside it did not come back whole.",
        mendedLine(forced ? ["round", "tables"] : notices.repairs),
      ),
    );
  }
  if (forced || notices.saveWriteFailed) {
    items.push(
      noticeLine(
        "write",
        "The last save did not stick.",
        "There was no room to write it. Play carries on, held in memory only.",
      ),
    );
  }

  if (forced || notices.matchAbandoned) {
    items.push(
      noticeLine(
        "match",
        "The match you were in was not saved.",
        "Nothing was recorded. The fixture is still yours to play.",
      ),
    );
  }
  if (items.length === 0) return null;
  return el("section", {
    class: "mnotice",
    attrs: { "data-panel": "notice", role: "status", "aria-label": "Save notices" },
    children: [
      el("p", { class: "mnotice__title t-chrome", text: "The seatbelt" }),
      el("ul", { class: "mnotice__list", children: items }),
    ],
  });
}

let probed = false;

function reprise(career: CareerState | null): HTMLElement | null {
  if (!career || !careerIsComplete(career)) return null;
  const runs = (career.plus ?? 0) + 1;
  return el("section", {
    class: "mnotice mnotice--reprise",
    attrs: { "data-panel": "reprise", role: "status", "aria-label": "The book" },
    children: [
      el("p", { class: "mnotice__title t-chrome", text: "The book" }),
      el("ul", {
        class: "mnotice__list",
        children: [
          el("li", {
            class: "mnotice__item",
            attrs: { "data-notice": "reprise" },
            children: [
              el("p", {
                class: "mnotice__head t-chrome-sm",
                text:
                  runs === 1
                    ? "A title in the Apex. The book is finished."
                    : `A title in the Apex. Run ${runs}, and the book is finished again.`,
              }),
              el("p", {
                class: "mnotice__body t-caption",
                text:
                  "The ladder can be climbed again with the men you built — every season already " +
                  "written stays in the book. It is offered at the foot of the book itself.",
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function panel(dev: boolean): HTMLElement {
  return el("section", {
    class: "panel",
    attrs: { "data-panel": "menu", "aria-label": "Main menu" },
    children: [
      el("p", { class: "panel__title t-chrome", text: "Where to" }),
      el("div", { class: "panel__actions", children: menuRungs(dev).map(rungNode) }),
    ],
  });
}

export const menuScreen: ScreenDef = {
  id: "menu",
  route: "/menu",
  title: "Main menu",
  states: [
    { id: "default", label: "The programme cover" },
    { id: "notice", label: "The save seatbelt — what the last load or write had to say" },
  ],
  async mount(host, state) {
    await import("../styles/career.css");

    const addressed = isAddressed();
    if (!addressed && !probed) {
      probed = true;
      readSaveState();
    }

    const career = addressed ? null : careerFor(false);
    const book = reprise(career);
    const notices = takeSaveNotices(addressed);
    const seatbelt = noticeBlock(notices, state === "notice");
    clear(host);
    host.appendChild(
      el("div", {
        class: "screen screen--menu",

        children: [
          scene(),
          el("div", {
            class: "stage",
            children: [masthead(career), ...(seatbelt ? [seatbelt] : []), ...(book ? [book] : [])],
          }),
          panel(devEnabled()),
        ],
      }),
    );
  },
};
