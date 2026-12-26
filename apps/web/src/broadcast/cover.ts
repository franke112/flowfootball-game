import type { KeeperCover, Spot } from "@flowfootball/broadcast";
import { GOAL } from "@flowfootball/broadcast";

const SVG_NS = "http://www.w3.org/2000/svg";

export interface CoverVertex {
  readonly x: number;
  readonly y: number;
}

export type CoverTriangle = readonly [CoverVertex, CoverVertex, CoverVertex];

export function coverPoints(args: {
  readonly ball: Spot;
  readonly gkX: number;
  readonly half: number;
  readonly lineY: number;
}): CoverTriangle {
  const left = Math.max(GOAL.POST_L, args.gkX - args.half);
  const right = Math.min(GOAL.POST_R, args.gkX + args.half);
  return [
    { x: args.ball.x, y: args.ball.y },
    { x: left, y: args.lineY },
    { x: right, y: args.lineY },
  ];
}

export function coveredShare(tri: CoverTriangle): number {
  const span = Math.max(0, tri[2].x - tri[1].x);
  return Math.min(1, span / GOAL.W);
}

export function pointsAttr(tri: CoverTriangle): string {
  return tri.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
}

export class CoverWedge {
  readonly el: SVGSVGElement;
  private readonly poly: SVGPolygonElement;
  private cover: KeeperCover | null = null;
  private on = false;

  constructor() {
    this.el = document.createElementNS(SVG_NS, "svg");
    this.el.setAttribute("class", "bcover");
    this.el.setAttribute("viewBox", "0 0 100 100");
    this.el.setAttribute("preserveAspectRatio", "none");
    this.el.setAttribute("aria-hidden", "true");
    this.el.setAttribute("data-on", "false");
    this.poly = document.createElementNS(SVG_NS, "polygon");
    this.poly.setAttribute("points", "50,50 50,50 50,50");
    this.el.appendChild(this.poly);
  }

  get armed(): boolean {
    return this.on;
  }

  get keeperId(): string | null {
    return this.cover?.gk ?? null;
  }

  get triangle(): CoverTriangle | null {
    return this.on ? this.last : null;
  }

  private last: CoverTriangle | null = null;

  arm(cover: KeeperCover, ball: Spot, gkX: number): void {
    this.cover = cover;
    this.on = true;
    this.el.setAttribute("data-on", "true");
    this.draw(ball, gkX);
  }

  aim(ball: Spot, gkX: number): void {
    if (!this.on || !this.cover) return;
    this.draw(ball, gkX);
  }

  retire(): void {
    this.on = false;
    this.cover = null;
    this.last = null;
    this.el.setAttribute("data-on", "false");
  }

  private draw(ball: Spot, gkX: number): void {
    if (!this.cover) return;
    const tri = coverPoints({ ball, gkX, half: this.cover.half, lineY: this.cover.lineY });
    this.last = tri;
    this.poly.setAttribute("points", pointsAttr(tri));
  }
}
