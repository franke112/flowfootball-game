import { PITCH_H, PITCH_W, type Third } from "./frame";
import { coverageFields, drawGoalFrame } from "./markings";
import { ledgers } from "./ledgers";
import { type GrassJob, type Raster, layGrass } from "./grass";
import { opponentFor } from "../match/friendly";
import { CLUB } from "../shell/identity";

export const TINT_SATURATE = 0.85;
export const TINT_BRIGHTNESS = 0.96;

export const SLOWMO_SATURATE = 1.3;
export const SLOWMO_CONTRAST = 1.12;
export const SLOWMO_BRIGHTNESS = 1.06;

const TINT_FEATHER = 90;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`the pitch layer at ${src} did not load`));
    img.src = src;
  });
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("the pitch needs a 2d canvas context and this browser refused one");
  return ctx;
}

export function venueSeed(): string {
  return `ff.ground.v1/${opponentFor(ledgers().match.seed, CLUB.division).id}`;
}

export interface Venue {
  readonly club: string;
  readonly division: number;
}

const composed = new Map<string, Promise<HTMLCanvasElement>>();

const GROUNDS_KEPT = 3;

export function pitchTexture(venue?: Venue): Promise<HTMLCanvasElement> {
  const ground = venue ? `ff.ground.v1/${venue.club}` : venueSeed();
  const division = venue?.division ?? CLUB.division;
  const key = `${ground}#${division}`;
  const hit = composed.get(key);
  if (hit) return hit;
  const made = build(ground, division);
  composed.set(key, made);
  for (const old of composed.keys()) {
    if (composed.size <= GROUNDS_KEPT) break;
    composed.delete(old);
  }

  made.catch(() => composed.delete(key));
  return made;
}

export function layAhead(venue: Venue): void {
  setTimeout(() => void pitchTexture(venue).catch(() => {}), 300);
}

async function build(stadiumSeed: string, division: number): Promise<HTMLCanvasElement> {
  const { assetUrl } = await import("../assets");
  const [turfImg, maskImg] = await Promise.all([
    loadImage(assetUrl("pitch.turf-tile")),
    loadImage(assetUrl("pitch.stripe-mask")),
  ]);

  const turf = raster(turfImg, 3);
  const mask = raster(maskImg, 4);

  const px = await grassFor({ turf, mask, ...coverageFields(), stadiumSeed, division });

  const out = canvas(PITCH_W, PITCH_H);
  const ctx = context(out);
  const img = ctx.createImageData(PITCH_W, PITCH_H);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);

  const frame = getComputedStyle(document.documentElement)
    .getPropertyValue("--ff-goal-frame")
    .trim();
  if (frame) drawGoalFrame(ctx, frame);
  return out;
}

async function grassFor(job: GrassJob): Promise<Uint8ClampedArray> {
  try {
    return await beside(job);
  } catch {
    return layGrass(job);
  }
}

function beside(job: GrassJob): Promise<Uint8ClampedArray> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./grass.worker.ts", import.meta.url), { type: "module" });
    const done = (settle: () => void): void => {
      worker.terminate();
      settle();
    };
    worker.onmessage = ({ data }: MessageEvent<Uint8ClampedArray | null>) =>
      done(() => (data ? resolve(data) : reject(new Error("the grass worker could not lay it"))));
    worker.onerror = () => done(() => reject(new Error("the grass worker did not start")));
    worker.postMessage(job);
  });
}

function raster(img: HTMLImageElement, channels: number): Raster {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("the pitch needs a 2d canvas context and this browser refused one");
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  if (channels === 4) return { px: rgba, width: w, height: h, channels: 4 };
  const px = new Uint8ClampedArray(w * h * 3);
  for (let i = 0, s = 0, d = 0; i < w * h; i++, s += 4, d += 3) {
    px[d] = rgba[s] as number;
    px[d + 1] = rgba[s + 1] as number;
    px[d + 2] = rgba[s + 2] as number;
  }
  return { px, width: w, height: h, channels: 3 };
}

export function resetPitchTexture(): void {
  composed.clear();
}

export class PitchSurface {
  readonly el: HTMLCanvasElement;
  private texture: HTMLCanvasElement | null = null;
  private w = 0;
  private h = 0;
  private third: Third | null = null;

  constructor(private readonly venue?: Venue) {
    this.el = canvas(0, 0);
    this.el.className = "bpitch__turf";
    this.el.setAttribute("aria-hidden", "true");
  }

  async ready(): Promise<void> {
    this.texture = await pitchTexture(this.venue);
    this.paint();
  }

  resize(width: number, height: number): void {
    if (width === this.w && height === this.h) return;
    this.w = width;
    this.h = height;
    this.el.width = Math.max(1, Math.round(width));
    this.el.height = Math.max(1, Math.round(height));
    this.paint();
  }

  focus(third: Third | null): void {
    if (third === this.third) return;
    this.third = third;
    this.paint();
  }

  get lit(): Third | null {
    return this.third;
  }

  slowmo(on: boolean): void {
    if (on === this.slow) return;
    this.slow = on;
    this.paint();
  }

  get slowed(): boolean {
    return this.slow;
  }

  private slow = false;

  private grade(): string {
    return this.slow
      ? `saturate(${SLOWMO_SATURATE}) contrast(${SLOWMO_CONTRAST}) brightness(${SLOWMO_BRIGHTNESS})`
      : "none";
  }

  private paint(): void {
    const tex = this.texture;
    if (!tex || this.w <= 0 || this.h <= 0) return;
    const ctx = context(this.el);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.el.width, this.el.height);

    ctx.save();
    ctx.filter = this.grade();
    ctx.drawImage(tex, 0, 0, PITCH_W, PITCH_H, 0, 0, this.el.width, this.el.height);
    ctx.restore();
    if (this.third === null) return;

    const band = this.el.height / 3;
    const feather = (TINT_FEATHER / PITCH_H) * this.el.height;
    const lo = this.third * band;
    const hi = lo + band;
    ctx.save();

    const tint = `saturate(${TINT_SATURATE}) brightness(${TINT_BRIGHTNESS})`;
    ctx.filter = this.slow ? `${this.grade()} ${tint}` : tint;
    if (lo > 0) this.tintBand(ctx, tex, 0, lo, feather, "below");
    if (hi < this.el.height) this.tintBand(ctx, tex, hi, this.el.height, feather, "above");
    ctx.restore();
  }

  private tintBand(
    ctx: CanvasRenderingContext2D,
    tex: HTMLCanvasElement,
    top: number,
    bottom: number,
    feather: number,
    edge: "above" | "below",
  ): void {
    const h = bottom - top;
    if (h <= 0) return;
    const sy = (top / this.el.height) * PITCH_H;
    const sh = (h / this.el.height) * PITCH_H;
    const slice = canvas(Math.max(1, this.el.width), Math.max(1, Math.round(h)));
    const sctx = context(slice);
    sctx.drawImage(tex, 0, sy, PITCH_W, sh, 0, 0, slice.width, slice.height);

    const ramp = sctx.createLinearGradient(0, 0, 0, slice.height);
    const t = Math.min(0.98, feather / Math.max(1, slice.height));
    if (edge === "below") {
      ramp.addColorStop(0, "rgba(0,0,0,1)");
      ramp.addColorStop(Math.max(0, 1 - t), "rgba(0,0,0,1)");
      ramp.addColorStop(1, "rgba(0,0,0,0)");
    } else {
      ramp.addColorStop(0, "rgba(0,0,0,0)");
      ramp.addColorStop(Math.min(1, t), "rgba(0,0,0,1)");
      ramp.addColorStop(1, "rgba(0,0,0,1)");
    }
    sctx.globalCompositeOperation = "destination-in";
    sctx.fillStyle = ramp;
    sctx.fillRect(0, 0, slice.width, slice.height);

    ctx.drawImage(slice, 0, top);
  }
}
