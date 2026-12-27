import {
  CLUBS,
  type Club,
  type ClubStyle,
  DIVISION_NAME,
  YOU_ID,
  clubById,
  hashSeed,
} from "@flowfootball/core";
import type { ScreenDef } from "./registry";
import { buttonIcon, clear, el, routeButton, stillMounted } from "../shell/dom";
import { isAddressed } from "../shell/hash";
import { clubCrest } from "../ui/club-crest";
import { groundPanel } from "../ui/world";

import { opponentFor } from "../match/friendly";

export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const CODE_LENGTH = 6;

export const FIXTURE_SPAN = CODE_ALPHABET.length ** CODE_LENGTH;

const CONFUSABLE: Record<string, string> = { I: "1", L: "1", O: "0" };

export function codeOf(seed: number): string {
  let n = ((Math.trunc(seed) % FIXTURE_SPAN) + FIXTURE_SPAN) % FIXTURE_SPAN;
  const out: string[] = [];
  for (let i = 0; i < CODE_LENGTH; i++) {
    out.unshift(CODE_ALPHABET[n % CODE_ALPHABET.length]);
    n = Math.floor(n / CODE_ALPHABET.length);
  }
  return `${out.slice(0, 3).join("")}-${out.slice(3).join("")}`;
}

export function seedOf(code: string): number | null {
  const cleaned = code
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .split("")
    .map((ch) => CONFUSABLE[ch] ?? ch);
  if (cleaned.length !== CODE_LENGTH) return null;
  let n = 0;
  for (const ch of cleaned) {
    const at = CODE_ALPHABET.indexOf(ch);
    if (at < 0) return null;
    n = n * CODE_ALPHABET.length + at;
  }
  return n;
}

const YOU: Club = clubById(YOU_ID) ?? CLUBS[0];

export const OPPONENTS: readonly Club[] = CLUBS.filter(
  (club) => club.division === YOU.division && club.id !== YOU_ID,
);

export interface Fixture {
  readonly seed: number;
  readonly code: string;
  readonly you: Club;
  readonly them: Club;
}

export function drawnBy(seed: number): Club {
  return opponentFor(seed, YOU.division);
}

export function fixtureAt(seed: number): Fixture {
  const n = ((Math.trunc(seed) % FIXTURE_SPAN) + FIXTURE_SPAN) % FIXTURE_SPAN;
  return { seed: n, code: codeOf(n), you: YOU, them: drawnBy(n) };
}

export function fixtureFromCode(code: string): Fixture | null {
  const seed = seedOf(code);
  return seed === null ? null : fixtureAt(seed);
}

const SEARCH_GUARD = 4096;

export function fixtureAgainst(club: Club, from: number): Fixture {
  if (!OPPONENTS.some((c) => c.id === club.id)) return fixtureAt(from);
  let seed = ((Math.trunc(from) % FIXTURE_SPAN) + FIXTURE_SPAN) % FIXTURE_SPAN;
  for (let step = 0; step < SEARCH_GUARD; step++) {
    if (drawnBy(seed).id === club.id) return fixtureAt(seed);
    seed = (seed + 1) % FIXTURE_SPAN;
  }
  return fixtureAt(from);
}

const OPENING_START = hashSeed(0, "exhibition.opening") % FIXTURE_SPAN;

export const OPENING_FIXTURE: Fixture = fixtureAgainst(
  OPPONENTS.find((c) => c.id === "pelham") ?? OPPONENTS[0] ?? YOU,
  OPENING_START,
);

export function surpriseAfter(from: Fixture): Fixture {
  return fixtureAt(hashSeed(from.seed, "exhibition.surprise"));
}

export function kickoffHash(fixture: Fixture): string {
  return `#/match?seed=${fixture.seed}`;
}

const STYLE_WORD: Record<ClubStyle, string> = {
  PRESS: "High press",
  LOW_BLOCK: "Low block",
  DIRECT: "Direct",
  FLAIR: "Flair",
  BALANCED: "Balanced",
};

const STYLE_LINE: Record<ClubStyle, string> = {
  PRESS: "They come at you high and early.",
  LOW_BLOCK: "They sit deep and make you find a way through.",
  DIRECT: "They go long and hunt the second ball.",
  FLAIR: "They keep it on the floor and take men on.",
  BALANCED: "They hold their shape and wait for their moment.",
};

export function clubLine(club: Club): string {
  return `${DIVISION_NAME[club.division] ?? ""} · ${STYLE_WORD[club.style]}`;
}

let chosen: Fixture = OPENING_FIXTURE;

let codeRefused = false;

let surface: HTMLElement | null = null;

function tieCard(f: Fixture): HTMLElement {
  return el("section", {
    class: "xtie",
    attrs: { "data-tie": `${f.you.id}-${f.them.id}` },
    children: [
      groundPanel({ club: f.them.id }),
      el("p", { class: "xtie__kind t-chrome-sm", text: "Exhibition" }),
      el("div", {
        class: "xtie__crests",
        children: [
          clubCrest(f.you, "xtie__crest"),
          el("span", { class: "xtie__v t-chrome-sm", text: "v" }),
          clubCrest(f.them, "xtie__crest"),
        ],
      }),

      el("h1", { class: "xtie__shorts t-display-2", text: `${f.you.short} v ${f.them.short}` }),
      el("p", { class: "xtie__clubs t-body-sm", text: `${f.you.name} against ${f.them.name}` }),
      el("div", { class: "rule-double", attrs: { "aria-hidden": "true" } }),
      el("p", { class: "xtie__blurb t-caption", text: f.them.blurb }),
      el("p", { class: "xtie__style t-caption", text: STYLE_LINE[f.them.style] }),
      el("p", {
        class: "xtie__meta t-chrome-sm",
        text: `${clubLine(f.them)} · code ${f.code}`,
      }),
    ],
  });
}

function clubRow(club: Club, picked: boolean, onPick: (club: Club) => void): HTMLElement {
  const button = el("button", {
    class: "xclub",
    attrs: {
      type: "button",
      "aria-pressed": picked ? "true" : "false",
      "data-club": club.id,
    },
    children: [
      clubCrest(club, "xclub__crest", false),
      el("span", { class: "xclub__name t-chrome-lg", text: club.name }),
      el("span", { class: "xclub__line t-caption", text: clubLine(club) }),

      el("span", { class: "xclub__state t-chrome-sm", text: picked ? "You play them" : "" }),
    ],
  });
  button.addEventListener("click", () => onPick(club));
  return el("li", { class: "xclub__slot", children: [button] });
}

function section(label: string, children: readonly Node[]): HTMLElement {
  return el("section", {
    class: "xsec",
    children: [el("h2", { class: "xsec__label t-chrome-sm", text: label }), ...children],
  });
}

function codeBlock(f: Fixture): HTMLElement {
  const field = el("input", {
    class: "xcode__field t-chrome-lg",
    attrs: {
      type: "text",
      value: f.code,
      "aria-label": "Fixture code",
      autocomplete: "off",
      autocapitalize: "characters",
      autocorrect: "off",
      spellcheck: "false",
      maxlength: "9",
      size: "9",
      "data-code": f.code,
    },
  });

  field.addEventListener("change", () => {
    const next = fixtureFromCode(field.value);
    if (next) {
      chosen = next;
      codeRefused = false;
    } else {
      codeRefused = true;
    }
    repaint();
  });

  const roll = el("button", {
    class: "btn btn--secondary t-chrome-lg xcode__roll",
    attrs: { type: "button", "data-roll": "surprise" },
    children: [el("span", { class: "btn__label", text: "Surprise me" })],
  });
  roll.addEventListener("click", () => {
    chosen = surpriseAfter(chosen);
    codeRefused = false;
    repaint();
  });

  return section("The code", [
    el("div", { class: "xcode", children: [field, roll] }),
    el("p", {
      class: "xcode__note t-caption",
      attrs: { "data-refused": codeRefused ? "true" : "false", role: "status" },
      text: codeRefused
        ? "That is not one of our codes. The tie above is the one you are on."
        : "Share the code and the same eleven meet the same eleven, kick for kick.",
    }),
  ]);
}

function stage(f: Fixture): HTMLElement {
  return el("div", {
    class: "stage",
    children: [
      tieCard(f),
      codeBlock(f),
      section("Who you play", [
        el("ul", {
          class: "xclubs",
          children: OPPONENTS.map((club) =>
            clubRow(club, club.id === f.them.id, (picked) => {
              if (picked.id === chosen.them.id) return;
              chosen = fixtureAgainst(picked, chosen.seed);
              codeRefused = false;
              repaint();
            }),
          ),
        }),
      ]),
    ],
  });
}

function panel(f: Fixture): HTMLElement {
  const kickoff = el("a", {
    class: "btn btn--primary t-chrome-lg",
    attrs: {
      href: kickoffHash(f),
      "data-route": "/match",
      "data-kickoff": f.code,
    },
    children: [buttonIcon("kickoff"), el("span", { class: "btn__label", text: "Kick off" })],
  });
  return el("section", {
    class: "panel",
    attrs: { "data-panel": "exhibition", "aria-label": "Exhibition controls" },
    children: [
      el("p", {
        class: "panel__title t-chrome",
        text: `${f.you.short} v ${f.them.short} · ${f.code}`,
      }),
      el("div", {
        class: "panel__actions",
        children: [kickoff, routeButton("/menu", "Back to the menu", "secondary")],
      }),
    ],
  });
}

function repaint(): void {
  const host = surface;
  if (!host || !stillMounted("exhibition")) return;
  clear(host);
  host.appendChild(
    el("div", {
      class: "screen screen--exhibition",
      children: [stage(chosen), panel(chosen)],
    }),
  );
}

export const exhibitionScreen: ScreenDef = {
  id: "exhibition",
  route: "/exhibition",
  title: "Exhibition",

  states: [{ id: "default", label: "The tie, the field, and the code" }],
  async mount(host, state) {
    await import("../styles/exhibition.css");
    if (!stillMounted("exhibition")) return;
    surface = host;

    if (isAddressed() || state !== "default") {
      chosen = OPENING_FIXTURE;
      codeRefused = false;
    }
    repaint();
  },
};
