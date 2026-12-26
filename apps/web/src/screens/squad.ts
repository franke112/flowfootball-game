import type { Player } from "@flowfootball/core";
import { FITNESS_MAX, bandOf, effectiveOf, fitnessMalus, tiredTag } from "@flowfootball/core";
import type { ScreenDef } from "./registry";
import { clear, el, routeButton } from "../shell/dom";
import { isAddressed } from "../shell/hash";
import { readRoster, signingFor } from "../shell/save";
import { yourRoster } from "../match/friendly";
import { type CardFace, cardEl, faceArtId } from "../ui/card";
import { kitOf } from "../ui/portrait";
import { type SheetMan, sheetRow } from "../ui/sheet";
import { applySkin, skinFor } from "../ui/skins";
import type { CrestSubject } from "../ui/crest";
import { CLUB } from "../shell/identity";
import { metaOf, styleLineOf, surnameOf } from "./pack";

const OPENING_SEED = 20260729;

const CLUB_CREST: CrestSubject = Object.freeze({ id: CLUB.name, style: "BALANCED", tier: "MID" });

const ADDRESSED_SELECTION = 0;

export function readingFor(player: Player): SheetMan {
  const tag = tiredTag(player.level, player.fitness / FITNESS_MAX);
  const effective = effectiveOf(player.level, tag ? [tag] : []);
  const artId = player.faceId ? faceArtId(player.faceId, "in-hand", kitOf(player)) : undefined;
  return {
    band: player.pos === "GK" ? "GK" : bandOf(player.subPos ?? "CM"),
    name: player.name,
    level: player.level,
    effective,
    potential: player.potential,
    fitness: player.fitness,
    malus: fitnessMalus(player.fitness),
    ...(artId ? { artId } : {}),
  };
}

export function faceOf(player: Player): CardFace {
  const tag = tiredTag(player.level, player.fitness / FITNESS_MAX);
  const effective = effectiveOf(player.level, tag ? [tag] : []);
  const artId = player.faceId ? faceArtId(player.faceId, "showcase", kitOf(player)) : undefined;
  return {
    id: `squad-${player.id}`,

    band: player.pos,
    value: effective,

    ...(effective !== player.level ? { printed: player.level } : {}),
    offPhase: false,
    surname: surnameOf(player.name),
    meta: metaOf(player),
    styleLine: styleLineOf(player),
    pip: 1,
    pipCount: 4,
    kind: "player",
    potential: player.potential,
    club: CLUB_CREST,
    ...(artId ? { artId } : {}),
  };
}

function showcase(player: Player | null): HTMLElement {
  const holder = el("div", {
    class: "squad__showcase",
    attrs: { "data-raised": player ? "yes" : "no" },
  });
  if (!player) {
    holder.appendChild(
      el("p", {
        class: "squad__prompt t-caption",

        text: "Pick a man to raise his card.",
      }),
    );
    return holder;
  }
  const face = faceOf(player);
  const card = cardEl(face, { framing: "showcase", ariaName: player.name });
  const tier = skinFor(player.potential, false);
  applySkin(card, tier);
  holder.appendChild(card);
  return holder;
}

function columnHeads(): HTMLElement {
  const head = (col: string, text: string) =>
    el("span", { class: "squad__head-cell t-chrome-sm", attrs: { "data-col": col }, text });
  return el("div", {
    class: "squad__head",
    attrs: { "aria-hidden": "true" },
    children: [
      head("name", "Man"),
      head("value", "Level"),

      head("stars", "Potential"),
      head("fit", "Fitness"),
    ],
  });
}

function rowLabel(man: SheetMan): string {
  const level =
    man.effective !== undefined && man.effective !== man.level
      ? `level ${man.effective}, printed at ${man.level}`
      : `level ${man.level}`;
  const stars = man.potential === undefined ? "" : `, potential ${Math.round(man.potential)} of 5`;
  const fitness = man.fitness === undefined ? "" : `, fitness ${Math.round(man.fitness)}`;
  const malus = (man.malus ?? 0) > 0 ? ` with a ${man.malus} malus` : "";
  return `${man.name}, ${man.band}, ${level}${stars}${fitness}${malus}`;
}

function unreadableNote(): HTMLElement {
  return el("p", {
    class: "sheet__alert t-body-sm",
    attrs: { role: "status" },
    text:
      "The kept squad could not be read — this is the twenty-three you started with. " +
      "Settings can clear it.",
  });
}

function signingDoor(player: Player): HTMLElement {
  const anchor = el("a", {
    class: "btn btn--primary t-chrome-lg",
    attrs: {
      href: `#/pack?signing=${player.id}`,
      "data-route": "/pack",
      "data-testid": "squad-replay-signing",

      "aria-label": `The day ${player.name} signed`,
    },
  });
  anchor.appendChild(el("span", { class: "btn__label", text: "The day he signed" }));
  return anchor;
}

function lowerButton(onLower: () => void): HTMLElement {
  const button = el("button", {
    class: "btn btn--secondary t-chrome-lg",
    attrs: { type: "button", "data-testid": "squad-lower" },
    children: [el("span", { class: "btn__label", text: "Lower his card" })],
  });
  button.addEventListener("click", onLower);
  return button;
}

function sheet(
  roster: readonly Player[],
  selected: number | null,
  unreadable: boolean,
  onPick: (i: number) => void,
) {
  return el("section", {
    class: "sheet squad__sheet",
    children: [
      el("h1", { class: "sheet__title t-display-3", text: "The squad" }),
      el("p", {
        class: "sheet__note t-caption",
        text: `${roster.length} registered. Every man here is fieldable in the next fixture.`,
      }),
      ...(unreadable ? [unreadableNote()] : []),
      columnHeads(),
      el("ul", {
        class: "mxi squad__list",
        children: roster.map((player, i) => {
          const reading = readingFor(player);
          const row = sheetRow(reading, "full");
          row.setAttribute("role", "button");
          row.setAttribute("tabindex", "0");

          row.setAttribute("aria-label", rowLabel(reading));
          row.setAttribute("aria-pressed", selected === i ? "true" : "false");
          row.dataset.man = player.id;
          if (selected === i) row.dataset.selected = "true";
          row.addEventListener("click", () => onPick(i));
          row.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onPick(i);
            }
          });
          return row;
        }),
      }),
    ],
  });
}

export const squadScreen: ScreenDef = {
  id: "squad",
  route: "/squad",
  title: "The squad",

  states: [
    { id: "default", label: "The sheet as it opens" },
    { id: "selected", label: "A man raised into the showcase" },
    { id: "unreadable-save", label: "The kept squad could not be read" },
  ],
  mount(host, state) {
    const reading = readRoster(isAddressed(), () => yourRoster(OPENING_SEED));
    const roster = reading.roster;
    let selected: number | null = state === "selected" ? ADDRESSED_SELECTION : null;

    const unreadable = state === "unreadable-save" || reading.source === "unreadable";

    const render = (): void => {
      clear(host);
      const chosen = selected === null ? null : (roster[selected] ?? null);
      host.appendChild(
        el("div", {
          class: "screen screen--squad",

          attrs: { "data-raised": chosen ? "yes" : "no" },
          children: [
            el("div", {
              class: "stage",
              children: [sheet(roster, selected, unreadable, pick)],
            }),
            el("section", {
              class: "panel",
              attrs: { "data-panel": "squad", "aria-label": "Squad" },
              children: [
                el("p", { class: "panel__title t-chrome", text: "The man" }),
                showcase(chosen),
                el("div", {
                  class: "panel__actions",
                  children: [
                    ...(chosen && signingFor(isAddressed(), chosen.id)
                      ? [signingDoor(chosen)]
                      : []),

                    ...(chosen ? [lowerButton(() => pick(selected ?? -1))] : []),
                    routeButton("/menu", "Back to the menu", "secondary"),
                  ],
                }),
              ],
            }),
          ],
        }),
      );
    };

    function pick(i: number): void {
      selected = selected === i ? null : i;
      render();
    }

    render();
  },
};
