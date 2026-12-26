import type {
  FoulRecord,
  FreeKickRecord,
  PenaltyRecord,
  PossessionRecord,
  SpotLane,
} from "@flowfootball/core";
import type { DeadBall, Lane, ManId, SceneBeat, SeamMark } from "./beats";
import { advanceBoard, ownerAfter } from "./board";
import { creditOf, rivalDot, wears } from "./cast";
import { MOB_SIZE, castMob, wheelSpot } from "./crescendo";
import { type PlanCtx, type ScenePlan, laneOfAttack, planAttack, planDefend } from "./compile";
import { stageCornerBeats } from "./corner";
import { GOAL, SEP_MID } from "./geometry";
import type { Lattice } from "./patterns/types";

export interface SetPieceCtx {
  readonly lattice: Lattice;

  readonly nm: (id: ManId) => string;

  readonly names: Readonly<Record<ManId, string>>;

  readonly lane: Lane;

  readonly owner: ManId | null;

  readonly recompile: (p: PossessionRecord) => ScenePlan;
}

export interface RecordedSetPiece {
  readonly foul: FoulRecord;
  readonly freeKick: FreeKickRecord | null;
  readonly penalty: PenaltyRecord | null;
}

export function setPieceOf(p: PossessionRecord): RecordedSetPiece | null {
  return p.foul ? { foul: p.foul, freeKick: p.freeKick ?? null, penalty: p.penalty ?? null } : null;
}

const PEN_SPOT_Y = 11 / 1.05;

const AREA_Y = 16.5 / 1.05;
const AREA_HALF_X = 20.16 / 0.68;

const EDGE_Y = 18 / 1.05;

const DOWN_Y = EDGE_Y + 3.4;

const WALL_OFF_Y = 9.15 / 1.05;

const SPOT_X: Record<SpotLane, number> = {
  left: GOAL.x(44),
  centre: 50,
  right: GOAL.x(56),
};

function foulLine(foul: FoulRecord, victim: string, ours: boolean): string {
  const where =
    foul.zone === "box"
      ? "IN THE AREA"
      : foul.zone === "edge"
        ? "on the edge of the box"
        : "in midfield";
  if (foul.offensive)
    return ours
      ? `WHISTLE — ${victim} backs in and the free kick goes the other way.`
      : `WHISTLE — they climb over ${victim}. Free kick to you, ${where}.`;
  return ours
    ? `WHISTLE — ${victim} is taken down ${where}.`
    : `WHISTLE — you catch them ${where}, and the referee has seen it.`;
}

function whistle(foul: FoulRecord, victim: ManId, victimName: string, ours: boolean): SceneBeat {
  return {
    kind: "freeze",
    freeze: "restart",
    focus: victim,
    snd: "whistle",
    wait: 780,
    say: foulLine(foul, victimName, ours),
    call: {
      word: foul.zone === "box" && !foul.offensive ? "PENALTY" : "FREE KICK",
      yours: ours !== foul.offensive,
    },
  };
}

function draggedOn(who: ManId, ctx: SetPieceCtx, ours: boolean): SceneBeat {
  const l = ctx.lattice;
  const x = l.laneX[ctx.lane] ?? 50;
  const y = GOAL.dy(ours, DOWN_Y);
  const chaser = ours ? l.tackler[ctx.lane] : null;
  return {
    kind: "carry",
    who,
    x,
    y,
    ms: 700,
    wait: 720,
    say: "…he has a yard on him—",
    ...(chaser ? { also: [{ who: chaser, x: x + (x > 50 ? -3 : 3), y: y + 1, ms: 720 }] } : {}),
  };
}

export const whistleOf = (plan: ScenePlan): number =>
  plan.beats.findIndex((b) => b.kind === "freeze" && b.freeze === "restart" && b.snd === "whistle");

function wallBeat(
  wall: number,
  defenders: readonly ManId[],
  ballX: number,
  ballY: number,
  atk: boolean,
): SceneBeat | null {
  const n = Math.min(wall, defenders.length);
  if (n <= 0) return null;

  const y = atk ? ballY - WALL_OFF_Y : ballY + WALL_OFF_Y;
  const t = WALL_OFF_Y / Math.max(1, Math.abs(ballY - GOAL.line(atk)));
  const cx = ballX + (50 - ballX) * t;

  const step = SEP_MID * 1.01;
  const span = step * (n - 1);
  return {
    kind: "walk",
    wait: 620,
    say: `The wall goes up — ${n} of them, ten yards, and the referee walks it back.`,
    also: defenders.slice(0, n).map((who, i) => ({
      who,
      x: Math.max(4, Math.min(96, cx - span / 2 + i * step)),
      y,
      ms: 560,
    })),
  };
}

const SHORT_X = 6;

function toSpot(
  owner: ManId | null,
  taker: ManId,
  dead: DeadBall,
  x: number,
  y: number,
  say?: string,
): SceneBeat {
  if (!owner || owner === taker)
    return { kind: "carry", who: taker, x, y, ease: "settle", dead, wait: 520, say };
  return { kind: "pass", from: owner, to: taker, x, y, pace: "roll", dead, wait: 520, say };
}

function pricedVerdict(p: PossessionRecord, ours: boolean, label: string): SceneBeat[] {
  const box = p.box;
  if (!box) return [];
  const n = box.pipCount;
  return [
    { kind: "panelStrike", of10: n, blend: box.shownBlend, side: ours ? "you" : "them" },
    {
      kind: "gauge",
      stage: "strike",
      filled: n,
      drawn: box.drawnPip,
      pic: "strike",
      clutch: false,
      hope: ours,
      label: `${label} — ${n} OF 10`,
      wait: 900,
    },
  ];
}

function taking(p: PossessionRecord, ctx: SetPieceCtx, house: ManId): ManId {
  const { scorer } = p;
  if (!p.goal || !scorer) return house;
  return ctx.lattice.you.find((id) => wears(ctx.names[id], scorer)) ?? house;
}

function theirTaker(p: PossessionRecord, ctx: SetPieceCtx): ManId {
  const scored = rivalDot(p.scorer);
  if (scored) return scored;
  const zone = p.threats.find((t) => t.id === p.intent)?.zone;
  const lead = zone === "CENTRE" ? "striker" : zone === "LEFT" ? "winger" : "midfielder";
  return (zone && rivalDot(`the ${lead}`)) || ctx.lattice.carrier[ctx.lane];
}

function wideOf(x: number): number {
  return GOAL.x(x < 50 ? 36 : 64);
}

function penaltyBeats(
  p: PossessionRecord,
  pen: PenaltyRecord,
  ctx: SetPieceCtx,
  ours: boolean,
  owner: ManId | null,
): SceneBeat[] {
  const l = ctx.lattice;
  const atk = ours;
  const taker = ours ? taking(p, ctx, l.slotDot.st ?? l.scorerOrder[0]) : theirTaker(p, ctx);
  const gk = ours ? l.theirGK : l.yourGK;
  const spotY = GOAL.dy(atk, PEN_SPOT_Y);
  const dx = SPOT_X[pen.dive];

  const at = SPOT_X[pen.placement];
  const wide = !pen.goal && !pen.read;
  const gx = wide ? wideOf(at === 50 ? 100 - dx : at) : at;
  const out: SceneBeat[] = [];

  out.push(
    toSpot(
      owner,
      taker,
      "penalty",
      50,
      spotY,
      `PENALTY. ${ctx.nm(taker)} takes the ball and puts it on the spot.`,
    ),
  );
  out.push({
    kind: "freeze",
    freeze: "spot",
    focus: taker,
    wait: 820,
    say: `${ctx.nm(gk)} on his line. Nobody in the picture but these two.`,
    also: [{ who: gk, x: 50, y: GOAL.keepY(atk), ms: 520 }],
  });
  out.push(...pricedVerdict(p, ours, "THE SPOT KICK"));
  out.push({
    kind: "shot",
    who: taker,
    gx,
    gy: GOAL.line(atk),
    tier: "PLACED",
    ...(pen.goal ? { net: true } : {}),
    wait: 620,
    say: pen.goal
      ? `${ctx.nm(taker)} sends him the wrong way — ${pen.read ? "and he still could not reach it!" : "buried."}`
      : `${ctx.nm(taker)} strikes it — and ${pen.read ? `${ctx.nm(gk)} HAS READ IT` : "it goes wide of the post"}.`,
    ...(pen.goal ? { gflash: { you: atk, big: true } } : {}),
  });
  out.push({
    kind: "dive",
    gk,
    x: dx,
    y: GOAL.dy(atk, 3),
    family: pen.read ? "PARRY" : "GATHER",
    ...(pen.read && !pen.goal ? { gather: true } : {}),
    ...(pen.read ? {} : { wrong: true }),
    wait: 520,
  });
  if (pen.goal) {
    out.push({
      kind: "celebrate",
      who: taker,
      tier: 3,
      at: [50, spotY],
      ...(p.scorer
        ? { plate: { name: creditOf(p.scorer, ctx.names), poss: p.index, you: ours } }
        : {}),
      wait: 900,
    });
  }
  out.push(outcomeBeat(ours, pen.goal, pen.read ? "held" : "offtarget", "penalty"));
  return out;
}

function directBeats(
  p: PossessionRecord,
  fk: FreeKickRecord,
  ctx: SetPieceCtx,
  ours: boolean,
  owner: ManId | null,
): SceneBeat[] {
  const l = ctx.lattice;
  const atk = ours;
  const taker = ours
    ? taking(p, ctx, l.slotDot.am ?? l.slotDot.st ?? l.scorerOrder[0])
    : theirTaker(p, ctx);
  const gk = ours ? l.theirGK : l.yourGK;
  const ballX = l.laneX[ctx.lane] ?? 50;
  const ballY = GOAL.dy(atk, EDGE_Y);
  const defenders = (ours ? l.them : l.you).filter((id) => id !== gk);
  const out: SceneBeat[] = [];

  out.push(
    toSpot(
      owner,
      taker,
      "free-kick",
      ballX,
      ballY,
      `${ctx.nm(taker)} stands it up. He is going to shoot.`,
    ),
  );
  const wall = wallBeat(fk.wall, defenders, ballX, ballY, atk);
  if (wall) out.push(wall);
  out.push({
    kind: "freeze",
    freeze: "strike-pose",
    focus: taker,
    wait: 760,
    say: `${ctx.nm(gk)} sets his wall and steps across.`,
    also: [{ who: gk, x: 50 + (ballX - 50) * 0.25, y: GOAL.keepY(atk), ms: 460 }],
  });
  out.push(...pricedVerdict(p, ours, "THE FREE KICK"));

  const box = p.box;
  const gap = box ? box.drawnPip - box.pipCount : 9;
  const saved = gap <= 1;
  const gx = fk.goal
    ? GOAL.x(ballX >= 50 ? 44 : 56)
    : saved
      ? GOAL.x(ballX >= 50 ? 43 : 57)
      : wideOf(100 - ballX);
  out.push({
    kind: "shot",
    who: taker,
    gx,
    gy: GOAL.line(atk),
    tier: "PURE",
    curl: ballX >= 50 ? -0.85 : 0.85,
    ...(fk.goal ? { net: true } : {}),
    wait: 660,
    say: fk.goal
      ? `OVER THE WALL AND IN — ${ctx.nm(taker)} has bent it past ${ctx.nm(gk)}!`
      : saved
        ? `Over the wall — and ${ctx.nm(gk)} gets there.`
        : `Over the wall, and past the post.`,
    ...(fk.goal ? { gflash: { you: atk, big: true } } : {}),
  });
  out.push({
    kind: "dive",
    gk,
    x: gx > 50 ? GOAL.x(44) : GOAL.x(56),
    y: GOAL.dy(atk, 3),
    family: saved ? "TIP" : "PARRY",
    ...(fk.goal ? { wrong: true } : saved ? { gather: true } : { watch: true }),
    wait: 520,
  });
  if (fk.goal) {
    out.push({
      kind: "celebrate",
      who: taker,
      tier: 3,
      at: [ballX, ballY],
      ...(p.scorer
        ? { plate: { name: creditOf(p.scorer, ctx.names), poss: p.index, you: ours } }
        : {}),
      wait: 900,
    });
  }
  out.push(outcomeBeat(ours, fk.goal, saved ? "held" : "offtarget", "freekick"));
  return out;
}

function outcomeBeat(
  ours: boolean,
  goal: boolean,
  miss: "held" | "offtarget",
  mech: string,
): SceneBeat {
  const name = goal
    ? ours
      ? "goal"
      : "concede"
    : ours
      ? miss
      : miss === "held"
        ? "saved"
        : "theirmiss";
  return { kind: "outcome", outcome: name, mech };
}

function shiftSeams(seams: readonly SeamMark[], at: number, by: number): SeamMark[] {
  return seams.map((s) => (s.at >= at ? { at: s.at + by, rung: s.rung } : s));
}

function firstDivergence(a: readonly SceneBeat[], b: readonly SceneBeat[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++)
    if (JSON.stringify(a[i], told) !== JSON.stringify(b[i], told)) return i;
  return a.length === b.length ? -1 : n;
}

const told = (key: string, value: unknown): unknown =>
  key === "extra" || key === "clutch" || key === "clutchStamp" ? undefined : value;

function intoTheArea(
  before: readonly SceneBeat[],
  owner: ManId | null,
  ours: boolean,
): SceneBeat[] {
  let x: number | undefined;
  let y: number | undefined;
  for (const b of before)
    if (b.kind === "pass" || b.kind === "carry" || b.kind === "dribble" || b.kind === "deflect") {
      x = b.x ?? x;
      y = b.y ?? y;
    }
  if (!owner || x === undefined || y === undefined) return [];
  const off = ours ? y - 1 : 99 - y;
  if (off < AREA_Y - 1 && Math.abs(x - 50) < AREA_HALF_X - 1) return [];
  const half = AREA_HALF_X - 5;
  return [
    {
      kind: "carry",
      who: owner,
      x: Math.min(50 + half, Math.max(50 - half, x)),
      y: GOAL.dy(ours, Math.min(off, AREA_Y - 3)),
      snd: "kick",
      say: "—and INTO the area with it—",
      wait: 420,
    },
  ];
}

function outcomeAt(beats: readonly SceneBeat[]): number {
  for (let i = beats.length - 1; i >= 0; i--) if (beats[i].kind === "outcome") return i;
  return -1;
}

function strikePanelAt(beats: readonly SceneBeat[]): number {
  return beats.findIndex((b) => b.kind === "panelStrike");
}

export function stageSetPiece(p: PossessionRecord, plan: ScenePlan, ctx: SetPieceCtx): ScenePlan {
  const sp = setPieceOf(p);
  if (!sp) return plan;

  const ours = p.side === "you";
  const beats = plan.beats;

  const victim = ours
    ? (ctx.lattice.slotDot.st ?? ctx.lattice.scorerOrder[0])
    : sp.foul.offensive
      ? (ctx.lattice.slotDot.cb ?? ctx.lattice.you[1])
      : ctx.lattice.carrier[ctx.lane];

  const whistleAfter = (before: readonly SceneBeat[]): SceneBeat => {
    const lost = before.filter((b) => b.kind === "tackle" || b.kind === "cut").at(-1);
    const on =
      ours && sp.foul.offensive
        ? lost?.kind === "tackle"
          ? lost.vic
          : null
        : ownerAfter(before, ctx.owner);
    const side = ours || sp.foul.offensive ? ctx.lattice.you : ctx.lattice.them;
    const who = on && side.includes(on) ? on : victim;
    return whistle(sp.foul, who, ctx.nm(who), ours);
  };

  if (sp.foul.restart === null) {
    const over = outcomeAt(beats);
    if (over < 0) return plan;

    const won = beats[over - 2]?.kind;
    const hitClear = beats[over - 1]?.kind === "pass" && (won === "cut" || won === "tackle");
    const at = hitClear ? over - 1 : over;
    const before = beats.slice(0, at);
    const next = [...before, whistleAfter(before), ...beats.slice(at)];
    return { ...plan, beats: next, seams: shiftSeams(plan.seams, at, 1) };
  }

  if (sp.penalty) {
    const panel = strikePanelAt(beats);
    const at = panel >= 0 ? panel : outcomeAt(beats);
    if (at < 0) return plan;
    const owner = ownerAfter(beats.slice(0, at), ctx.owner);
    const before = [...beats.slice(0, at), ...intoTheArea(beats.slice(0, at), owner, ours)];
    const next = [
      ...before,
      whistleAfter(before),
      ...penaltyBeats(p, sp.penalty, ctx, ours, owner),
    ];
    return {
      ...plan,
      beats: next,
      seams: plan.seams.filter((s) => s.at <= at),
    };
  }

  if (sp.freeKick && sp.freeKick.choice === "delivery" && p.corner) {
    const contest = p.journey.duelWon
      ? -1
      : firstDivergence(
          beats,
          ctx.recompile({ ...p, journey: { ...p.journey, duelWon: true } }).beats,
        );
    const panel = strikePanelAt(beats);
    const at = contest >= 0 ? contest : panel >= 0 ? panel : outcomeAt(beats);
    if (at < 0) return plan;
    const owner = ownerAfter(beats.slice(0, at), ctx.owner);
    const staged = stageCornerBeats(p.corner, {
      atk: ours,
      lattice: ctx.lattice,
      nm: ctx.nm,
      names: ctx.names,
      lx: ctx.lattice.laneX[ctx.lane] ?? 50,
      clearTo: (ours ? ctx.lattice.them : ctx.lattice.you).filter(
        (id) => id !== (ours ? ctx.lattice.theirGK : ctx.lattice.yourGK),
      )[0],
      clearTo2: (ours ? ctx.lattice.them : ctx.lattice.you).filter(
        (id) => id !== (ours ? ctx.lattice.theirGK : ctx.lattice.yourGK),
      )[1],
      big: !!p.big,
    });
    const next: SceneBeat[] = [
      ...beats.slice(0, at),

      ...(contest >= 0 && owner ? [draggedOn(owner, ctx, ours)] : []),
      whistleAfter(beats.slice(0, at)),
    ];

    if (owner && owner !== staged.cast.taker)
      next.push({
        kind: "pass",
        from: owner,
        to: staged.cast.taker,
        pace: "roll",
        wait: 460,
        say: `${ctx.nm(staged.cast.taker)} is going to take it, and he wants it in the box.`,
      });
    next.push(...staged.beats);
    if (staged.goal)
      next.push({
        kind: "celebrate",
        who: staged.goal.who,
        tier: 3,
        at: [staged.goal.fx, staged.goal.fy],

        ...(p.scorer
          ? { plate: { name: creditOf(p.scorer, ctx.names), poss: p.index, you: ours } }
          : {}),
        wait: 900,
      });
    next.push({ kind: "outcome", ...staged.outcome });
    return { ...plan, beats: next, seams: plan.seams.filter((s) => s.at <= at) };
  }

  const cont = ctx.recompile({ ...p, journey: { ...p.journey, duelWon: true } });
  const cut = firstDivergence(beats, cont.beats);

  if (cut < 0) return plan;

  const met = beats.slice(0, cut);
  const runs = sp.freeKick ? ownerAfter(met, ctx.owner) : null;
  const fouled: SceneBeat[] = [...(runs ? [draggedOn(runs, ctx, ours)] : []), whistleAfter(met)];

  if (sp.freeKick && sp.freeKick.choice === "direct") {
    const owner = ownerAfter(met, ctx.owner);
    const next = [...met, ...fouled, ...directBeats(p, sp.freeKick, ctx, ours, owner)];
    return { ...plan, beats: next, seams: plan.seams.filter((s) => s.at <= cut) };
  }

  const inserted: SceneBeat[] = fouled;
  if (sp.freeKick && sp.freeKick.choice === "short") {
    const l = ctx.lattice;
    const gk = ours ? l.theirGK : l.yourGK;
    const defenders = (ours ? l.them : l.you).filter((id) => id !== gk);
    const ballX = l.laneX[ctx.lane] ?? 50;
    const ballY = GOAL.dy(ours, EDGE_Y);

    const him = ownerAfter(beats.slice(0, cut), ctx.owner) ?? victim;
    const near = ours
      ? [l.slotDot.am, l.slotDot.dm, l.slotDot.st]
      : [l.carrier.CENTRE, l.carrier.LEFT, l.carrier.EDGE];
    const mate = near.find((id) => id && id !== him) ?? him;
    inserted.push({ ...toSpot(him, mate, "free-kick", ballX, ballY), wait: 420 });
    const wall = wallBeat(sp.freeKick.wall, defenders, ballX, ballY, ours);
    if (wall) inserted.push(wall);
    inserted.push({
      kind: "pass",
      from: mate,
      to: him,
      x: ballX + (ballX < 50 ? -SHORT_X : SHORT_X),
      y: ballY,
      snd: "kick",
      wait: 640,
      say: "…and they go SHORT. Round the wall, and the box is open again.",
    });
  } else {
    inserted.push({
      kind: "freeze",
      freeze: "restart",
      focus: null,
      wait: 560,
      say: "Quick free kick — taken before anybody has set, and the move is still alive.",
    });
  }

  const next = [...beats.slice(0, cut), ...inserted, ...cont.beats.slice(cut)];
  return {
    ...cont,
    beats: next,
    seams: shiftSeams(cont.seams, cut, inserted.length),
  };
}

export function laneOfTell(threats: readonly { id: string; zone: string }[], tell: string): Lane {
  const zone = threats.find((t) => t.id === tell)?.zone;
  return zone === "LEFT" || zone === "EDGE" ? zone : "CENTRE";
}

function laneOfCompiled(record: PossessionRecord): Lane {
  return record.attack ? laneOfAttack(record) : laneOfTell(record.threats, record.intent);
}

export function compileScene(record: PossessionRecord, ctx: PlanCtx): ScenePlan {
  const compile = (p: PossessionRecord): ScenePlan =>
    p.attack ? planAttack(p, ctx) : planDefend(p, ctx);
  const lattice = ctx.book.lattice;
  const plan = stageSetPiece(record, compile(record), {
    lattice,
    nm: (id) => ctx.names[id] ?? lattice.roleWord[id] ?? id,
    names: ctx.names,
    lane: laneOfCompiled(record),
    owner: ctx.owner,
    recompile: compile,
  });
  return cheered(called(plan, record), record.side === "you", ctx);
}

function called(plan: ScenePlan, record: PossessionRecord): ScenePlan {
  const sp = setPieceOf(record);
  if (!sp || sp.foul.offensive || sp.foul.restart === null || record.journey.duelWon !== false)
    return plan;

  const spun = plan.beats.some((b) => b.kind === "gauge" && b.stage === "duel");
  const beats = plan.beats.map((b) => {
    if (b.kind === "gauge" && b.stage === "duel")
      return { ...b, foul: true as const, clutch: false, clutchStamp: null };
    return spun && b.kind === "freeze" && b.call ? { ...b, call: undefined } : b;
  });
  return { ...plan, beats };
}

function cheered(plan: ScenePlan, atk: boolean, ctx: PlanCtx): ScenePlan {
  const at = plan.beats.findIndex((b) => b.kind === "celebrate");
  const goal = plan.beats[at];
  if (goal?.kind !== "celebrate" || goal.also) return plan;
  const { lattice } = ctx.book;
  const shot = plan.beats
    .slice(0, at)
    .reverse()
    .find((b) => b.kind === "shot");
  const spot = wheelSpot(atk, goal.at[0] === 50 && shot?.kind === "shot" ? shot.gx : goal.at[0]);
  const also = castMob({
    lattice,
    board: advanceBoard(ctx.board, plan.beats.slice(0, at), lattice, { recovered: false }),
    atk,
    scorer: goal.who,
    at: spot,
    count: MOB_SIZE[goal.tier],
  });
  const beats = [...plan.beats];
  beats[at] = { ...goal, at: spot, ms: 900, also, slump: atk ? lattice.theirGK : lattice.yourGK };
  return { ...plan, beats };
}
