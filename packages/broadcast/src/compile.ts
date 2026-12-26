import type { HeaderRecord, PossessionRecord } from "@flowfootball/core";

import { DEFAULT_ATTACK_PARAMS as ATTACK_ODDS } from "@flowfootball/core";
import type {
  CarryBeat,
  DiveBeat,
  FreezeBeat,
  GaugeBeat,
  GoalFlash,
  Lane,
  ManId,
  OffBallRun,
  OutcomeBeat,
  PassBeat,
  SayBeat,
  SceneBeat,
  SeamMark,
  SeamRung,
  ShotBeat,
  VenomTier,
} from "./beats";
import { advanceBoard, ownerAfter } from "./board";
import { creditOf, surname, wears } from "./cast";
import type { CresEntry } from "./crescendo";
import { bigOne, castCrescendo, pricedTenths } from "./crescendo";
import { SCREAMER_DIST } from "./ball/venom";
import { GOAL, RECOV_CAP, clampGoal, postAimIn, postAimOut, tierAim } from "./geometry";
import type { KeeperCover } from "./keeper";
import { keeperCover } from "./keeper";
import type {
  BuildEntry,
  CaptionEntry,
  EffectSwitches,
  FinEntry,
  PatEntry,
  PlanLedger,
  ReachEntry,
  ReachStat,
  SaveEntry,
  SayEntry,
  WoodEntry,
} from "./ledger";
import { EMPTY_LEDGER } from "./ledger";
import { OPEN_MAX, REACH_MAX, openCost, patCost } from "./patterns/reach";
import type { PatReading } from "./patterns/reach";
import { pDraw, pickFrom } from "./patterns/select";
import type {
  AttackPattern,
  BoardState,
  CastNames,
  FinishSpec,
  Lattice,
  PatternBook,
  Scope,
} from "./patterns/types";
import { boxRuns } from "./patterns/write";
import { stageCornerBeats } from "./corner";
import { castSave } from "./save";
import type { RestartFamily, SayFamily } from "./say";
import { drawRestart, drawSay } from "./say";
import { playedOnFrom, walkUp } from "./walkup";
import { lawPass } from "./post/lawPass";
import type { LawStamp } from "./post/lawPass";
import { overPass } from "./post/overPass";
import { pacePass } from "./post/pacePass";
import type { OverEntry } from "./post/overPass";
import { rampNom, rampPass } from "./post/rampPass";
import type { RampEntry } from "./post/rampPass";
import type { TouchEntry } from "./post/touchPass";
import { touchPass } from "./post/touchPass";

export interface PlanCtx {
  readonly seed: number;

  readonly owner: ManId | null;

  readonly kick: boolean;

  readonly brk: boolean;

  readonly names: CastNames;
  readonly yourGK: string;
  readonly theirGK: string;

  readonly board: BoardState;

  readonly book: PatternBook;

  readonly used: Readonly<Record<string, number>>;

  readonly pattern?: string;

  readonly off?: EffectSwitches;
}

export interface ScenePlan {
  readonly beats: readonly SceneBeat[];

  readonly seams: readonly SeamMark[];

  readonly pattern: string;

  readonly used: Readonly<Record<string, number>>;
  readonly ledger: PlanLedger;

  readonly keeper: KeeperCover;
}

export const FLIGHT_HOLD_AT = 0.56;

export function computeBreaks(
  header: Pick<HeaderRecord, "kickoff">,
  possessions: readonly PossessionRecord[],
): boolean[] {
  const other = header.kickoff === "you" ? "them" : "you";
  const slotSide = (s: number) => (s % 2 === 0 ? header.kickoff : other);
  const out: boolean[] = [];
  let sched = 0;
  for (let i = 0; i < possessions.length; i++) {
    const p = possessions[i];
    const nxt = possessions[i + 1];
    if (sched >= 8) {
      out.push(true);
      continue;
    }
    if (p.side !== slotSide(sched)) {
      out.push(true);
      continue;
    }
    if (nxt && nxt.side === p.side) {
      out.push(true);
      continue;
    }
    out.push(false);
    sched++;
  }
  return out;
}

const LANES: readonly Lane[] = ["LEFT", "CENTRE", "EDGE"];
export const asLane = (z: string | undefined): Lane =>
  LANES.includes(z as Lane) ? (z as Lane) : "CENTRE";

const clampPip = (v: number) => Math.max(1, Math.min(9, Math.round(v)));

function pressed(p: PossessionRecord): boolean {
  const play = p.play as { press?: boolean };
  return !!play.press;
}

function boxAllocOf(p: PossessionRecord): Record<string, string> {
  const play = p.play as { boxAlloc?: Record<string, string> };
  return play.boxAlloc ?? {};
}

export function laneOfAttack(p: PossessionRecord): Lane {
  const alloc = boxAllocOf(p);
  const byId = new Map(p.threats.map((t) => [t.id, t]));

  if (p.way !== undefined && byId.has(p.way)) return asLane(byId.get(p.way)?.zone);

  const weight = new Map<string, number>();
  for (const m of p.boxMen) {
    const tid = alloc[m.id];
    if (!tid || !byId.has(tid)) continue;
    weight.set(tid, (weight.get(tid) ?? 0) + (m.base ?? 0));
  }
  const zoneOf = (tid: string | null | undefined): Lane | null => {
    const t = tid == null ? undefined : byId.get(tid);
    return t ? asLane(t.zone) : null;
  };
  if (weight.size === 0) return zoneOf(p.intent) ?? asLane(p.threats[0]?.zone);

  const opening = (tid: string) =>
    Math.max(0, (weight.get(tid) ?? 0) - Math.max(0, byId.get(tid)?.strength ?? 0));

  let soft: string | null = null;
  let softOpen = -1;
  for (const t of p.threats) {
    if (t.id === p.intent) continue;
    const o = opening(t.id);
    if (o > softOpen) {
      softOpen = o;
      soft = t.id;
    }
  }
  const braced = byId.has(p.intent) ? p.intent : null;
  const softScore = soft ? ATTACK_ODDS.readLeverage * softOpen : -1;
  const intentScore = braced ? ATTACK_ODDS.sideWeight * opening(braced) : -1;
  const winner = softScore >= intentScore ? soft : braced;

  if (Math.max(softScore, intentScore) <= 0) {
    let heaviest: string | null = null;
    let most = -1;
    for (const t of p.threats) {
      const w = weight.get(t.id) ?? 0;
      if (w > most) {
        most = w;
        heaviest = t.id;
      }
    }
    return zoneOf(heaviest) ?? zoneOf(p.intent) ?? asLane(p.threats[0]?.zone);
  }
  return zoneOf(winner) ?? asLane(p.threats[0]?.zone);
}

function pushCards(p: PossessionRecord): readonly string[] {
  const play = p.play as { push?: string[] };
  return play.push ?? [];
}

function scorerDotYou(p: PossessionRecord, l: Lattice, names: CastNames): ManId | null {
  if (!p.goal || !p.scorer) return null;
  for (const d of l.scorerOrder) if (wears(names[d], p.scorer)) return d;
  return l.scorerOrder[0];
}

function sentThere(
  p: PossessionRecord,
  lane: Lane,
  l: Lattice,
  names: CastNames,
  draw: number,
): ManId | null {
  if (!elevenASide(l)) return null;
  const alloc = boxAllocOf(p);
  const there = p.boxMen
    .filter((m) => p.threats.some((t) => t.id === alloc[m.id] && asLane(t.zone) === lane))
    .map((m) => dotOfBoxMan(m, l, names));
  return there.length > 0 ? there[draw % there.length] : null;
}

function left(p: PossessionRecord, l: Lattice, names: CastNames): readonly ManId[] {
  if (!elevenASide(l)) return [];
  const alloc = boxAllocOf(p);
  return p.boxMen.filter((m) => alloc[m.id] == null).map((m) => dotOfBoxMan(m, l, names));
}

function scorerDotThem(p: PossessionRecord): ManId | null {
  if (!p.goal || !p.scorer) return null;
  const s = p.scorer.toLowerCase();
  return s.includes("winger") ? "t_wing" : s.includes("mid") ? "t_late" : "t_strike";
}

export function dotOfBoxMan(
  m: { id: string; name: string; zone: string },
  l: Lattice,
  names: CastNames,
): ManId {
  if (l.slotDot[m.id]) return l.slotDot[m.id];
  for (const d of l.you) if (wears(names[d], m.name)) return d;
  return m.zone === "LEFT" ? "y_fb" : m.zone === "CENTRE" ? "y_cb" : "y_dm";
}

function nearestBackNot(ex: readonly ManId[]): ManId | null {
  for (const id of ["y_cb", "y_dm", "y_fb"]) if (!ex.includes(id)) return id;
  return null;
}

const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const freeze = (b: Omit<FreezeBeat, "kind">): FreezeBeat => ({ kind: "freeze", ...b });
const gauge = (b: Omit<GaugeBeat, "kind">): GaugeBeat => ({ kind: "gauge", ...b });
const shot = (b: Omit<ShotBeat, "kind">): ShotBeat => ({ kind: "shot", ...b });
const dive = (b: Omit<DiveBeat, "kind">): DiveBeat => ({ kind: "dive", ...b });
const outcome = (b: Omit<OutcomeBeat, "kind">): OutcomeBeat => ({ kind: "outcome", ...b });

const elevenASide = (l: Lattice): boolean => l.you.length > 7 && l.them.length > 7;

function chainOf(l: Lattice, mine: boolean, from: ManId, n: number): ManId[] {
  const side = mine ? l.you : l.them;
  const keepers = [l.yourGK, l.theirGK];
  const taken = new Set<ManId>([from]);
  const out: ManId[] = [];
  const add = (id: ManId | undefined): void => {
    if (!id || out.length >= n || taken.has(id) || keepers.includes(id)) return;
    if (l.anchors[id] == null || !side.includes(id)) return;
    out.push(id);
    taken.add(id);
  };
  let hop: ManId | undefined = l.flowVia[from];
  for (let i = 0; i < 2 * n && hop; i++) {
    add(hop);
    hop = l.flowVia[hop];
  }
  for (const id of side) add(id);
  return out;
}

function postOf(l: Lattice, id: ManId): { x: number; y: number } {
  const a = l.anchors[id];
  return { x: a?.[0] ?? 50, y: a?.[1] ?? 62 };
}

function foldCirculation(o: Scope): void {
  const l = o.lattice;
  const [a, b, c, d, e] = chainOf(l, true, o.start, 5);
  const pa = postOf(l, a);
  const pb = postOf(l, b);
  const pc = postOf(l, c);
  const pd = postOf(l, d);
  const pe = postOf(l, e);
  o.beats.push(say({ line: "The door is shut. So they go looking for another one.", wait: 560 }));
  o.beats.push(
    pass({
      from: o.start,
      to: a,
      x: pa.x,
      y: pa.y,
      snd: "kick",
      say: `${o.nm(o.start)} checks inside for the pass that is not on, and gives it to ${o.nm(a)}…`,
      wait: 500,
    }),
  );
  o.beats.push(
    pass({
      from: a,
      to: b,
      x: pb.x,
      y: pb.y,
      snd: "kick",
      say: `…square again to ${o.nm(b)}, and the line has to come to HIM now…`,
      wait: 480,
    }),
  );
  o.beats.push(
    carry({
      who: b,
      x: pb.x + (pb.x < 50 ? 5 : -5),
      y: Math.min(88, pb.y + 3),
      ms: 560,
      ease: "m",
      say: "…he takes it a couple of strides backwards, still looking, still nothing…",
      wait: 540,
    }),
  );
  o.beats.push(say({ line: "Not one runner. Not one man wants it in front of him.", wait: 560 }));
  o.beats.push(
    pass({
      from: b,
      to: c,
      x: pc.x,
      y: pc.y,
      air: true,
      snd: "kick",
      say: `…so it goes the long way round, all the way over to ${o.nm(c)}…`,
      wait: 640,
    }),
  );
  o.beats.push(
    pass({
      from: c,
      to: d,
      x: pd.x,
      y: pd.y,
      snd: "kick",
      say: `…and straight back inside to ${o.nm(d)}. Their block has barely had to move…`,
      wait: 500,
    }),
  );
  o.beats.push(
    carry({
      who: d,
      x: pd.x + (pd.x < 50 ? 4 : -4),
      y: Math.min(88, pd.y + 3),
      ms: 540,
      ease: "m",
      say: "…another touch, another look, and the same answer comes back…",
      wait: 520,
    }),
  );
  o.beats.push(
    pass({
      from: d,
      to: e,
      x: pe.x,
      y: pe.y,
      snd: "kick",
      say: `…${o.nm(e)} takes it on, with the whole game in front of him and nowhere to put it…`,
      wait: 500,
    }),
  );
  o.beats.push(
    pass({
      from: e,
      to: o.start,
      snd: "kick",
      say: `…and it is back with ${o.nm(o.start)}, exactly where it started. That is the phase over.`,
      wait: 540,
    }),
  );
}

function bankCirculation(o: Scope): ManId {
  const l = o.lattice;
  const chain = chainOf(l, true, o.start, 9).filter((id) => id !== o.fin);
  const [a, b, c, d] = chain;
  const wing = (id: ManId): boolean => id === "y_wg" || id === "y_wg2";
  const home =
    o.start === o.fin || (wing(o.start) && wing(o.fin))
      ? (chain.slice(4).find((id) => !wing(id)) ?? a)
      : o.start;
  const pa = postOf(l, a);
  const pb = postOf(l, b);
  const pc = postOf(l, c);
  const pd = postOf(l, d);

  const up = o.fin === "y_cb" || o.fin === "y_cb2";

  const about = up ? { about: o.fin } : {};
  o.beats.push(
    say({
      ...about,
      line: up
        ? `No gamble here. They keep it while ${o.nm(o.fin)} goes forward.`
        : "No gamble here. They are happy enough just to hold on to it.",
      wait: 560,
    }),
  );
  o.beats.push(
    pass({
      ...about,
      from: o.start,
      to: a,
      x: pa.x,
      y: pa.y,
      snd: "kick",
      say: up
        ? `${o.nm(o.start)} gives it to ${o.nm(a)}, and ${o.nm(o.fin)} keeps on walking…`
        : `${o.nm(o.start)} rolls it back to ${o.nm(a)} — no risk in that one…`,
      wait: 500,
    }),
  );
  o.beats.push(
    pass({
      ...about,
      from: a,
      to: b,
      x: pb.x,
      y: pb.y,
      snd: "kick",
      say: `…and across to ${o.nm(b)}, who has all the time he could want…`,
      wait: 480,
    }),
  );
  o.beats.push(
    carry({
      ...about,
      who: b,
      x: pb.x + (pb.x < 50 ? 5 : -5),
      y: Math.max(14, pb.y - 4),
      ms: 560,
      ease: "m",
      say: up
        ? `…nobody has picked up ${o.nm(o.fin)}…`
        : "…he steps out with it, and their front two decline to chase…",
      wait: 520,
    }),
  );
  o.beats.push(
    pass({
      ...about,
      from: b,
      to: c,
      x: pc.x,
      y: pc.y,
      air: true,
      snd: "kick",
      say: `…switched right across the width of the pitch to ${o.nm(c)}…`,
      wait: 620,
    }),
  );
  o.beats.push(
    pass({
      ...about,
      from: c,
      to: d,
      x: pd.x,
      y: pd.y,
      snd: "kick",
      say: up
        ? `…inside to ${o.nm(d)}, and ${o.nm(o.fin)} is in the area now…`
        : `…inside to ${o.nm(d)}. Still nothing forced, still nothing risked…`,
      wait: 500,
    }),
  );
  o.beats.push(
    pass({
      ...about,
      from: d,
      to: home,
      snd: "kick",
      say: up
        ? `…and back to ${o.nm(home)}. NOW the cross.`
        : `…and back to ${o.nm(home)}. NOW the safe ball.`,
      wait: 520,
    }),
  );
  return home;
}

function safeBall(o: Scope): ManId {
  const free = (id: ManId): boolean =>
    o.lattice.anchors[id] != null && id !== o.fin && id !== o.start && id !== o.lattice.yourGK;
  const middle: readonly ManId[] = ["y_cm", "y_dm", "y_am"];
  const has = middle.includes(o.start) && o.start !== o.fin;
  const to = has ? o.start : (middle.find(free) ?? o.lattice.you.find(free) ?? o.start);
  const opening = ["No gamble. The cross it is.", "They keep it simple.", "Nothing forced here."];
  o.beats.push(say({ line: opening[o.index % opening.length], wait: 480 }));
  if (to !== o.start) {
    o.beats.push(
      pass({
        from: o.start,
        to,
        snd: "kick",
        say: `${o.nm(o.start)} lays it off to ${o.nm(to)}, who looks up for the wide man…`,
        wait: 420,
      }),
    );
  }
  return to;
}

function settling(o: Scope, name: string): string {
  const nth = o.used.__settled ?? 0;
  o.used.__settled = nth + 1;
  return [
    `Settled at the back — ${name} starts it.`,
    `Back to ${name}, and they build again.`,
    `${name} wants it, and gets it.`,
    `They turn and find ${name}. From the start.`,
    `${name} puts his foot on it, and looks up.`,
    `No way through there, so it goes to ${name}.`,
  ][(o.seed + nth) % 6];
}

const ACROSS: Readonly<Record<ManId, ManId>> = {
  y_fb: "y_fb2",
  y_fb2: "y_fb",
  y_cb: "y_cb2",
  y_cb2: "y_cb",
  y_wg: "y_wg2",
  y_wg2: "y_wg",
};

function crossFromRight(o: Scope, guarded: string | null): boolean | null {
  if (!Object.keys(ACROSS).every((id) => o.lattice.anchors[id] != null)) return null;
  if (o.fin === "y_wg" || o.fin === "y_wg2") return o.fin === "y_wg";
  if (ACROSS[o.start] && o.start !== "y_cb" && o.start !== "y_cb2") return !o.start.endsWith("2");
  if (guarded === "LEFT" || guarded === "EDGE") return guarded === "LEFT";
  return o.lane === "EDGE" || (o.lane === "CENTRE" && o.index % 2 === 1);
}

const TOUCHLINE = 9;
const BYLINE = 13;

const DEEP_GETS = 46;
const DEEP_HITS = 38;

const RUN_UP = 9;

function crossed<T>(o: Scope, fromRight: boolean | null, write: (o: Scope) => T): T {
  const staged = (flip: boolean): { spot: T; beats: SceneBeat[] } => {
    const over = (id: ManId): ManId => (flip ? (ACROSS[id] ?? id) : id);
    const beats: SceneBeat[] = [];
    const spot = write({
      ...o,
      beats,
      start: over(o.start),
      fin: over(o.fin),
      lx: flip ? 100 - o.lx : o.lx,
      nm: (id) => o.nm(over(id)),
    });
    const at = spot as { x: number; y: number } | undefined;
    if (!flip) return { spot, beats };
    return {
      spot: (at ? { ...at, x: 100 - at.x } : spot) as T,
      beats: beats.map((b) => mirrored(b, over, o.lattice)),
    };
  };

  let shown = staged(false);
  const at = deliveryAt(shown.beats);
  const ball = shown.beats[at];
  const before = shown.beats[at - 1];

  const by =
    ball?.kind === "pass" ? ball.from : ball && before?.kind === "carry" ? before.who : null;
  const x = by ? (o.lattice.anchors[by]?.[0] ?? 50) : 50;
  if (fromRight !== null && x !== 50 && x > 50 !== fromRight) shown = staged(true);
  const { beats, header } = intoTheBox(shown.beats, o.lattice, o.arr < 0);
  const scorer = ontoIt(shown.beats);
  if (header) setOffEarly(o.beats, header);
  if (scorer && scorer.who !== header?.who) setOffEarly(o.beats, scorer);
  o.beats.push(...beats);
  return shown.spot;
}

const HEAD_START = 8;

function setOffEarly(before: SceneBeat[], run: OffBallRun): void {
  for (let i = before.length - 1; i >= Math.max(0, before.length - HEAD_START); i--) {
    const b = before[i];
    if (onTheBall(b, run.who)) return;
    if (b.kind !== "pass" && b.kind !== "carry") continue;
    before[i] = { ...b, also: [...(b.also ?? []).filter((r) => r.who !== run.who), run] };
  }
}

function ontoIt(beats: readonly SceneBeat[]): OffBallRun | null {
  const who = beats.find((b) => b.kind === "shot")?.who;
  const first = who && beats.find((b) => onTheBall(b, who));
  if (!first || first.kind !== "pass" || first.to !== who || first.x == null || first.y == null)
    return null;
  return { who, x: first.x, y: first.y + RUN_UP, ms: 760 };
}

const deliveryAt = (beats: readonly SceneBeat[]): number =>
  beats.findIndex((b) => (b.kind === "pass" || b.kind === "deflect") && b.y != null && b.y <= 20);

function mirrored(b: SceneBeat, over: (id: ManId) => ManId, l: Lattice): SceneBeat {
  const out: Record<string, unknown> = { ...b };
  for (const k of ["from", "to", "who", "by", "past", "off"])
    if (typeof out[k] === "string") out[k] = over(out[k] as ManId);
  for (const k of ["x", "gx"]) if (typeof out[k] === "number") out[k] = 100 - (out[k] as number);
  const man = b.kind === "pass" ? b.to : b.kind === "carry" ? b.who : null;
  const was = man && l.anchors[man];
  const is = man && l.anchors[over(man)];
  if (was && is && "x" in b && b.x != null && b.y != null)
    if (Math.hypot(b.x - was[0], b.y - was[1]) < 8) out.x = is[0] + (was[0] - b.x);
  if ("also" in b && b.also)
    out.also = b.also.map((run) => ({ ...run, who: over(run.who), x: 100 - run.x }));
  return out as unknown as SceneBeat;
}

function intoTheBox(
  beats: readonly SceneBeat[],
  l: Lattice,
  deep: boolean,
): { beats: SceneBeat[]; header: OffBallRun | null } {
  const out = [...beats];
  const at = deliveryAt(out);
  const ball = out[at];
  if (!ball || (ball.kind !== "pass" && ball.kind !== "deflect"))
    return { beats: out, header: null };
  const wide = ball.kind === "pass" ? ball.from : null;
  const side = wide ? (l.anchors[wide]?.[0] ?? 50) : 50;
  const wing =
    (wide === "y_wg" || wide === "y_wg2" || wide === "y_fb" || wide === "y_fb2") && at > 0;
  if (wing)
    for (let i = 0; i < at; i++) {
      const b = out[i];
      const last = i === at - 1;
      const x = side < 50 ? TOUCHLINE : 100 - TOUCHLINE;
      if (b.kind === "pass" && b.to === wide && b.y != null && b.y <= 40)
        out[i] = {
          ...b,
          x: side < 50 ? TOUCHLINE + 4 : 96 - TOUCHLINE,
          y: deep ? DEEP_GETS : Math.max(26, b.y),
        };
      else if (b.kind === "carry" && b.who === wide && last)
        out[i] = { ...b, x, y: deep ? DEEP_HITS : Math.min(b.y, BYLINE) };
    }

  const to = ball.to ?? "y_st";
  const meets = l.you.includes(to) ? to : "y_st";
  const bx = ball.x ?? 50;
  const go = new Map<ManId, OffBallRun>();
  for (const run of boxRuns(l, true)) go.set(run.who, { ...run, y: run.y + 4 });
  const header = { who: meets, x: bx + (bx < 50 ? 3 : -3), y: (ball.y ?? 14) + RUN_UP, ms: 760 };
  go.set(meets, header);
  if (wide) go.delete(wide);
  const free = meets !== wide && !out.slice(0, at).some((b) => onTheBall(b, meets));
  for (const [who, run] of go) {
    let from = at;
    for (let i = at - 1; i >= Math.max(0, at - 4) && !onTheBall(out[i], who); i--) from = i;
    for (let i = from; i < at; i++) {
      const b = out[i];
      if (b.kind !== "pass" && b.kind !== "carry") continue;
      out[i] = { ...b, also: [...(b.also ?? []).filter((r) => r.who !== who), run] };
    }
  }
  return { beats: out, header: free ? header : null };
}

const onTheBall = (b: SceneBeat, id: ManId): boolean =>
  ("from" in b && b.from === id) || ("to" in b && b.to === id) || ("who" in b && b.who === id);

interface Work {
  readonly o: Scope;
  readonly p: PossessionRecord;
  readonly ctx: PlanCtx;
  readonly seams: SeamMark[];
  build: BuildEntry[];

  passageAt?: number;
  readonly wood: WoodEntry[];
  readonly fin: FinEntry[];
  readonly reach: ReachEntry[];
  readonly reachStat: ReachStat[];
  readonly costs: PatReading[];
  readonly saves: SaveEntry[];
  readonly cres: CresEntry[];
  readonly says: SayEntry[];

  readonly drawn: Map<string, { readonly family: string; readonly i: number }>;
  pattern: string;
  via: PatEntry["via"];
}

function seam(w: Work, rung: SeamRung): void {
  w.seams.push({ at: w.o.beats.length, rung });
}

const off = (ctx: PlanCtx, id: keyof NonNullable<PlanCtx["off"]>): boolean => !!ctx.off?.[id];

function line(w: Work, family: SayFamily, vars?: Readonly<Record<string, string>>): string {
  const d = drawSay(family, w.o.used, w.o.seed, w.o.index, vars, off(w.ctx, "sayPools"));
  w.says.push({ poss: w.p.index, family: d.family, i: d.i });
  w.drawn.set(d.line, { family: d.family, i: d.i });
  return d.line;
}

export function censusCaptions(
  beats: readonly SceneBeat[],
  pooled: ReadonlyMap<string, { readonly family: string; readonly i: number }>,
  poss: number,
): readonly CaptionEntry[] {
  const out: CaptionEntry[] = [];
  beats.forEach((b, at) => {
    const spoken = b.kind === "say" ? (b as SayBeat).line : b.say;
    if (typeof spoken !== "string" || spoken.length === 0) return;
    const hit = pooled.get(spoken);
    out.push({
      poss,
      at,
      kind: b.kind,
      line: spoken,
      family: hit ? hit.family : "authored",
      i: hit ? hit.i : -1,
    });
  });
  return out;
}

function postAvailable(w: Work): boolean {
  return !off(w.ctx, "woodwork") && !w.o.used.__post24;
}

function postTake(w: Work, kind: "in" | "out", gx: number): number {
  w.o.used.__post24 = 1;
  w.wood.push({
    poss: w.p.index,
    kind,
    gx: Math.round(gx * 1000) / 1000,
    onPost: GOAL.onPost(gx),
    inFrame: GOAL.inFrame(gx),
  });
  return gx;
}

function ensureAtFeet(w: Work, spec: FinishSpec): void {
  const { o } = w;
  const needs = spec.cross ? spec.cross.from : spec.slide ? spec.slide.from : spec.who;
  const holder = ownerAfter(o.beats, w.ctx.owner ?? null);
  if (!holder || holder === needs || !o.lattice.anchors[needs]) return;
  o.beats.push(
    pass({
      from: holder,
      to: needs,
      x: spec.fx,
      y: spec.fy,
      snd: "kick",
      flick: true,
      say: `…LAID OFF to ${o.nm(needs)}—`,
      wait: 380,
    }),
  );
}

function deliverStage(w: Work, spec: FinishSpec): void {
  const { o } = w;
  const gkNm = o.atk ? o.gkT : o.gkY;
  ensureAtFeet(w, spec);
  if (spec.cross) {
    o.beats.push({
      kind: "flightHold",
      from: spec.cross.from,
      to: spec.who,
      x: spec.fx,
      y: spec.fy,
      air: !!spec.cross.air,
      cross: true,
      at: FLIGHT_HOLD_AT,
      snd: "kick",
      say: spec.cross.say,
      wait: spec.cross.air ? 640 : 480,
    });
    o.beats.push(
      freeze({
        freeze: "cross-flight",
        focus: "flight",
        snd: "thunk",
        wait: 600,
        say: `…FROZEN — the ball hangs there. ${gkNm} reads the flight…`,
      }),
    );
    return;
  }
  if (spec.slide) {
    o.beats.push(
      pass({
        from: spec.slide.from,
        to: spec.who,
        x: spec.fx,
        y: spec.fy,
        pace: "drill",
        flick: true,
        snd: "kick",
        say: spec.slide.say,
        ...(spec.slide.rec ? { rec: spec.slide.rec } : {}),
        wait: 470,
      }),
    );
    if (spec.set) o.beats.push(say({ line: spec.set, wait: 430 }));
    o.beats.push(
      freeze({
        freeze: "strike-pose",
        focus: "feet",
        snd: "thunk",
        wait: 600,
        say: `…FROZEN AT THE STRIKE. ${gkNm} sets himself…`,
      }),
    );
    return;
  }
  if (spec.set) o.beats.push(say({ line: spec.set, wait: 430 }));
  o.beats.push(
    freeze({
      freeze: "strike-pose",
      focus: "feet",
      snd: "thunk",
      wait: 600,
      say: `…FROZEN AT THE STRIKE. ${gkNm} sets himself…`,
    }),
  );
}

const GOAL_VERB: Record<string, string> = {
  header: "HEADED IN — ",
  volley: "VOLLEYED IN — ",
  smash: "SMASHED IN — ",
  sweep: "SWEPT IN — ",
  curler: "BENT IN — ",
  tapin: "TAPPED IN — ",
  oneonone: "SLOTTED — ",
  scramble: "POKED HOME — ",
  first: "FIRST TIME — IN — ",
};

function crescendo(w: Work, who: ManId, fx: number, fy: number, n: number, clutch: boolean): void {
  const { o, p, ctx } = w;
  if (off(ctx, "crescendo")) return;
  const atk = o.atk;

  let shotAt = -1;
  for (let i = o.beats.length - 1; i >= 0; i--)
    if (o.beats[i].kind === "shot") {
      shotAt = i;
      break;
    }
  let stageAMs = 0;
  for (let i = shotAt < 0 ? o.beats.length : shotAt; i < o.beats.length; i++)
    stageAMs += rampNom(o.beats[i]);
  const knot = line(w, atk ? "knot-you" : "knot-them");
  const say = clutch ? line(w, atk ? "clutch-you" : "clutch-them") + knot : knot;
  const recorded = p.scorer ? (atk ? surname(p.scorer) : creditOf(p.scorer, ctx.names)) : null;
  const { beat, entry } = castCrescendo({
    facts: { atk, big: !!p.big, n, clutch },
    poss: p.index,
    scorer: who,
    plateName: recorded ?? o.nm(who),
    fx,
    fy,
    lattice: o.lattice,
    board: advanceBoard(o.board, o.beats, o.lattice, { recovered: false }),
    names: ctx.names,
    say,
    stageAMs,
  });
  o.beats.push(beat);
  w.cres.push(entry);
}

function cornerOf(p: PossessionRecord): NonNullable<PossessionRecord["corner"]> | null {
  return p.corner && p.corner.from === "corner" ? p.corner : null;
}

function shotScored(p: PossessionRecord): boolean {
  return p.box ? p.box.goal : p.goal;
}

function resolveStage(w: Work, spec: FinishSpec): void {
  const c = cornerOf(w.p);
  if (!c) {
    resolveBox(w, spec);
    return;
  }

  resolveBehind(w, spec);
  cornerTail(w, c);
}

function resolveBehind(w: Work, spec: FinishSpec): void {
  const { o, p } = w;
  const box = p.box;
  if (!box) return;
  const atk = o.atk;
  const n = box.pipCount;
  const gap = box.drawnPip - n;
  const gkid = atk ? o.lattice.theirGK : o.lattice.yourGK;
  const gkNm = atk ? o.gkT : o.gkY;
  w.fin.push({ poss: p.index, atk, fin: spec.fin, goal: false });

  if (spec.cross)
    o.beats.push({
      kind: "flightResume",
      wait: 340,
      say: `…${o.nm(spec.who)} ATTACKS the frozen ball—`,
    });

  if (gap <= 1) {
    const tipped = pDraw(o.seed, o.index, 71) % 2 === 0;
    o.beats.push(
      shot({
        who: spec.who,
        gx: atk ? GOAL.x(46) : GOAL.x(54),
        gy: GOAL.dy(atk, 4),
        tier: "PURE",
        say: atk
          ? `${o.nm(spec.who)} lets fly — and it is ON TARGET…`
          : `…and they get their shot away, low and hard…`,
      }),
    );
    o.beats.push(
      dive({
        gk: gkid,
        x: atk ? GOAL.POST_R : GOAL.POST_L,
        y: GOAL.dy(atk, 2),
        family: tipped ? "TIP" : "PARRY",
        ms: 200,
        wait: 620,
        say: tipped
          ? `…${gkNm} gets a FINGERTIP to it and turns it round the post. Corner.`
          : `…${gkNm} can only beat it away, and it goes out off his wrists. Corner.`,
      }),
    );
    return;
  }

  const blocker = o.blockers[0] ?? o.clearTo;
  o.beats.push(
    shot({
      who: spec.who,
      gx: o.lx > 50 ? GOAL.x(58) : GOAL.x(42),
      gy: GOAL.line(atk),
      tier: "SCUFFED",
      say: atk
        ? `${o.nm(spec.who)} drags at it, and it was going nowhere near—`
        : "…they snatch at it, and it was drifting wide—",
    }),
  );
  o.beats.push({
    kind: "deflect",
    off: blocker,
    to: null,
    x: o.lx > 50 ? GOAL.x(62) : GOAL.x(38),
    y: GOAL.dy(atk, 1),
    snd: "thunk",
    wait: 600,
    say: `—except it flicks off ${o.nm(blocker)} on the way and rolls behind. Corner, out of nothing.`,
  });
}

function cornerTail(w: Work, c: NonNullable<PossessionRecord["corner"]>): void {
  const { o, p } = w;
  const staged = stageCornerBeats(c, {
    atk: o.atk,
    lattice: o.lattice,
    nm: (id) => o.nm(id),
    names: w.ctx.names,
    lx: o.lx,
    clearTo: o.clearTo,
    clearTo2: o.clearTo2,
    big: !!p.big,
  });
  o.beats.push(...staged.beats);
  if (staged.goal)
    crescendo(
      w,
      staged.goal.who,
      staged.goal.fx,
      staged.goal.fy,
      staged.goal.n,
      staged.goal.clutch,
    );
  o.beats.push(outcome(staged.outcome));
}

function resolveBox(w: Work, spec: FinishSpec): void {
  const { o, p } = w;
  const box = p.box;
  if (!box) return;
  const atk = o.atk;
  const n = box.pipCount;
  const gap = box.drawnPip - n;
  const gy = GOAL.line(atk);
  const gkid = atk ? o.lattice.theirGK : o.lattice.yourGK;

  const gkNm = atk ? o.gkT : o.gkY;
  let gx = clampGoal(o.lx);
  const FN = spec.fin;
  w.fin.push({ poss: p.index, atk, fin: FN, goal: shotScored(p) });

  if (spec.cross)
    o.beats.push({
      kind: "flightResume",
      wait: 340,
      say: `…${o.nm(spec.who)} ATTACKS the frozen ball—`,
    });

  const sdT = Math.hypot(tierAim(o.lx) - spec.fx, gy - spec.fy);
  let tier: VenomTier =
    sdT >= SCREAMER_DIST
      ? "SCREAMER"
      : FN === "curler" || FN === "oneonone" || FN === "tapin"
        ? "PLACED"
        : "PURE";
  let curl =
    FN === "curler" ? (gx >= 50 ? -0.85 : 0.85) : FN === "oneonone" ? (gx >= 50 ? -0.3 : 0.3) : 0;

  if (shotScored(p)) {
    const big = p.big || n <= 3;

    gx = clampGoal(gx + (box.drawnPip % 2 === 0 ? -1 : 1) * 4 * GOAL.K);
    if (postAvailable(w)) {
      gx = postTake(w, "in", postAimIn(gx));
      curl = gx >= 50 ? 0.42 : -0.42;
    }
    const squirm = n >= 3 && box.drawnPip === n - 1 && tier !== "SCREAMER";
    if (squirm) tier = "SCUFFED";
    o.beats.push(
      shot({
        who: spec.who,
        gx,
        gy,
        net: true,
        slow: big && atk,
        tier,
        curl,
        post: GOAL.onPost(gx),
        gflash: { you: atk, big: bigOne({ atk, big: p.big, n, clutch: p.goal && n <= 2 }) },
        say: atk
          ? squirm
            ? line(w, "squirm-you")
            : `${GOAL_VERB[FN] ?? "IN — "}${line(w, "goal-you")}`
          : squirm
            ? line(w, "squirm-them")
            : line(w, "goal-them", { gk: o.gkY }),
      }),
    );
    o.beats.push(
      dive({
        gk: gkid,
        x: gx > 50 ? GOAL.x(44) : GOAL.x(56),
        y: GOAL.dy(atk, 3),
        wrong: true,
        close: true,
      }),
    );

    crescendo(w, spec.who, spec.fx, spec.fy, n, p.goal && n <= 2);
    o.beats.push(
      outcome({
        outcome: atk ? "goal" : "concede",
        mech: atk ? (big ? "big-goal" : "finish") : "concede",
      }),
    );
    return;
  }

  if (gap <= 1 && o.bodies >= 2) {
    o.beats.push(shot({ who: spec.who, gx: o.lx, gy: atk ? 11 : 89, tier: "PURE" }));
    o.beats.push({
      kind: "deflect",
      off: o.blockers[0],
      to: o.blockers[1] ?? o.clearTo,
      x: o.lx > 50 ? o.lx - 13 : o.lx + 13,
      y: atk ? 24 : 74,
      snd: "thunk",
      wait: 700,
      say: atk ? line(w, "wall-atk") : line(w, "wall-def", { man: o.nm(o.blockers[0]) }),
    });
    o.beats.push(
      outcome({
        outcome: atk ? "blockedout" : "block",
        mech: atk ? "block" : "great-block",
      }),
    );
    return;
  }

  if (gap <= 1) {
    const cast = castSave({ seed: o.seed, index: o.index, atk, fx: spec.fx, fy: spec.fy });
    w.saves.push({
      poss: p.index,
      atk,
      family: cast.family,
      m: Math.round(cast.m * 10) / 10,
      pointBlank: cast.pointBlank,
    });
    o.beats.push(
      shot({
        who: spec.who,
        gx: atk ? GOAL.x(49) : GOAL.x(51),
        gy: GOAL.dy(atk, 5),
        tier: "PURE",
      }),
    );
    if (cast.family === "PARRY") {
      o.beats.push(
        dive({
          gk: gkid,
          x: atk ? GOAL.x(48) : GOAL.x(50),
          y: GOAL.dy(atk, 4),
          family: "PARRY",
          ms: 200,
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: gkid,
        to: o.clearTo,
        x: o.lx > 50 ? 38 : 62,
        y: atk ? 15 : 85,
        snd: "thunk",
        wait: 640,
        say: atk ? line(w, "parry-atk") : line(w, "parry-def", { gk: gkNm }),
      });
      o.beats.push(
        pass({
          from: o.clearTo,
          to: o.clearTo2,
          x: o.lx > 50 ? 24 : 76,
          y: atk ? 27 : 73,
          pace: "drill",
          wait: 560,
          say: atk
            ? "—and hacked clear. The rebound dies in the scramble."
            : `—${o.nm(o.clearTo)} HACKS it clear — the scramble survives!`,
        }),
      );
    } else if (cast.family === "BLOCK") {
      o.beats.push(
        dive({
          gk: gkid,
          x: atk ? GOAL.x(49) : GOAL.x(51),
          y: GOAL.dy(atk, 3),
          family: "BLOCK",
          close: true,
          gather: true,
          ms: 180,
          wait: 640,
          say: atk ? line(w, "block-atk", { gk: gkNm }) : line(w, "block-def", { gk: gkNm }),
        }),
      );
    } else {
      o.beats.push(
        dive({
          gk: gkid,
          x: atk ? GOAL.x(48) : GOAL.x(50),
          y: GOAL.dy(atk, 4),
          family: "GATHER",
          gather: true,
          wait: 640,
          say: atk ? line(w, "gather-atk", { gk: gkNm }) : line(w, "gather-def", { gk: gkNm }),
        }),
      );
    }
    o.beats.push(outcome({ outcome: atk ? "held" : "saved", mech: "save" }));
    return;
  }

  const reached = gap === 2 && pDraw(o.seed, o.index, 3) % 2 === 0;
  if (reached && !elevenASide(o.lattice)) {
    const past = GOAL.past(atk);
    o.beats.push(
      shot({
        who: spec.who,
        gx: past,
        gy,
        tier: "PLACED",
        curl: atk ? -0.4 : 0.4,
      }),
    );

    o.beats.push(
      dive({
        gk: gkid,
        x: atk ? GOAL.POST_R : GOAL.POST_L,
        y: GOAL.dy(atk, 2),
        family: "TIP",
        ms: 190,
        wait: 640,
        say: atk ? line(w, "tip-atk", { gk: gkNm }) : line(w, "tip-def", { gk: gkNm }),
      }),
    );
    o.beats.push(outcome({ outcome: atk ? "offtarget" : "theirmiss", mech: "tip-wide" }));
    return;
  }

  if (postAvailable(w)) {
    const pgx = postTake(w, "out", postAimOut(o.lx > 50 ? 60 : 40));

    o.beats.push(
      shot({
        who: spec.who,
        gx: pgx,
        gy,
        tier: "PURE",
        curl: pgx >= 50 ? -0.2 : 0.2,
        post: GOAL.onPost(pgx),
      }),
    );
    o.beats.push(
      dive({
        gk: gkid,
        x: GOAL.x(52),
        y: GOAL.dy(atk, 4),
        watch: true,
        wait: 300,
        say: atk
          ? `…OFF THE POST! ${o.gkT} was beaten — the woodwork saved them!`
          : `…OFF YOUR POST! ${o.gkY} was beaten all ends up — the woodwork saved you!`,
      }),
    );
    o.beats.push({
      kind: "rico",
      to: o.clearTo,
      x: o.lx > 50 ? 38 : 62,
      y: atk ? 18 : 82,
      snd: "thunk",
      wait: 400,
      say: atk
        ? "—it spins away off the woodwork, and the moment is gone."
        : `—it spins away off the woodwork, and ${o.nm(o.clearTo)} is first to it.`,
    });
    o.beats.push(
      outcome({
        outcome: atk ? "offtarget" : "theirmiss",

        mech: elevenASide(o.lattice) ? "woodwork" : atk ? "off-target" : "miss",
      }),
    );
    return;
  }

  if (elevenASide(o.lattice) && (reached || pDraw(o.seed, o.index, 83) % 5 < 2)) {
    o.beats.push(
      shot({
        who: spec.who,
        gx: atk ? GOAL.x(49) : GOAL.x(51),
        gy: GOAL.dy(atk, 5),
        tier: "PLACED",
      }),
    );
    o.beats.push(
      dive({
        gk: gkid,
        x: atk ? GOAL.x(48) : GOAL.x(50),
        y: GOAL.dy(atk, 4),
        family: "GATHER",
        gather: true,
        wait: 640,
        say: atk ? line(w, "gather-atk", { gk: gkNm }) : line(w, "gather-def", { gk: gkNm }),
      }),
    );
    o.beats.push(outcome({ outcome: atk ? "held" : "saved", mech: "save" }));
    return;
  }

  o.beats.push(
    shot({
      who: spec.who,
      gx: o.lx > 50 ? GOAL.x(64) : GOAL.x(36),
      gy,
      tier: "SCUFFED",
    }),
  );
  o.beats.push(
    dive({
      gk: gkid,
      x: GOAL.x(52),
      y: GOAL.dy(atk, 4),
      watch: true,
      wait: 700,
      say: atk ? line(w, "wide-atk", { gk: gkNm }) : line(w, "wide-def", { gk: gkNm }),
    }),
  );
  o.beats.push(
    outcome({
      outcome: atk ? "offtarget" : "theirmiss",
      mech: atk ? "off-target" : "miss",
    }),
  );
}

function choosePattern(w: Work, compat: readonly AttackPattern[]): AttackPattern {
  const { o, p, ctx } = w;
  const lane = o.lane;

  if (!off(ctx, "screamer") && lane === "EDGE" && p.goal && !o.used.__scr20) {
    const longs = compat.filter((pt) => ctx.book.screamerPoses.includes(pt.key));
    if (longs.length) {
      w.via = "screamer";
      return longs.length > 1 ? longs[pDraw(o.seed, o.index, 7) % longs.length] : longs[0];
    }
  }

  if (!off(ctx, "middleFirst") && lane === "CENTRE" && !o.used.__mid21b) {
    const mc = compat.filter((pt) => ctx.book.middleFamily.includes(pt.key));
    const picked = mc.length ? pickFrom(mc, o.used, o.seed, o.index, 9) : null;
    if (picked) {
      o.used.__mid21b = 1;
      w.via = "middle-first";
      return picked;
    }
  }

  if (compat.length) {
    if (off(ctx, "reach")) {
      w.via = "fallback";
      return pickFrom(compat, o.used, o.seed, o.index, 1) ?? compat[0];
    }
    const scored = compat.map((pt) => ({ reading: patCost(pt, o), pt }));
    for (const s of scored) w.costs.push(s.reading);
    const reachable = scored.filter((s) => s.reading.excess <= REACH_MAX);
    const oc = openCost(o.board, o.start, o.atk);
    let picked: AttackPattern;
    if (reachable.length) {
      picked =
        pickFrom(
          reachable.map((s) => s.pt),
          o.used,
          o.seed,
          o.index,
          1,
        ) ?? reachable[0].pt;
      w.via = "reachable";
    } else {
      const sorted = [...scored].sort((a, b) => a.reading.excess - b.reading.excess);
      picked = sorted[0].pt;
      w.via = "least-implausible";
      w.reach.push({
        poss: p.index,
        lane,
        kind: "no-reachable-pattern",
        picked: picked.key,
        excess: round1(sorted[0].reading.excess),
        cost: round1(sorted[0].reading.cost),
        worst: sorted[0].reading.worst,
        candidates: sorted.length,
        best: sorted.slice(0, 3).map((s) => `${s.pt.key}:${s.reading.excess.toFixed(1)}`),
        note: "least-implausible taken; nobody moved to make it fit",
      });
    }

    if (oc.cost > OPEN_MAX)
      w.reach.push({
        poss: p.index,
        lane,
        kind: "unbuildable-open",
        picked: picked.key,
        carrier: oc.id,
        at: oc.at,
        want: oc.want,
        cost: oc.cost,
        note: "the ball-carrier is nowhere near a credible build start — the state, not the pattern",
      });
    w.reachStat.push({
      poss: p.index,
      candidates: compat.length,
      reachable: reachable.length,
      min: round1(Math.min(...scored.map((s) => s.reading.excess))),
      picked: picked.key,
      open: oc.cost,
      costs: scored.map((s) => ({
        key: s.pt.key,
        excess: round1(s.reading.excess),
        raw: round1(s.reading.cost),
      })),
    });
    return picked;
  }

  w.via = "fallback";
  return ctx.book.attack[0];
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function makeScope(args: {
  p: PossessionRecord;
  ctx: PlanCtx;
  atk: boolean;
  lane: Lane;
  fin: ManId;
  start: ManId;
  tk: ManId;
  tk2: ManId;
  clearTo: ManId;
  clearTo2: ManId;
  threatLabel?: string;
}): Scope {
  const { p, ctx, atk, lane } = args;
  const l = ctx.book.lattice;
  return {
    beats: [],
    atk,
    lane,
    lx: l.laneX[lane] ?? 50,
    arr: p.journey.arrival,
    brk: ctx.brk,
    big: !!p.big,
    solo: pushCards(p).length <= 1,
    seed: ctx.seed,
    index: p.index,
    used: { ...ctx.used },
    nm: (id) => ctx.names[id] ?? id,
    gkT: ctx.theirGK,
    gkY: ctx.yourGK,
    lattice: l,
    board: ctx.board,
    tk: args.tk,
    tk2: args.tk2,
    fin: args.fin,
    start: args.start,
    dxv: l.laneX[lane] ?? 50,
    bodies: 0,
    blockers: [args.tk, args.tk2],
    clearTo: args.clearTo,
    clearTo2: args.clearTo2,
    ...(args.threatLabel ? { threatLabel: args.threatLabel } : {}),
  };
}

function buildPassage(o: Scope, p: PossessionRecord, wide: ManId, side: number): SceneBeat[] {
  return [
    pass({
      from: "y_cb",
      to: wide,
      snd: "kick",
      say: `Out to ${o.nm(wide)} — the shape opens up.`,
      wait: 440,
    }),
    carry({
      who: wide,
      x: o.board[wide]?.x ?? side,
      y: 68,
      ms: 520,
      say: `${o.nm(wide)} steps into the space${pressed(p) ? ", their press coming across" : ""}…`,
      wait: 520,
    }),
    pass({
      from: wide,
      to: "y_cb",
      snd: "kick",
      say: `…and back inside. ${o.nm("y_cb")} has it, head up.`,
      wait: 460,
    }),
  ];
}

function playTheOtherWay(w: Work): void {
  const at = w.passageAt;
  const row = w.build[0];
  const { you } = w.o.lattice;
  if (at === undefined || !row || !elevenASide(w.o.lattice)) return;
  const passes = (from: number, to?: number) =>
    w.o.beats.slice(from, to).filter((b): b is PassBeat => b.kind === "pass");
  const before = passes(0, at).at(-1);
  const after = passes(at + 3)[0];
  const busy = [
    ...(before?.to === "y_cb" ? [before.from] : []),
    ...(after?.from === "y_cb" ? [after.to] : []),
  ];
  const wide = [row.wide, "y_cb2", "y_fb", "y_dm"].find(
    (id) => you.includes(id) && !busy.includes(id),
  );
  if (!wide || wide === row.wide) return;
  w.build[0] = { ...row, wide };
  const side = w.o.lattice.anchors[wide]?.[0] ?? 50;
  w.o.beats.splice(at, 3, ...buildPassage(w.o, w.p, wide, side));
}

function finish(w: Work): ScenePlan {
  const { o, p, ctx } = w;
  playTheOtherWay(w);
  const lawOff = off(ctx, "law");
  const asked = w.seams.find((s) => s.rung === "break")?.at;
  const played =
    p.called && asked !== undefined && elevenASide(o.lattice)
      ? playedOnFrom(o.beats, asked, o.arr)
      : o.beats;
  const law = lawOff ? null : lawPass(played, { atk: o.atk, lattice: o.lattice, board: o.board });
  let beats: readonly SceneBeat[] = law ? law.beats : played;
  const lawStamps: readonly LawStamp[] = law ? law.stamps : [];

  let touchEntries: readonly TouchEntry[] = [];
  if (!off(ctx, "touch")) {
    const t = touchPass(beats, o.atk, { poss: o.index });
    beats = t.beats;
    touchEntries = [t.entry];
  }

  const over = overPass(beats, {
    arrival: p.journey.arrival,
    seed: o.seed,
    index: o.index,
    off: off(ctx, "overrun"),
  });
  beats = over.beats;

  const ramp = rampPass(beats, {
    index: o.index,
    big: !!p.big,
    atk: o.atk,
    off: off(ctx, "ramp"),
  });
  beats = ramp.beats;

  const pace = pacePass(beats, {
    board: o.board,
    poss: p.index,
    off: off(ctx, "pace"),
  });
  beats = pace.beats;

  const used = { ...o.used };
  for (const k of w.pattern.split("+")) if (k) used[k] = (used[k] ?? 0) + 1;

  const overEntries: readonly OverEntry[] = over.entry ? [over.entry] : [];
  const rampEntries: readonly RampEntry[] = ramp.entry ? [ramp.entry] : [];

  return {
    beats,
    seams: w.seams,
    pattern: w.pattern,
    used,
    keeper: keeperCover({
      eff: p.keeperEff,
      atk: o.atk,
      yourGK: o.lattice.yourGK,
      theirGK: o.lattice.theirGK,
    }),
    ledger: {
      ...EMPTY_LEDGER,
      pat: [{ poss: p.index, atk: o.atk, pattern: w.pattern, via: w.via }],
      reach: w.reach,
      reachStat: w.reachStat,
      law: lawStamps,
      over: overEntries,
      ramp: rampEntries,
      wood: w.wood,
      fin: w.fin,
      seam: w.seams.map((s) => ({ poss: p.index, at: s.at, rung: s.rung })),
      save: w.saves,
      cres: w.cres,
      say: w.says,
      caption: censusCaptions(beats, w.drawn, p.index),
      touch: touchEntries,
      build: w.build,
      pace: pace.entries,
      costs: w.costs,
    },
  };
}

export function planAttack(p: PossessionRecord, ctx: PlanCtx): ScenePlan {
  const l = ctx.book.lattice;
  const lane = laneOfAttack(p);
  const duelN = clampPip((p.journey.duelP ?? 0) * 10);
  const tk = l.tackler[lane];
  const tk2 = lane === "CENTRE" ? "t_screen" : "t_spine";
  let start = ctx.owner && l.you.includes(ctx.owner) ? ctx.owner : null;

  const o = makeScope({
    p,
    ctx,
    atk: true,
    lane,
    fin: "y_st",
    start: start ?? "y_cb",
    tk,
    tk2,
    clearTo: "t_spine",
    clearTo2: "t_fullback",
  });
  const finisher =
    scorerDotYou(p, l, ctx.names) ??
    sentThere(p, lane, l, ctx.names, pDraw(o.seed, o.index, 5)) ??
    (["y_st", "y_am", "y_st", "y_wg"] as const)[pDraw(o.seed, o.index, 5) % 4];
  const scope: Scope = { ...o, fin: finisher };
  const w: Work = {
    o: scope,
    p,
    ctx,
    seams: [],
    build: [],
    wood: [],
    fin: [],
    reach: [],
    reachStat: [],
    costs: [],
    saves: [],
    cres: [],
    says: [],
    drawn: new Map(),
    pattern: "",
    via: "fallback",
  };
  const B = scope.beats;

  B.push(
    say({
      line: ctx.brk
        ? "THE BREAK IS ON — runners flying forward…"
        : `You build. ${p.big ? "Their line is wobbling — the BIG PUSH." : "Patient now — pick the moment."}`,
      wait: 560,
    }),
  );

  if (ctx.kick && start && start !== "y_cb") {
    B.push(
      pass({
        from: start,
        to: "y_cb",
        flick: true,
        snd: "kick",
        say: "The tap — away again.",
        wait: 480,
      }),
    );
    start = "y_cb";
  }
  if (!start) {
    start = ctx.brk ? "y_dm" : "y_cb";
    B.push({
      kind: "steal",
      by: start,
      ms: 420,
      say: ctx.brk
        ? "Yours — and QUICK, the break is on!"
        : `${scope.nm("y_cb")} picks it up — the build starts.`,
      wait: 520,
    });
  }
  if (!ctx.brk && start !== "y_cb") {
    B.push(
      pass({
        from: start,
        to: "y_cb",
        snd: "kick",
        say: p.called
          ? settling(scope, scope.nm("y_cb"))
          : `Settled at the back — ${scope.nm("y_cb")} starts it.`,
        wait: 520,
      }),
    );
    start = "y_cb";
  }

  if (p.called && elevenASide(l) && !off(ctx, "buildPassage")) {
    const up = walkUp({ ...scope, start }, p.called, ctx.names, (family, man) =>
      line(w, family, { man: scope.nm(man) }),
    );
    w.build.push({ poss: p.index, wide: up.first, lane });
    B.push(...up.beats);
    start = up.holder;
  } else if (!ctx.brk && start === "y_cb" && !off(ctx, "buildPassage")) {
    const wide =
      lane === "LEFT"
        ? "y_fb"
        : lane === "EDGE"
          ? "y_dm"
          : pDraw(scope.seed, scope.index, 11) % 2
            ? "y_fb"
            : "y_dm";

    w.build.push({ poss: p.index, wide, lane });
    w.passageAt = B.length;
    B.push(...buildPassage(scope, p, wide, wide === "y_fb" ? 24 : 76));
  }
  scope.start = start;

  seam(w, "break");

  const facts = { brk: ctx.brk, big: !!p.big, lane, solo: scope.solo, deep: scope.arr < 0 };

  const play = p.play as { fold?: boolean; breakChoice?: string };
  if (p.outcome === "fold" || play.fold) {
    const fold = (ctx.book.fold ?? []).filter((v) => v.ok?.(facts) ?? true);
    const fv = fold.length
      ? (pickFrom(fold, scope.used, scope.seed, scope.index, 778) ?? fold[0])
      : null;
    w.pattern = fv?.key ?? "recycle";
    w.via = "ruled";
    if (fv) {
      foldCirculation(scope);
      fv.beats(scope);
    } else {
      B.push(
        say({
          line: "…and the look isn't there. The hand was thin — no gamble tonight.",
          wait: 640,
        }),
      );
      B.push(
        pass({
          from: start,
          to: "y_dm",
          say: "Worked back around. Shape kept, cards saved.",
          wait: 560,
        }),
      );
    }
    B.push(outcome({ outcome: "fold", mech: "recycle" }));
    return finish(w);
  }

  if (play.breakChoice === "bank") {
    const eleven = elevenASide(l);

    const up = p.goal && (scope.fin === "y_cb" || scope.fin === "y_cb2");
    const asked = { ...facts, picked: eleven && p.called !== undefined };
    const picked = asked.picked && !up;
    const own: Scope = picked ? { ...scope, start: safeBall(scope), picked } : scope;
    const right = eleven ? crossFromRight(own, p.intent) : null;
    const bankScope: Scope = own.fin === "y_wg" && right === null ? { ...own, fin: "y_st" } : own;
    if (p.goal) {
      const bankN = pricedTenths(p.box, p.scoredP);
      const flash: GoalFlash = {
        you: true,
        big: bigOne({ atk: true, big: !!p.big, n: bankN, clutch: false }),
      };
      const bgPool = (ctx.book.bankGoal ?? []).filter((v) => v.ok?.(asked) ?? true);
      const bg = bgPool.length
        ? (pickFrom(bgPool, scope.used, scope.seed, scope.index, 779) ?? bgPool[0])
        : null;
      w.pattern = bg?.key ?? "bank";
      w.via = "ruled";

      let spot = { x: 47, y: 15 };
      if (bg) {
        const start = picked ? bankScope.start : bankCirculation(bankScope);
        spot = crossed({ ...bankScope, start }, right, (o) => bg.beats(o, flash));
      } else {
        B.push(
          pass({
            from: start,
            to: "y_wg",
            x: Math.max(13, scope.lx - 20),
            y: 30,
            snd: "kick",
            say: `No risk — out wide to ${scope.nm("y_wg")}…`,
            wait: 560,
          }),
        );
        B.push(
          carry({
            who: "y_wg",
            x: Math.max(11, scope.lx - 22),
            y: 24,
            ms: 520,
            say: "…to the byline — the early cross…",
            wait: 600,
            also: boxRuns(l, true, "y_wg", bankScope.fin),
          }),
        );
        B.push(
          pass({
            from: "y_wg",
            to: bankScope.fin,
            x: 47,
            y: 15,
            air: true,
            cross: true,
            snd: "kick",
            say: "…hanging…",
            wait: 700,
          }),
        );
        B.push(
          shot({
            who: bankScope.fin,
            gx: clampGoal(scope.lx),
            gy: GOAL.LINE_T,
            net: true,
            tier: "PLACED",
            post: GOAL.onPost(clampGoal(scope.lx)),
            gflash: flash,
          }),
        );
        B.push(
          dive({ gk: l.theirGK, x: GOAL.x(56), y: GOAL.dy(true, 3), wrong: true, close: true }),
        );
      }
      crescendo(w, bankScope.fin, spot.x, spot.y, bankN, false);
      B.push(outcome({ outcome: "goal", mech: "bank-goal" }));
      return finish(w);
    }

    const bankPool = ctx.book.bank.filter((b) => b.ok?.(asked) ?? true);
    const pool = bankPool.length ? bankPool : ctx.book.bank;
    const bv = pickFrom(pool, scope.used, scope.seed, scope.index, 777) ?? pool[0];
    w.pattern = bv.key;
    w.via = "ruled";
    if (eleven) crossed(bankScope, right, (o) => bv.beats(o));
    else bv.beats(bankScope);
    B.push(outcome({ outcome: "banked", mech: "banked" }));
    return finish(w);
  }

  const compat = ctx.book.attack.filter((pt) => pt.ok(facts));
  const resting = left(p, l, ctx.names);
  const led = (pts: readonly AttackPattern[]) => pts.filter((pt) => !resting.includes(pt.drv));

  const going = [led(compat), led(ctx.book.attack.filter((pt) => pt.ok({ ...facts, big: false })))];
  const pat =
    ctx.book.attack.find((pt) => pt.key === ctx.pattern) ??
    choosePattern(w, going.find((pts) => pts.length > 0) ?? compat);
  if (lane === "EDGE" && ctx.book.screamerPoses.includes(pat.key)) scope.used.__scr20 = 1;
  w.pattern = pat.key;
  scope.dxv = pat.dx(scope);
  pat.approach(scope);

  const closed = duelN <= 4;
  const open = duelN >= 7;
  B.push(
    carry({
      who: pat.drv,
      x: scope.dxv,
      y: 36,
      ms: 660,
      say: `${scope.nm(pat.drv)} puts his head down — driving at the line…`,
      wait: 700,
      also: closed
        ? [
            { who: tk, x: scope.dxv - 3, y: 33, ms: 620 },
            { who: tk2, x: scope.dxv + 4, y: 34, ms: 620 },
          ]
        : open
          ? [{ who: tk, x: scope.dxv + 3, y: 28, ms: 620 }]
          : [{ who: tk, x: scope.dxv - 2, y: 32, ms: 620 }],
    }),
  );
  B.push(
    freeze({
      freeze: "contact",
      focus: "feet",
      snd: "thunk",
      wait: 760,
      say: `CONTACT at the break — ${
        closed
          ? "the lane is CLOSED, two men on him."
          : open
            ? "and it's OPEN FIELD in front of him!"
            : "one man between him and the box."
      }`,
    }),
  );

  const duelWon = !!p.journey.duelWon;
  const duelClutch =
    duelWon && duelN <= 2
      ? ({ side: "you", stage: "duel", n: duelN, implied: duelN } as const)
      : !duelWon && duelN >= 8
        ? ({ side: "them", stage: "duel", n: duelN, implied: 10 - duelN } as const)
        : null;
  B.push(
    gauge({
      stage: "duel",
      filled: duelN,
      drawn: p.journey.duelPip ?? 0,
      pic: "duel",
      hope: true,
      clutch: !!duelClutch,
      clutchStamp: duelClutch,
      label: `THE DUEL — ${duelN} OF 10 MAKES IT`,
      lane,
      bodies: closed ? 2 : 1,
    }),
  );

  if (!duelWon) {
    const clearTo = tk === "t_spine" ? tk2 : "t_spine";

    if ((p.journey.duelPip ?? 0) - duelN >= 2) {
      B.push({
        kind: "cut",
        by: tk,
        fx: scope.dxv,
        fy: 22,
        say: `CUT OUT — ${scope.nm(tk)} read the killer ball all the way.`,
        wait: 760,
      });
      B.push(
        pass({ from: tk, to: clearTo, say: "Cleared upfield. It is their ball now.", wait: 560 }),
      );
      B.push(outcome({ outcome: "turnover", mech: "intercepted" }));
      return finish(w);
    }
    B.push({
      kind: "tackle",
      by: tk,
      vic: pat.drv,
      say: `TACKLED — ${scope.nm(tk)} goes through him and comes away with it.`,
      wait: 800,
    });
    B.push(
      pass({ from: tk, to: clearTo, say: "Cleared upfield. It is their ball now.", wait: 560 }),
    );
    B.push(outcome({ outcome: "turnover", mech: "tackled" }));
    return finish(w);
  }

  seam(w, "box");

  let spec = pat.entry(scope);
  spec = fixSelfDelivery(spec, "y_st", "y_am");
  if (p.box) spec = struckInLane(w, spec, lane);
  if (!p.box) {
    B.push(say({ line: "…and it dies — the last ball never comes.", wait: 600 }));
    B.push(outcome({ outcome: "snuffed", mech: "recycle" }));
    return finish(w);
  }

  const n = p.box.pipCount;
  const crowd =
    n <= 4
      ? [
          { who: tk, x: scope.lx - 2, y: 17, ms: 700 },
          { who: tk2, x: scope.lx + 4, y: 18, ms: 700 },
        ]
      : n >= 7
        ? [{ who: tk, x: scope.lx + 9, y: 23, ms: 700 }]
        : [{ who: tk, x: scope.lx - 3, y: 17, ms: 700 }];
  scope.bodies = crowd.length;
  B.push(
    say({
      line: `…${n <= 4 ? "bodies between the ball and the goal" : n >= 7 ? "and the lane is OPEN" : "half a yard of space"}…`,
      wait: 560,
      also: crowd,
    }),
  );
  B.push({ kind: "panelStrike", of10: n, blend: p.box.shownBlend, side: "you" });
  deliverStage(w, spec);

  const strikeClutch =
    shotScored(p) && n <= 2
      ? ({ side: "you", stage: "strike", n, implied: n, goal: true } as const)
      : !shotScored(p) && n >= 8
        ? ({ side: "them", stage: "strike", n, implied: 10 - n } as const)
        : null;
  B.push(
    gauge({
      stage: "strike",
      filled: n,
      drawn: p.box.drawnPip,
      pic: "strike",
      hope: true,
      clutch: !!strikeClutch,
      clutchStamp: strikeClutch,
      label: `THE STRIKE — ${n} OF 10 FROM HERE`,
      lane,
      bodies: crowd.length,
    }),
  );
  resolveStage(w, spec);
  return finish(w);
}

const STRUCK_IN: Readonly<Record<Lane, readonly [number, number]>> = {
  LEFT: [22, 36],
  CENTRE: [41, 59],
  EDGE: [64, 78],
};

function struckInLane(w: Work, spec: FinishSpec, lane: Lane): FinishSpec {
  const { o } = w;
  if (!elevenASide(o.lattice)) return spec;
  const [lo, hi] = STRUCK_IN[lane];
  const fx = Math.max(lo, Math.min(hi, spec.fx));
  const own = !spec.cross && !spec.slide;
  const at = advanceBoard(o.board, o.beats, o.lattice, { recovered: false })[spec.who];
  if (own && at && ownerAfter(o.beats, w.ctx.owner ?? null) === spec.who && Math.abs(at.x - fx) > 4)
    o.beats.push(
      carry({
        who: spec.who,
        x: fx,
        y: spec.fy,
        ms: 640,
        snd: "kick",
        say: `…${o.nm(spec.who)} cuts across his man to make the angle…`,
        wait: 660,
      }),
    );
  return fx === spec.fx ? spec : { ...spec, fx };
}

function fixSelfDelivery(spec: FinishSpec, a: ManId, b: ManId): FinishSpec {
  let who = spec.who;
  if (spec.cross && spec.cross.from === who) who = who === a ? b : a;
  if (spec.slide && spec.slide.from === who) who = who === a ? b : a;
  return who === spec.who ? spec : { ...spec, who };
}

export function planDefend(p: PossessionRecord, ctx: PlanCtx): ScenePlan {
  const l = ctx.book.lattice;
  const iz = p.threats.find((t) => t.id === p.intent) ?? p.threats[0];
  const lane = asLane(iz?.zone);
  const duelN = clampPip((p.journey.duelP ?? 0) * 10);
  let start = ctx.owner && l.them.includes(ctx.owner) ? ctx.owner : null;

  const alloc = boxAllocOf(p);
  const laneMen: ManId[] = [];
  for (const mid of Object.keys(alloc)) {
    if (!iz || alloc[mid] !== iz.id) continue;
    const m = p.boxMen.find((x) => x.id === mid);
    if (m) laneMen.push(dotOfBoxMan(m, l, ctx.names));
  }

  const base = makeScope({
    p,
    ctx,
    atk: false,
    lane,
    fin: "t_strike",
    start: start ?? "t_spine",
    tk: laneMen[0] ?? "y_cb",
    tk2: laneMen[1] ?? "y_dm",
    clearTo: "y_cb",
    clearTo2: "y_fb",
    ...(iz?.label ? { threatLabel: iz.label } : {}),
  });
  const finisher =
    scorerDotThem(p) ??
    (["t_strike", "t_late", "t_strike", "t_wing"] as const)[pDraw(base.seed, base.index, 6) % 4];
  const scope: Scope = { ...base, fin: finisher };
  scope.blockers = [laneMen[0] ?? "y_cb", laneMen[1] ?? "y_dm"];
  const w: Work = {
    o: scope,
    p,
    ctx,
    seams: [],
    build: [],
    wood: [],
    fin: [],
    reach: [],
    reachStat: [],
    costs: [],
    saves: [],
    cres: [],
    says: [],
    drawn: new Map(),
    pattern: "",
    via: "fallback",
  };
  const B = scope.beats;

  B.push(
    say({
      line: ctx.brk
        ? "They come QUICK — your line is stretched, two men holding."
        : `They come. ${pressed(p) ? "Your line STEPS UP — the press is on." : "Your line HOLDS — compact, patient."}`,
      wait: 600,
      ...(pressed(p) && !ctx.brk
        ? {
            also: [
              { who: "y_st", x: 50, y: 44, ms: 620, ease: "chase" as const },
              { who: "y_wg", x: 30, y: 48, ms: 620, ease: "chase" as const },
              { who: "y_am", x: 70, y: 48, ms: 620, ease: "chase" as const },
            ],
          }
        : {}),
    }),
  );

  if (ctx.kick && start && start !== "t_spine") {
    B.push(
      pass({
        from: start,
        to: "t_spine",
        flick: true,
        say: "Their tap — here they come again.",
        wait: 480,
      }),
    );
    start = "t_spine";
  }
  if (!start) {
    start = "t_spine";
    B.push({
      kind: "steal",
      by: start,
      ms: 420,
      say: ctx.kick ? "Their kick-off — here they come." : "They win it back — here they come.",
      wait: 520,
    });
  }
  if (!ctx.brk && start !== "t_spine") {
    B.push(
      pass({
        from: start,
        to: "t_spine",
        snd: "kick",
        say: "They settle it at the back…",
        wait: 540,
      }),
    );
    start = "t_spine";
  }
  scope.start = start;

  let pat = null as (typeof ctx.book.defend)[number] | null;
  let car: ManId;
  if (ctx.brk) {
    car = l.carrier[lane] ?? "t_strike";
    w.pattern = "d-break";
    w.via = "ruled";

    const nth = scope.used.__brk ?? 0;
    if (elevenASide(l)) scope.used.__brk = nth + 1;
    B.push(
      pass({
        from: start,
        to: car,
        x: scope.lx,
        y: 50,
        air: true,
        pace: "drill",
        snd: "kick",
        say:
          nth % 2 === 0
            ? `THEY BREAK — ${scope.nm(car)} is away…`
            : `GONE — ${scope.nm(car)} has it, and yours are all the wrong side of him…`,
        wait: 600,
      }),
    );

    if (elevenASide(l)) {
      const wideX = scope.lx > 50 ? Math.max(14, scope.lx - 18) : Math.min(86, scope.lx + 18);

      const away = (id: ManId) => Math.abs((l.anchors[id]?.[0] ?? 50) - wideX);
      const sup =
        ["t_wing", "t_wing2", "t_strike", "t_strike2"]
          .filter((id) => l.them.includes(id) && id !== car && id !== scope.fin)
          .sort((a, b) => away(a) - away(b))[0] ?? chainOf(l, false, car, 1)[0];

      const end = p.journey.duelWon ? (lane === "EDGE" ? 70 : 82) - 14 : 58;
      const on = (k: number) => Math.round(50 + (end - 50) * k);
      B.push(
        carry({
          who: car,
          x: scope.lx > 50 ? scope.lx - 3 : scope.lx + 3,
          y: on(0.35),
          ms: 480,
          ease: "burst",
          say:
            nth % 2 === 0
              ? "…he eats the ground, and your midfield has been turned inside out…"
              : "…nobody goes to meet him, so he keeps on coming…",
          wait: 480,
          also: [{ who: sup, x: wideX, y: on(0.7), ms: 700, ease: "burst" as const }],
        }),
      );
      if (nth % 2 === 1) {
        B.push(
          carry({
            who: car,
            x: scope.lx,
            y: on(1),
            ms: 760,
            ease: "burst",
            say: `…${scope.nm(sup)} drags a man out wide, and there is only grass in front of ${scope.nm(car)}…`,
            wait: 700,
            also: [{ who: sup, x: wideX, y: on(1), ms: 760, ease: "burst" as const }],
          }),
        );
      } else {
        B.push(
          pass({
            from: car,
            to: sup,
            x: wideX,
            y: on(0.7),
            pace: "drill",
            snd: "kick",
            say: `…released wide for ${scope.nm(sup)}, and your back line is backpedalling…`,
            wait: 480,
            also: [{ who: car, x: scope.lx, y: on(1), ms: 700, ease: "burst" as const }],
          }),
        );
        B.push(
          pass({
            from: sup,
            to: car,
            x: scope.lx,
            y: on(1),
            pace: "drill",
            snd: "kick",
            say: `…and first time back to ${scope.nm(car)}, who never stopped running—`,
            wait: 480,
          }),
        );
      }
    }
  } else {
    const compat = ctx.book.defend.filter((pt) => pt.ok({ lane }));
    pat = pickFrom(compat, scope.used, scope.seed, scope.index, 4) ?? ctx.book.defend[0];
    w.pattern = pat.key;
    w.via = "reachable";
    pat.approach(scope);
    car = pat.car ?? scope.car ?? l.carrier[lane] ?? "t_strike";
  }
  scope.car = car;

  if (!p.journey.duelWon) {
    if (pressed(p)) {
      const st1 = ctx.brk ? "y_dm" : "y_st";
      w.pattern = `${w.pattern}+press-trap`;
      B.push(
        carry({
          who: car,
          x: scope.lx,
          y: ctx.brk && elevenASide(l) ? 60 : 56,
          ms: 520,
          say: "…they try to play through the squeeze…",
          wait: 580,
          also: [
            {
              who: "y_st",
              x: scope.lx > 50 ? scope.lx - 5 : scope.lx + 5,
              y: 52,
              ms: 540,
              ease: "chase",
            },
            {
              who: "y_wg",
              x: scope.lx > 50 ? scope.lx - 10 : scope.lx + 10,
              y: 58,
              ms: 540,
              ease: "chase",
            },
            { who: "y_dm", x: scope.lx, y: 66, ms: 540, ease: "chase" },
          ],
        }),
      );
      B.push({
        kind: "tackle",
        by: st1,
        vic: car,
        say: `THE PRESS BITES — two close him down and ${scope.nm(st1)} strips him!`,
        wait: 800,
      });
      if (duelN >= 8)
        B.push({
          kind: "clutchMark",
          clutchStamp: { side: "you", stage: "duel", n: duelN, implied: 10 - duelN },
          say: `⚡ AGAINST THE ODDS — they make your box ${duelN} times in 10 from there. NOT TONIGHT.`,
          wait: 980,
        });
      B.push(outcome({ outcome: "turnedover", mech: "press-strip" }));
      return finish(w);
    }
    const seq =
      pickFrom(
        ctx.book.turnover.filter((s) => s.ok({ lane })),
        scope.used,
        scope.seed,
        scope.index,
        7,
      ) ?? ctx.book.turnover[ctx.book.turnover.length - 1];
    w.pattern = `${w.pattern}+${seq.key}`;
    seq.beats(scope);
    if (duelN >= 8)
      B.push({
        kind: "clutchMark",
        clutchStamp: { side: "you", stage: "duel", n: duelN, implied: 10 - duelN },
        say: `⚡ AGAINST THE ODDS — they make your box ${duelN} times in 10 from there. NOT TONIGHT.`,
        wait: 980,
      });
    B.push(
      outcome({
        outcome: seq.key === "smother" ? "smothered" : "turnedover",
        mech: seq.mech,
      }),
    );
    return finish(w);
  }

  const ly = lane === "EDGE" ? 70 : 82;
  let spec: FinishSpec;
  if (ctx.brk) {
    B.push(
      carry({
        who: car,
        x: scope.lx,
        y: ly - 8,
        ms: 620,
        snd: "kick",
        say: "—straight at your last men, into YOUR box—",
        wait: 680,
        rec: ["y_cb", "y_dm"],
      }),
    );
    spec = {
      who: scope.fin === car ? car : scope.fin,
      ...(scope.fin !== car ? { slide: { from: car, say: "…squared for the runner—" } } : {}),
      fx: scope.lx,
      fy: ly,
      fin: "first",
      set: "…he shapes to shoot…",
    };
  } else {
    spec = (pat as NonNullable<typeof pat>).entry(scope);
  }
  spec = fixSelfDelivery(spec, "t_strike", "t_late");
  if (p.box) spec = struckInLane(w, spec, lane);

  if (p.journey.duelWon && duelN <= 2)
    B.push({
      kind: "clutchMark",
      clutchStamp: { side: "them", stage: "duel", n: duelN, implied: duelN },
      say: `⚡ They've come through a door the odds said was SHUT — ${duelN} in 10 make your box that way.`,
      wait: 980,
    });

  if (!p.box) {
    B.push(say({ line: "…and it comes to nothing — cleared before the chance forms.", wait: 560 }));
    B.push(outcome({ outcome: "snuffed", mech: "recycle" }));
    return finish(w);
  }

  const n = p.box.pipCount;
  let bodies = laneMen.length;
  const also = laneMen.map((d, i) => ({
    who: d,
    x: scope.lx + (i ? 4 : -3),
    y: ly - 3 + (i ? 1 : 0),
    ms: 640,
  }));
  if (n <= 4 && bodies < 2) {
    const extra = nearestBackNot(laneMen);
    if (extra) {
      also.push({ who: extra, x: scope.lx + 5, y: ly - 2, ms: 640 });
      bodies++;
    }
  }
  scope.bodies = bodies;

  const block0 = laneMen[0] ?? "y_cb";
  scope.blockers = [block0, laneMen[1] ?? nearestBackNot([block0]) ?? "y_dm"];
  B.push(
    say({
      line: `…${bodies >= 2 ? "bodies thrown in the way" : bodies === 1 ? "one man stands in it" : "NOBODY between him and the goal"}…`,
      wait: 560,
      also,
    }),
  );
  B.push({ kind: "panelStrike", of10: n, blend: p.box.shownBlend, side: "them" });
  deliverStage(w, spec);

  const strikeClutch =
    shotScored(p) && n <= 2
      ? ({ side: "them", stage: "strike", n, implied: n, goal: true } as const)
      : !shotScored(p) && n >= 8
        ? ({ side: "you", stage: "strike", n, implied: 10 - n } as const)
        : null;
  B.push(
    gauge({
      stage: "strike",
      filled: n,
      drawn: p.box.drawnPip,
      pic: "strike",
      hope: false,
      clutch: !!strikeClutch,
      clutchStamp: strikeClutch,
      label: `THEIR STRIKE — ${n} OF 10`,
      lane,
      bodies,
    }),
  );
  resolveStage(w, spec);
  return finish(w);
}

export interface RestartCtx extends Pick<PlanCtx, "book" | "names"> {
  readonly vary?: {
    readonly seed: number;
    readonly index: number;
    readonly memo: Record<string, number>;
  };

  readonly next?: "you" | "them";
}

export function planRestart(
  kind: string,
  owner: ManId | null,
  ctx: RestartCtx,
): readonly SceneBeat[] {
  const beats = putBackInPlay(kind, owner, ctx);
  const holder = ownerAfter(beats, owner);
  const { you, them } = ctx.book.lattice;
  if (!ctx.next || !holder || kind === "goal" || kind === "concede") return beats;
  if ((ctx.next === "you" ? you : them).includes(holder)) return beats;
  const by = ctx.next === "you" ? "y_dm" : "t_screen";
  const name = ctx.names[by] ?? by;
  const say = ctx.vary
    ? drawRestart("restart-wonback", ctx.vary.memo, ctx.vary.seed, ctx.vary.index, { by: name })
        .line
    : `Given straight back: ${name} has it.`;
  return [...beats, { kind: "steal", by, ms: 420, say, wait: 420 }];
}

function putBackInPlay(kind: string, owner: ManId | null, ctx: RestartCtx): readonly SceneBeat[] {
  const l = ctx.book.lattice;
  const nm = (id: ManId) => ctx.names[id] ?? id;
  const B: SceneBeat[] = [];

  const rline = (
    family: RestartFamily,
    fallback: string,
    vars?: Record<string, string>,
  ): string => {
    if (!ctx.vary) return fallback;
    return drawRestart(family, ctx.vary.memo, ctx.vary.seed, ctx.vary.index, vars).line;
  };

  const collect = (named: ManId, line: string): ManId => {
    if (owner === named) return named;
    if (owner === null) {
      B.push({ kind: "steal", by: named, ms: 380, say: line, wait: 320 });
      return named;
    }
    return owner;
  };
  if (kind === "goal" || kind === "concede") {
    const kk = kind === "goal" ? "t_strike" : "y_st";
    B.push({
      kind: "steal",
      by: kk,
      ms: 420,
      say: rline("restart-kickoff", "Back to the centre spot."),
      wait: 420,
    });

    const home = [...l.you, ...l.them]
      .filter((id) => id !== kk && l.anchors[id] != null)
      .map((id) => ({ who: id, x: l.anchors[id][0], y: l.anchors[id][1], ms: RECOV_CAP }));
    B.push(
      carry({
        who: kk,
        x: 50,
        y: kind === "goal" ? 47 : 53,
        ms: RECOV_CAP,
        wait: 320,
        ...(home.length ? { also: home } : {}),
      }),
    );
    return B;
  }
  if (kind === "held") {
    const from = collect(l.theirGK, "Their keeper smothers it.");
    B.push(
      pass({
        from,
        to: from === "t_fullback" ? "t_spine" : "t_fullback",
        say:
          from === l.theirGK
            ? rline("restart-held", "Their keeper rolls it out — play resets.", {
                gk: nm(l.theirGK),
              })
            : `${nm(from)} gets there first and knocks it clear — play resets.`,
        wait: 420,
      }),
    );
    return B;
  }
  if (kind === "saved") {
    const from = collect(l.yourGK, `${nm(l.yourGK)} smothers the rebound.`);
    B.push(
      pass({
        from,
        to: from === "y_fb" ? "y_cb" : "y_fb",
        say:
          from === l.yourGK
            ? rline("restart-saved", `${nm(l.yourGK)} rolls it out — held, and kept.`, {
                gk: nm(l.yourGK),
              })
            : `${nm(from)} hacks it away — held, and kept.`,
        wait: 420,
      }),
    );
    return B;
  }
  if (kind === "block") {
    const from = collect("y_dm", "Your man gets a foot in and stands it up.");
    B.push(
      pass({
        from,
        to: from === "y_fb" ? "y_cb" : "y_fb",
        say: rline("restart-block", "Scrambled clear, out to the flank — your box breathes."),
        wait: 400,
      }),
    );
    return B;
  }
  if (kind === "blockedout") {
    const from = collect("t_screen", "They get a body on it.");
    B.push(
      pass({
        from,
        to: from === "t_spine" ? "t_fullback" : "t_spine",
        say: rline("restart-blockedout", "They clear their heads — reset."),
        wait: 380,
      }),
    );
    return B;
  }
  if (kind === "offtarget") {
    B.push({
      kind: "steal",
      by: l.theirGK,
      ms: 420,
      say: rline("restart-gather-theirs", "The goal kick."),
      wait: 380,
    });
    B.push(
      pass({
        from: l.theirGK,
        to: "t_spine",
        air: true,
        say: rline("restart-goalkick", "Launched long — play resets."),
        wait: 420,
      }),
    );
    return B;
  }
  if (kind === "theirmiss") {
    B.push({
      kind: "steal",
      by: l.yourGK,
      ms: 420,
      say: rline("restart-gather-yours", "Your goal kick.", { gk: nm(l.yourGK) }),
      wait: 380,
    });
    B.push(
      pass({
        from: l.yourGK,
        to: "y_cb",
        air: true,
        say: rline("restart-yourgoalkick", "Launched — reset, heads up."),
        wait: 420,
      }),
    );
    return B;
  }
  if (kind === "banked") {
    const from = collect(l.theirGK, "Their keeper claims it.");
    B.push(
      pass({
        from,
        to: from === "t_fullback" ? "t_spine" : "t_fullback",
        say:
          from === l.theirGK
            ? rline("restart-banked", "Their keeper puts it back in play.", { gk: nm(l.theirGK) })
            : `${nm(from)} shepherds it away — play resets.`,
        wait: 420,
      }),
    );
    return B;
  }
  if (kind === "snuffed" || kind === "fold") {
    B.push({
      kind: "steal",
      by: kind === "fold" ? "y_dm" : "t_spine",
      ms: 420,
      say:
        kind === "fold" ? "Kept. Nothing risked, nothing shown." : "Cleared — they have it back.",
      wait: 420,
    });
    return B;
  }
  if (owner && l.them.includes(owner) && owner !== "t_spine")
    B.push(pass({ from: owner, to: "t_spine", say: "Settled again.", wait: 320 }));
  else if (owner && l.you.includes(owner) && owner !== "y_cb")
    B.push(pass({ from: owner, to: "y_cb", say: "Settled — heads up.", wait: 320 }));
  return B;
}
