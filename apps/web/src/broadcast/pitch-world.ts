import { PITCH_H, PITCH_W } from "./frame";

type Rgb = readonly [number, number, number];

interface WorldGrass {
  readonly toward: Rgb;

  readonly mix: number;

  readonly bare?: { readonly toward: Rgb; readonly mix: number };

  readonly mow?: "lengthwise" | "diagonal" | "chequered";
}

const GRASS: Readonly<Record<number, WorldGrass>> = {
  4: { toward: [84, 80, 44], mix: 0.45, bare: { toward: [82, 79, 50], mix: 0.95 } },
  3: { toward: [70, 80, 74], mix: 0.42, mow: "lengthwise" },
  2: { toward: [22, 86, 108], mix: 0.2, mow: "diagonal" },
  1: { toward: [24, 68, 88], mix: 0.27, mow: "chequered" },
};

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

const STEPS = 8192;
const ENCODED = Uint8Array.from({ length: STEPS + 1 }, (_, i) => {
  const c = i / STEPS;
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
});

function encode(c: number): number {
  return ENCODED[Math.min(STEPS, Math.max(0, Math.round(c * STEPS)))] as number;
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hueOf([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [LINEAR[r] as number, LINEAR[g] as number, LINEAR[b] as number];
  const y = luminance(lr, lg, lb);
  return [lr / y, lg / y, lb / y];
}

function noiseOf(seed: string): (x: number, y: number, cell: number) => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const at = (x: number, y: number): number => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ h;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return (x, y, cell) => {
    const [gx, gy] = [x / cell, y / cell];
    const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [ease(gx - ix), ease(gy - iy)];
    const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
    const foot = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
    return top * (1 - fy) + foot * fy;
  };
}

function trodden(x: number, y: number): number {
  const fromMid = x - PITCH_W / 2;
  const blob = (cy: number, rx: number, ry: number): number =>
    Math.exp(-((fromMid / rx) ** 2) - ((y - cy) / ry) ** 2);
  const spine = 0.42 * Math.exp(-((fromMid / 150) ** 2));
  const goalmouths = Math.max(blob(0, 165, 155), blob(PITCH_H, 165, 155));
  return Math.max(goalmouths, 0.86 * blob(PITCH_H / 2, 140, 105), spine);
}

const CUT = {
  lengthwise: (x: number): number => Math.floor((x * 9) / PITCH_W),
  diagonal: (x: number, y: number): number => Math.floor((x + y) / 90),
  chequered: (x: number, _y: number, row: number): number => row + Math.floor((x * 10) / PITCH_W),
} as const;

export function mownMask(px: Uint8ClampedArray, division: number): Uint8ClampedArray {
  const mow = GRASS[division]?.mow;
  if (!mow) return px;
  const band = PITCH_H / 14;
  const cut = CUT[mow];
  const out = new Uint8ClampedArray(px.length);
  for (let y = 0; y < PITCH_H; y++) {
    const row = Math.floor(y / band);
    const other = ((y + band) % PITCH_H) * PITCH_W;
    for (let x = 0; x < PITCH_W; x++) {
      const from = ((cut(x, y, row) - row) % 2 ? other + x : y * PITCH_W + x) * 4;
      const to = (y * PITCH_W + x) * 4;
      for (let c = 0; c < 4; c++) out[to + c] = px[from + c] as number;
    }
  }
  return out;
}

export function castGrass(px: Uint8Array, division: number, club: string): void {
  const grass = GRASS[division];
  if (!grass) return;
  const toward = hueOf(grass.toward);
  const bareHue = grass.bare ? hueOf(grass.bare.toward) : toward;
  const noise = noiseOf(club);
  for (let y = 0, i = 0; y < PITCH_H; y++) {
    for (let x = 0; x < PITCH_W; x++, i += 3) {
      const r = LINEAR[px[i] as number] as number;
      const g = LINEAR[px[i + 1] as number] as number;
      const b = LINEAR[px[i + 2] as number] as number;
      const lum = luminance(r, g, b);
      let bare = 0;
      if (grass.bare) {
        const ground = 0.8 * trodden(x, y) + 0.45 * noise(x, y, 62) - 0.62;
        if (ground > -0.3) {
          const ragged = 0.21 * noise(x, y, 21) + 0.09 * noise(x, y, 6);
          const t = Math.max(0, Math.min(1, (ground + ragged) / 0.26));
          bare = grass.bare.mix * t * t * (3 - 2 * t);
        }

        const worn = Math.max(0, Math.min(1, (r / g - 0.55) / 0.4));
        bare = Math.max(bare, grass.bare.mix * worn * worn * (3 - 2 * worn));
      }
      const mixed = (own: number, c: 0 | 1 | 2): number => {
        const grassy = own * (1 - grass.mix) + lum * toward[c] * grass.mix;
        return encode(grassy * (1 - bare) + lum * bareHue[c] * bare);
      };
      px[i] = mixed(r, 0);
      px[i + 1] = mixed(g, 1);
      px[i + 2] = mixed(b, 2);
    }
  }
}
