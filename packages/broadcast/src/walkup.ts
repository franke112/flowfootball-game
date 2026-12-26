import type { ManId, SceneBeat } from "./beats";
import { wears } from "./cast";
import { pDraw } from "./patterns";
import type { Lattice, Scope } from "./patterns";
import type { SayFamily } from "./say";

const PER_POINT = 2.2;

const LEVEL = 72;

const BREAK_AHEAD = 8;

const NO_FURTHER = 40;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const seamHeight = (arrival: number): number => LEVEL - PER_POINT * arrival;

const BOX_LINE = 20;

export function playedOnFrom(
  beats: readonly SceneBeat[],
  from: number,
  arrival: number,
): readonly SceneBeat[] {
  const lift = LEVEL - seamHeight(Math.max(0, arrival));
  if (lift === 0) return beats;
  const up = (y: number): number =>
    y <= BOX_LINE ? y : y - (lift * (Math.min(y, LEVEL) - BOX_LINE)) / (LEVEL - BOX_LINE);
  const dead = beats.findIndex((beat, i) => i >= from && "dead" in beat && beat.dead);
  return beats.map((beat, i) => {
    if (i < from || (dead >= 0 && i >= dead)) return beat;
    const also = "also" in beat && beat.also?.map((m) => ({ ...m, y: up(m.y) }));
    return {
      ...beat,
      ...("y" in beat && typeof beat.y === "number" ? { y: up(beat.y) } : {}),
      ...(also ? { also } : {}),
    } as SceneBeat;
  });
}

type Say = (family: SayFamily, man: ManId) => string;

function dotsOf(
  called: readonly string[],
  l: Lattice,
  names: Readonly<Record<ManId, string | undefined>>,
  draw: (salt: number) => number,
): ManId[] {
  const out: ManId[] = [];
  const outfield = l.you.filter((id) => id !== l.yourGK);
  const known = called.map((full) => outfield.find((id) => wears(names[id], full)));
  known.forEach((dot, i) => {
    const free = outfield.filter((id) => !known.includes(id) && !out.includes(id));
    const id = dot && !out.includes(dot) ? dot : free[draw(31 + i) % Math.max(1, free.length)];
    if (id) out.push(id);
  });
  return out.sort((a, b) => (l.anchors[b]?.[1] ?? 0) - (l.anchors[a]?.[1] ?? 0));
}

export interface WalkUp {
  readonly beats: SceneBeat[];

  readonly first: ManId;

  readonly holder: ManId;
}

export function walkUp(
  o: Scope,
  called: readonly string[],
  names: Readonly<Record<ManId, string | undefined>>,
  say: Say,
): WalkUp {
  const l = o.lattice;
  const beats: SceneBeat[] = [];
  const back = l.anchors.y_cb?.[1] ?? 80;
  const from = o.board[o.start]?.y ?? back;
  const line = seamHeight(o.arr) - (o.brk ? BREAK_AHEAD : 0);

  const wide = (id: ManId): number => 50 + ((l.anchors[id]?.[0] ?? 50) - 50) * 0.86;

  const ahead = (id: ManId): number => clamp((back - (l.anchors[id]?.[1] ?? back)) * 0.62, 3, 24);

  const men = dotsOf(called, l, names, (salt) => pDraw(o.seed, o.index, salt));
  let on = o.start;
  if (men.length === 0) {
    if (o.brk) {
      const y = clamp(line, NO_FURTHER, Math.max(NO_FURTHER, from - 4));
      beats.push({
        kind: "carry",
        who: on,
        x: wide(on),
        y,
        ms: 620,
        say: say("up-lone", on),
        wait: 560,
      });
      return { beats, first: on, holder: on };
    }
    const across = l.you.includes("y_cb2") ? "y_cb2" : (l.flowVia.y_cb ?? "y_dm");
    beats.push({
      kind: "pass",
      from: on,
      to: across,
      x: wide(across),
      y: line + 1,
      snd: "kick",
      say: say("up-none", across),
      wait: 460,
    });
    on = across;
  }

  const far = o.arr >= 4 ? "up-far" : o.arr >= 0 ? "up-some" : "up-short";
  const step = o.arr >= 4 ? 6 : o.arr >= 0 ? 4 : 1.5;
  men.forEach((id, k) => {
    const last = k === men.length - 1;
    const y = clamp(from + (line - from) * ((k + 1) / men.length) - ahead(id), NO_FURTHER, 92);
    if (id === on) {
      const up = Math.min(y + ahead(id), from - 2);
      beats.push({
        kind: "carry",
        who: id,
        x: wide(id),
        y: up,
        ms: 560,
        say: say("up-out", id),
        wait: 500,
      });
      return;
    }
    beats.push({
      kind: "pass",
      from: on,
      to: id,
      x: wide(id),
      y: last ? y + step : y,
      snd: "kick",
      say: say(k === 0 ? "up-first" : "up-next", id),
      wait: 440,
    });
    on = id;
    if (last)
      beats.push({
        kind: "carry",
        who: id,
        x: 50 + (wide(id) - 50) * 0.9,
        y,
        ms: 520,
        say: say(far, id),
        wait: 480,
      });
  });
  const first = men[0] ?? on;
  if (o.brk || on === "y_cb") return { beats, first, holder: on };

  beats.push({
    kind: "pass",
    from: on,
    to: "y_cb",
    x: wide("y_cb"),
    y: line,
    snd: "kick",
    say: say(o.arr >= 4 ? "up-back-far" : o.arr >= 0 ? "up-back-some" : "up-back-deep", "y_cb"),
    wait: 460,
  });
  return { beats, first, holder: "y_cb" };
}
