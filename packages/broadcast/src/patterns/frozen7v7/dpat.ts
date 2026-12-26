import type { CarryBeat, PassBeat, SayBeat } from "../../beats";
import { pDraw } from "../select";
import type { DefendPattern, Scope, TurnoverSequence } from "../types";
import { boxRuns, flow } from "../write";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });
const runs = (o: Scope, ex1?: string, ex2?: string) => boxRuns(o.lattice, false, ex1, ex2);

export const DPAT_7V7: readonly DefendPattern[] = [
  {
    key: "d-wing-cross",
    ok: (f) => f.lane === "LEFT" || f.lane === "CENTRE",
    car: "t_wing",
    approach(o) {
      flow(o, "t_spine", "t_fullback", "They go wide early…", null, null, 47);
      o.beats.push(
        pass({
          from: "t_fullback",
          to: "t_wing",
          x: 22,
          y: 50,
          snd: "kick",
          say: "…their winger takes it, chalk on his boots…",
          wait: 600,
        }),
      );
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "t_wing",
          x: 12,
          y: 91,
          ms: 680,
          snd: "kick",
          say: "—down YOUR left, all the way to the byline—",
          wait: 700,
          rec: ["y_fb"],
          also: runs(o, "t_wing", o.fin),
        }),
      );
      return {
        who: o.fin,
        cross: { from: "t_wing", air: true, say: "…the cross comes in — bodies rising—" },
        fx: o.lx > 40 ? 48 : o.lx + 6,
        fy: 92,
        fin: pDraw(o.seed, o.index, 73) % 2 ? "header" : "volley",
      };
    },
  },
  {
    key: "d-through",
    ok: (f) => f.lane === "CENTRE",
    car: "t_strike",
    approach(o) {
      flow(o, "t_spine", "t_screen", "They work it around the back…", null, null, 53);
      o.beats.push(
        pass({
          from: "t_screen",
          to: "t_strike",
          x: 54,
          y: 52,
          snd: "kick",
          say: "…into their striker's feet, back to goal…",
          wait: 600,
        }),
      );
    },
    entry(o) {
      o.beats.push(
        pass({
          from: "t_strike",
          to: "t_screen",
          x: 66,
          y: 60,
          snd: "kick",
          flick: true,
          say: "…laid back — the killer ball is ON…",
          wait: 480,
        }),
      );
      return {
        who: o.fin,
        slide: {
          from: "t_screen",
          say: "…THREADED through YOUR line — he's in behind!",
          rec: ["y_cb"],
        },
        fx: 50,
        fy: 88,
        fin: "oneonone",
        set: `…in on ${o.gkY}, one on one…`,
      };
    },
  },
  {
    key: "d-edge-cutback",
    ok: (f) => f.lane === "EDGE" || f.lane === "CENTRE",
    car: "t_late",
    approach(o) {
      o.beats.push(
        pass({
          from: "t_spine",
          to: "t_screen",
          snd: "kick",
          flick: true,
          say: "Patient, to their left…",
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: "t_screen",
          to: "t_late",
          x: 74,
          y: 52,
          snd: "kick",
          say: "…the late mid arrives onto it…",
          wait: 600,
        }),
      );
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "t_late",
          x: 88,
          y: 90,
          ms: 680,
          snd: "kick",
          say: "—round the OUTSIDE of your box, to the byline—",
          wait: 700,
          rec: ["y_dm"],
        }),
      );
      return {
        who: o.fin,
        cross: { from: "t_late", say: "…PULLED BACK to the edge — the arrival—" },
        fx: o.lx > 55 ? 66 : 56,
        fy: 84,
        fin: "smash",
      };
    },
  },
  {
    key: "d-longball",
    ok: () => true,
    car: "t_strike",
    approach(o) {
      o.beats.push(
        pass({
          from: "t_spine",
          to: "t_strike",
          x: o.lx,
          y: 50,
          air: true,
          pace: "loft",
          snd: "kick",
          say: "The LONG ball — up it goes, their striker underneath it…",
          wait: 660,
        }),
      );
      o.beats.push({
        kind: "bobble",
        who: "t_strike",
        say: "…brought DOWN on his chest…",
        wait: 640,
      });
    },
    entry(o) {
      o.beats.push(
        carry({
          who: "t_strike",
          x: o.lx,
          y: 84,
          ms: 640,
          snd: "kick",
          say: "—and he TURNS — through your line—",
          wait: 680,
          rec: ["y_cb", "y_dm"],
        }),
      );
      if (o.fin !== "t_strike")
        return {
          who: o.fin,
          slide: { from: "t_strike", say: "…touched square—" },
          fx: o.lx > 50 ? o.lx - 6 : o.lx + 6,
          fy: 88,
          fin: "volley",
        };
      return { who: "t_strike", fx: o.lx, fy: 86, fin: "volley", set: "…it sits up for him…" };
    },
  },
  {
    key: "d-switch-probe",
    ok: () => true,
    car: null,
    approach(o) {
      const car = o.lattice.carrier[o.lane] ?? "t_strike";
      o.car = car;
      if (o.lane === "LEFT")
        o.beats.push(
          pass({
            from: "t_spine",
            to: "t_fullback",
            flick: true,
            snd: "kick",
            say: "Side to side — SWITCHED to their right…",
            wait: 560,
          }),
        );
      else
        o.beats.push(
          pass({
            from: "t_spine",
            to: "t_screen",
            flick: true,
            snd: "kick",
            say: "They work it around the back…",
            wait: 560,
          }),
        );
      o.beats.push(
        pass({
          from: o.lane === "LEFT" ? "t_fullback" : "t_screen",
          to: car,
          x: o.lx > 50 ? o.lx - 4 : o.lx + 4,
          y: 52,
          snd: "kick",
          say: `…probing forward — ${o.nm(car)} takes it…`,
          wait: 640,
        }),
      );
    },

    entry(o) {
      const ly = o.lane === "EDGE" ? 70 : 82;
      const car = o.car ?? "t_strike";
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: ly - 8,
          snd: "kick",
          say: `—THROUGH your line — ${o.threatLabel ? o.threatLabel.toLowerCase() : "the danger"}—`,
          ms: 560,
          wait: 640,
          rec: ["y_cb", "y_dm"],
        }),
      );
      return {
        who: o.fin === car ? car : o.fin,
        slide: o.fin !== car ? { from: car, say: "…worked across—" } : null,
        fx: o.lx,
        fy: ly,
        fin: "first",
        set: "…he shapes to shoot…",
      };
    },
  },
];

export const TSEQ_7V7: readonly TurnoverSequence[] = [
  {
    key: "step-up",
    ok: (f) => f.lane === "CENTRE",
    mech: "intercepted",
    beats(o) {
      o.beats.push(
        say({
          line: "Your line STEPS UP together — the trap is set…",
          wait: 560,
          also: [
            { who: "y_fb", x: 24, y: 72, ms: 600, ease: "chase" },
            { who: "y_cb", x: 50, y: 74, ms: 600, ease: "chase" },
            { who: "y_dm", x: 76, y: 72, ms: 600, ease: "chase" },
          ],
        }),
      );
      o.beats.push(
        carry({
          who: o.car ?? "t_strike",
          x: o.lx,
          y: 58,
          ms: 480,
          say: "…they try to thread it anyway…",
          wait: 540,
        }),
      );
      o.beats.push({
        kind: "cut",
        by: "y_cb",
        fx: o.lx,
        fy: 70,
        say: `CAUGHT — ${o.nm("y_cb")} steps in front of it, clean as you like!`,
        wait: 780,
      });
    },
  },
  {
    key: "double-up",
    ok: (f) => f.lane !== "CENTRE",
    mech: "tackled",
    beats(o) {
      o.beats.push(
        carry({
          who: o.car ?? "t_strike",
          x: o.lx > 50 ? 84 : 16,
          y: 60,
          ms: 520,
          say: "…he tries the outside — but look at the DOUBLE-UP…",
          wait: 580,
          also: [
            { who: "y_fb", x: o.lx > 50 ? 78 : 22, y: 66, ms: 560, ease: "chase" },
            { who: "y_wg", x: o.lx > 50 ? 90 : 10, y: 53, ms: 560, ease: "chase" },
          ],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: "y_fb",
        vic: o.car ?? "t_strike",
        say: `STRIPPED — two on one, ${o.nm("y_fb")} comes away with it!`,
        wait: 800,
      });
    },
  },
  {
    key: "shepherd",
    ok: (f) => f.lane !== "CENTRE",
    mech: "tackled",
    beats(o) {
      o.beats.push(
        carry({
          who: o.car ?? "t_strike",
          x: o.lx > 50 ? 92 : 8,
          y: 66,
          ms: 620,
          say: `…${o.nm("y_fb")} won't dive in — he USHERS him wide, no lane, no foul…`,
          wait: 640,
          also: [{ who: "y_fb", x: o.lx > 50 ? 88 : 12, y: 70, ms: 600, ease: "chase" }],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: "y_fb",
        vic: o.car ?? "t_strike",
        say: `…and the touchline defends WITH him — ${o.nm("y_fb")} picks his moment and takes it!`,
        wait: 800,
      });
    },
  },
  {
    key: "jockey",
    ok: () => true,
    mech: "intercepted",
    beats(o) {
      o.beats.push(
        carry({
          who: o.car ?? "t_strike",
          x: o.lx,
          y: 56,
          ms: 520,
          say: `…${o.nm("y_dm")} backs off, DELAYS him — the recover runs are coming…`,
          wait: 600,
          also: [
            { who: "y_dm", x: o.lx, y: 64, ms: 560, ease: "chase" },
            { who: "y_st", x: 50, y: 50, ms: 700, ease: "chase" },
            { who: "y_wg", x: 30, y: 54, ms: 700, ease: "chase" },
          ],
        }),
      );
      o.beats.push({
        kind: "cut",
        by: "y_dm",
        fx: o.lx,
        fy: 68,
        say: "NOW he pounces — cut out, the delay did it!",
        wait: 780,
      });
    },
  },

  {
    key: "smother",
    ok: () => true,
    mech: "smothered",
    beats(o) {
      o.beats.push(
        carry({
          who: o.car ?? "t_strike",
          x: o.lx,
          y: 52,
          ms: 560,
          say: "…and nobody bites — your block SITS, every lane shut in front of him…",
          wait: 620,
          also: [
            { who: "y_fb", x: 30, y: 72, ms: 600, ease: "chase" },
            { who: "y_cb", x: 50, y: 74, ms: 600, ease: "chase" },
            { who: "y_dm", x: 70, y: 72, ms: 600, ease: "chase" },
          ],
        }),
      );
      o.beats.push(
        say({
          line: "…he looks up. Nothing on. Sideways… backwards… the move is dying on its feet…",
          wait: 640,
        }),
      );
      o.beats.push({
        kind: "steal",
        by: "y_cb",
        say: `SMOTHERED by the shape — it never got started. ${o.nm("y_cb")} strolls out with it.`,
        wait: 720,
      });
    },
  },
];
