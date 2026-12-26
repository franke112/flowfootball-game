export type Rng = {
  next(): number;

  int(min: number, max: number): number;

  pick<T>(arr: readonly T[]): T;
};

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

const PART_SEPARATOR = 0x1f;

export function fnv1a32(...parts: (string | number)[]): number {
  let h = FNV_OFFSET_BASIS;
  for (const part of parts) {
    const s = String(part);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, FNV_PRIME);
    }
    h ^= PART_SEPARATOR;
    h = Math.imul(h, FNV_PRIME);
  }
  return h >>> 0;
}

export const hashSeed = fnv1a32;

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z ^= z >>> 16;
    z = Math.imul(z, 0x21f0aaad);
    z ^= z >>> 15;
    z = Math.imul(z, 0x735a2d97);
    z ^= z >>> 15;
    return (z >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function streamName(axis: string): string {
  return `ff.${axis}.v1`;
}

export function derive(seed: number, axis: string, ...parts: (string | number)[]): number {
  return fnv1a32(seed, streamName(axis), ...parts);
}

export function stream(seed: number, axis: string, ...parts: (string | number)[]): Rng {
  return makeRng(derive(seed, axis, ...parts));
}

export const STREAM_AXES = {
  face: "face",

  name: "name",

  mint: "mint",

  claim: "claim",

  pitch: "pitch",

  weather: "weather",

  squad: "squad",
} as const;

export type StreamAxis = (typeof STREAM_AXES)[keyof typeof STREAM_AXES];
