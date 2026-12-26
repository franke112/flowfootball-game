import type { SceneBeat } from "../beats";

export const BNC = { decay: 0.55, floorU: 0.4, max: 3 } as const;

export function arcsFor(liftMax: number, dist: number, off?: boolean): number {
  if (off) return 1;
  const byDist = dist >= 6 ? BNC.max : dist >= 2.5 ? 2 : 1;
  let n = 1;
  let p = liftMax;
  while (n < BNC.max && p * BNC.decay >= BNC.floorU) {
    p *= BNC.decay;
    n++;
  }
  return Math.max(1, Math.min(n, byDist));
}

export function arcSpans(n: number): number[] {
  const s: number[] = [];
  let tot = 0;
  for (let i = 0; i < n; i++) {
    const v = BNC.decay ** (i / 2);
    s.push(v);
    tot += v;
  }
  for (let i = 0; i < n; i++) s[i] /= tot;
  return s;
}

function arch(u: number): number {
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

export function liftAt(f: number, n: number): number {
  const c = Math.max(0, Math.min(1, f));

  if (c <= 0 || c >= 1) return 0;
  if (!(n > 1)) return arch(c);
  const s = arcSpans(n);
  let acc = 0;
  let p = 1;
  for (let i = 0; i < n; i++) {
    if (c <= acc + s[i] || i === n - 1) {
      const u = s[i] > 0 ? (c - acc) / s[i] : 1;
      return p * arch(Math.max(0, Math.min(1, u)));
    }
    acc += s[i];
    p *= BNC.decay;
  }
  return 0;
}

export function arcLandings(n: number): number[] {
  const s = arcSpans(n);
  let acc = 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    acc += s[i];
    if (i < n - 1) out.push(acc);
  }
  return out;
}

export function bounceLiftOf(d: number): number {
  return Math.min(3.2, d * 0.1) + 0.9;
}

export function bounceFromBeat(b: SceneBeat): boolean {
  if (b.kind === "deflect" || b.kind === "rico") return true;
  if (b.kind === "bobble") return true;
  if (b.kind === "pass") return !!b.air && !b.touch;
  return false;
}

export const BOBBLE_LIFT = 1.9;
