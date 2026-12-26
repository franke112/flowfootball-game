import type { CarryBeat, ManId, PassBeat } from "../../beats";
import { pDraw } from "../select";
import type { DefendPattern, Scope } from "../types";
import { boxRuns, flow } from "../write";
import {
  backLine,
  lineRuns,
  pickMan,
  theirBackLine,
  theirFarRail,
  theirFarWide,
  theirOtherBack,
  theirSecondEngine,
  theirSecondForward,
} from "./cast";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });

const runs = (o: Scope, ...ex: ManId[]) =>
  boxRuns(o.lattice, false).filter((r) => !ex.includes(r.who));

const leadOf = (o: Scope): ManId => o.lattice.carrier[o.lane] ?? "t_strike";

const held = (o: Scope): ManId => o.car ?? leadOf(o);

const band = (o: Scope, ex: readonly ManId[] = []): ManId => theirSecondEngine(o, ex);

function other(o: Scope, want: ManId, ex: readonly ManId[]): ManId {
  if (!ex.includes(want)) return want;
  for (const id of o.lattice.them) if (id !== o.lattice.theirGK && !ex.includes(id)) return id;
  return want;
}

const bandFree = (o: Scope, ex: readonly ManId[]): ManId => other(o, band(o, ex), ex);

const feeder = (o: Scope, to: ManId): ManId[] => {
  for (let i = o.beats.length - 1; i >= 0; i--) {
    const b = o.beats[i];
    if (b.kind === "pass" && b.to === to) return [b.from];
  }
  return [];
};

function beaten(o: Scope): ManId[] {
  const off = (id: ManId) => Math.abs((o.lattice.anchors[id]?.[0] ?? 50) - o.lx);
  return [...backLine(o)].sort((a, b) => off(a) - off(b)).slice(0, 2);
}

export const DPAT_11V11: readonly DefendPattern[] = [
  {
    key: "d-wing-cross",
    ok: (f) => f.lane === "LEFT" || f.lane === "CENTRE",
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      flow(
        o,
        "t_spine",
        "t_fullback",
        "They go wide EARLY — no patience in this one…",
        null,
        null,
        401,
      );

      const piv = bandFree(o, ["t_fullback", car]);
      o.beats.push(
        pass({
          from: "t_fullback",
          to: piv,
          x: 27,
          y: 43,
          snd: "kick",
          flick: true,
          say: `…except it goes INSIDE first — ${o.nm(piv)}, in the line seven a side never had…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: piv,
          to: "t_fullback",
          x: 15,
          y: 47,
          snd: "kick",
          say: "…and straight back out, one touch, your block dragged one step narrow—",
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: "t_fullback",
          to: car,
          x: 18,
          y: 52,
          snd: "kick",
          say: `…${o.nm(car)} takes it on the run, chalk on his boots…`,
          wait: 600,
          also: [
            { who: theirFarRail(o, [car, "t_fullback"]), x: 84, y: 48, ms: 600, ease: "chase" },
          ],
        }),
      );
    },
    entry(o) {
      const car = held(o);

      const eng = theirSecondEngine(o, [car, o.fin]);
      o.beats.push(
        pass({
          from: car,
          to: eng,
          x: 31,
          y: 66,
          snd: "kick",
          say: `…he does not go yet — inside to ${o.nm(eng)}, and the whole thing steps up ten yards…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: eng,
          to: car,
          x: 16,
          y: 74,
          snd: "kick",
          say: `…and BACK down the line first time, ${o.nm(car)} running onto it with your man turned—`,
          wait: 540,
          also: [{ who: theirFarRail(o, [car, eng, o.fin]), x: 84, y: 66, ms: 540, ease: "chase" }],
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: 14,
          y: 90,
          ms: 680,
          snd: "kick",
          say: "—down YOUR left, all the way to the byline—",
          wait: 700,
          rec: beaten(o),
          also: runs(o, car, o.fin),
        }),
      );

      if (o.fin === car)
        return {
          who: car,
          fx: o.lx > 40 ? 44 : o.lx + 8,
          fy: 86,
          fin: "curler",
          set: "…he checks back INSIDE instead — onto his other foot…",
        };
      return {
        who: o.fin,
        cross: { from: car, air: true, say: `…the cross HANGS — ${o.nm(o.fin)} rising with it—` },
        fx: o.lx > 40 ? 48 : o.lx + 6,
        fy: 89,
        fin: pDraw(o.seed, o.index, 421) % 2 ? "header" : "volley",
      };
    },
  },

  {
    key: "d-through",
    ok: (f) => f.lane === "CENTRE",
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      flow(
        o,
        "t_spine",
        "t_screen",
        "They work it around the back, patient as you like…",
        null,
        null,
        403,
      );

      const deep = other(o, theirOtherBack(o, ["t_screen", car]), ["t_screen", car]);
      const piv = bandFree(o, [car, deep]);
      o.beats.push(
        pass({
          from: "t_screen",
          to: deep,
          x: 40,
          y: 27,
          snd: "kick",
          say: `…all the way BACK to ${o.nm(deep)}, because nothing was on and they are in no hurry…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: deep,
          to: piv,
          x: 52,
          y: 41,
          snd: "kick",
          say: `…and now it goes through ${o.nm(piv)} — the line between the lines, the one seven a side does not field…`,
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: piv,
          to: car,
          x: 54,
          y: 52,
          snd: "kick",
          say: `…in to ${o.nm(car)}'s feet, back to goal, a man on his shoulder…`,
          wait: 600,
        }),
      );
    },
    entry(o) {
      const car = held(o);
      const eng = theirSecondEngine(o, [car, o.fin]);

      const wall = other(o, theirSecondForward(o, [car, o.fin]), [car, o.fin]);
      o.beats.push(
        pass({
          from: car,
          to: wall,
          x: 48,
          y: 46,
          snd: "kick",
          flick: true,
          say: `…he cannot turn with that man on him, so it goes FIRST TIME back into ${o.nm(wall)}…`,
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: wall,
          to: car,
          x: o.lx,
          y: 60,
          snd: "kick",
          say: "…and he spins off the shoulder to take the return. NOW he is facing you, and that is the whole difference—",
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: car,
          to: eng,
          x: 60,
          y: 66,
          snd: "kick",
          flick: true,
          say: `…laid back FIRST TIME — ${o.nm(eng)} has his head up, the killer ball is ON…`,
          wait: 480,
        }),
      );
      if (eng === o.fin)
        return {
          who: eng,
          fx: 52,
          fy: 84,
          fin: "first",
          set: "…and he hits it himself, off the lay-off, no back-lift…",
        };
      return {
        who: o.fin,
        slide: { from: eng, say: "…THREADED through YOUR line — he's in behind!", rec: beaten(o) },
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
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      o.beats.push(
        pass({
          from: "t_spine",
          to: "t_screen",
          snd: "kick",
          flick: true,
          say: "Patient, square, right in front of your block…",
          wait: 540,
        }),
      );

      const piv = bandFree(o, ["t_screen", car]);
      o.beats.push(
        pass({
          from: "t_screen",
          to: piv,
          x: 60,
          y: 39,
          snd: "kick",
          say: `…up into ${o.nm(piv)} between your lines — and your block has to come with him…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: piv,
          to: "t_screen",
          x: 64,
          y: 45,
          snd: "kick",
          flick: true,
          say: "…and laid straight back. Same man, same pass, ten yards further up the pitch than it was—",
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: "t_screen",
          to: car,
          x: 74,
          y: 52,
          snd: "kick",
          say: `…and ${o.nm(car)} arrives onto it at pace…`,
          wait: 600,
          also: [{ who: theirFarWide(o, [car, "t_screen"]), x: 88, y: 58, ms: 620, ease: "chase" }],
        }),
      );
    },
    entry(o) {
      const car = held(o);

      o.beats.push(
        carry({
          who: car,
          x: 80,
          y: 63,
          ms: 600,
          snd: "kick",
          say: "…he takes the first man on the outside and does not even slow down…",
          wait: 600,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: 85,
          y: 74,
          ms: 620,
          snd: "kick",
          say: "…and the SECOND one shows him the line, which is precisely where he wanted to go—",
          wait: 620,
          rec: beaten(o),
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: 88,
          y: 89,
          ms: 680,
          snd: "kick",
          say: "—round the OUTSIDE of your box, all the way to the byline—",
          wait: 700,
          rec: beaten(o),
          also: runs(o, car, o.fin),
        }),
      );
      if (o.fin === car)
        return {
          who: car,
          fx: 76,
          fy: 84,
          fin: "smash",
          set: "…he stands it up and steps back onto it himself…",
        };
      return {
        who: o.fin,
        cross: { from: car, say: `…PULLED BACK to the edge — ${o.nm(o.fin)} is the arrival—` },
        fx: o.lx > 55 ? 66 : 56,
        fy: 84,
        fin: "smash",
      };
    },
  },

  {
    key: "d-longball",
    ok: () => true,
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      const back = theirOtherBack(o, ["t_spine"]);
      flow(
        o,
        "t_spine",
        back,
        "Back across to the other centre-half, and the head goes UP…",
        null,
        null,
        405,
      );

      const piv = bandFree(o, [back, car, "t_spine"]);
      o.beats.push(
        pass({
          from: back,
          to: piv,
          x: 50,
          y: 33,
          snd: "kick",
          say: `…they would rather play, and they try — into ${o.nm(piv)}, facing his own goal…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: piv,
          to: back,
          x: o.lattice.anchors[back]?.[0] ?? 50,
          y: 25,
          snd: "kick",
          say: "…and he is shut down before he has looked up. Straight back where it came from — and NOW the head goes up.",
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: back,
          to: car,
          x: o.lx,
          y: 62,
          air: true,
          pace: "loft",
          snd: "kick",
          say: `The LONG one — up it goes, ${o.nm(car)} underneath it…`,
          wait: 660,
          also: lineRuns(backLine(o), 76, 640, "chase"),
        }),
      );
      o.beats.push({
        kind: "bobble",
        who: car,
        say: "…brought DOWN on his chest, first touch out of his feet…",
        wait: 640,
      });
    },
    entry(o) {
      const car = held(o);

      const runner = other(o, theirSecondForward(o, [car, o.fin]), [car, o.fin]);
      o.beats.push(
        pass({
          from: car,
          to: runner,
          x: o.lx > 50 ? o.lx - 9 : o.lx + 9,
          y: 68,
          snd: "kick",
          flick: true,
          say: `…he does not try to beat anybody with it — nodded down into ${o.nm(runner)}, who was always going to be there…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: runner,
          to: car,
          x: o.lx,
          y: 76,
          snd: "kick",
          say: "…and it comes STRAIGHT back to him, with your line still walking out and his back to nobody now—",
          wait: 540,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 84,
          ms: 640,
          snd: "kick",
          say: "—and he TURNS — straight through your line—",
          wait: 680,
          rec: beaten(o),
        }),
      );
      if (o.fin !== car)
        return {
          who: o.fin,
          slide: { from: car, say: `…touched square for ${o.nm(o.fin)}—` },
          fx: o.lx > 50 ? o.lx - 8 : o.lx + 8,
          fy: 87,
          fin: "volley",
        };
      return { who: car, fx: o.lx, fy: 86, fin: "volley", set: "…and it sits up for him…" };
    },
  },

  {
    key: "d-switch-probe",
    ok: () => true,
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      const line = theirBackLine(o);
      const leftEnd = line[0] ?? "t_fullback";
      const rightEnd = line[line.length - 1] ?? "t_fullback";

      const first = o.lx > 50 ? leftEnd : rightEnd;
      const second = o.lx > 50 ? rightEnd : leftEnd;

      const say = "Side to side across their back line — they will not be hurried…";
      if (first === "t_spine") {
        const at = o.lattice.anchors[first];
        o.beats.push({
          kind: "carry",
          who: first,

          x: at?.[0] ?? o.lx,
          y: at?.[1] ?? 30,
          ease: "settle",
          wait: 540,
          say,
        });
      } else {
        flow(o, "t_spine", first, say, null, null, 407);
      }
      o.beats.push(
        pass({
          from: first,
          to: second,
          x: o.lattice.anchors[second]?.[0] ?? o.lx,
          y: 30,
          air: true,
          snd: "kick",
          say: `…and SWITCHED, right across the width of it, to ${o.nm(second)}…`,
          wait: 600,
        }),
      );

      const relay = bandFree(o, [first, second, car]);
      o.beats.push(
        pass({
          from: second,
          to: first,
          x: o.lattice.anchors[first]?.[0] ?? 50,
          y: 33,
          air: true,
          snd: "kick",
          say: "…and BACK the other way — because you slid, and they watched you slide…",
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: first,
          to: relay,
          x: 50,
          y: 40,
          snd: "kick",
          say: `…through ${o.nm(relay)} in the middle of it this time, one touch, no back-lift…`,
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: relay,
          to: car,
          x: o.lx > 50 ? o.lx - 4 : o.lx + 4,
          y: 52,
          snd: "kick",
          say: `…probing forward now — ${o.nm(car)} takes it, and your shape is a stride behind the ball…`,
          wait: 640,
        }),
      );
    },
    entry(o) {
      const ly = o.lane === "EDGE" ? 70 : 82;
      const car = held(o);

      const ex = [car, o.fin, ...feeder(o, car)];
      const up = ["t_pivot", "t_late", "t_screen", "t_wing2", "t_wing", "t_strike2"] as const;
      const with2 = other(o, pickMan(o, up, ex), ex);
      o.beats.push(
        pass({
          from: car,
          to: with2,
          x: o.lx > 50 ? o.lx - 11 : o.lx + 11,
          y: 58,
          snd: "kick",
          say: `…and ${o.nm(with2)} is up beside him now — two of them running at a line of yours that is still turning…`,
          wait: 520,
          also: [
            {
              who: theirSecondForward(o, [car, with2]),
              x: o.lx,
              y: 70,
              ms: 620,
              ease: "burst",
            },
          ],
        }),
      );
      o.beats.push(
        pass({
          from: with2,
          to: car,
          x: o.lx,
          y: ly - 12,
          snd: "kick",
          say: "…given back into his stride, and he has not had to break step once—",
          wait: 540,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: ly - 8,
          snd: "kick",
          say: `—THROUGH your line — ${o.threatLabel ? o.threatLabel.toLowerCase() : "the danger"}—`,
          ms: 560,
          wait: 640,
          rec: beaten(o),
        }),
      );
      return {
        who: o.fin === car ? car : o.fin,
        slide: o.fin !== car ? { from: car, say: "…worked across the face of it—" } : null,
        fx: o.lx,
        fy: ly,
        fin: "first",
        set: "…he shapes to shoot…",
      };
    },
  },

  {
    key: "d-overlap-pull",
    ok: (f) => f.lane !== "CENTRE",
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      const line = theirBackLine(o);
      const flank = (o.lx > 50 ? line[line.length - 1] : line[0]) ?? "t_fullback";

      const from = flank === "t_spine" ? theirOtherBack(o, ["t_spine"]) : flank;
      flow(
        o,
        "t_spine",
        from,
        `Out of the back line to ${o.nm(from)} — they build on the flank…`,
        null,
        null,
        409,
      );

      const piv = bandFree(o, [from, car]);
      o.beats.push(
        pass({
          from,
          to: piv,
          x: 50,
          y: 36,
          snd: "kick",
          say: `…in off the flank to ${o.nm(piv)} first, and watch your wide man tuck in with it…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: piv,
          to: from,
          x: o.lx > 50 ? 76 : 24,
          y: 44,
          snd: "kick",
          say: "…which is the whole trick — back out to the flank, and the touchline is a yard emptier than it was—",
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from,
          to: car,
          x: o.lx > 50 ? 78 : 22,
          y: 54,
          snd: "kick",
          say: `…${o.nm(car)} takes it wide, and he waits — he WANTS your man to commit…`,
          wait: 600,
        }),
      );
    },
    entry(o) {
      const car = held(o);
      const rail = o.lx > 50 ? theirFarRail(o, [car, o.fin]) : "t_fullback";
      const tgt = o.fin === rail ? theirSecondForward(o, [rail]) : o.fin;
      const outX = o.lx > 50 ? 90 : 10;

      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 74 : 26,
          y: 62,
          ms: 600,
          snd: "kick",
          say: "…he rolls it under his sole and comes INSIDE — daring your full-back to follow him…",
          wait: 600,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 79 : 21,
          y: 72,
          ms: 620,
          snd: "kick",
          say: "…and back out again the moment he leans. Two touches, and the picture has changed—",
          wait: 620,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 80 : 20,
          y: 82,
          ms: 620,
          snd: "kick",
          say: `…${o.nm(car)} drives at your full-back — and here comes the OVERLAP—`,
          wait: 640,
          also: [{ who: rail, x: outX, y: 84, ms: 620, ease: "burst" }],
        }),
      );
      o.beats.push(
        pass({
          from: car,
          to: rail,
          x: outX,
          y: 90,
          snd: "kick",
          say: `…released OUTSIDE him — ${o.nm(rail)} is round the back of your line—`,
          wait: 560,
          rec: beaten(o),
          also: runs(o, car, rail, tgt),
        }),
      );
      return {
        who: tgt,
        cross: { from: rail, say: `…and it is PULLED BACK — ${o.nm(tgt)} coming onto it—` },
        fx: o.lx > 50 ? 64 : 40,
        fy: 86,
        fin: pDraw(o.seed, o.index, 423) % 2 ? "sweep" : "smash",
      };
    },
  },

  {
    key: "d-halfspace-slip",
    ok: (f) => f.lane !== "CENTRE",
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      flow(
        o,
        "t_spine",
        "t_screen",
        "They circulate in front of your block, hunting the seam…",
        null,
        null,
        411,
      );

      const wideMan = other(o, theirFarWide(o, ["t_screen", car]), ["t_screen", car]);
      o.beats.push(
        pass({
          from: "t_screen",
          to: wideMan,
          x: o.lx > 50 ? 14 : 86,
          y: 46,
          air: true,
          snd: "kick",
          say: `…the OTHER touchline first — ${o.nm(wideMan)}, as far from the danger as they can put it…`,
          wait: 560,
        }),
      );
      o.beats.push(
        pass({
          from: wideMan,
          to: "t_screen",
          x: 50,
          y: 48,
          snd: "kick",
          say: "…and straight back inside. That was not a chance, that was a QUESTION — and your block answered it by narrowing—",
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: "t_screen",
          to: car,
          x: o.lx,
          y: 54,
          snd: "kick",
          say: `…${o.nm(car)} takes it on the half-turn, and your block has to choose…`,
          wait: 600,
        }),
      );
    },
    entry(o) {
      const car = held(o);
      const eng = theirSecondEngine(o, [car, o.fin]);

      const hx = o.lx > 50 ? 76 : 24;

      const third = other(o, theirSecondForward(o, [car, eng, o.fin]), [car, eng, o.fin]);
      o.beats.push(
        pass({
          from: car,
          to: third,
          x: o.lx > 50 ? o.lx - 8 : o.lx + 8,
          y: 60,
          snd: "kick",
          flick: true,
          say: `…square to ${o.nm(third)}, one touch, and every one of your bodies turns to look at it…`,
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: third,
          to: car,
          x: o.lx,
          y: 66,
          snd: "kick",
          flick: true,
          say: "…and it is back to him before your nearest man has finished turning. One touch each. Nobody has broken stride.",
          wait: 500,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 72,
          ms: 600,
          snd: "kick",
          say: "…he carries it into the space between your lines — and NOBODY steps…",
          wait: 620,
          also: [{ who: eng, x: hx, y: 78, ms: 620, ease: "burst" }],
        }),
      );
      o.beats.push(
        pass({
          from: car,
          to: eng,
          x: hx,
          y: 86,
          pace: "drill",
          snd: "kick",
          say: `…SLIPPED between your full-back and your centre-half — ${o.nm(eng)} is through—`,
          wait: 560,
          rec: beaten(o),
          also: runs(o, car, eng, o.fin),
        }),
      );
      if (eng === o.fin)
        return {
          who: eng,
          fx: hx,
          fy: 88,
          fin: "oneonone",
          set: `…and there is nothing between him and ${o.gkY}…`,
        };
      return {
        who: o.fin,
        slide: { from: eng, say: `…squared across your six-yard line for ${o.nm(o.fin)}—` },
        fx: o.lx > 50 ? 56 : 44,
        fy: 89,
        fin: "tapin",
      };
    },
  },

  {
    key: "d-second-ball",
    ok: () => true,
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      const head = beaten(o)[0] ?? "y_cb";
      const second = theirSecondEngine(o, [car, o.fin]);

      const bait = bandFree(o, ["t_spine", car, o.fin]);
      o.beats.push(
        pass({
          from: "t_spine",
          to: bait,
          x: 50,
          y: 34,
          snd: "kick",
          say: `…they go short first, into ${o.nm(bait)}, and your front man goes charging out at him…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: bait,
          to: "t_spine",
          x: 44,
          y: 24,
          snd: "kick",
          say: "…which is exactly what they wanted. Back to the centre-half — and there are fifty yards of grass where your man was standing.",
          wait: 540,
        }),
      );
      o.beats.push(
        pass({
          from: "t_spine",
          to: car,
          x: o.lx,
          y: 70,
          air: true,
          pace: "loft",
          snd: "kick",
          say: `The first ball is LAUNCHED at ${o.nm(car)}…`,
          wait: 620,
          also: lineRuns(backLine(o), 78, 620, "chase"),
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: head,
        to: null,
        x: o.lx > 50 ? o.lx - 8 : o.lx + 8,
        y: 62,
        say: `…and ${o.nm(head)} climbs and wins it — HEADED away, but only as far as the edge…`,
        wait: 560,
      });
      o.beats.push({
        kind: "steal",
        by: second,
        say: `…THEY WIN THE SECOND ONE — ${o.nm(second)}, higher up the pitch than the first—`,
        wait: 620,
      });
      o.car = second;
    },
    entry(o) {
      const car = held(o);

      const spare = other(o, theirSecondForward(o, [car, o.fin]), [car, o.fin]);
      o.beats.push(
        pass({
          from: car,
          to: spare,
          x: o.lx > 50 ? o.lx - 12 : o.lx + 12,
          y: 66,
          snd: "kick",
          say: `…he does not smash it — rolled to ${o.nm(spare)}, who has walked into forty square yards nobody is in…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: spare,
          to: car,
          x: o.lx,
          y: 74,
          snd: "kick",
          say: "…and returned in front of him at pace. Your line is still facing its own goal—",
          wait: 540,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 80,
          ms: 620,
          snd: "kick",
          say: "—and they COME AGAIN, straight back at a line that has not reset—",
          wait: 660,
          rec: beaten(o),
          also: runs(o, car, o.fin),
        }),
      );
      if (o.fin === car)
        return {
          who: car,
          fx: o.lx,
          fy: 82,
          fin: "first",
          set: "…one touch to set it, and he LEANS on it…",
        };
      return {
        who: o.fin,
        cross: { from: car, say: `…dug back across the face of goal — ${o.nm(o.fin)} attacks it—` },
        fx: o.lx > 50 ? 58 : 44,
        fy: 87,
        fin: pDraw(o.seed, o.index, 425) % 2 ? "smash" : "volley",
      };
    },
  },

  {
    key: "d-swing-back",

    ok: (f) => f.lane === "CENTRE",
    car: null,
    approach(o) {
      const car = leadOf(o) === o.fin ? "t_wing" : leadOf(o);
      o.car = car;
      const near = o.lx > 50 ? theirFarRail(o, [car]) : "t_fullback";
      flow(
        o,
        "t_spine",
        near,
        `Worked out to ${o.nm(near)} — they stretch you to the touchline…`,
        null,
        null,
        413,
      );

      const front = other(o, theirSecondForward(o, [near, car]), [near, car]);
      o.beats.push(
        pass({
          from: near,
          to: front,
          x: o.lx > 50 ? 72 : 28,
          y: 46,
          snd: "kick",
          say: `…up the line into ${o.nm(front)}'s back, and he does not even have to control it…`,
          wait: 520,
        }),
      );
      o.beats.push(
        pass({
          from: front,
          to: near,
          x: o.lx > 50 ? 82 : 18,
          y: 50,
          snd: "kick",
          flick: true,
          say: "…cushioned off his shin, straight back into the overlap. One touch, and they are past your first line—",
          wait: 500,
        }),
      );
      o.beats.push(
        pass({
          from: near,
          to: car,
          x: o.lx > 50 ? 80 : 20,
          y: 56,
          snd: "kick",
          say: `…${o.nm(car)} inside him, and your shape is already sliding across…`,
          wait: 600,
        }),
      );
    },
    entry(o) {
      const car = held(o);
      const far = o.lx > 50 ? "t_fullback" : theirFarWide(o, [car, o.fin]);
      const farX = o.lx > 50 ? 12 : 88;

      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 84 : 16,
          y: 66,
          ms: 600,
          snd: "kick",
          say: "…he goes at the touchline first, because that is the one direction you cannot double up on him…",
          wait: 600,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 87 : 13,
          y: 77,
          ms: 620,
          snd: "kick",
          say: "…and a second stride takes him past the man who came to help. Now there are two of you beaten—",
          wait: 620,
          rec: beaten(o),
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? 88 : 12,
          y: 88,
          ms: 660,
          snd: "kick",
          say: "—to the byline, and every one of your bodies is set against him—",
          wait: 660,
          rec: beaten(o),
        }),
      );
      o.beats.push(
        pass({
          from: car,
          to: far,
          x: farX,
          y: 84,
          air: true,
          cross: true,
          snd: "kick",
          say: `…SWUNG all the way over — ${o.nm(far)} is on his OWN at the back post—`,
          wait: 660,
          also: runs(o, car, far, o.fin),
        }),
      );
      if (far === o.fin)
        return {
          who: far,
          fx: farX > 50 ? 72 : 28,
          fy: 88,
          fin: "volley",
          set: "…and he has the whole of it to himself…",
        };
      return {
        who: o.fin,
        cross: {
          from: far,
          say: `…and it comes BACK across your six-yard line — ${o.nm(o.fin)} attacking it—`,
        },
        fx: o.lx > 50 ? 46 : 54,
        fy: 90,
        fin: pDraw(o.seed, o.index, 427) % 2 ? "header" : "tapin",
      };
    },
  },

  {
    key: "d-third-man-run",
    ok: () => true,
    car: null,
    approach(o) {
      const car = leadOf(o);
      o.car = car;
      flow(
        o,
        "t_spine",
        "t_screen",
        "Through the middle third now, three passes in a blink…",
        null,
        null,
        415,
      );

      const relay = bandFree(o, ["t_screen", car]);
      o.beats.push(
        pass({
          from: "t_screen",
          to: relay,
          x: o.lx > 50 ? o.lx - 12 : o.lx + 12,
          y: 42,
          snd: "kick",
          flick: true,
          say: `…one touch to ${o.nm(relay)}…`,
          wait: 440,
        }),
      );
      o.beats.push(
        pass({
          from: relay,
          to: "t_screen",
          x: o.lx,
          y: 48,
          snd: "kick",
          flick: true,
          say: "…one touch back, and neither of them has stopped it once — they are moving it quicker than you can turn your head—",
          wait: 460,
        }),
      );
      o.beats.push(
        pass({
          from: "t_screen",
          to: car,
          x: o.lx,
          y: 56,
          snd: "kick",
          say: `…${o.nm(car)} between your lines, facing FORWARD…`,
          wait: 600,
        }),
      );
    },
    entry(o) {
      const car = held(o);
      const one = car === o.fin ? theirSecondForward(o, [o.fin]) : car;
      const two = theirSecondEngine(o, [one, o.fin]);
      const inX = o.lx > 50 ? o.lx - 10 : o.lx + 10;

      o.beats.push(
        carry({
          who: car,
          x: o.lx > 50 ? o.lx - 7 : o.lx + 7,
          y: 62,
          ms: 580,
          snd: "kick",
          say: "…and he comes OFF the line of the pass — straight into the gap the last two made for him…",
          wait: 600,
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 68,
          ms: 580,
          snd: "kick",
          say: "…nobody within five yards of him, and every one of your midfielders is now BEHIND the ball—",
          wait: 600,
        }),
      );
      if (car !== one)
        o.beats.push(
          pass({
            from: car,
            to: one,
            x: o.lx > 50 ? o.lx - 6 : o.lx + 6,
            y: 71,
            snd: "kick",
            say: `…${o.nm(car)} lays it off and KEEPS RUNNING…`,
            wait: 520,
          }),
        );
      o.beats.push(
        carry({
          who: one,
          x: o.lx,
          y: 74,
          ms: 560,
          snd: "kick",
          say: `…${o.nm(one)} carries it at your last line…`,
          wait: 580,
          also: [{ who: two, x: inX, y: 76, ms: 580, ease: "chase" }],
        }),
      );
      o.beats.push(
        pass({
          from: one,
          to: two,
          x: inX,
          y: 80,
          snd: "kick",
          flick: true,
          say: `…in to ${o.nm(two)}, one touch, and it comes back the other way—`,
          wait: 500,
          rec: beaten(o),
          also: runs(o, one, two, o.fin),
        }),
      );
      if (two === o.fin)
        return {
          who: two,
          fx: inX,
          fy: 84,
          fin: "first",
          set: "…and he keeps it himself — through on the angle…",
        };
      return {
        who: o.fin,
        slide: {
          from: two,
          say: `…but the THIRD man has gone beyond them BOTH — ${o.nm(o.fin)}!`,
          rec: beaten(o),
        },
        fx: o.lx > 50 ? o.lx - 4 : o.lx + 4,
        fy: 88,
        fin: pDraw(o.seed, o.index, 429) % 2 ? "sweep" : "first",
      };
    },
  },
];
