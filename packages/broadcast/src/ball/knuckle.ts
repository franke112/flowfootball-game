export const KNUCK_CYCLES = 2.5;

export const KNUCK_AMP_MAX = 1.6;
export const KNUCK_AMP_K = 0.05;

export const KNUCK_DIP_FROM = 0.75;
export const KNUCK_DIP_DEPTH = 0.35;

export const KNUCK_LIFT_K = 0.9;

export function knuckAmp(dist: number): number {
  return Math.min(KNUCK_AMP_MAX, dist * KNUCK_AMP_K);
}

export function flutterAt(u: number): number {
  if (!(u > 0)) return 0;
  if (u >= 1) return 0;
  return Math.sin(2 * Math.PI * KNUCK_CYCLES * u);
}

export function dipAt(u: number): number {
  if (u <= KNUCK_DIP_FROM) return 1;
  const k = (u - KNUCK_DIP_FROM) / (1 - KNUCK_DIP_FROM);
  return Math.max(0, 1 - KNUCK_DIP_DEPTH * k);
}

export interface KnuckleSpec {
  readonly amp: number;
  readonly nx: number;
  readonly ny: number;
}

export function knuckleSpec(dist: number, dx: number, dy: number): KnuckleSpec | null {
  if (!(dist > 0)) return null;
  return { amp: knuckAmp(dist), nx: -dy / dist, ny: dx / dist };
}

export interface KnuckEntry {
  readonly poss: number | null;
  readonly tier: string;
  readonly gx: number;
  readonly amp: number;
}
