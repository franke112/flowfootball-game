import type { CarryBeat, DeflectBeat, DiveBeat, ManId, PassBeat, ShotBeat } from "../../beats";
import { GOAL, clampGoal } from "../../geometry";
import type { BankGoalVariant, Scope } from "../types";
import { boxRuns } from "../write";
import { otherBack, secondForward } from "./cast";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const dive = (b: Omit<DiveBeat, "kind">): DiveBeat => ({ kind: "dive", ...b });
const shot = (b: Omit<ShotBeat, "kind">): ShotBeat => ({ kind: "shot", ...b });
const deflect = (b: Omit<DeflectBeat, "kind">): DeflectBeat => ({ kind: "deflect", ...b });

const runs = (o: Scope, ...ex: ManId[]) =>
  boxRuns(o.lattice, true).filter((r) => !ex.includes(r.who));

function otherThan(o: Scope, want: ManId, not: readonly ManId[]): ManId {
  if (!not.includes(want)) return want;
  const keepers = [o.lattice.yourGK, o.lattice.theirGK];
  for (const id of o.lattice.you) if (!not.includes(id) && !keepers.includes(id)) return id;
  return want;
}

export const BANKGOAL_11V11: readonly BankGoalVariant[] = [
  {
    key: "bank",
    beats(o, flash) {
      const wide: ManId = "y_wg";

      const tgt: ManId = o.fin === wide ? "y_st" : o.fin;
      o.beats.push(
        pass({
          from: o.start,
          to: wide,
          x: Math.max(13, o.lx - 20),
          y: 30,
          snd: "kick",
          say: `No risk — out wide to ${o.nm(wide)}…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: wide,
          x: Math.max(11, o.lx - 22),
          y: 24,
          ms: 520,
          say:
            o.arr < 0
              ? "…he won't get any further — the early cross…"
              : "…to the byline — the cross…",
          wait: 600,
          also: runs(o, wide, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: wide,
          to: tgt,
          x: 47,
          y: 15,
          air: true,
          cross: true,
          snd: "kick",
          say: "…hanging…",
          wait: 700,
        }),
      );
      o.beats.push(
        shot({
          who: tgt,
          gx: clampGoal(o.lx),
          gy: GOAL.LINE_T,
          net: true,
          tier: "PLACED",
          post: GOAL.onPost(clampGoal(o.lx)),
          gflash: flash,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: GOAL.x(56),
          y: GOAL.dy(true, 3),
          wrong: true,
          close: true,
        }),
      );
      return { x: 47, y: 15 };
    },
  },

  {
    key: "bank-goal-deflected-in",
    beats(o, flash) {
      const wide: ManId = "y_wg";
      const tgt = otherThan(o, o.fin === wide ? secondForward(o, [wide]) : o.fin, [wide]);

      const nick = o.lattice.tackler[o.lane] ?? o.lattice.them[1];
      o.beats.push(
        pass({
          from: o.start,
          to: wide,
          x: Math.max(14, o.lx - 16),
          y: 28,
          snd: "kick",
          say: `The percentage ball — ${o.nm(wide)} takes it wide, no gamble in it…`,
          wait: 540,
        }),
      );
      o.beats.push(
        carry({
          who: wide,
          x: Math.max(16, o.lx - 12),
          y: 21,
          ms: 480,
          say:
            o.arr < 0
              ? "…and hits it LOW from out there, just keeping it alive…"
              : "…and squares it LOW across the edge, just keeping it alive…",
          wait: 520,
          also: runs(o, wide, tgt),
        }),
      );
      o.beats.push(
        deflect({
          off: nick,
          to: tgt,
          x: 44,
          y: 13,
          snd: "thunk",
          say: `…OFF ${o.nm(nick)}'s boot — and it loops. ${o.nm(tgt)} is under it…`,
          wait: 620,
        }),
      );
      o.beats.push(
        shot({
          who: tgt,
          gx: clampGoal(44),
          gy: GOAL.LINE_T,
          net: true,
          tier: "SCUFFED",
          post: GOAL.onPost(clampGoal(44)),
          gflash: flash,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: GOAL.x(52),
          y: GOAL.dy(true, 2),
          watch: true,
          say: "…and their keeper never moved. He'd set himself for the pass.",
        }),
      );
      return { x: 44, y: 13 };
    },
  },

  {
    key: "bank-goal-clipped-far-post",

    ok: (f) => !f.picked,
    beats(o, flash) {
      const off = [o.start, o.fin];
      const back = otherThan(o, otherBack(o, off), off);
      const tgt = otherThan(o, o.fin, [back]);
      o.beats.push(
        pass({
          from: o.start,
          to: back,
          snd: "kick",
          say: `Nothing forced — back to ${o.nm(back)}, who has time…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: back,
          to: tgt,
          x: 57,
          y: 12,
          air: true,
          cross: true,
          snd: "kick",
          say: `…and he CLIPS it long, right to the back post. ${o.nm(tgt)} is climbing…`,
          wait: 760,
          also: runs(o, back, tgt),
        }),
      );
      o.beats.push(
        shot({
          who: tgt,
          gx: clampGoal(57),
          gy: GOAL.LINE_T,
          net: true,
          tier: "PLACED",
          post: GOAL.onPost(clampGoal(57)),
          gflash: flash,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: GOAL.x(44),
          y: GOAL.dy(true, 4),
          wrong: true,
          say: "…HEADED DOWN, under the bar. Their keeper came and never got there.",
        }),
      );
      return { x: 57, y: 12 };
    },
  },

  {
    key: "bank-goal-walked-in",

    ok: (f) => !f.deep && !f.picked,
    beats(o, flash) {
      const wall = otherThan(o, secondForward(o, [o.fin]), [o.fin]);
      const tgt = otherThan(o, o.fin, [wall]);
      o.beats.push(
        pass({
          from: o.start,
          to: tgt,
          x: 53,
          y: 22,
          snd: "kick",
          say: `Kept simple — into ${o.nm(tgt)} at the top of the box…`,
          wait: 540,
          also: runs(o, tgt, wall),
        }),
      );
      o.beats.push(
        pass({
          from: tgt,
          to: wall,
          x: 45,
          y: 19,
          snd: "kick",
          flick: true,
          say: `…a little one-two with ${o.nm(wall)}, walking pace…`,
          wait: 420,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: GOAL.x(50),
          y: GOAL.dy(true, 7),
          say: `…${o.gkT} comes OUT to close the angle…`,
          wait: 380,
        }),
      );
      o.beats.push(
        pass({
          from: wall,
          to: tgt,
          x: 43,
          y: 14,
          snd: "kick",
          say: "…and the return is slid back inside him. Nobody home.",
          wait: 460,
        }),
      );
      o.beats.push(
        shot({
          who: tgt,
          gx: clampGoal(43),
          gy: GOAL.LINE_T,
          net: true,
          tier: "PLACED",
          post: GOAL.onPost(clampGoal(43)),
          gflash: flash,
        }),
      );
      return { x: 43, y: 14 };
    },
  },
];
