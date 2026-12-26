import { M_PER_X_UNIT, M_PER_Y_UNIT } from "@flowfootball/broadcast";

const SVG_NS = "http://www.w3.org/2000/svg";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type RunMark =
  | { readonly kind: "order"; readonly from: Point; readonly to: Point; readonly onBall?: boolean }
  | { readonly kind: "believed"; readonly from: Point; readonly to: Point }
  | { readonly kind: "guarded"; readonly at: Point };

const OFF_HIS_SHIRT = 2.9;
const NO_LINE_UNDER = 5.5;
const HEAD = 2.1;

const OFF_THE_BALL = 2.2;
const GUARD_R = 4.6;

export class RunLines {
  readonly el: SVGSVGElement;

  private said: readonly (readonly Point[])[] = [];

  constructor() {
    this.el = document.createElementNS(SVG_NS, "svg");
    this.el.setAttribute("class", "bruns");
    this.el.setAttribute("viewBox", `0 0 ${100 * M_PER_X_UNIT} ${100 * M_PER_Y_UNIT}`);
    this.el.setAttribute("preserveAspectRatio", "none");
    this.el.setAttribute("aria-hidden", "true");
  }

  draw(marks: readonly RunMark[]): void {
    this.said = marks.map(wordsOf).filter((points) => points.length > 0);
    const drawn = marks.flatMap((m) => (m.kind === "guarded" ? [ring(metres(m.at))] : arrow(m)));

    this.el.replaceChildren(...drawn.map(inkUnder), ...drawn);
  }

  hiddenBy(r: DOMRect, box: DOMRect): number {
    const [sx, sy] = [box.width / (100 * M_PER_X_UNIT), box.height / (100 * M_PER_Y_UNIT)];
    const under = (p: Point): boolean => {
      const [x, y] = [box.left + p.x * sx, box.top + p.y * sy];
      return x > r.left && x < r.right && y > r.top && y < r.bottom;
    };
    let hidden = 0;
    for (const points of this.said) hidden += points.filter(under).length / points.length;
    return hidden;
  }
}

export function wordsOf(m: RunMark): readonly Point[] {
  if (m.kind !== "guarded") {
    const run = runOf(m);
    return run ? [run.tip, ...run.wings] : [];
  }
  const at = metres(m.at);
  return Array.from({ length: 8 }, (_, i) => ({
    x: at.x + GUARD_R * Math.cos((i * Math.PI) / 4),
    y: at.y + GUARD_R * Math.sin((i * Math.PI) / 4),
  }));
}

const metres = (p: Point): Point => ({ x: p.x * M_PER_X_UNIT, y: p.y * M_PER_Y_UNIT });
const n = (v: number): string => v.toFixed(2);

function shape(tag: "path" | "circle", kind: RunMark["kind"], attrs: Record<string, string>) {
  const node = document.createElementNS(SVG_NS, tag);
  node.setAttribute("class", "bruns__mark");
  node.setAttribute("data-run", kind);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function inkUnder(mark: SVGElement): SVGElement {
  const ink = mark.cloneNode() as SVGElement;
  ink.setAttribute("data-ink", "true");
  return ink;
}

function ring(at: Point): SVGElement {
  return shape("circle", "guarded", { cx: n(at.x), cy: n(at.y), r: n(GUARD_R) });
}

function runOf(m: Extract<RunMark, { readonly from: Point }>) {
  const a = metres(m.from);
  const end = metres(m.to);
  const d = Math.hypot(end.x - a.x, end.y - a.y);

  if (d < NO_LINE_UNDER) return null;
  const ux = (end.x - a.x) / d;
  const uy = (end.y - a.y) / d;
  const short = m.kind === "order" && m.onBall ? OFF_THE_BALL : 0;
  const tip = { x: end.x - ux * short, y: end.y - uy * short };
  const from = { x: a.x + ux * OFF_HIS_SHIRT, y: a.y + uy * OFF_HIS_SHIRT };
  const bend = Math.min(4, d * 0.1) * (tip.x >= a.x ? 1 : -1);
  const mid = { x: (from.x + tip.x) / 2 + uy * bend, y: (from.y + tip.y) / 2 - ux * bend };
  const e = Math.hypot(tip.x - mid.x, tip.y - mid.y) || 1;
  const vx = (tip.x - mid.x) / e;
  const vy = (tip.y - mid.y) / e;
  const wing = (s: number): Point => ({
    x: tip.x - vx * HEAD - vy * HEAD * 0.7 * s,
    y: tip.y - vy * HEAD + vx * HEAD * 0.7 * s,
  });
  return { from, mid, tip, wings: [wing(1), wing(-1)] as const };
}

function arrow(m: Extract<RunMark, { readonly from: Point }>): SVGElement[] {
  const run = runOf(m);
  if (!run) return [];
  const at = (p: Point): string => `${n(p.x)} ${n(p.y)}`;
  const { from, mid, tip, wings } = run;
  return [
    shape("path", m.kind, { d: `M${at(from)}Q${at(mid)} ${at(tip)}` }),
    shape("path", m.kind, {
      "data-head": "true",
      d: `M${at(wings[0])}L${at(tip)}L${at(wings[1])}`,
    }),
  ];
}
