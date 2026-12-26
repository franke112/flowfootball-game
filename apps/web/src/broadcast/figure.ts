import { showFigure } from "../ui/portrait";

const STRIDE = 1.5;
const STILL_MS = 130;

const POSE = { stand: 0, left: 1, right: 2, cheer: 3, dive: 4 } as const;

export class Figure {
  readonly el: HTMLElement;
  private readonly strip: HTMLImageElement;
  private run = 0;
  private pose: number = POSE.stand;
  private faces: 1 | -1 = 1;
  private down = false;
  private glad = false;
  private movedAt = Number.NEGATIVE_INFINITY;

  constructor(faceId: string, wears: string) {
    this.strip = document.createElement("img");
    this.strip.alt = "";
    this.strip.decoding = "async";
    this.el = document.createElement("span");
    this.el.className = "bchip__man";
    this.el.setAttribute("aria-hidden", "true");
    this.el.append(this.strip);
    this.dress(faceId, wears);
  }

  dress(faceId: string, wears: string): void {
    showFigure(this.strip, faceId, wears);
  }

  step(dx: number, dy: number, now: number): void {
    const far = Math.hypot(dx, dy);

    if (far > 8) return;
    this.movedAt = now;
    this.run += far;
    if (Math.abs(dx) > 0.02 && Math.abs(dx) > Math.abs(dy) * 0.2) this.turn(dx > 0 ? 1 : -1);
    if (this.down) return;
    const odd = Math.floor(this.run / STRIDE) % 2 === 1;
    this.show(odd ? POSE.right : this.glad ? POSE.cheer : POSE.left);
  }

  rest(now: number): void {
    if (!this.down && now - this.movedAt > STILL_MS) this.show(this.glad ? POSE.cheer : POSE.stand);
  }

  dive(dx: number | null): void {
    if ((dx !== null) === this.down) return;
    this.down = dx !== null;
    if (dx !== null) this.el.style.setProperty("--fall", dx < 0 ? "-1" : "1");
    this.el.toggleAttribute("data-down", this.down);
    this.show(this.down ? POSE.dive : POSE.stand);
  }

  cheer(glad: boolean): void {
    this.glad = glad;
    if (!glad && this.pose === POSE.cheer) this.show(POSE.stand);
  }

  private turn(way: 1 | -1): void {
    if (way === this.faces) return;
    this.faces = way;
    this.el.style.setProperty("--way", `${way}`);
  }

  private show(pose: number): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.strip.style.setProperty("--pose", `${pose}`);
  }
}
