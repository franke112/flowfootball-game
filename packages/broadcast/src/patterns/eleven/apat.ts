import type { CarryBeat, DeflectBeat, DribbleBeat, ManId, PassBeat, SayBeat } from "../../beats";
import { pDraw } from "../select";
import type { AttackPattern, Scope } from "../types";
import { arrWord, boxRuns, ch, flow } from "../write";
import {
  backLine,
  farRail,
  farWide,
  lineRuns,
  midLine,
  otherBack,
  pickMan,
  secondEngine,
  secondForward,
  theirOtherBack,
} from "./cast";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const dribble = (b: Omit<DribbleBeat, "kind">): DribbleBeat => ({ kind: "dribble", ...b });
const deflect = (b: Omit<DeflectBeat, "kind">): DeflectBeat => ({ kind: "deflect", ...b });
const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });

const runs = (o: Scope, ex1?: ManId, ex2?: ManId) => boxRuns(o.lattice, true, ex1, ex2);

const apart = (pick: ManId, taken: readonly ManId[], alt: ManId): ManId =>
  taken.includes(pick) ? alt : pick;

export const APAT_11V11: readonly AttackPattern[] = [
  {
    key: "byline-header",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_st",
    dx: (o) => (o.lane === "CENTRE" ? 34 : o.lx),
    approach(o) {
      flow(o, "y_cb", "y_fb", "Out of the back — down the left channel…", null, null, 101);
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} hugs the touchline…`, 16, 50, true);
      if (o.arr < 1)
        o.beats.push({
          kind: "bobble",
          who: "y_wg",
          say: "a heavy touch — gathered again.",
          wait: 700,
        });
      ch(o, "y_wg", "y_st", `…inside to ${o.nm("y_st")} — ${arrWord(o.arr)}…`, o.dxv, 44);
    },
    entry(o) {
      const near = secondForward(o, ["y_am", o.fin]);

      const crosser = o.fin === "y_wg" ? "y_fb" : "y_wg";
      o.beats.push(
        pass({
          from: "y_st",
          to: crosser,
          x: 13,
          y: 26,
          snd: "kick",
          say: `Released — ${o.nm(crosser)} flies down the outside…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: crosser,
          x: 10,
          y: 9,
          ms: 620,
          say: `…to the BYLINE — and ${o.nm(near)} ATTACKS the near post…`,
          wait: 640,
          also: [
            { who: near, x: 43, y: 8, ms: 720 },
            ...(o.fin === "y_wg" ? [{ who: "y_wg", x: 51, y: 8, ms: 840 }] : []),
            ...runs(o, crosser, o.fin),
          ],
        }),
      );
      return {
        who: o.fin,
        cross: { from: crosser, air: true, say: "…the cross HANGS—" },
        fx: o.lx > 40 ? 48 : o.lx + 6,
        fy: 7,
        fin: pDraw(o.seed, o.index, 201) % 2 ? "header" : "volley",
      };
    },
  },
  {
    key: "early-cross",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_wg",
    dx: () => 19,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Settled, then quick — the screen turns it…", null, null, 103);
      ch(o, "y_dm", "y_fb", `…${o.nm("y_fb")} advances up the rail…`, 15, 58);
      ch(o, "y_fb", "y_wg", `…early to ${o.nm("y_wg")} — ${arrWord(o.arr)}…`, 18, 46);
    },
    entry(o) {
      const back = farRail(o, ["y_fb", o.fin]);

      if (o.fin === "y_wg") {
        o.beats.push(
          pass({
            from: "y_wg",
            to: "y_fb",
            x: 12,
            y: 26,
            snd: "kick",
            say: `…he lets ${o.nm("y_fb").toUpperCase()} go OUTSIDE and takes the inside lane himself…`,
            wait: 480,
            also: [{ who: "y_wg", x: 47, y: 10, ms: 840 }],
          }),
        );
        o.beats.push(
          carry({
            who: "y_fb",
            x: 11,
            y: 21,
            ms: 480,
            say: `…and the EARLY ball is ON from the rail, ${o.nm(back)} at the back post…`,
            wait: 540,
            also: [{ who: back, x: 64, y: 11, ms: 780 }, ...runs(o, "y_fb", o.fin)],
          }),
        );
        return {
          who: "y_wg",
          cross: { from: "y_fb", air: true, say: "…the EARLY ball, in behind them all—" },
          fx: 47,
          fy: 9,
          fin: pDraw(o.seed, o.index, 229) % 2 ? "volley" : "header",
        };
      }
      o.beats.push(
        carry({
          who: "y_wg",
          x: 15,
          y: 28,
          ms: 520,
          say: `…no waiting — he looks up EARLY, and ${o.nm(back)} is already flying in at the BACK post…`,
          wait: 560,
          also: [{ who: back, x: 64, y: 11, ms: 780 }, ...runs(o, "y_wg", o.fin)],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", air: true, say: "…the EARLY ball, in behind them all—" },
        fx: o.lx > 40 ? 50 : o.lx + 8,
        fy: 8,
        fin: pDraw(o.seed, o.index, 203) % 2 ? "volley" : "header",
      };
    },
  },
  {
    key: "cutin-lowcross",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_wg",
    dx: () => 18,

    approach(o) {
      const inside = secondEngine(o, ["y_am"]);
      ch(o, "y_cb", "y_fb", "Down the left again…", 16, 62);
      ch(o, "y_fb", inside, `…in to ${o.nm(inside)}, one touch…`, 36, 58, true);
      ch(
        o,
        inside,
        "y_wg",
        `…and BACK out — ${o.nm("y_wg")} takes it wide, facing in — ${arrWord(o.arr)}…`,
        18,
        46,
        true,
      );
    },
    entry(o) {
      const farPost = pickMan(o, ["y_st2", "y_wg2", "y_am"], [o.fin]);
      const late = secondEngine(o, ["y_am", o.fin]);
      o.beats.push(
        dribble({
          who: "y_wg",
          past: o.tk,
          x: 30,
          y: 20,
          snd: "kick",
          wait: 780,
          say: `He CUTS INSIDE — ${o.nm(o.tk)} can't turn — he's past him!`,
        }),
      );

      if (o.fin === "y_wg")
        return {
          who: "y_wg",
          fx: 32,
          fy: 18,
          fin: "curler",
          set: "…and he is NOT crossing this — he opens his body for the far corner…",
        };
      o.beats.push(
        carry({
          who: "y_wg",
          x: 34,
          y: 14,
          ms: 420,
          say: `…low cross coming — ${o.nm(farPost)} at the far post, ${o.nm(late)} LATE behind them…`,
          wait: 520,
          also: [
            { who: farPost, x: 60, y: 8, ms: 740 },
            { who: late, x: 51, y: 16, ms: 800 },
            ...runs(o, "y_wg", o.fin),
          ],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…the LOW ball, FIZZED across the six-yard line—" },
        fx: o.lx > 40 ? 48 : o.lx + 8,
        fy: 9,
        fin: pDraw(o.seed, o.index, 207) % 2 ? "smash" : "first",
      };
    },
  },
  {
    key: "overlap-cutback",
    ok: (f) => !f.brk && !f.big && f.lane !== "LEFT",
    drv: "y_wg",
    dx: () => 21,
    approach(o) {
      ch(
        o,
        "y_cb",
        "y_wg",
        `Straight into ${o.nm("y_wg")}'s feet — and look at ${o.nm("y_fb").toUpperCase()} GO, overlapping outside…`,
        23,
        48,
      );
    },
    entry(o) {
      const back = farRail(o, ["y_fb", o.fin]);

      if (o.fin === "y_fb") {
        o.beats.push(
          carry({
            who: "y_wg",
            x: 11,
            y: 10,
            ms: 640,
            say: `…${o.nm("y_wg")} goes outside HIM instead, all the way to the byline — and ${o.nm("y_fb").toUpperCase()} keeps coming…`,
            wait: 640,
            also: [{ who: "y_fb", x: 47, y: 14, ms: 880 }, ...runs(o, "y_wg", o.fin)],
          }),
        );
        return {
          who: "y_fb",
          cross: { from: "y_wg", say: "…pulled BACK into his stride—" },
          fx: o.lane === "EDGE" ? 58 : 49,
          fy: 13,
          fin: "smash",
        };
      }
      o.beats.push(
        carry({
          who: "y_wg",
          x: 14,
          y: 16,
          ms: 600,
          say: `…${o.nm("y_wg")} holds it, holds it — the OVERLAP is on, and ${o.nm(back)} fills the back post…`,
          wait: 620,
          also: [
            { who: "y_fb", x: 9, y: 20, ms: 860 },
            { who: back, x: 63, y: 12, ms: 840 },
            ...runs(o, "y_wg", o.fin),
          ],
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: "y_fb",
          x: 9,
          y: 10,
          snd: "kick",
          say: `…into ${o.nm("y_fb").toUpperCase()}'S path on the outside—`,
          wait: 520,
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_fb", say: "…pulled BACK to the spot—" },
        fx: o.lane === "EDGE" ? 60 : 50,
        fy: 10,
        fin: "sweep",
      };
    },
  },
  {
    key: "underlap-halfspace",
    ok: (f) => !f.brk && !f.big && (f.lane === "LEFT" || f.lane === "CENTRE"),
    drv: "y_wg",
    dx: (o) => (o.lane === "LEFT" ? o.lx : 25),
    approach(o) {
      ch(o, "y_cb", "y_fb", "Building down the left…", 16, 64);
      ch(o, "y_fb", "y_wg", `…wide to ${o.nm("y_wg")} — ${arrWord(o.arr)}…`, 19, 48, true);
    },
    entry(o) {
      const inner = secondEngine(o, ["y_am", o.fin]);

      if (o.fin === "y_wg") {
        o.beats.push(
          carry({
            who: "y_wg",
            x: 16,
            y: 24,
            ms: 520,
            say: `…and the UNDERLAP is ${o.nm(inner)}'s — tearing inside him into the half-space…`,
            wait: 600,
            also: [{ who: inner, x: 30, y: 16, ms: 780 }],
          }),
        );
        o.beats.push(
          pass({
            from: "y_wg",
            to: inner,
            x: 30,
            y: 15,
            snd: "kick",
            say: "…slipped INSIDE — the half-space is OPEN…",
            rec: [o.tk],
            wait: 500,
          }),
        );
        return {
          who: "y_wg",
          slide: { from: inner, say: "…and cut BACK across the face for the man who made it—" },
          fx: 22,
          fy: 13,
          fin: "first",
        };
      }
      o.beats.push(
        carry({
          who: "y_wg",
          x: 16,
          y: 24,
          ms: 520,
          say: `…and the UNDERLAP — ${o.nm(o.fin)} darts inside him into the half-space, ${o.nm(inner)} dragging the cover the other way…`,
          wait: 600,
          also: [
            { who: o.fin, x: 29, y: 16, ms: 760 },
            { who: inner, x: 62, y: 20, ms: 820 },
          ],
        }),
      );
      return {
        who: o.fin,
        slide: { from: "y_wg", say: "…slipped INSIDE — the half-space is OPEN—", rec: [o.tk] },
        fx: o.lx > 40 ? 44 : o.lx + 4,
        fy: 12,
        fin: "first",
      };
    },
  },
  {
    key: "wing-onetwo",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_wg",
    dx: () => 18,
    approach(o) {
      ch(o, "y_cb", "y_wg", `Quickly wide — ${o.nm("y_wg")} against his man…`, 21, 50);
    },
    entry(o) {
      const wall = apart(secondForward(o, ["y_am", "y_st"]), ["y_wg", "y_st"], "y_am");
      o.beats.push(
        pass({
          from: "y_wg",
          to: wall,
          x: 30,
          y: 28,
          snd: "kick",
          flick: true,
          say: `…the ONE-TWO — into ${o.nm(wall)}, dropping off the front…`,
          wait: 460,
        }),
      );
      o.beats.push(
        pass({
          from: wall,
          to: "y_wg",
          x: 12,
          y: 14,
          snd: "kick",
          flick: true,
          say: `…and RETURNED first time — ${o.nm("y_wg")} is in behind!`,
          rec: [o.tk],
          wait: 520,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: 10,
          y: 9,
          ms: 420,
          say: "…to the byline…",
          wait: 480,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      if (o.fin === "y_wg")
        return {
          who: "y_wg",
          fx: 14,
          fy: 11,
          fin: "oneonone",
          set: `…he keeps it HIMSELF — ${o.gkT} has to come, and the angle is all his…`,
        };
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…CUT BACK—" },
        fx: o.lx > 40 ? 49 : o.lx + 6,
        fy: 10,
        fin: pDraw(o.seed, o.index, 211) % 2 ? "sweep" : "tapin",
      };
    },
  },
  {
    key: "switch-iso",
    ok: (f) => !f.brk && !f.big && (f.lane === "LEFT" || f.lane === "CENTRE"),
    drv: "y_wg",
    dx: (o) => (o.lane === "LEFT" ? o.lx : 21),
    approach(o) {
      const far = farWide(o, ["y_wg"]);
      ch(o, "y_cb", "y_dm", "Patient — they walk it across…");
      ch(o, "y_dm", "y_am", "…drawing them all one way…", 64, 54, true);
      ch(o, "y_am", far, `…and further still, ${o.nm(far)} pinning the far rail…`, 84, 47, true);
      o.beats.push(
        pass({
          from: far,
          to: "y_wg",
          x: 16,
          y: 42,
          air: true,
          snd: "kick",
          say: `…then SWITCHED — the whole pitch opens for ${o.nm("y_wg")}, one on one!`,
          wait: 640,
        }),
      );
    },
    entry(o) {
      o.beats.push(
        dribble({
          who: "y_wg",
          past: o.tk,
          x: 20,
          y: 14,
          snd: "kick",
          wait: 800,
          say: `HE'S PAST HIM — ${o.nm(o.tk)} is turned inside out!`,
        }),
      );
      if (o.fin !== "y_wg")
        return {
          who: o.fin,
          slide: { from: "y_wg", say: "…squared across—" },
          fx: 31,
          fy: 9,
          fin: "first",
        };
      return {
        who: "y_wg",
        fx: 22,
        fy: 12,
        fin: "curler",
        set: "…he opens his body for the far corner…",
      };
    },
  },

  {
    key: "high-hold-cutback",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_am",
    dx: () => 33,
    approach(o) {
      const inside = secondEngine(o, ["y_am"]);
      flow(o, "y_cb", inside, "Up the INSIDE — nothing wide about this…", 44, 62, 121);
      o.beats.push(
        pass({
          from: inside,
          to: "y_am",
          x: 34,
          y: 44,
          snd: "kick",
          flick: true,
          say: `…${o.nm("y_am")} on the half-turn between their lines — and ${o.nm("y_wg")} has NOT come back for it, still pinned on the last shoulder…`,
          wait: 540,
          also: [{ who: "y_wg", x: 12, y: 16, ms: 720 }],
        }),
      );
    },
    entry(o) {
      if (o.fin === "y_fb") {
        o.beats.push(
          pass({
            from: "y_am",
            to: "y_wg",
            x: 12,
            y: 15,
            snd: "kick",
            say: `…and DROPPED to his feet, wide and high — ${o.nm("y_wg")} doesn't even have to turn…`,
            wait: 520,
          }),
        );
        o.beats.push(
          carry({
            who: "y_wg",
            x: 10,
            y: 9,
            ms: 520,
            say: `…he holds, then takes it to the byline HIMSELF — ${o.nm("y_fb").toUpperCase()} still coming, late…`,
            wait: 620,
            rec: [o.tk],
            also: [{ who: "y_fb", x: 45, y: 14, ms: 900 }, ...runs(o, "y_wg", o.fin)],
          }),
        );
        return {
          who: "y_fb",
          cross: { from: "y_wg", say: "…PULLED BACK into the rail man's stride—" },
          fx: 45,
          fy: 13,
          fin: "smash",
        };
      }
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_wg",
          x: 12,
          y: 15,
          snd: "kick",
          say: `…and DROPPED to his feet, wide and high — ${o.nm("y_wg")} doesn't even have to turn…`,
          wait: 520,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: 11,
          y: 12,
          ms: 460,
          say: `…he HOLDS it, back to the touchline, waiting — and ${o.nm("y_fb").toUpperCase()} arrives OUTSIDE him…`,
          wait: 600,
          rec: [o.tk],
          also: [{ who: "y_fb", x: 9, y: 9, ms: 820 }, ...runs(o, "y_wg", o.fin)],
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: "y_fb",
          x: 9,
          y: 9,
          snd: "kick",
          flick: true,
          say: "…let go at the LAST instant—",
          wait: 440,
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_fb", say: "…PULLED BACK from the byline—" },
        fx: 47,
        fy: 12,
        fin: "sweep",
      };
    },
  },
  {
    key: "first-time-whip",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_fb",
    dx: () => 16,
    approach(o) {
      o.beats.push(
        pass({
          from: "y_cb",
          to: "y_fb",
          x: 15,
          y: 62,
          snd: "kick",
          say: `Straight up the rail — ${o.nm("y_fb")} takes it on the run, and look HIGH: ${o.nm("y_wg")} has not come back an inch…`,
          wait: 540,
          also: [{ who: "y_wg", x: 13, y: 19, ms: 780 }],
        }),
      );
    },
    entry(o) {
      const back = farRail(o, ["y_fb", o.fin]);

      if (o.fin === "y_wg") {
        o.beats.push(
          pass({
            from: "y_fb",
            to: "y_wg",
            x: 17,
            y: 14,
            air: true,
            pace: "drill",
            snd: "kick",
            say: "…CLIPPED up the line — and he is NOT crossing this…",
            rec: [o.tk],
            wait: 520,
          }),
        );
        return {
          who: "y_wg",
          fx: 18,
          fy: 13,
          fin: "first",
          set: "…he meets it FIRST TIME on the angle—",
        };
      }
      o.beats.push(
        pass({
          from: "y_fb",
          to: "y_wg",
          x: 12,
          y: 17,
          air: true,
          pace: "drill",
          snd: "kick",
          say: `…CLIPPED up the line into his stride — no second touch coming, and ${o.nm(back)} is at the back post…`,
          rec: [o.tk],
          wait: 520,
          also: [{ who: back, x: 63, y: 11, ms: 840 }, ...runs(o, "y_wg", o.fin)],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", air: true, say: "…WHIPPED FIRST TIME, across the six-yard line—" },
        fx: o.lx > 40 ? 49 : o.lx + 8,
        fy: 8,
        fin: pDraw(o.seed, o.index, 223) % 2 ? "header" : "first",
      };
    },
  },
  {
    key: "pinned-byline-pull",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_am",
    dx: () => 30,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Out of the back, and straight through the middle…", 44, 64);
      o.beats.push(
        pass({
          from: "y_dm",
          to: "y_am",
          x: 30,
          y: 40,
          snd: "kick",
          say: `…${o.nm("y_am")} carries it into the last third — and ${o.nm("y_wg")} is ALREADY on the byline, exactly where the last move left him…`,
          wait: 540,
          also: [{ who: "y_wg", x: 11, y: 10, ms: 700 }],
        }),
      );
    },
    entry(o) {
      const under = secondForward(o, ["y_am", o.fin, "y_wg"]);
      if (o.fin === "y_wg") {
        o.beats.push(
          pass({
            from: "y_am",
            to: under,
            x: 24,
            y: 11,
            snd: "kick",
            say: `…and the UNDERLAP is played instead — ${o.nm(under)} tearing past him on the inside…`,
            rec: [o.tk],
            wait: 520,
          }),
        );
        return {
          who: "y_wg",
          slide: { from: under, say: "…and rolled BACK across the face, for the man on the line—" },
          fx: 17,
          fy: 11,
          fin: "first",
        };
      }
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_wg",
          x: 11,
          y: 9,
          snd: "kick",
          say: `…rolled to him ON the line — and the UNDERLAP goes PAST him, ${o.nm(under)} tearing inside…`,
          rec: [o.tk],
          wait: 520,
          also: [{ who: under, x: 26, y: 11, ms: 780 }, ...runs(o, "y_wg", o.fin)],
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: 10,
          y: 8,
          ms: 380,
          say: "…he lets the runner GO and holds it on the line — the near post is dragged out with him…",
          wait: 520,
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…PULLED BACK behind the runner, into the hole he just made—" },
        fx: o.lx > 40 ? 48 : o.lx + 7,
        fy: 12,
        fin: pDraw(o.seed, o.index, 227) % 2 ? "sweep" : "smash",
      };
    },
  },
  {
    key: "over-the-top-wide",
    ok: (f) => !f.brk && !f.big,
    drv: "y_dm",
    dx: (o) => (o.lane === "EDGE" ? 64 : 36),
    approach(o) {
      const chan = o.lane === "EDGE" ? farWide(o) : "y_wg";
      o.beats.push(
        pass({
          from: "y_cb",
          to: "y_dm",
          x: o.lane === "EDGE" ? 60 : 40,
          y: 64,
          snd: "kick",
          say: `${o.nm("y_dm")} drops in and takes it facing FORWARD — and their line is high, with ${o.nm(chan)} already the wrong side of it…`,
          wait: 540,
          also: [{ who: chan, x: o.lane === "EDGE" ? 87 : 13, y: 20, ms: 740 }],
        }),
      );
    },
    entry(o) {
      const chan = o.lane === "EDGE" ? farWide(o) : "y_wg";
      const wide = o.lane === "EDGE";
      o.beats.push(
        pass({
          from: "y_dm",
          to: chan,
          x: wide ? 86 : 12,
          y: 14,
          air: true,
          pace: "loft",
          snd: "kick",
          say: "…CLIPPED over the top, first look — into the channel he was already standing in!",
          rec: [o.tk],
          wait: 600,
          also: runs(o, chan, o.fin),
        }),
      );
      o.beats.push(
        carry({
          who: chan,
          x: wide ? 88 : 11,
          y: 10,
          ms: 480,
          say: "…he doesn't break stride — into the corner of the box…",
          wait: 520,
        }),
      );
      if (o.fin === chan)
        return {
          who: chan,
          fx: wide ? 83 : 17,
          fy: 12,
          fin: "oneonone",
          set: `…the angle is tight — ${o.gkT} rushes out at him…`,
        };
      return {
        who: o.fin,
        cross: { from: chan, say: "…SQUARED across the face, low and hard—" },
        fx: o.lx > 40 ? 49 : o.lx + 8,
        fy: 9,
        fin: "first",
      };
    },
  },
  {
    key: "inside-shoulder-drop",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_fb",
    dx: () => 16,
    approach(o) {
      o.beats.push(
        pass({
          from: "y_cb",
          to: "y_fb",
          x: 14,
          y: 60,
          snd: "kick",
          say: `The whole wide job is ${o.nm("y_fb")}'s tonight — and ${o.nm("y_wg")} has dropped OFF the shoulder, INSIDE him…`,
          wait: 540,
          also: [{ who: "y_wg", x: 24, y: 18, ms: 780 }],
        }),
      );
    },
    entry(o) {
      const back = farRail(o, ["y_fb", o.fin]);
      o.beats.push(
        carry({
          who: "y_fb",
          x: 12,
          y: 20,
          ms: 560,
          say: `…${o.nm("y_fb")} takes it round the OUTSIDE — and nobody goes with the man inside…`,
          wait: 580,
          rec: [o.tk],
          also: [{ who: "y_wg", x: 26, y: 14, ms: 700 }],
        }),
      );
      if (o.fin === "y_wg")
        return {
          who: "y_wg",
          slide: {
            from: "y_fb",
            say: "…and slipped INSIDE him, into the pocket nobody covered—",
            rec: [o.tk],
          },
          fx: 27,
          fy: 13,
          fin: "first",
        };
      o.beats.push(
        pass({
          from: "y_fb",
          to: "y_wg",
          x: 26,
          y: 14,
          snd: "kick",
          say: `…and slipped INSIDE him, into the pocket nobody covered — ${o.nm(back)} filling the far side…`,
          wait: 480,
          also: [
            { who: o.fin, x: 46, y: 11, ms: 800 },
            { who: back, x: 62, y: 13, ms: 840 },
            ...runs(o, "y_wg", o.fin),
          ],
        }),
      );
      return {
        who: o.fin,
        slide: { from: "y_wg", say: "…and moved on FIRST TIME, across the six-yard line—" },
        fx: 48,
        fy: 10,
        fin: "tapin",
      };
    },
  },

  {
    key: "through-1on1",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Through the middle — patient…", null, null, 131);
      ch(o, "y_dm", "y_am", `…${o.nm("y_am")} between the lines…`, 55, 50, true);
      ch(o, "y_am", "y_st", `…into ${o.nm("y_st")} — ${arrWord(o.arr)}…`, 50, 42);
    },
    entry(o) {
      const pair = ["t_spine", theirOtherBack(o, ["t_spine"])];

      if (o.fin === "y_am") {
        o.beats.push(
          carry({
            who: "y_st",
            x: 50,
            y: 30,
            ms: 460,
            say: `…${o.nm("y_st")} holds it up and SPINS — and ${o.nm("y_am")} is past him already…`,
            wait: 520,
            also: [{ who: "y_am", x: 52, y: 18, ms: 780 }],
          }),
        );
        return {
          who: "y_am",
          slide: {
            from: "y_st",
            say: "…THREADED between the two centre-halves — he's IN!",
            rec: pair,
          },
          fx: 51,
          fy: 10,
          fin: "oneonone",
          set: `…one on one — ${o.gkT} comes out, ${o.nm("y_am")} opens his body…`,
        };
      }
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 55,
          y: 28,
          snd: "kick",
          flick: true,
          say: `…laid back for ${o.nm("y_am")} — he's looking for the killer ball…`,
          wait: 500,
        }),
      );
      return {
        who: o.fin,
        slide: {
          from: "y_am",
          say: "…THREADED between the two centre-halves — he's IN!",
          rec: pair,
        },
        fx: 50,
        fy: 10,
        fin: "oneonone",
        set: `…one on one — ${o.gkT} comes out, ${o.nm(o.fin)} opens his body…`,
      };
    },
  },
  {
    key: "onetwo-burst",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Into midfield…", undefined, undefined, true);
      ch(
        o,
        "y_dm",
        "y_st",
        `…into ${o.nm("y_st")}'s FEET, back to goal — ${arrWord(o.arr)}…`,
        50,
        42,
      );
    },
    entry(o) {
      const wall = apart(secondForward(o, ["y_am", "y_st"]), ["y_st"], "y_am");
      o.beats.push(
        pass({
          from: "y_st",
          to: wall,
          x: 55,
          y: 26,
          snd: "kick",
          flick: true,
          say: `…the WALL PASS — off ${o.nm(wall)}…`,
          wait: 460,
        }),
      );
      o.beats.push(
        pass({
          from: wall,
          to: "y_st",
          x: 50,
          y: 16,
          snd: "kick",
          flick: true,
          say: `…and RETURNED — ${o.nm("y_st")} bursts through the gap!`,
          rec: [o.tk],
          wait: 540,
        }),
      );
      if (o.fin !== "y_st")
        return {
          who: o.fin,
          slide: { from: "y_st", say: "…unselfish — squared—" },
          fx: 54,
          fy: 9,
          fin: "tapin",
        };
      return { who: "y_st", fx: 50, fy: 12, fin: "first", set: "…it sits up for him…" };
    },
  },
  {
    key: "probe-slide",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "EDGE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      const band = midLine(o);
      const outer = band[band.length - 1] === "y_am" ? band[0] : band[band.length - 1];
      ch(o, "y_cb", "y_dm", "No hurry. They probe…", undefined, undefined, true);
      ch(o, "y_dm", outer, `…${o.nm(outer)} takes it to the far side…`, 74, 52, true);
      ch(o, outer, "y_am", "…and back inside — waiting for the line to blink…", 56, 50, true);
      ch(o, "y_am", "y_st", `…now into ${o.nm("y_st")} — ${arrWord(o.arr)}…`, o.lx, 42);
    },
    entry(o) {
      const backs = ["t_spine", theirOtherBack(o, ["t_spine"])];
      if (o.fin === "y_am") {
        o.beats.push(
          carry({
            who: "y_st",
            x: o.lx,
            y: 30,
            ms: 460,
            say: `…${o.nm("y_st")} pins the last man — and ${o.nm("y_am")} keeps RUNNING…`,
            wait: 520,
            also: [{ who: "y_am", x: o.lx + 4, y: 18, ms: 800 }],
          }),
        );
        return {
          who: "y_am",
          slide: { from: "y_st", say: "…the DISGUISED ball — nobody read it!", rec: backs },
          fx: o.lx > 55 ? 58 : 48,
          fy: 11,
          fin: "first",
        };
      }
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: o.lx > 55 ? 62 : 56,
          y: 30,
          snd: "kick",
          flick: true,
          say: `…worked to ${o.nm("y_am")} at the edge…`,
          wait: 480,
        }),
      );
      return {
        who: o.fin,
        slide: {
          from: "y_am",
          say: `…the DISGUISED ball — nobody read it but ${o.nm(o.fin)}!`,
          rec: backs,
        },
        fx: o.lx > 55 ? 58 : 47,
        fy: 11,
        fin: "first",
      };
    },
  },

  {
    key: "pocket-onetwo",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_am",
    dx: () => 53,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Calm out of the back…", null, null, 141);
      ch(
        o,
        "y_dm",
        "y_am",
        `…and the POCKET opens between their lines — ${o.nm("y_am")} takes it on the half-turn…`,
        53,
        48,
        true,
      );
    },
    entry(o) {
      const pin = apart(secondForward(o, ["y_am", "y_st"]), ["y_st", "y_am"], "y_wg");
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_st",
          x: 50,
          y: 34,
          snd: "kick",
          flick: true,
          say: `…into ${o.nm("y_st")}'s feet — the one-two through the pocket, ${o.nm(pin)} holding the far centre-half…`,
          wait: 460,
          also: [{ who: pin, x: 64, y: 22, ms: 780 }],
        }),
      );
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 52,
          y: 18,
          snd: "kick",
          flick: true,
          say: `…and BOUNCED first time — ${o.nm("y_am")} is through the gap the pocket bought!`,
          rec: [o.tk],
          wait: 540,
        }),
      );
      if (o.fin !== "y_am")
        return {
          who: o.fin,
          slide: { from: "y_am", say: "…and slid across—", rec: ["t_spine"] },
          fx: 48,
          fy: 10,
          fin: "tapin",
        };
      return { who: "y_am", fx: 52, fy: 13, fin: "first", set: "…it opens up for him…" };
    },
  },
  {
    key: "spine-split",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",

    drv: "y_dm",
    dx: () => 50,
    approach(o) {
      const back2 = otherBack(o, ["y_cb"]);
      flow(o, "y_cb", "y_dm", "Patient in front of their block…", null, null, 143);
      ch(
        o,
        "y_dm",
        back2,
        `…square to ${o.nm(back2)} — the spine won't come out to press…`,
        62,
        78,
        true,
      );
      o.beats.push(
        pass({
          from: back2,
          to: "y_dm",
          x: 50,
          y: 56,
          snd: "kick",
          say: `…so ${o.nm("y_dm")} steps IN with it — and the whole back line steps with him…`,
          wait: 540,
          also: lineRuns(backLine(o), 72, 820),
        }),
      );
    },
    entry(o) {
      const backs = ["t_spine", theirOtherBack(o, ["t_spine"])];
      o.beats.push(
        carry({
          who: "y_dm",
          x: 50,
          y: 32,
          ms: 480,
          say: "…ten more yards and STILL nobody engages him…",
          wait: 520,
        }),
      );
      if (o.fin === "y_dm")
        return {
          who: "y_dm",
          fx: 50,
          fy: 20,
          fin: "curler",
          set: "…and nobody closes him — he just keeps walking, and pulls the trigger…",
        };
      o.beats.push(
        say({
          line: `…and watch ${o.nm(o.fin)} — walking his marker, waiting…`,
          wait: 480,
          also: [{ who: o.fin, x: 50, y: 20, ms: 700 }],
        }),
      );
      return {
        who: o.fin,
        slide: {
          from: "y_dm",
          say: "…ONE ball SPLITS the two centre-halves — timed to the inch!",
          rec: backs,
        },
        fx: 50,
        fy: 10,
        fin: "oneonone",
        set: `…through on goal — ${o.gkT} narrows it…`,
      };
    },
  },
  {
    key: "pullback-out",

    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "EDGE"),
    drv: "y_wg",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_fb", "Down the side first — pulling them across…", null, null, 147);
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} to the corner of the box…`, 17, 26, true);
    },
    entry(o) {
      const late = secondEngine(o, ["y_am"]);
      o.beats.push(
        carry({
          who: "y_wg",
          x: 13,
          y: 13,
          ms: 520,
          say: "…he gets to the byline — but the near post is a WALL…",
          wait: 560,
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: late,
          x: o.lx > 55 ? 58 : 50,
          y: 19,
          snd: "kick",
          say: `…so it's PULLED BACK OUT — all the way to ${o.nm(late)} at the D, where the space lives…`,
          rec: [o.tk],
          wait: 600,
        }),
      );
      if (o.fin === late)
        return {
          who: late,
          fx: o.lx > 55 ? 58 : 50,
          fy: 19,
          fin: "smash",
          set: "…and it sits UP for the man arriving—",
        };
      return {
        who: o.fin,
        slide: {
          from: late,
          say: "…and moved on INSTANTLY — the middle re-entered at pace—",
          rec: ["t_spine"],
        },
        fx: o.lx > 55 ? 57 : 49,
        fy: 13,
        fin: pDraw(o.seed, o.index, 149) % 2 ? "smash" : "first",
      };
    },
  },
  {
    key: "box-scramble",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "EDGE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_st", "No ceremony — into the MIXER early…", 50, 40, 151);
    },
    entry(o) {
      const mate = apart(secondForward(o, ["y_am", "y_st"]), ["y_st"], "y_am");
      o.beats.push(
        pass({
          from: "y_st",
          to: mate,
          x: 45,
          y: 16,
          snd: "kick",
          say: `…worked short to ${o.nm(mate)} in the crowd…`,
          wait: 480,
          also: runs(o, "y_st", o.fin),
        }),
      );
      o.beats.push(
        deflect({
          off: o.tk,
          to: o.fin,
          x: 48,
          y: 14,
          snd: "thunk",
          say: "…it PINBALLS in the six-yard scrum — half-blocked—",
          wait: 560,
        }),
      );
      o.beats.push({
        kind: "bobble",
        who: o.fin,
        say: `…and it BREAKS for ${o.nm(o.fin)} in the scramble—`,
        wait: 520,
      });
      return { who: o.fin, fx: 49, fy: 10, fin: "scramble", set: "…he swings through the bodies—" };
    },
  },

  {
    key: "halfclear-volley",
    ok: (f) => !f.brk && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_st", "Into the mixer early…", o.lx, 40);
    },
    entry(o) {
      const late = secondEngine(o, ["y_am"]);
      const spot = o.lx > 55 ? o.lx : o.lx + 8;
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_wg",
          x: 30,
          y: 18,
          snd: "kick",
          say: `…worked toward the box — and ${o.nm(late)} is walking onto the edge…`,
          wait: 480,
          also: [{ who: late, x: spot, y: 26, ms: 820 }],
        }),
      );
      o.beats.push(
        deflect({
          off: o.tk,
          to: o.fin,
          x: spot,
          y: 24,
          snd: "thunk",
          say: "…HALF-CLEARED — and it only reaches the EDGE, twenty-five yards out—",
          wait: 560,
        }),
      );
      return {
        who: o.fin,
        fx: spot,
        fy: 23,
        fin: "volley",
        set: "…it DROPS — he's on it, and he is NOT bringing it down—",
      };
    },
  },
  {
    key: "edge-curler",
    ok: (f) => !f.brk && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Worked calmly forward…", undefined, undefined, true);
      ch(o, "y_dm", "y_st", `…to ${o.nm("y_st")}, a long way out — ${arrWord(o.arr)}…`, o.lx, 42);
    },

    entry(o) {
      const spot = o.lx > 55 ? o.lx : o.lx + 4;
      o.beats.push(
        carry({
          who: "y_st",
          x: spot,
          y: 25,
          ms: 480,
          say: "…one touch out of his feet, and the D is EMPTY in front of him…",
          wait: 520,
          rec: [o.tk],
        }),
      );
      if (o.fin !== "y_st")
        return {
          who: o.fin,
          slide: { from: "y_st", say: "…rolled square — and he has the SAME picture—" },
          fx: spot - 5,
          fy: 23,
          fin: "curler",
        };
      return {
        who: "y_st",
        fx: spot,
        fy: 24,
        fin: "curler",
        set: "…sitting up nicely — he's going for the top corner from RANGE…",
      };
    },
  },
  {
    key: "longball-flick",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "EDGE"),
    drv: "y_am",
    dx: (o) => o.lx,
    approach(o) {
      const launcher = otherBack(o, ["y_cb"]);
      ch(
        o,
        "y_cb",
        launcher,
        `Square to ${o.nm(launcher)} — and he is looking LONG…`,
        62,
        80,
        true,
      );
      o.beats.push(
        pass({
          from: launcher,
          to: "y_st",
          x: 50,
          y: 34,
          air: true,
          pace: "loft",
          snd: "kick",
          say: `LAUNCHED — ${o.nm("y_st")} climbs above ${o.nm("t_spine")}…`,
          wait: 640,
        }),
      );
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 56,
          y: 38,
          snd: "kick",
          flick: true,
          say: `…FLICKED ON — ${o.nm("y_am")} onto the second ball…`,
          wait: 520,
        }),
      );
    },
    entry(o) {
      const beyond = secondForward(o, ["y_am"]);
      o.beats.push(
        carry({
          who: "y_am",
          x: o.lx,
          y: 18,
          ms: 560,
          snd: "kick",
          say: `…${o.nm("y_am")} drives into the space the flick bought, ${o.nm(beyond)} running the far shoulder…`,
          wait: 600,
          rec: [o.tk],
          also: [{ who: beyond, x: o.lx > 55 ? 58 : 44, y: 12, ms: 800 }],
        }),
      );
      if (o.fin !== "y_am")
        return {
          who: o.fin,
          slide: { from: "y_am", say: "…touched square, first time—" },
          fx: o.lx > 55 ? 60 : 47,
          fy: 10,
          fin: "volley",
        };
      return {
        who: "y_am",
        fx: o.lx,
        fy: 13,
        fin: "volley",
        set: "…it drops over his shoulder — he shapes for the volley…",
      };
    },
  },

  {
    key: "slalom",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE" && f.solo,
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", `${o.nm("y_dm")} finds him…`, undefined, undefined, true);
      ch(o, "y_dm", "y_st", `…${o.nm("y_st")}, alone in the middle — he sets off…`, 50, 44);
    },
    entry(o) {
      const third = apart(theirOtherBack(o, [o.tk, o.tk2]), [o.tk, o.tk2], "t_screen");
      o.beats.push(
        dribble({
          who: "y_st",
          past: o.tk2,
          x: o.lx - 7,
          y: 28,
          snd: "kick",
          wait: 740,
          say: "One gone — the SLALOM begins…",
        }),
      );
      o.beats.push(
        dribble({
          who: "y_st",
          past: o.tk,
          x: o.lx,
          y: 20,
          snd: "kick",
          wait: 760,
          say: "…TWO gone — the crowd can't believe it!",
        }),
      );
      o.beats.push(
        dribble({
          who: "y_st",
          past: third,
          x: o.lx + 2,
          y: 16,
          snd: "kick",
          wait: 780,
          say: `…and ${o.nm(third)} as well — THREE of them, in one run!`,
        }),
      );

      if (o.fin !== "y_st")
        return {
          who: o.fin,
          slide: { from: "y_st", say: "…and SQUARED at the last, with the goal at his mercy—" },
          fx: o.lx + 6,
          fy: 12,
          fin: "first",
        };
      return {
        who: "y_st",
        fx: o.lx,
        fy: 14,
        fin: "curler",
        set: "…to the D — he picks his spot…",
      };
    },
  },
  {
    key: "zigzag-blindside",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      const far = farWide(o, ["y_wg"]);
      ch(o, "y_cb", "y_wg", "Zig — out to the left…", 20, 52, true);
      ch(
        o,
        "y_wg",
        far,
        `…zag — the diagonal picks out ${o.nm(far)} on the far rail…`,
        80,
        48,
        true,
      );
      ch(o, far, "y_st", `…and inside — ${arrWord(o.arr)}…`, 50, 42);
    },
    entry(o) {
      const backs = ["t_spine", theirOtherBack(o, ["t_spine"])];
      if (o.fin === "y_am") {
        o.beats.push(
          carry({
            who: "y_st",
            x: 52,
            y: 28,
            ms: 460,
            say: `…${o.nm("y_st")} shields it — and watch the BLINDSIDE run, ${o.nm("y_am")} off the far shoulder…`,
            wait: 540,
            also: [{ who: "y_am", x: 46, y: 14, ms: 720 }],
          }),
        );
        return {
          who: "y_am",
          slide: { from: "y_st", say: "…nobody saw him GO—", rec: backs },
          fx: 47,
          fy: 10,
          fin: "tapin",
        };
      }
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 59,
          y: 26,
          snd: "kick",
          flick: true,
          say: `…back to ${o.nm("y_am")} — and watch the BLINDSIDE run, off the far shoulder…`,
          wait: 540,
          also: [{ who: o.fin, x: 44, y: 14, ms: 720 }],
        }),
      );
      return {
        who: o.fin,
        slide: { from: "y_am", say: "…nobody saw him GO—", rec: backs },
        fx: 46,
        fy: 9,
        fin: "tapin",
      };
    },
  },
  {
    key: "overload-layoff",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "EDGE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      const third = secondEngine(o, ["y_am"]);
      flow(o, "y_cb", "y_am", "Three of them crowd ONE lane — the OVERLOAD…", 58, 48, 161);
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_st",
          x: o.lx,
          y: 42,
          snd: "kick",
          say: `…into ${o.nm("y_st")}, back to goal — and ${o.nm(third)} is the THIRD man into the lane — ${arrWord(o.arr)}…`,
          wait: 540,
          also: [{ who: third, x: o.lx + 6, y: 52, ms: 820 }],
        }),
      );
    },
    entry(o) {
      const third = secondEngine(o, ["y_am"]);
      o.beats.push(
        pass({
          from: "y_st",
          to: third,
          x: o.lx + 2,
          y: 24,
          snd: "kick",
          flick: true,
          say: `…LAID OFF — and ${o.nm(third).toUpperCase()} arrives from deep, on the run…`,
          wait: 560,
        }),
      );
      if (o.fin !== third)
        return {
          who: o.fin,
          slide: { from: third, say: "…first time, slipped through—", rec: ["t_spine"] },
          fx: o.lx > 55 ? 58 : 48,
          fy: 11,
          fin: "first",
        };
      return {
        who: third,
        fx: o.lx > 55 ? o.lx : 50,
        fy: 19,
        fin: "smash",
        set: "…he lets it RUN across him…",
      };
    },
  },

  {
    key: "byline-cutback-edge",
    ok: (f) => !f.brk && !f.big && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_wg",
    dx: () => 21,
    approach(o) {
      ch(o, "y_cb", "y_fb", "Down the outside…", 16, 62);
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} again, to the corner-flag side…`, 16, 44, true);
    },
    entry(o) {
      const arrive = apart(farRail(o, [o.fin, "y_fb"]), [o.fin, "y_fb", "y_wg"], "y_dm");

      const ex = o.lane === "EDGE" ? 63 : 53;

      if (o.fin === "y_wg") {
        o.beats.push(
          pass({
            from: "y_wg",
            to: "y_fb",
            x: 9,
            y: 11,
            snd: "kick",
            say: `…and he lets ${o.nm("y_fb").toUpperCase()} go OUTSIDE him instead, all the way to the byline…`,
            rec: [o.tk],
            wait: 520,
            also: [{ who: "y_wg", x: ex - 2, y: 20, ms: 880 }],
          }),
        );
        return {
          who: "y_wg",
          cross: {
            from: "y_fb",
            say: "…CUT BACK to the edge — and it's the man who made the run—",
          },
          fx: ex,
          fy: 18,
          fin: "smash",
        };
      }
      o.beats.push(
        carry({
          who: "y_wg",
          x: 10,
          y: 8,
          ms: 620,
          say: `…all the way to the BYLINE — and the edge is EMPTY, ${o.nm(arrive)} steaming into it…`,
          wait: 640,
          rec: [o.tk],
          also: [{ who: arrive, x: ex + 1, y: 19, ms: 860 }],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…CUT BACK to the edge — the late arrival—" },
        fx: ex,
        fy: 17,
        fin: "smash",
      };
    },
  },
  {
    key: "edge-exchange",
    ok: (f) => !f.brk && !f.big && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Out of the back, and forward through the screen…", 56, 66, true);
      ch(o, "y_dm", "y_st", "…to the edge of the box…", o.lx + 8, 44);
    },
    entry(o) {
      const third = apart(secondEngine(o, ["y_am"]), ["y_am", "y_st"], "y_dm");
      const ex = o.lane === "EDGE" ? 68 : 52;
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: ex + 4,
          y: 20,
          snd: "kick",
          flick: true,
          say: "…tap…",
          wait: 400,
        }),
      );
      o.beats.push(
        pass({
          from: "y_am",
          to: third,
          x: ex - 4,
          y: 22,
          snd: "kick",
          flick: true,
          say: "…tap…",
          wait: 400,
        }),
      );
      if (o.fin === third)
        return {
          who: third,
          fx: ex - 3,
          fy: 19,
          fin: "first",
          set: "…and SUDDENLY there's a lane through the traffic…",
        };
      o.beats.push(
        pass({
          from: third,
          to: o.fin,
          x: ex,
          y: 19,
          snd: "kick",
          flick: true,
          say: `…and BACK to ${o.nm(o.fin)} — three men at the edge, too quick to follow…`,
          wait: 460,
        }),
      );
      return {
        who: o.fin,
        fx: ex,
        fy: 18,
        fin: "first",
        set: "…and SUDDENLY there's a lane through the traffic…",
      };
    },
  },

  {
    key: "fastbreak",
    ok: (f) => f.brk,
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      const far = apart(farWide(o, ["y_wg"]), ["y_wg", "y_st", o.start], "y_am");
      const wide = [
        { who: "y_wg", x: Math.max(12, o.lx - 18), y: 36, ms: 780 },
        { who: far, x: Math.min(88, o.lx + 20), y: 38, ms: 780 },
      ];
      if (o.start === "y_st") {
        o.beats.push(
          carry({
            who: "y_st",
            x: o.lx,
            y: 42,
            ms: 560,
            snd: "kick",
            say: `HE IS AWAY — ${o.nm("y_st")} runs, ${o.nm("y_wg")} and ${o.nm(far)} FLYING either side…`,
            wait: 640,
            also: wide,
          }),
        );
        return;
      }
      o.beats.push(
        pass({
          from: o.start,
          to: "y_st",
          x: o.lx,
          y: 42,
          air: true,
          pace: "drill",
          snd: "kick",
          say: `LAUNCHED — ${o.nm("y_st")} runs, ${o.nm("y_wg")} and ${o.nm(far)} FLYING either side…`,
          wait: 640,
          also: wide,
        }),
      );
    },
    entry(o) {
      const far = apart(farWide(o, ["y_wg"]), ["y_wg", "y_st"], "y_am");
      o.beats.push(
        carry({
          who: "y_st",
          x: o.lx,
          y: 18,
          ms: 560,
          snd: "kick",
          say: "…at FULL TILT — and it is THREE on two…",
          wait: 600,
          rec: [o.tk],
          also: [
            { who: "y_wg", x: Math.max(10, o.lx - 16), y: 12, ms: 640 },
            { who: far, x: Math.min(90, o.lx + 16), y: 14, ms: 640 },
          ],
        }),
      );
      if (o.fin === "y_st")
        return {
          who: "y_st",
          fx: o.lx,
          fy: 11,
          fin: "oneonone",
          set: "…he's not passing — through on goal…",
        };
      return {
        who: o.fin,
        slide: { from: "y_st", say: "…SLID across for the runner—" },
        fx: o.lx > 40 ? (o.fin === "y_wg" ? 38 : 57) : o.lx + 8,
        fy: 9,
        fin: "first",
      };
    },
  },
  {
    key: "presswin-stab",
    ok: (f) => f.brk,
    drv: "y_am",
    dx: (o) => o.lx,
    approach(o) {
      const go = Math.min(74, o.lx + 6);
      o.beats.push(
        say({
          line: "They threw men at it, and they are all the wrong side of the ball—",
          wait: 460,
          also:
            o.start === "y_am"
              ? []
              : [
                  { who: "y_am", x: go, y: 42, ms: 900, ease: "burst" },
                  { who: "y_st", x: Math.max(14, o.lx - 6), y: 32, ms: 1100, ease: "burst" },
                ],
        }),
      );
      if (o.start === "y_am") {
        o.beats.push(
          carry({
            who: "y_am",
            x: Math.min(74, o.lx + 6),
            y: 42,
            ms: 480,
            snd: "kick",
            say: "…first thought FORWARD…",
            wait: 540,
          }),
        );
        return;
      }
      o.beats.push(
        pass({
          from: o.start,
          to: "y_am",
          x: go,
          y: 42,
          air: true,
          pace: "drill",
          snd: "kick",
          say: `…first thought FORWARD, over all of them for ${o.nm("y_am")}…`,
          wait: 520,
        }),
      );
    },
    entry(o) {
      const runner = apart(secondForward(o, ["y_am", o.fin]), ["y_am"], "y_st");
      const backs = ["t_spine", theirOtherBack(o, ["t_spine"])];
      o.beats.push(
        carry({
          who: "y_am",
          x: Math.min(78, o.lx + 6),
          y: 20,
          ms: 480,
          say: `…one touch — the STAB is on, ${o.nm(runner)} across the front of them…`,
          wait: 520,
          rec: [o.tk],
          also: [{ who: runner, x: Math.max(14, o.lx - 6), y: 12, ms: 740 }],
        }),
      );
      if (o.fin === "y_am")
        return {
          who: "y_am",
          fx: o.lx,
          fy: 16,
          fin: "first",
          set: "…and he is NOT passing — first sight of goal, first swing…",
        };
      return {
        who: o.fin,
        slide: { from: "y_am", say: "…STABBED through, first ball!", rec: backs },
        fx: 50,
        fy: 11,
        fin: "first",
      };
    },
  },
  {
    key: "surge",

    ok: (f) => f.big,
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      o.beats.push(
        say({
          line: "THE BIG PUSH — everything goes forward, even the back line…",
          wait: 560,
          also: lineRuns(backLine(o), 58, 900, "chase"),
        }),
      );
      if (o.start === "y_dm") {
        o.beats.push(
          carry({
            who: "y_dm",
            x: 58,
            y: 56,
            ms: 480,
            say: `…${o.nm("y_dm")} steps in with it…`,
            wait: 520,
          }),
        );
      } else {
        ch(o, o.start, "y_dm", `…${o.nm("y_dm")} steps in with it…`, 58, 56);
      }
      ch(
        o,
        "y_dm",
        "y_st",
        `…${o.nm("y_st")}, with the whole team pouring past — ${arrWord(o.arr)}…`,
        o.lx,
        42,
      );
    },
    entry(o) {
      const far = farWide(o, ["y_wg"]);
      const back2 = otherBack(o, ["y_cb"]);

      const crosser = o.fin === "y_wg" ? far : "y_wg";
      o.beats.push(
        pass({
          from: "y_st",
          to: crosser,
          x: crosser === "y_wg" ? 18 : 82,
          y: 18,
          snd: "kick",
          say: `…out wide with the OVERLOAD on — and the CENTRE-HALVES are in their box…`,
          wait: 520,
          also: [
            { who: "y_fb", x: 42, y: 16, ms: 820 },
            { who: back2, x: 56, y: 17, ms: 860 },
            ...(crosser === far ? [] : [{ who: far, x: 72, y: 14, ms: 820 }]),
          ],
        }),
      );
      return {
        who: o.fin,
        cross: { from: crosser, air: true, say: "…THROWN into the mixer — bodies EVERYWHERE—" },
        fx: o.lx > 40 ? 49 : o.lx + 8,
        fy: 9,
        fin: "scramble",
      };
    },
  },
];

export const MIDDLE_FAMILY_11V11: readonly string[] = [
  "pocket-onetwo",
  "spine-split",
  "pullback-out",
  "box-scramble",
];

export const SCREAMER_POSES_11V11: readonly string[] = ["halfclear-volley", "edge-curler"];
