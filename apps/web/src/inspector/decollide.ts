export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LabelInput {
  readonly id: string;

  readonly x: number;
  readonly y: number;

  readonly w: number;
  readonly h: number;
}

export interface Placement {
  readonly id: string;

  readonly x: number;
  readonly y: number;

  readonly rect: Rect;

  readonly clear: boolean;
}

export interface PackOptions {
  readonly ascent?: number;

  readonly bounds?: Rect;

  readonly below?: readonly number[];
  readonly above?: readonly number[];

  readonly padX?: number;
  readonly padY?: number;
}

const DEFAULT_PAD_X = 0.6;
const DEFAULT_PAD_Y = 0.4;

const DEFAULT_BOUNDS: Rect = { x: -4, y: -4, w: 108, h: 118 };

const DEFAULT_BELOW = [5.2, 7.4, 9.6, 11.8, 14.0, 16.2] as const;
const DEFAULT_ABOVE = [-3.4, -5.6, -7.8, -10.0, -12.2, -14.4] as const;

const DEFAULT_ASCENT = 0.78;

const inflate = (r: Rect, px: number, py: number): Rect => ({
  x: r.x - px,
  y: r.y - py,
  w: r.w + px * 2,
  h: r.h + py * 2,
});

export function overlapArea(a: Rect, b: Rect): number {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

const within = (r: Rect, b: Rect): boolean =>
  r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h;

export function packLabels(
  labels: readonly LabelInput[],
  obstacles: readonly Rect[],
  opts: PackOptions = {},
): Placement[] {
  const ascent = opts.ascent ?? DEFAULT_ASCENT;
  const bounds = opts.bounds ?? DEFAULT_BOUNDS;
  const below = opts.below ?? DEFAULT_BELOW;
  const above = opts.above ?? DEFAULT_ABOVE;
  const padX = opts.padX ?? DEFAULT_PAD_X;
  const padY = opts.padY ?? DEFAULT_PAD_Y;

  const taken: Rect[] = [];
  const out: Placement[] = [];

  for (const label of labels) {
    const prefersAbove = label.y < 50;
    const ladder: number[] = [];
    const [first, second] = prefersAbove ? [above, below] : [below, above];
    for (let i = 0; i < Math.max(first.length, second.length); i++) {
      if (i < first.length) ladder.push(first[i]);
      if (i < second.length) ladder.push(second[i]);
    }

    const step = label.w / 2 + 3;
    const dxs = [0, step, -step, step * 0.55, -step * 0.55, step * 1.5, -step * 1.5];

    let best: { x: number; y: number; rect: Rect; cost: number } | null = null;
    let placed: { x: number; y: number; rect: Rect } | null = null;

    for (const dx of dxs) {
      if (placed) break;
      for (const dy of ladder) {
        const ax = label.x + dx;
        const ay = label.y + dy;
        const rect: Rect = {
          x: ax - label.w / 2,
          y: ay - label.h * ascent,
          w: label.w,
          h: label.h,
        };
        if (!within(rect, bounds)) continue;
        const test = inflate(rect, padX, padY);
        let cost = 0;
        for (const o of obstacles) cost += overlapArea(test, o);
        for (const t of taken) cost += overlapArea(test, t);
        if (cost === 0) {
          placed = { x: ax, y: ay, rect };
          break;
        }
        if (!best || cost < best.cost) best = { x: ax, y: ay, rect, cost };
      }
    }

    const chosen = placed ?? best;
    if (chosen) {
      taken.push(chosen.rect);
      out.push({
        id: label.id,
        x: chosen.x,
        y: chosen.y,
        rect: chosen.rect,
        clear: placed !== null,
      });
    } else {
      const rect: Rect = {
        x: label.x - label.w / 2,
        y: label.y + below[0] - label.h * ascent,
        w: label.w,
        h: label.h,
      };
      taken.push(rect);
      out.push({ id: label.id, x: label.x, y: label.y + below[0], rect, clear: false });
    }
  }
  return out;
}
