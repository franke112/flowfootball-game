import type { CarryBeat, DiveBeat, ManId, PassBeat, SayBeat } from "../../beats";
import type { BankVariant, Scope } from "../types";
import { boxRuns } from "../write";
import { farRail, farWide, otherBack, screener, secondEngine, secondForward } from "./cast";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const dive = (b: Omit<DiveBeat, "kind">): DiveBeat => ({ kind: "dive", ...b });
const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });

const runs = (o: Scope, ...ex: ManId[]) =>
  boxRuns(o.lattice, true).filter((r) => !ex.includes(r.who));

const aimOf = (o: Scope, crosser: ManId): ManId =>
  o.fin === crosser ? secondForward(o, [crosser]) : o.fin;

function otherThan(o: Scope, want: ManId, not: readonly ManId[]): ManId {
  if (!not.includes(want)) return want;
  const keepers = [o.lattice.yourGK, o.lattice.theirGK];
  for (const id of o.lattice.you) if (!not.includes(id) && !keepers.includes(id)) return id;
  return want;
}

function openTo(o: Scope, to: ManId, line: string, x: number, y: number): void {
  if (o.start === to) return;
  o.beats.push(pass({ from: o.start, to, x, y, snd: "kick", say: line, wait: 560 }));
}

function station(o: Scope, want: readonly ManId[], n: number): ManId[] {
  const keepers = [o.lattice.yourGK, o.lattice.theirGK];
  const taken = new Set<ManId>([o.start]);
  const out: ManId[] = [];
  const add = (id: ManId): void => {
    if (out.length >= n || taken.has(id) || keepers.includes(id)) return;
    if (o.lattice.anchors[id] == null) return;
    out.push(id);
    taken.add(id);
  };
  for (const id of want) add(id);
  for (const id of o.lattice.you) add(id);
  return out;
}

function post(o: Scope, id: ManId): { x: number; y: number } {
  const a = o.lattice.anchors[id];
  return { x: a?.[0] ?? 50, y: a?.[1] ?? 62 };
}

function hold(o: Scope, route: readonly ManId[], lines: readonly [string, string, string]): void {
  if (o.picked) return;
  const [a, b, c, d, e] = station(o, route, 5);
  const pa = post(o, a);
  const pb = post(o, b);
  const pc = post(o, c);
  const pd = post(o, d);
  const pe = post(o, e);
  o.beats.push(say({ line: lines[0], wait: 560 }));
  o.beats.push(
    pass({
      from: o.start,
      to: a,
      x: pa.x,
      y: pa.y,
      snd: "kick",
      say: `${o.nm(o.start)} checks, and lays it back to ${o.nm(a)}…`,
      wait: 480,
    }),
  );
  o.beats.push(
    pass({
      from: a,
      to: b,
      x: pb.x,
      y: pb.y,
      snd: "kick",
      say: `…square to ${o.nm(b)}, and there is no hurry in any of it…`,
      wait: 460,
    }),
  );
  o.beats.push(
    carry({
      who: b,
      x: pb.x + (pb.x < 50 ? 5 : -5),
      y: Math.max(12, pb.y - 4),
      ms: 560,
      ease: "m",
      say: lines[1],
      wait: 520,
    }),
  );
  o.beats.push(
    pass({
      from: b,
      to: c,
      x: pc.x,
      y: pc.y,
      air: true,
      snd: "kick",
      say: `…and the switch — the whole width of it, over to ${o.nm(c)}…`,
      wait: 620,
    }),
  );
  o.beats.push(
    pass({
      from: c,
      to: d,
      x: pd.x,
      y: pd.y,
      snd: "kick",
      say: `…back inside to ${o.nm(d)}, who has it under control…`,
      wait: 480,
    }),
  );
  o.beats.push(
    pass({
      from: d,
      to: e,
      x: pe.x,
      y: pe.y,
      snd: "kick",
      flick: true,
      say: lines[2],
      wait: 460,
    }),
  );
  o.beats.push(
    pass({
      from: e,
      to: o.start,
      snd: "kick",
      say: `…and it comes back to ${o.nm(o.start)}, exactly where it began. NOW the safe ball.`,
      wait: 520,
    }),
  );
}

export const BANK_11V11: readonly BankVariant[] = [
  {
    key: "bank-claim",
    beats(o) {
      const wide: ManId = "y_wg";
      const tgt = aimOf(o, wide);
      hold(
        o,
        [screener(o), otherBack(o), farRail(o), secondEngine(o), "y_cb"],
        [
          "No gamble in this one. They are perfectly content to just have the ball.",
          "…he lifts his head, takes one step, and there is nothing on in front of him at all…",
          "…short again, patient, waiting for their shape to come out to it…",
        ],
      );
      openTo(o, wide, `No risk — out wide to ${o.nm(wide)}…`, Math.max(13, o.lx - 20), 30);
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
          say: `…hanging, ${o.nm(tgt)} climbing under it…`,
          wait: 700,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 47,
          y: 11,
          gather: true,
          family: "CLAIM",
          snd: "thunk",
          wait: 760,
          say: "…claimed off his head by the keeper. Nothing risked, nothing lost.",
        }),
      );
    },
  },

  {
    key: "bank-smother",
    beats(o) {
      const wide: ManId = "y_wg";
      const tgt = aimOf(o, wide);
      hold(
        o,
        [otherBack(o), "y_cb", farRail(o), screener(o), secondForward(o)],
        [
          "They take the sting out of it. Back to the halfway line and start again.",
          "…the back line spreads, and the game slows right down to their walking pace…",
          "…and it is the third time it has gone through that man in twenty seconds…",
        ],
      );
      openTo(o, wide, `The percentage ball — ${o.nm(wide)} wide…`, Math.max(13, o.lx - 20), 30);
      o.beats.push(
        carry({
          who: wide,
          x: Math.max(11, o.lx - 22),
          y: 22,
          ms: 520,
          say:
            o.arr < 0
              ? "…a long way out, and he whips it LOW and hard…"
              : "…to the chalk — he whips it LOW and hard…",
          wait: 600,
          also: runs(o, wide, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: wide,
          to: tgt,
          x: 44,
          y: 9,
          snd: "kick",
          flick: true,
          say: `…skidding across the six-yard line, ${o.nm(tgt)} stretching for it…`,
          wait: 640,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 44,
          y: 8,
          gather: true,
          close: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "SMOTHERED at the near post. Theirs, and no counter coming.",
        }),
      );
    },
  },

  {
    key: "bank-header-held",
    beats(o) {
      const wide: ManId = "y_wg";
      const tgt = aimOf(o, wide);
      hold(
        o,
        [secondEngine(o), "y_dm", otherBack(o), farRail(o), "y_am"],
        [
          "No panic. The two in front of the back line will keep it all night if they have to.",
          "…he half-turns, sees the door is shut, and simply gives it back the way it came…",
          "…and the engine room takes it again — they have had it for the whole minute…",
        ],
      );
      openTo(o, wide, `Safe and early — ${o.nm(wide)} doesn't wait…`, Math.max(13, o.lx - 18), 34);
      o.beats.push(
        pass({
          from: wide,
          to: tgt,
          x: 50,
          y: 14,
          air: true,
          cross: true,
          snd: "kick",
          say: `…the first-time cross, floated to the spot for ${o.nm(tgt)}…`,
          wait: 700,
          also: runs(o, wide, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: tgt,
          to: o.lattice.theirGK,
          x: 50,
          y: 6,
          air: true,
          snd: "kick",
          say: `…${o.nm(tgt)} RISES — a real header on it—`,
          wait: 560,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 50,
          y: 5,
          gather: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "—straight AT the keeper. Held.",
        }),
      );
    },
  },

  {
    key: "bank-overhit",
    beats(o) {
      const wide: ManId = "y_wg";
      const tgt = aimOf(o, wide);
      hold(
        o,
        [farRail(o), otherBack(o), farWide(o), screener(o), "y_cb"],
        [
          "Nothing forced. They go to the far side first, just to move their block across.",
          "…he carries it a few strides, and the whole of their team shuffles with him…",
          "…and back through the screen, which is where every one of these ends up…",
        ],
      );
      openTo(
        o,
        wide,
        `Nothing risked — ${o.nm(wide)} on the touchline…`,
        Math.max(13, o.lx - 20),
        30,
      );
      o.beats.push(
        carry({
          who: wide,
          x: Math.max(11, o.lx - 22),
          y: 24,
          ms: 520,
          say: `…he shapes the cross, ${o.nm(tgt)} queuing up with the rest…`,
          wait: 600,
          also: runs(o, wide, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: wide,
          to: o.lattice.theirGK,
          x: 54,
          y: 6,
          air: true,
          cross: true,
          snd: "kick",
          say: "…too much on it — it sails long, over every head in there…",
          wait: 700,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 54,
          y: 5,
          gather: true,
          family: "CLAIM",
          wait: 720,
          say: "…and the keeper strolls across to collect.",
        }),
      );
    },
  },

  {
    key: "bank-far-post-shepherded",
    beats(o) {
      const rail = farRail(o, [o.fin]);
      const tgt = aimOf(o, rail);
      hold(
        o,
        [secondForward(o), screener(o), "y_cb", otherBack(o), secondEngine(o)],
        [
          "The front man drops in for it, which tells you exactly how much they fancy this one.",
          "…he shields it, turns, and gives it to the man who has more time than anybody…",
          "…and it is worked out of the back for a second time, with the same answer…",
        ],
      );
      openTo(
        o,
        rail,
        `The switch — all the way over to ${o.nm(rail)}, nothing forced…`,
        Math.min(87, o.lx + 22),
        34,
      );
      o.beats.push(
        carry({
          who: rail,
          x: Math.min(89, o.lx + 24),
          y: 20,
          ms: 540,
          say:
            o.arr < 0
              ? "…and he looks up from forty yards and picks out the far post…"
              : "…and he has the whole of that flank to run into…",
          wait: 600,
          also: runs(o, rail, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: rail,
          to: tgt,
          x: 56,
          y: 12,
          air: true,
          cross: true,
          snd: "kick",
          say: `…to the FAR post for ${o.nm(tgt)} — but it hangs a beat too long…`,
          wait: 700,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 55,
          y: 10,
          gather: true,
          close: true,
          family: "CLAIM",
          snd: "thunk",
          wait: 740,
          say: "…their keeper COMES, and takes it ahead of the arriving body.",
        }),
      );
    },
  },

  {
    key: "bank-keeper-sweeps",
    ok: (f) => !f.deep && !f.picked,
    beats(o) {
      const pivot = otherThan(o, screener(o, [o.fin, o.start]), [o.fin]);
      const tgt = aimOf(o, pivot);
      hold(
        o,
        ["y_cb", otherBack(o), farRail(o), "y_dm", secondEngine(o)],
        [
          "Down through the centre-halves, and neither of them is in any trouble whatsoever.",
          "…he steps out of the back line with it, and nobody comes to meet him…",
          "…into the middle, which is where they have been trying to play it all along…",
        ],
      );
      openTo(o, pivot, `No risk in it — ${o.nm(pivot)} takes it in the middle…`, 50, 36);
      o.beats.push(
        carry({
          who: pivot,
          x: 50,
          y: 28,
          ms: 560,
          say: "…he steps in, head up, and the safe ball is the one down the middle…",
          wait: 600,
          also: runs(o, pivot, tgt),
        }),
      );
      o.beats.push(
        pass({
          from: pivot,
          to: tgt,
          x: 45,
          y: 18,
          snd: "kick",
          say: `…slid through for ${o.nm(tgt)} — but it is weighted SAFE, not greedy…`,
          wait: 660,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 45,
          y: 14,
          gather: true,
          close: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "…and their keeper READS it, off his line and out to sweep it up before the run arrives.",
        }),
      );
    },
  },

  {
    key: "bank-cutback-through",
    ok: (f) => !f.deep,
    beats(o) {
      const wide: ManId = "y_wg";
      hold(
        o,
        [farWide(o), farRail(o), "y_cb", screener(o), otherBack(o)],
        [
          "Not a risk in sight. They put it on the opposite touchline and let the clock go.",
          "…he comes infield a couple of yards, and their winger just watches him do it…",
          "…back to the centre-halves. That is a full circuit of the pitch and no ground gained…",
        ],
      );
      openTo(
        o,
        wide,
        `The safe route — ${o.nm(wide)} down the outside…`,
        Math.max(13, o.lx - 20),
        28,
      );
      o.beats.push(
        carry({
          who: wide,
          x: Math.max(11, o.lx - 22),
          y: 16,
          ms: 640,
          say: "…all the way to the LINE, and he has it under the sole of his boot…",
          wait: 600,
          also: runs(o, wide),
        }),
      );
      o.beats.push(
        pass({
          from: wide,
          to: o.lattice.theirGK,
          x: 46,
          y: 13,
          snd: "kick",
          say: "…pulled BACK across the face of it — and every single run has gone beyond it…",
          wait: 660,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 46,
          y: 11,
          gather: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "…so their keeper simply turns and collects it off the deck. Nothing risked.",
        }),
      );
    },
  },

  {
    key: "bank-deep-clip",

    ok: (f) => !f.picked,
    beats(o) {
      const back = otherThan(o, otherBack(o, [o.fin, o.start]), [o.fin]);
      const tgt = aimOf(o, back);
      hold(
        o,
        [screener(o), farRail(o), "y_cb", secondEngine(o), farWide(o)],
        [
          "They go backwards to go nowhere, and there is nothing wrong with that at all.",
          "…he drops his shoulder, looks up once, and decides against every single option…",
          "…and out to the touchline, where the safe pass always is…",
        ],
      );
      openTo(o, back, `And he goes BACKWARDS — ${o.nm(back)}, all the time in the world…`, 50, 50);
      o.beats.push(
        pass({
          from: back,
          to: tgt,
          x: 48,
          y: 14,
          air: true,
          snd: "kick",
          say: `…and CLIPS it long from his own half, right into the mixer for ${o.nm(tgt)}…`,
          wait: 720,
          also: runs(o, back, tgt),
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 48,
          y: 11,
          gather: true,
          family: "CLAIM",
          snd: "thunk",
          wait: 740,
          say: "…too deep, and their keeper climbs ABOVE the lot of them to claim it.",
        }),
      );
    },
  },

  {
    key: "bank-knockdown-plucked",
    beats(o) {
      const wide: ManId = "y_wg";
      const tgt = aimOf(o, wide);
      const second = otherThan(o, secondForward(o, [wide, tgt]), [wide, tgt]);
      hold(
        o,
        [secondEngine(o), farRail(o), otherBack(o), "y_fb", screener(o)],
        [
          "Percentage football, and it starts a long way from anybody's box.",
          "…he takes a touch out of his feet, and the whole game waits for him…",
          "…and the full-back has it, with the sideline for company and no press on…",
        ],
      );
      openTo(
        o,
        wide,
        `Percentage football — ${o.nm(wide)} wide and early…`,
        Math.max(13, o.lx - 20),
        32,
      );
      o.beats.push(
        pass({
          from: wide,
          to: tgt,
          x: 48,
          y: 13,
          air: true,
          cross: true,
          snd: "kick",
          say: `…hung up towards the spot, and ${o.nm(tgt)} is FIRST to it…`,
          wait: 680,
          also: runs(o, wide, tgt).filter((r) => r.who !== second),
        }),
      );
      o.beats.push(
        pass({
          from: tgt,
          to: second,
          x: 54,
          y: 12,
          air: true,
          flick: true,
          snd: "kick",
          say: `…but he heads it BACK ACROSS goal, hoping for ${o.nm(second)} at the far post—`,
          wait: 560,
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: 53,
          y: 10,
          gather: true,
          family: "CLAIM",
          snd: "thunk",
          wait: 700,
          say: "—and their keeper PLUCKS it out of the air ahead of him. Well held.",
        }),
      );
    },
  },

  {
    key: "bank-edge-onetwo-narrowed",

    ok: (f) => !f.deep && !f.picked,
    beats(o) {
      const man = o.fin;
      const link = otherThan(o, secondEngine(o, [man, o.start]), [man]);
      const ex = Math.min(72, Math.max(28, o.lx));
      hold(
        o,
        [screener(o), "y_cb", secondEngine(o), otherBack(o), farRail(o)],
        [
          "The shortest loop they have. Round the back, round the middle, and back to him.",
          "…he pushes it in front of himself and hardly moves at all…",
          "…and it is with the last man before the forward line, exactly as they wanted…",
        ],
      );
      openTo(o, man, `Nothing forced — ${o.nm(man)} holds it on the edge…`, ex, 24);
      o.beats.push(
        pass({
          from: man,
          to: link,
          x: ex + 6,
          y: 22,
          snd: "kick",
          flick: true,
          say: `…squared to ${o.nm(link)}, and straight back off him—`,
          wait: 300,
        }),
      );
      o.beats.push(
        pass({
          from: link,
          to: man,
          x: ex + 2,
          y: 19,
          snd: "kick",
          flick: true,
          say: "—the one-two, and he is INSIDE, eight yards from the six…",
          wait: 300,
        }),
      );
      o.beats.push(
        carry({
          who: man,
          x: ex,
          y: 14,
          ms: 520,
          say: "…but the angle has closed on him and there is nothing on…",
          wait: 560,
          also: runs(o, man, link),
        }),
      );
      o.beats.push(
        dive({
          gk: o.lattice.theirGK,
          x: ex,
          y: 12,
          gather: true,
          close: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "…so their keeper NARROWS it down to nothing and takes the ball off his toe.",
        }),
      );
    },
  },
];
