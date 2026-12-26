import type { Lattice, ManId } from "@flowfootball/broadcast";
import { type LabelInput, type Rect, packLabels } from "./decollide";
import type { Moment } from "./walk";

const SVG = "http://www.w3.org/2000/svg";

const FALLBACK_ADVANCE = 0.66;
const FALLBACK_LINE = 1.32;

const LABEL_FONT = 3.6;
const LANE_FONT = 5.7;
const ODDS_FONT = 5.7;

export interface Overlays {
  lanes: boolean;
  anchors: boolean;
  labels: boolean;
  odds: boolean;
}

export const DEFAULT_OVERLAYS: Overlays = {
  lanes: false,
  anchors: false,
  labels: true,
  odds: false,
};

function svgEl<K extends keyof SVGElementTagNameMap>(
  kind: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, kind);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function sizeOf(node: SVGTextElement, chars: number, font: number): { w: number; h: number } {
  try {
    const b = node.getBBox();
    if (b.width > 0 && b.height > 0) return { w: b.width, h: b.height };
  } catch {}
  return { w: chars * font * FALLBACK_ADVANCE, h: font * FALLBACK_LINE };
}

function boxOf(
  node: SVGTextElement,
  cx: number,
  baseline: number,
  chars: number,
  font: number,
): Rect {
  const { w, h } = sizeOf(node, chars, font);
  return { x: cx - w / 2, y: baseline - h * 0.78, w, h };
}

export interface BoardView {
  readonly root: SVGSVGElement;
  draw(m: Moment, overlays: Overlays, names: Readonly<Record<ManId, string>>, odds: string): void;
}

export function makeBoard(lattice: Lattice): BoardView {
  const root = svgEl("svg", {
    viewBox: "-4 -4 108 118",
    class: "insp-board",
    role: "img",
    "aria-label": "The compiler's projected board at the frozen beat",
  });

  const chrome = svgEl("g", { class: "insp-board__chrome" });

  chrome.appendChild(svgEl("rect", { x: 0, y: 0, width: 100, height: 100, class: "insp-pitch" }));
  chrome.appendChild(svgEl("line", { x1: 0, y1: 50, x2: 100, y2: 50, class: "insp-line" }));
  chrome.appendChild(svgEl("circle", { cx: 50, cy: 50, r: 9, class: "insp-line" }));
  for (const y of [0, 84]) {
    chrome.appendChild(svgEl("rect", { x: 26, y, width: 48, height: 16, class: "insp-line" }));
  }
  root.appendChild(chrome);

  const laneG = svgEl("g", { class: "insp-board__lanes" });
  const anchorG = svgEl("g", { class: "insp-board__anchors" });
  const menG = svgEl("g", { class: "insp-board__men" });
  const ballG = svgEl("g", { class: "insp-board__ball" });
  const oddsG = svgEl("g", { class: "insp-board__odds" });
  for (const g of [laneG, anchorG, menG, ballG, oddsG]) root.appendChild(g);

  const laneLabels: SVGTextElement[] = [];
  for (const [lane, x] of Object.entries(lattice.laneX)) {
    laneG.appendChild(svgEl("line", { x1: x, y1: 0, x2: x, y2: 100, class: "insp-lane" }));
    const t = svgEl("text", { x, y: -1, class: "insp-lane__label", "text-anchor": "middle" });
    t.textContent = lane;
    laneG.appendChild(t);
    laneLabels.push(t);
  }
  for (const id of [...lattice.you, ...lattice.them]) {
    const a = lattice.anchors[id];
    if (!a) continue;
    anchorG.appendChild(svgEl("circle", { cx: a[0], cy: a[1], r: 1.8, class: "insp-anchor" }));
  }

  const clear = (g: SVGElement) => {
    while (g.firstChild) g.removeChild(g.firstChild);
  };

  return {
    root,
    draw(m, overlays, names, odds) {
      laneG.setAttribute("data-on", String(overlays.lanes));
      anchorG.setAttribute("data-on", String(overlays.anchors));
      oddsG.setAttribute("data-on", String(overlays.odds));
      clear(menG);
      clear(ballG);
      clear(oddsG);

      const ours = new Set(lattice.you);

      const dots: Rect[] = [];
      const pending: { input: LabelInput; node: SVGTextElement }[] = [];
      for (const id of [...lattice.you, ...lattice.them]) {
        const s = m.board[id];
        if (!s) continue;
        const keeper = id === lattice.yourGK || id === lattice.theirGK;
        const g = svgEl("g", {
          class: "insp-man",
          "data-ours": String(ours.has(id)),
          "data-keeper": String(keeper),
          "data-onball": String(m.owner === id),
        });
        const r = keeper ? 2.6 : 2.2;
        g.appendChild(svgEl("circle", { cx: s.x, cy: s.y, r, class: "insp-dot" }));
        dots.push({ x: s.x - r, y: s.y - r, w: r * 2, h: r * 2 });
        if (overlays.labels) {
          const label = names[id] ?? lattice.roleWord[id] ?? id;
          const t = svgEl("text", {
            x: s.x,
            y: s.y + 5.2,
            class: "insp-man__label",
            "text-anchor": "middle",
          });
          t.textContent = label;
          g.appendChild(t);
          pending.push({ input: { id, x: s.x, y: s.y, w: 0, h: 0 }, node: t });
        }
        menG.appendChild(g);
      }

      const owner = m.owner ? m.board[m.owner] : null;
      const obstacles: Rect[] = [...dots];
      if (owner) {
        ballG.appendChild(
          svgEl("circle", { cx: owner.x, cy: owner.y + 2.6, r: 1.1, class: "insp-ball" }),
        );
        obstacles.push({ x: owner.x - 1.1, y: owner.y + 1.5, w: 2.2, h: 2.2 });
      }

      if (overlays.odds && odds) {
        const t = svgEl("text", { x: 50, y: 110, class: "insp-odds", "text-anchor": "middle" });
        t.textContent = odds;
        oddsG.appendChild(t);
        obstacles.push(boxOf(t, 50, 110, odds.length, ODDS_FONT));
      }
      if (overlays.lanes) {
        for (const t of laneLabels) {
          obstacles.push(
            boxOf(t, Number(t.getAttribute("x")), -1, (t.textContent ?? "").length, LANE_FONT),
          );
        }
      }

      if (pending.length > 0) {
        const inputs = pending.map((p) => ({
          ...p.input,
          ...sizeOf(p.node, (p.node.textContent ?? "").length, LABEL_FONT),
        }));
        for (const placed of packLabels(inputs, obstacles)) {
          const node = pending.find((p) => p.input.id === placed.id)?.node;
          if (!node) continue;
          node.setAttribute("x", String(placed.x));
          node.setAttribute("y", String(placed.y));

          if (placed.clear) node.removeAttribute("data-crowded");
          else node.setAttribute("data-crowded", "true");
        }
      }
    },
  };
}
