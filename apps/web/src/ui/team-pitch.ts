import type { FormationName, Player, SubPosition } from "@flowfootball/core";
import { formationByName } from "@flowfootball/core";
import { outfieldOf } from "@flowfootball/broadcast";
import { assetUrl } from "../assets";
import { el } from "../shell/dom";
import { showFigure } from "./portrait";

export interface Stood {
  readonly man: Player;
  readonly x: number;
  readonly y: number;
}

const TRADE: Readonly<Record<SubPosition, readonly [out: number, up: number]>> = {
  GK: [0, 0],
  CB: [0, 0],
  FB: [2, 1],
  DM: [0, 0],
  CM: [1, 1],
  AM: [1, 2],
  W: [2, 1],
  ST: [0, 1],
};

const ROOM = 18.4;

interface Spot {
  readonly x: number;
  readonly y: number;
}

function seat(men: readonly Player[], spots: readonly Spot[]): Stood[] {
  const ys = spots.map((s) => s.y);
  const [low, high] = [Math.max(...ys), Math.min(...ys)];

  const deep = low - high > 9 ? low - high : 0;
  const cost = (p: Player, s: Spot): number => {
    const [out, up] = TRADE[p.subPos ?? "CM"];
    const wide = Math.abs(s.x - 50) / 18;
    return Math.abs(out - wide) + (deep ? Math.abs(up - ((low - s.y) / deep) * 2) : 0);
  };
  let best: Stood[] = [];
  let least = Number.POSITIVE_INFINITY;
  const place = (at: number, left: readonly Spot[], sofar: Stood[], spent: number): void => {
    if (spent >= least) return;
    const man = men[at];
    if (!man || left.length === 0) {
      best = sofar;
      least = spent;
      return;
    }
    for (const s of left)
      place(
        at + 1,
        left.filter((o) => o !== s),
        [...sofar, { man, x: s.x, y: s.y }],
        spent + cost(man, s),
      );
  };
  place(0, spots, [], 0);
  return best;
}

export function standing(shape: FormationName, gk: Player | null, out: readonly Player[]): Stood[] {
  const { def, mid } = formationByName(shape).split;

  const spots = outfieldOf(shape).map(([, x, y]) => ({ x, y: 16.6 + (y - 41) * 1.37 }));
  const band = (pos: Player["pos"], from: number, to?: number) =>
    seat(
      out.filter((p) => p.pos === pos),
      spots.slice(from, to),
    );
  const all = [
    ...(gk ? [{ man: gk, x: 50, y: 91.5 }] : []),
    ...band("DEF", 0, def),
    ...band("MID", def, def + mid),
    ...band("ATT", def + mid),
  ];
  const men: Stood[] = [];
  for (const m of all.sort((a, b) => a.y - b.y)) {
    const behind = men.filter((o) => Math.abs(o.x - m.x) < 15).map((o) => o.y + ROOM);
    men.push({ ...m, y: Math.max(m.y, ...behind) });
  }
  return men;
}

export interface PitchTap {
  readonly label: string;
  readonly why: string;
  readonly onTap: (() => void) | null;
}

export function teamPitch(
  men: readonly Stood[],
  held: string | null,
  tap: (p: Player) => PitchTap,
): HTMLElement {
  return el("div", {
    class: "tpitch",
    children: [
      el("img", { class: "tpitch__grass", attrs: { src: assetUrl("menu.sheet-pitch"), alt: "" } }),
      ...men.map(({ man, x, y }) => {
        const { label, why, onTap } = tap(man);
        const strip = el("img", { attrs: { alt: "", decoding: "async" } });
        if (man.faceId) showFigure(strip, man.faceId, man.pos === "GK" ? "keeper" : "home");
        const button = el("button", {
          class: "tpitch__man",
          attrs: {
            type: "button",
            style: `--x: ${x}; --y: ${y.toFixed(2)}`,
            "aria-label": [`${label}: ${man.name}`, why].filter(Boolean).join(". "),
            ...(held === man.id ? { "data-held": "true" } : {}),
            ...(onTap ? {} : { disabled: "", "aria-disabled": "true" }),
          },
          children: [
            el("span", { class: "tpitch__body", children: [strip] }),
            el("span", { class: "tpitch__name", text: man.name.split(" ").at(-1) ?? man.name }),
          ],
        });
        if (onTap) button.addEventListener("click", onTap);
        return button;
      }),
    ],
  });
}
