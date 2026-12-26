import type { CarryBeat, ManId, PassBeat, SayBeat } from "../../beats";
import type { FoldVariant, Scope } from "../types";
import { farRail, otherBack, screener } from "./cast";

const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });

function otherThan(o: Scope, want: ManId, not: readonly ManId[]): ManId {
  if (!not.includes(want)) return want;
  const keepers = [o.lattice.yourGK, o.lattice.theirGK];
  for (const id of o.lattice.you) if (!not.includes(id) && !keepers.includes(id)) return id;
  return want;
}

function at(o: Scope, id: ManId): { x: number; y: number } {
  const spot = o.board[id];
  if (spot) return { x: spot.x, y: spot.y };
  const a = o.lattice.anchors[id];
  return { x: a?.[0] ?? 50, y: a?.[1] ?? 70 };
}

export const FOLD_11V11: readonly FoldVariant[] = [
  {
    key: "recycle",
    beats(o) {
      o.beats.push(
        say({
          line: "…and the look isn't there. The hand was thin — no gamble tonight.",
          wait: 640,
        }),
      );
      o.beats.push(
        pass({
          from: o.start,
          to: otherThan(o, "y_dm", [o.start]),
          say: "Worked back around. Shape kept, cards saved.",
          wait: 560,
        }),
      );
    },
  },

  {
    key: "fold-home-to-keeper",
    beats(o) {
      const back = otherThan(o, otherBack(o, [o.start]), [o.start]);
      const gk = o.lattice.yourGK;
      o.beats.push(
        say({ line: "Nothing on. Heads go down and the ball goes backwards.", wait: 600 }),
      );
      o.beats.push(
        pass({
          from: o.start,
          to: back,
          snd: "kick",
          say: `Square to ${o.nm(back)}, who has even less…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: back,
          to: gk,
          snd: "kick",
          say: `…and all the way home to ${o.gkY}. That is the possession spent.`,
          wait: 620,
        }),
      );
    },
  },

  {
    key: "fold-switch-shelved",
    beats(o) {
      const rail = otherThan(o, farRail(o, [o.start]), [o.start]);
      const spot = at(o, rail);
      o.beats.push(say({ line: "They've shut the middle. So — the long way round.", wait: 560 }));
      o.beats.push(
        pass({
          from: o.start,
          to: rail,
          air: true,
          snd: "kick",
          say: `Switched right across to ${o.nm(rail)}…`,
          wait: 680,
        }),
      );
      o.beats.push(
        carry({
          who: rail,
          x: spot.x,
          y: Math.min(88, spot.y + 5),
          ms: 560,
          say: "…and there is nobody ahead of him. He stands on it. Cards saved.",
          wait: 580,
        }),
      );
    },
  },

  {
    key: "fold-turned-away",
    beats(o) {
      const scr = otherThan(o, screener(o, [o.start]), [o.start]);
      const spot = at(o, o.start);
      o.beats.push(
        carry({
          who: o.start,
          x: spot.x,
          y: Math.min(88, spot.y + 4),
          ms: 480,
          ease: "m",
          say: `${o.nm(o.start)} is closed down — he shields it, and turns away.`,
          wait: 560,
        }),
      );
      o.beats.push(
        pass({
          from: o.start,
          to: scr,
          say: `Back to ${o.nm(scr)} with his back to their goal. The hand stays in the hand.`,
          wait: 560,
        }),
      );
    },
  },
];
