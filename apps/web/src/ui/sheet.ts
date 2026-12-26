import { el } from "../shell/dom";
import { showPortrait } from "./portrait";

export interface SheetMan {
  readonly band: string;
  readonly name: string;

  readonly level: number;

  readonly effective?: number;

  readonly potential?: number;

  readonly fitness?: number;

  readonly malus?: number;

  readonly artId?: string;
}

export type SheetVariant = "compact" | "full";

function stars(potential: number): HTMLElement {
  const filled = Math.max(0, Math.min(5, Math.round(potential)));
  return el("span", {
    class: "mxi__stars t-chrome-sm",
    text: "★".repeat(filled) + "☆".repeat(5 - filled),
    attrs: { "aria-label": `Potential ${filled} of 5` },
  });
}

export function sheetRow(man: SheetMan, variant: SheetVariant = "compact"): HTMLElement {
  if (variant === "compact") {
    return el("li", {
      class: "mxi__man",
      attrs: { "data-band": man.band },
      children: [
        el("span", { class: "mxi__band t-chrome-sm", text: man.band }),
        el("span", { class: "mxi__name t-body-sm", text: man.name }),
        el("span", { class: "mxi__level t-chrome-sm", text: `L${man.level}` }),
      ],
    });
  }

  const effective = man.effective ?? man.level;
  const children: HTMLElement[] = [];

  const roundel = el("span", {
    class: "mxi__face",
    attrs: { "data-art": man.artId ? "yes" : "none" },
  });
  if (man.artId) {
    const img = el("img", { class: "mxi__face-img", attrs: { alt: "", "aria-hidden": "true" } });
    showPortrait(img, man.artId);
    roundel.appendChild(img);
  }
  children.push(roundel);

  children.push(el("span", { class: "mxi__band t-chrome-sm", text: man.band }));
  children.push(el("span", { class: "mxi__name t-body-sm", text: man.name }));

  const value = el("span", { class: "mxi__value t-chrome-sm" });
  value.appendChild(el("span", { class: "mxi__value-eff", text: `L${effective}` }));
  if (effective !== man.level) {
    value.appendChild(el("span", { class: "mxi__value-ghost", text: `(${man.level})` }));
  }
  children.push(value);

  if (man.potential !== undefined) children.push(stars(man.potential));

  const fit = el("span", { class: "mxi__fit t-chrome-sm" });
  fit.appendChild(el("span", { class: "mxi__fit-num", text: `${Math.round(man.fitness ?? 0)}` }));
  if ((man.malus ?? 0) > 0) {
    fit.appendChild(el("span", { class: "mxi__fit-malus", text: `−${man.malus}` }));
  }
  children.push(fit);

  return el("li", {
    class: "mxi__man mxi__man--full",
    attrs: { "data-band": man.band },
    children,
  });
}
