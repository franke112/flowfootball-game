import type { CarryBeat, DeflectBeat, DribbleBeat, PassBeat, SayBeat } from "../../beats";
import { pDraw } from "../select";
import type { AttackPattern, Scope } from "../types";
import { arrWord, boxRuns, ch, flow } from "../write";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const dribble = (b: Omit<DribbleBeat, "kind">): DribbleBeat => ({ kind: "dribble", ...b });
const deflect = (b: Omit<DeflectBeat, "kind">): DeflectBeat => ({ kind: "deflect", ...b });
const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });

const runs = (o: Scope, ex1?: string, ex2?: string) => boxRuns(o.lattice, true, ex1, ex2);

export const APAT_7V7: readonly AttackPattern[] = [
  {
    key: "byline-header",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_st",
    dx: (o) => (o.lane === "CENTRE" ? 32 : o.lx),
    approach(o) {
      flow(o, "y_cb", "y_fb", "Out of the back — down the left channel…", null, null, 33);
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} hugs the touchline…`, 18, 52, true);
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
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_wg",
          x: 13,
          y: 26,
          snd: "kick",
          say: `Released — ${o.nm("y_wg")} flies down the outside…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: 10,
          y: 9,
          ms: 620,
          say: "…to the BYLINE — men flooding the box…",
          wait: 640,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", air: true, say: "…the cross HANGS—" },
        fx: o.lx > 40 ? 48 : o.lx + 6,
        fy: 7,
        fin: pDraw(o.seed, o.index, 61) % 2 ? "header" : "volley",
      };
    },
  },
  {
    key: "early-cross",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_wg",
    dx: () => 20,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Settled, then quick — down the flank…", null, null, 37);
      ch(o, "y_dm", "y_fb", `…${o.nm("y_fb")} advances with it…`, 16, 58);
      ch(o, "y_fb", "y_wg", `…early to ${o.nm("y_wg")} — ${arrWord(o.arr)}…`, 18, 44);
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_wg",
          x: 15,
          y: 28,
          ms: 520,
          say: "…no waiting — he looks up EARLY…",
          wait: 560,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", air: true, say: "…the EARLY ball, in behind them all—" },
        fx: o.lx > 40 ? 50 : o.lx + 8,
        fy: 8,
        fin: pDraw(o.seed, o.index, 63) % 2 ? "volley" : "header",
      };
    },
  },
  {
    key: "cutin-lowcross",
    ok: (f) => !f.brk && !f.big && (f.lane === "CENTRE" || f.lane === "LEFT"),
    drv: "y_wg",
    dx: () => 18,
    approach(o) {
      ch(o, "y_cb", "y_fb", "Down the left again…");
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} takes it wide — ${arrWord(o.arr)}…`, 18, 46, true);
    },
    entry(o) {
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
      o.beats.push(
        carry({
          who: "y_wg",
          x: 34,
          y: 14,
          ms: 420,
          say: "…low cross coming — bodies arriving…",
          wait: 520,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…the LOW ball, FIZZED across the six-yard line—" },
        fx: o.lx > 40 ? 48 : o.lx + 8,
        fy: 9,
        fin: pDraw(o.seed, o.index, 67) % 2 ? "smash" : "first",
      };
    },
  },
  {
    key: "overlap-cutback",
    ok: (f) => !f.brk && !f.big && f.lane !== "LEFT",
    drv: "y_wg",
    dx: () => 20,
    approach(o) {
      ch(
        o,
        "y_cb",
        "y_wg",
        `Straight into ${o.nm("y_wg")}'s feet — and look at ${o.nm("y_fb").toUpperCase()} GO, overlapping outside…`,
        24,
        48,
      );
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_wg",
          x: 14,
          y: 16,
          ms: 600,
          say: `…${o.nm("y_wg")} holds it, holds it — the OVERLAP is on…`,
          wait: 620,
          also: [{ who: "y_fb", x: 9, y: 20, ms: 860 }, ...runs(o, "y_wg", o.fin)],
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
    dx: (o) => (o.lane === "LEFT" ? o.lx : 24),
    approach(o) {
      ch(o, "y_cb", "y_fb", "Building down the left…");
      ch(o, "y_fb", "y_wg", `…wide to ${o.nm("y_wg")} — ${arrWord(o.arr)}…`, 20, 48, true);
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_wg",
          x: 16,
          y: 24,
          ms: 520,
          say: `…and the UNDERLAP — ${o.nm(o.fin)} darts inside him into the half-space…`,
          wait: 600,
          also: [{ who: o.fin, x: 28, y: 16, ms: 760 }],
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
      ch(o, "y_cb", "y_wg", `Quickly wide — ${o.nm("y_wg")} against his man…`, 20, 50);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_wg",
          to: "y_am",
          x: 30,
          y: 28,
          snd: "kick",
          flick: true,
          say: `…the ONE-TWO — into ${o.nm("y_am")}…`,
          wait: 460,
        }),
      );
      o.beats.push(
        pass({
          from: "y_am",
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
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…CUT BACK—" },
        fx: o.lx > 40 ? 49 : o.lx + 6,
        fy: 10,
        fin: pDraw(o.seed, o.index, 71) % 2 ? "sweep" : "tapin",
      };
    },
  },
  {
    key: "switch-iso",
    ok: (f) => !f.brk && !f.big && f.lane === "LEFT",
    drv: "y_wg",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Patient — they walk it right…");
      ch(o, "y_dm", "y_am", "…drawing them all one way…", 66, 54, true);
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_wg",
          x: 18,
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
          fx: 30,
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
    key: "through-1on1",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Through the middle — patient…", null, null, 41);
      ch(o, "y_dm", "y_am", `…${o.nm("y_am")} between the lines…`, 56, 50, true);
      ch(o, "y_am", "y_st", `…into ${o.nm("y_st")} — ${arrWord(o.arr)}…`, 50, 42);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 56,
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
          say: "…THREADED between the centre-backs — he's IN!",
          rec: ["t_spine"],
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
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 54,
          y: 26,
          snd: "kick",
          flick: true,
          say: `…the WALL PASS — off ${o.nm("y_am")}…`,
          wait: 460,
        }),
      );
      o.beats.push(
        pass({
          from: "y_am",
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
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "No hurry. They probe…", undefined, undefined, true);
      ch(o, "y_dm", "y_am", "…side to side…", 64, 52, true);
      ch(o, "y_am", "y_dm", "…waiting for the line to blink…", 48, 56, true);
      ch(o, "y_dm", "y_st", `…now into ${o.nm("y_st")} — ${arrWord(o.arr)}…`, 50, 42);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 58,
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
          rec: ["t_spine"],
        },
        fx: 47,
        fy: 11,
        fin: "first",
      };
    },
  },
  {
    key: "longball-flick",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_am",
    dx: (o) => o.lx,
    approach(o) {
      o.beats.push(
        pass({
          from: "y_cb",
          to: "y_st",
          x: 50,
          y: 34,
          air: true,
          pace: "loft",
          snd: "kick",
          say: `LAUNCHED — ${o.nm("y_cb")} goes long, ${o.nm("y_st")} rises…`,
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
      o.beats.push(
        carry({
          who: "y_am",
          x: o.lx,
          y: 16,
          ms: 560,
          snd: "kick",
          say: `…${o.nm("y_am")} drives into the space the flick bought…`,
          wait: 600,
          rec: [o.tk],
        }),
      );
      if (o.fin !== "y_am")
        return {
          who: o.fin,
          slide: { from: "y_am", say: "…touched square—" },
          fx: 47,
          fy: 10,
          fin: "volley",
        };
      return {
        who: "y_am",
        fx: o.lx,
        fy: 13,
        fin: "volley",
        set: "…it drops — he shapes for the volley…",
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
      o.beats.push(
        dribble({
          who: "y_st",
          past: o.tk2,
          x: o.lx - 6,
          y: 26,
          snd: "kick",
          wait: 760,
          say: "One gone — the SLALOM begins…",
        }),
      );
      o.beats.push(
        dribble({
          who: "y_st",
          past: o.tk,
          x: o.lx,
          y: 18,
          snd: "kick",
          wait: 800,
          say: "…TWO gone — the crowd can't believe it!",
        }),
      );
      return {
        who: o.fin,
        fx: o.lx,
        fy: 14,
        fin: "curler",
        set: "…to the D — he picks his spot…",
      };
    },
  },
  {
    key: "overload-layoff",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_am", "Three of them crowd one lane — the OVERLOAD…", 58, 48, 43);
      ch(o, "y_am", "y_st", `…into ${o.nm("y_st")}, back to goal — ${arrWord(o.arr)}…`, 52, 42);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_dm",
          x: 52,
          y: 24,
          snd: "kick",
          flick: true,
          say: `…LAID OFF — and ${o.nm("y_dm").toUpperCase()} arrives from deep, on the run…`,
          wait: 560,
        }),
      );
      if (o.fin !== "y_dm")
        return {
          who: o.fin,
          slide: { from: "y_dm", say: "…first time, slipped through—", rec: ["t_spine"] },
          fx: 48,
          fy: 11,
          fin: "first",
        };
      return {
        who: "y_dm",
        fx: 50,
        fy: 18,
        fin: "smash",
        set: "…he lets it RUN across him…",
      };
    },
  },
  {
    key: "zigzag-blindside",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_wg", "Zig — out to the left…", 28, 50, true);
      ch(o, "y_wg", "y_am", `…zag — the diagonal finds ${o.nm("y_am")}…`, 62, 44, true);
      ch(o, "y_am", "y_st", `…and inside — ${arrWord(o.arr)}…`, 50, 42);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 60,
          y: 26,
          snd: "kick",
          flick: true,
          say: `…back to ${o.nm("y_am")} — and watch the BLINDSIDE run, off the shoulder…`,
          wait: 540,
          also: [{ who: o.fin, x: 44, y: 14, ms: 700 }],
        }),
      );
      return {
        who: o.fin,
        slide: { from: "y_am", say: "…nobody saw him GO—", rec: ["t_spine"] },
        fx: 46,
        fy: 9,
        fin: "tapin",
      };
    },
  },
  {
    key: "edge-curler",
    ok: (f) => !f.brk && !f.big && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_dm", "Worked calmly forward…", undefined, undefined, true);
      ch(
        o,
        "y_dm",
        "y_st",
        `…to ${o.nm("y_st")} at the top of the box — ${arrWord(o.arr)}…`,
        o.lx,
        42,
      );
    },

    entry(o) {
      o.beats.push(
        carry({
          who: "y_st",
          x: o.lx > 55 ? o.lx : o.lx + 4,
          y: 19,
          ms: 480,
          say: "…one touch out of his feet at the D…",
          wait: 520,
          rec: [o.tk],
        }),
      );
      if (o.fin !== "y_st")
        return {
          who: o.fin,
          slide: { from: "y_st", say: "…teed up—" },
          fx: o.lx,
          fy: 17,
          fin: "curler",
        };
      return {
        who: "y_st",
        fx: o.lx > 55 ? o.lx : o.lx + 4,
        fy: 18,
        fin: "curler",
        set: "…sitting up nicely — he's going for the top corner…",
      };
    },
  },
  {
    key: "byline-cutback-edge",
    ok: (f) => !f.brk && !f.big && f.lane === "EDGE",
    drv: "y_wg",
    dx: () => 20,
    approach(o) {
      ch(o, "y_cb", "y_fb", "Down the outside…");
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} again, to the corner flag side…`, 16, 44, true);
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_wg",
          x: 10,
          y: 8,
          ms: 620,
          say: "…all the way to the BYLINE — and the edge is EMPTY…",
          wait: 640,
          rec: [o.tk],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", say: "…CUT BACK to the edge — the late arrival—" },
        fx: 60,
        fy: 16,
        fin: "smash",
      };
    },
  },
  {
    key: "edge-exchange",
    ok: (f) => !f.brk && !f.big && f.lane === "EDGE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_st", "To the edge of the box…", 66, 44);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_am",
          x: 70,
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
          to: "y_st",
          x: 64,
          y: 18,
          snd: "kick",
          flick: true,
          say: "…tap — the EXCHANGE at the edge, too quick to follow…",
          wait: 460,
        }),
      );
      return {
        who: o.fin,
        fx: 66,
        fy: 17,
        fin: "first",
        set: "…and SUDDENLY there's a lane through the traffic…",
      };
    },
  },
  {
    key: "halfclear-volley",
    ok: (f) => !f.brk && !f.big && (f.lane === "EDGE" || f.lane === "CENTRE"),
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      ch(o, "y_cb", "y_st", "Into the mixer early…", o.lx, 40);
    },

    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_wg",
          x: 34,
          y: 18,
          snd: "kick",
          say: "…worked toward the box…",
          wait: 480,
        }),
      );
      o.beats.push(
        deflect({
          off: o.tk,
          to: o.fin,
          x: o.lx > 55 ? o.lx : o.lx + 8,
          y: 19,
          snd: "thunk",
          say: "…HALF-CLEARED — it only reaches the edge—",
          wait: 560,
        }),
      );
      return {
        who: o.fin,
        fx: o.lx > 55 ? o.lx : o.lx + 8,
        fy: 18,
        fin: "volley",
        set: "…it DROPS — he's on it—",
      };
    },
  },
  {
    key: "fastbreak",
    ok: (f) => f.brk,
    drv: "y_st",
    dx: (o) => o.lx,

    approach(o) {
      const wide = [
        { who: "y_wg", x: Math.max(12, o.lx - 16), y: 34, ms: 780 },
        { who: "y_am", x: Math.min(88, o.lx + 18), y: 40, ms: 780 },
      ];
      if (o.start === "y_st") {
        o.beats.push(
          carry({
            who: "y_st",
            x: o.lx,
            y: 42,
            ms: 560,
            snd: "kick",
            say: `HE IS AWAY — ${o.nm("y_st")} runs, ${o.nm("y_wg")} and ${o.nm("y_am")} FLYING either side…`,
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
          say: `LAUNCHED — ${o.nm("y_st")} runs, ${o.nm("y_wg")} and ${o.nm("y_am")} FLYING either side…`,
          wait: 640,
          also: wide,
        }),
      );
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_st",
          x: o.lx,
          y: 18,
          ms: 560,
          snd: "kick",
          say: "…at FULL TILT — three on two…",
          wait: 600,
          rec: [o.tk],
          also: [
            { who: "y_wg", x: Math.max(10, o.lx - 16), y: 12, ms: 640 },
            { who: "y_am", x: Math.min(90, o.lx + 16), y: 14, ms: 640 },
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
        fx: o.lx > 40 ? (o.fin === "y_wg" ? 38 : 56) : o.lx + 8,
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
      o.beats.push(say({ line: "Won it HIGH — they're not set—", wait: 460 }));
      if (o.start === "y_am") {
        o.beats.push(
          carry({
            who: "y_am",
            x: 58,
            y: 42,
            ms: 480,
            snd: "kick",
            say: "…first thought FORWARD…",
            wait: 540,
          }),
        );
        return;
      }
      ch(o, o.start, "y_am", "…first thought FORWARD…", 58, 42, true);
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "y_am",
          x: o.lx + 6,
          y: 20,
          ms: 480,
          say: "…one touch — the STAB is on…",
          wait: 520,
          rec: [o.tk],
        }),
      );
      return {
        who: o.fin,
        slide: { from: "y_am", say: "…STABBED through, first ball!", rec: ["t_spine"] },
        fx: 50,
        fy: 11,
        fin: "first",
      };
    },
  },
  {
    key: "surge",
    ok: (f) => f.big && !f.brk,
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      o.beats.push(
        say({ line: "THE BIG PUSH — everything goes forward, even the back line…", wait: 560 }),
      );
      ch(o, "y_cb", "y_dm", `…${o.nm("y_dm")} steps in with it…`, 60, 56);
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
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_wg",
          x: 20,
          y: 18,
          snd: "kick",
          say: "…out wide with the OVERLOAD on…",
          wait: 520,
          also: [
            { who: "y_fb", x: 44, y: 16, ms: 800 },
            { who: "y_dm", x: 56, y: 16, ms: 800 },
          ],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "y_wg", air: true, say: "…THROWN into the mixer — bodies everywhere—" },
        fx: o.lx > 40 ? 49 : o.lx + 8,
        fy: 9,
        fin: "scramble",
      };
    },
  },

  {
    key: "pocket-onetwo",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_am",
    dx: () => 54,
    approach(o) {
      flow(o, "y_cb", "y_dm", "Calm out of the back…", null, null, 13);
      ch(
        o,
        "y_dm",
        "y_am",
        `…and the POCKET opens between their lines — ${o.nm("y_am")} takes it on the half-turn…`,
        54,
        48,
        true,
      );
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_am",
          to: "y_st",
          x: 50,
          y: 34,
          snd: "kick",
          flick: true,
          say: `…into ${o.nm("y_st")}'s feet — the one-two through the pocket…`,
          wait: 460,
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
      flow(o, "y_cb", "y_dm", "Patient in front of their block…", null, null, 17);
      ch(
        o,
        "y_dm",
        "y_cb",
        "…back again — the spine won't come out to press…",
        undefined,
        undefined,
        true,
      );
      ch(o, "y_cb", "y_dm", `…so ${o.nm("y_dm")} steps IN with it, ten yards deeper…`, 50, 50);
    },
    entry(o) {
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
          say: "…ONE ball SPLITS the centre-backs — timed to the inch!",
          rec: ["t_spine"],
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
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",

    drv: "y_wg",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_fb", "Down the side first — pulling them across…", null, null, 19);
      ch(o, "y_fb", "y_wg", `…${o.nm("y_wg")} to the corner of the box…`, 18, 26, true);
    },
    entry(o) {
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
          to: "y_am",
          x: 50,
          y: 18,
          snd: "kick",
          say: "…so it's PULLED BACK OUT — all the way to the D, where the space lives…",
          rec: [o.tk],
          wait: 600,
        }),
      );
      return {
        who: o.fin,
        slide: {
          from: "y_am",
          say: "…and moved on INSTANTLY — the middle re-entered at pace—",
          rec: ["t_spine"],
        },
        fx: 49,
        fy: 13,
        fin: pDraw(o.seed, o.index, 23) % 2 ? "smash" : "first",
      };
    },
  },
  {
    key: "box-scramble",
    ok: (f) => !f.brk && !f.big && f.lane === "CENTRE",
    drv: "y_st",
    dx: (o) => o.lx,
    approach(o) {
      flow(o, "y_cb", "y_st", "No ceremony — into the MIXER early…", 50, 40, 27);
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "y_st",
          to: "y_wg",
          x: 44,
          y: 16,
          snd: "kick",
          say: "…worked short in the crowd…",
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
      return {
        who: o.fin,
        fx: 49,
        fy: 10,
        fin: "scramble",
        set: "…he swings through the bodies—",
      };
    },
  },
];

export const MIDDLE_FAMILY_7V7 = [
  "pocket-onetwo",
  "spine-split",
  "pullback-out",
  "box-scramble",
] as const;

export const SCREAMER_POSES_7V7 = ["halfclear-volley", "edge-curler"] as const;
