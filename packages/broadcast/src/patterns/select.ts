export function pmix(n: number): number {
  let a = n | 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519);
  a = Math.imul(a ^ (a >>> 13), 3266489917);
  return (a ^ (a >>> 16)) >>> 0;
}

function mixBase(seed: number, index: number): number {
  return (Math.imul(seed | 0, 2654435761) + Math.imul(index | 0, 40503)) | 0;
}

export function pDraw(seed: number, index: number, salt: number): number {
  return pmix((mixBase(seed, index) + Math.imul(salt | 0, 7919)) | 0);
}

export interface Keyed {
  readonly key: string;
}

export function tieBreak(seed: number, index: number, salt: number, i: number): number {
  return pmix((mixBase(seed, index) + Math.imul(i | 0, 97) + (salt | 0)) | 0);
}

export function pickFrom<T extends Keyed>(
  list: readonly T[],
  used: Readonly<Record<string, number>>,
  seed: number,
  index: number,
  salt: number,
): T | null {
  let best: T | null = null;
  let bestUsed = Number.POSITIVE_INFINITY;
  let bestTie = Number.POSITIVE_INFINITY;
  for (let i = 0; i < list.length; i++) {
    const pt = list[i];
    const u = used[pt.key] || 0;

    if (u > bestUsed) continue;
    const tie = tieBreak(seed, index, salt, i);

    if (u < bestUsed || tie < bestTie) {
      bestUsed = u;
      bestTie = tie;
      best = pt;
    }
  }
  return best;
}
