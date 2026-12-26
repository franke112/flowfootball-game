import type { CornerBeatRecord, CornerRecord } from "@flowfootball/core";
import type { GoalFlash, ManId, SaveFamily, SceneBeat } from "./beats";
import { rivalDot, wears } from "./cast";
import { bigOne } from "./crescendo";
import { GOAL, RECOV_CAP } from "./geometry";
import type { Lattice } from "./patterns/types";

export const CORNER_LANE_OFFSET = 7;

export const DELIVERY_DEPTH = 5.5;

export const FLAG_INSET = 4;

export const WIDE_KICK = { inset: 9, depth: 18 } as const;

export const CORNER_FAMILIES = ["CLAIM", "PUNCH"] as const satisfies readonly SaveFamily[];

export function familyGathers(f: SaveFamily): boolean {
  return f === "CLAIM" || f === "GATHER" || f === "BLOCK";
}

export interface CornerCast {
  readonly taker: ManId;
  readonly first: ManId;
  readonly second: ManId;
}

export interface CornerCtx {
  readonly atk: boolean;
  readonly lattice: Lattice;

  readonly nm: (id: ManId) => string;

  readonly names: Readonly<Record<ManId, string>>;

  readonly lx: number;

  readonly clearTo: ManId;
  readonly clearTo2: ManId;

  readonly big: boolean;
}

export interface CornerStaging {
  readonly beats: SceneBeat[];

  readonly goal: {
    readonly who: ManId;
    readonly fx: number;
    readonly fy: number;
    readonly n: number;
    readonly clutch: boolean;
  } | null;

  readonly outcome: { readonly outcome: string; readonly mech: string };

  readonly cast: CornerCast;
}

function tail(s: string): string {
  const parts = s.trim().split(/\s+/);
  return (parts[parts.length - 1] ?? "").toLowerCase();
}

function dotFor(
  want: string | null,
  side: readonly ManId[],
  fallbacks: readonly ManId[],
  ctx: CornerCtx,
  taken: ReadonlySet<ManId>,
): ManId {
  const gks = new Set([ctx.lattice.yourGK, ctx.lattice.theirGK]);
  const free = (id: ManId): boolean => !taken.has(id) && !gks.has(id);

  const theirs = rivalDot(want);
  if (theirs && side.includes(theirs) && free(theirs)) return theirs;
  if (want) {
    const w = tail(want);

    for (const id of side) if (free(id) && wears(ctx.names[id], want)) return id;
    for (const id of side)
      if (
        free(id) &&
        (tail(ctx.names[id] ?? "") === w || tail(ctx.lattice.roleWord[id] ?? "") === w)
      )
        return id;
  }
  for (const id of fallbacks) if (free(id)) return id;
  for (const id of side) if (free(id)) return id;
  return side[side.length - 1];
}

export function cornerCast(c: CornerRecord, ctx: CornerCtx): CornerCast {
  const l = ctx.lattice;
  const side = ctx.atk ? l.you : l.them;
  const slot = (k: string): ManId[] => (l.slotDot[k] ? [l.slotDot[k]] : []);
  const mine = ctx.atk;
  const takerPool = mine
    ? [...slot("wg"), ...slot("am"), ...slot("w"), ...slot("dm")]
    : side.filter((id) => /wing|mid/.test(l.roleWord[id] ?? ""));
  const arriverPool = mine
    ? [...slot("cb"), ...slot("cb2"), ...slot("cb3"), ...slot("fb"), ...slot("fb2"), ...slot("st")]
    : side.filter((id) => /back|half|strik/.test(l.roleWord[id] ?? ""));
  const taken = new Set<ManId>();

  const twice = c.taker !== null && [c.first.arriver, c.second?.arriver].includes(c.taker);
  const header = twice && c.taker ? dotFor(c.taker, side, arriverPool, ctx, taken) : null;
  if (header) taken.add(header);
  const taker = dotFor(twice ? null : c.taker, side, takerPool, ctx, taken);
  if (header) taken.delete(header);
  taken.add(taker);
  const first = dotFor(c.first.arriver, side, arriverPool, ctx, taken);
  taken.add(first);
  const second = dotFor(c.second?.arriver ?? null, side, arriverPool, ctx, taken);
  return { taker, first, second };
}

function laneX(target: CornerBeatRecord["target"], flagX: number): number {
  if (target === "centre") return 50;
  const nearSide = flagX > 50 ? 1 : -1;
  const sign = target === "near" ? nearSide : -nearSide;
  return 50 + sign * CORNER_LANE_OFFSET;
}

const SWING: Record<CornerRecord["delivery"], string> = {
  inswing: "swung in, curling AT the keeper",
  outswing: "hung up and away from the keeper",
  short: "clipped in short of the keeper",
};

const TARGET_WORD: Record<CornerBeatRecord["target"], string> = {
  near: "the near post",
  centre: "the penalty spot",
  far: "the far post",
};

function terminalOutcome(
  o: CornerBeatRecord["outcome"],
  atk: boolean,
): { outcome: string; mech: string } {
  if (o === "goal") return { outcome: atk ? "goal" : "concede", mech: "corner-header" };
  if (o === "claim") return { outcome: atk ? "held" : "saved", mech: "claim" };
  if (o === "punch") return { outcome: atk ? "blockedout" : "block", mech: "punch" };
  return { outcome: atk ? "blockedout" : "block", mech: "cleared" };
}

function packBox(cast: CornerCast, c: CornerRecord, flagX: number, atk: boolean) {
  const y = GOAL.dy(atk, DELIVERY_DEPTH);
  const runs = [{ who: cast.first, x: laneX(c.first.target, flagX), y, ms: 620 }];
  if (c.second)
    runs.push({ who: cast.second, x: laneX(c.second.target, flagX), y: y + 3, ms: 620 });
  return runs;
}

function beatOf(
  b: CornerBeatRecord,
  which: "first" | "second",
  cast: CornerCast,
  c: CornerRecord,
  ctx: CornerCtx,
  flagX: number,
): { beats: SceneBeat[]; goal: CornerStaging["goal"]; outcome: CornerStaging["outcome"] } {
  const atk = ctx.atk;
  const out: SceneBeat[] = [];
  const who = which === "first" ? cast.first : cast.second;
  const gk = atk ? ctx.lattice.theirGK : ctx.lattice.yourGK;
  const gkNm = ctx.nm(gk);
  const tx = laneX(b.target, flagX);
  const ty = GOAL.dy(atk, DELIVERY_DEPTH);
  const n = b.pipCount;

  out.push({
    kind: "freeze",
    freeze: "cross-flight",
    focus: "flight",
    wait: 700,
    say:
      which === "first"
        ? `…HELD OVER THE SIX-YARD BOX. ${ctx.nm(who)} has got across his man at ${TARGET_WORD[b.target]}${b.claimed ? `, and ${gkNm} has come for it` : `, and ${gkNm} has stayed on his line`}.`
        : `…and it drops. ${ctx.nm(who)} is second to it, six yards out.`,
  });
  out.push({
    kind: "gauge",
    stage: "corner",
    filled: n,
    drawn: b.drawnPip,
    pic: "strike",
    clutch: b.outcome === "goal" && n <= 2,
    hope: atk,
    label: `${which === "first" ? "THE DELIVERY" : "THE SECOND BALL"} — ${n} OF 10`,
    wait: 900,
  });
  if (which === "first") out.push({ kind: "flightResume", wait: 300 });

  if (b.outcome === "goal") {
    const gx = GOAL.x(tx > 50 ? 56 : 44);

    const gflash: GoalFlash = {
      you: atk,
      big: bigOne({ atk, big: ctx.big, n, clutch: b.outcome === "goal" && n <= 2 }),
    };
    out.push({
      kind: "shot",
      who,
      gx,
      gy: GOAL.line(atk),
      tier: "PLACED",
      net: true,
      gflash,
      wait: 620,
      say: atk
        ? `${ctx.nm(who)} RISES — and heads it past ${gkNm}! From the corner!`
        : `…and ${ctx.nm(who)} gets ABOVE everybody. Past ${gkNm}, off the set piece.`,
    });
    out.push({
      kind: "dive",
      gk,
      x: gx > 50 ? GOAL.x(44) : GOAL.x(56),
      y: GOAL.dy(atk, 3),
      wrong: true,
      close: true,
      wait: 380,
    });
    return {
      beats: out,
      goal: { who, fx: tx, fy: ty, n, clutch: n <= 2 },
      outcome: terminalOutcome("goal", atk),
    };
  }

  if (b.outcome === "claim") {
    out.push({
      kind: "dive",
      gk,
      x: tx,
      y: GOAL.dy(atk, 4),
      family: "CLAIM",
      gather: true,
      ms: 260,
      wait: 700,
      say: atk
        ? `…and ${gkNm} COMES AND TAKES IT. Straight out of the air, both hands.`
        : `…and ${gkNm} claims it out of the sky. That is his, and nobody argues.`,
    });
    return { beats: out, goal: null, outcome: terminalOutcome("claim", atk) };
  }

  if (b.outcome === "punch") {
    out.push({
      kind: "dive",
      gk,
      x: tx,
      y: GOAL.dy(atk, 4),
      family: "PUNCH",
      ms: 240,
      wait: 560,
      say: atk
        ? `…${gkNm} cannot hold that — he PUNCHES, one fist, as far as he can send it.`
        : `…${gkNm} goes through the crowd and PUNCHES it clear.`,
    });
    out.push({
      kind: "deflect",
      off: gk,
      to: ctx.clearTo,
      x: tx > 50 ? tx - 16 : tx + 16,
      y: GOAL.dy(atk, 22),
      snd: "thunk",
      wait: 620,
      say: atk
        ? "—and it is gone, out to the edge, and their line steps up behind it."
        : `—and ${ctx.nm(ctx.clearTo)} is first to the drop. The set piece is survived.`,
    });
    return { beats: out, goal: null, outcome: terminalOutcome("punch", atk) };
  }

  if (b.outcome === "second") {
    out.push({
      kind: "deflect",
      off: who,
      to: cast.second,
      x: laneX(c.second?.target ?? "centre", flagX),
      y: GOAL.dy(atk, DELIVERY_DEPTH + 3),
      wait: 520,
      say: atk
        ? `${ctx.nm(who)} gets a head to it — NOT cleanly, and it drops in the six-yard box…`
        : `${ctx.nm(who)} nods it down, and it is still alive in there…`,
    });
    return { beats: out, goal: null, outcome: terminalOutcome("clearance", atk) };
  }

  out.push({
    kind: "deflect",
    off: ctx.clearTo,
    to: ctx.clearTo2,
    x: tx > 50 ? tx - 14 : tx + 14,
    y: GOAL.dy(atk, 20),
    snd: "thunk",
    wait: 640,
    say: atk
      ? `…and ${ctx.nm(ctx.clearTo)} attacks it first. Headed away, and the corner is gone.`
      : `…and ${ctx.nm(ctx.clearTo)} climbs above him. HEADED CLEAR — you survive the set piece.`,
  });
  return { beats: out, goal: null, outcome: terminalOutcome("clearance", atk) };
}

export function stageCornerBeats(c: CornerRecord, ctx: CornerCtx): CornerStaging {
  const atk = ctx.atk;
  const cast = cornerCast(c, ctx);
  const eleven = ctx.lattice.you.length > 7;
  const wide = c.from === "wide";
  const inset = wide ? WIDE_KICK.inset : FLAG_INSET;
  const flagX = ctx.lx >= 50 ? 100 - inset : inset;
  const beats: SceneBeat[] = [];

  beats.push({
    kind: "carry",
    who: cast.taker,
    x: flagX,
    y: wide ? GOAL.dy(atk, WIDE_KICK.depth) : GOAL.line(atk),
    ease: "settle",
    wait: 560,
    snd: "whistle",
    say: wide
      ? `${ctx.nm(cast.taker)} stands over it on the touchline. They are going to swing this one in.`
      : `CORNER. ${ctx.nm(cast.taker)} takes it, and the box fills up behind him.`,
    also: packBox(cast, c, flagX, atk).map((r) => (eleven ? { ...r, ms: RECOV_CAP } : r)),

    ...(eleven ? { dead: "corner" as const, ms: RECOV_CAP } : {}),
  });

  beats.push({
    kind: "freeze",
    freeze: "delivery",
    focus: cast.taker,
    wait: 660,
    say: `${SWING[c.delivery].replace(/^./, (m) => m.toUpperCase())} — ${ctx.nm(cast.first)} is the one they are looking for.`,
  });

  beats.push({
    kind: "flightHold",
    from: cast.taker,
    to: cast.first,
    x: laneX(c.first.target, flagX),
    y: GOAL.dy(atk, DELIVERY_DEPTH),
    air: true,
    cross: true,
    wait: 520,
    say: `In it comes, ${SWING[c.delivery]}…`,
  });

  const first = beatOf(c.first, "first", cast, c, ctx, flagX);
  beats.push(...first.beats);
  if (c.first.outcome !== "second" || !c.second)
    return { beats, goal: first.goal, outcome: first.outcome, cast };

  const second = beatOf(c.second, "second", cast, c, ctx, flagX);
  beats.push(...second.beats);
  return { beats, goal: second.goal, outcome: second.outcome, cast };
}
