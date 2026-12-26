import { castGrass, mownMask } from "./pitch-world";

export interface Raster {
  readonly px: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly channels: number;
}

export interface GrassJob {
  readonly turf: Raster;

  readonly mask: Raster;
  readonly cov: Float32Array;
  readonly spot: Float32Array;
  readonly stadiumSeed: string;
  readonly division: number;
}

interface Composition {
  composeSurface(args: Omit<GrassJob, "division">): {
    readonly px: Uint8Array;
    readonly width: number;
    readonly height: number;
  };
}

async function composition(): Promise<Composition> {
  const found = import.meta.glob("../../../../tools/art/pitch-compositio*.mjs") as Record<
    string,
    () => Promise<unknown>
  >;
  const load = Object.values(found)[0];
  if (!load) throw new Error("the pitch composition module did not resolve");
  return (await load()) as Composition;
}

export async function layGrass(job: GrassJob): Promise<Uint8ClampedArray> {
  const { composeSurface } = await composition();
  const { turf, cov, spot, stadiumSeed, division } = job;
  const mask = { ...job.mask, px: mownMask(job.mask.px, division) };
  const surface = composeSurface({ turf, mask, cov, spot, stadiumSeed });
  castGrass(surface.px, division, stadiumSeed);
  const count = surface.width * surface.height;
  const out = new Uint8ClampedArray(count * 4);
  for (let i = 0, s = 0, d = 0; i < count; i++, s += 3, d += 4) {
    out[d] = surface.px[s] as number;
    out[d + 1] = surface.px[s + 1] as number;
    out[d + 2] = surface.px[s + 2] as number;
    out[d + 3] = 255;
  }
  return out;
}
