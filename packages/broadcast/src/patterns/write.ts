import type { ManId, OffBallRun, PassBeat, SceneBeat } from "../beats";
import { pDraw } from "./select";
import type { Lattice, Scope } from "./types";

export function ch(
  o: Scope,
  from: ManId,
  to: ManId,
  say: string,
  x?: number,
  y?: number,
  flick?: boolean,
): void {
  const b: PassBeat = {
    kind: "pass",
    from,
    to,
    ...(x != null ? { x } : {}),
    ...(y != null ? { y } : {}),
    snd: "kick",
    ...(flick ? { flick: true } : {}),
    say,
    wait: 540,
  };
  o.beats.push(b);
}

export function flow(
  o: Scope,
  from: ManId,
  to: ManId,
  say: string,
  x: number | null,
  y: number | null,
  salt: number,
): void {
  const v = pDraw(o.seed, o.index, salt || 11) % 3;
  const via = o.lattice.flowVia[from];
  if (v === 1 && via && via !== to) {
    o.beats.push({ kind: "pass", from, to: via, snd: "kick", flick: true, say, wait: 270 });
    o.beats.push({
      kind: "pass",
      from: via,
      to,
      ...(x != null ? { x } : {}),
      ...(y != null ? { y } : {}),
      snd: "kick",
      flick: true,
      say: "…moved on first time…",
      wait: 270,
    });
    return;
  }
  if (v === 2 && x != null && y != null) {
    o.beats.push({ kind: "pass", from, to, x, y, air: true, snd: "kick", say, wait: 540 });
    return;
  }
  o.beats.push({
    kind: "pass",
    from,
    to,
    ...(x != null ? { x } : {}),
    ...(y != null ? { y } : {}),
    snd: "kick",
    say,
    wait: 540,
  });
}

export function boxRuns(l: Lattice, atk: boolean, ex1?: ManId, ex2?: ManId): OffBallRun[] {
  const posts = atk ? l.postsYou : l.postsThem;
  const out: OffBallRun[] = [];
  for (const id of Object.keys(posts)) {
    if (id === ex1 || id === ex2) continue;
    const p = posts[id];
    out.push({ who: id, x: p[0], y: p[1], ms: 760 });
  }
  return out;
}

export function arrWord(a: number): string {
  return a >= 3
    ? "a THROUGH-BALL arrival — clean as you like"
    : a >= 1
      ? "a clean-enough arrival"
      : a >= -1
        ? "a scrappy arrival"
        : "a scrappy, fighting arrival";
}

export function push<B extends SceneBeat>(o: Scope, b: B): B {
  o.beats.push(b);
  return b;
}
