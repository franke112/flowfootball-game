import type { CarryBeat, EaseClass, ManId, OffBallRun, PassBeat, SayBeat } from "../../beats";
import { pDraw } from "../select";
import type { Scope, TurnoverSequence } from "../types";
import { flow } from "../write";
import {
  backLine,
  farRail,
  farWide,
  lineRuns,
  midLine,
  otherBack,
  screener,
  secondEngine,
  theirFarWide,
  theirOtherBack,
  theirSecondEngine,
  theirSecondForward,
} from "./cast";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const say = (b: Omit<SayBeat, "kind">): SayBeat => ({ kind: "say", ...b });

const theirs = (o: Scope): ManId => o.car ?? o.lattice.carrier[o.lane];

const lean = (o: Scope): number => (o.lane === "CENTRE" ? 0 : o.lx > 50 ? 1 : -1);

const rail = (o: Scope, inset: number): number => 50 + lean(o) * (50 - inset);

function laneHolder(o: Scope, not: readonly ManId[] = []): ManId {
  if (o.lane === "CENTRE") return not.includes("y_cb") ? otherBack(o, not) : "y_cb";
  return o.lx > 50 ? farRail(o, not) : "y_fb";
}

function nearestBack(o: Scope, x: number, not: readonly ManId[] = []): ManId {
  const line = backLine(o).filter((id) => !not.includes(id));
  if (line.length === 0) return otherBack(o, not);
  let best = line[0];
  let bd = Number.POSITIVE_INFINITY;
  for (const id of line) {
    const d = Math.abs((o.lattice.anchors[id]?.[0] ?? 50) - x);
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}

function farBack(o: Scope, x: number, not: readonly ManId[] = []): ManId {
  const line = backLine(o).filter((id) => !not.includes(id));
  if (line.length === 0) return otherBack(o, not);
  let best = line[0];
  let bd = -1;
  for (const id of line) {
    const d = Math.abs((o.lattice.anchors[id]?.[0] ?? 50) - x);
    if (d > bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}

function nearestMid(o: Scope, x: number, not: readonly ManId[] = []): ManId {
  const band = midLine(o).filter((id) => !not.includes(id));
  if (band.length === 0) return screener(o, not);
  let best = band[0];
  let bd = Number.POSITIVE_INFINITY;
  for (const id of band) {
    const d = Math.abs((o.lattice.anchors[id]?.[0] ?? 50) - x);
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}

function bandRuns(
  ids: readonly ManId[],
  y: number,
  ms: number,
  x0: number,
  x1: number,
  ease?: EaseClass,
): OffBallRun[] {
  const n = ids.length;
  return ids.map((who, i) => {
    const x = n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1);
    return ease ? { who, x, y, ms, ease } : { who, x, y, ms };
  });
}

function free(o: Scope, want: ManId, ex: readonly ManId[]): ManId {
  if (!ex.includes(want)) return want;
  for (const id of o.lattice.them) if (id !== o.lattice.theirGK && !ex.includes(id)) return id;
  return want;
}

function circulate(
  o: Scope,
  car: ManId,
  route: 0 | 1 | 2,
  lines: readonly [string, string, string],
  ex: readonly ManId[] = [],
): void {
  const keep = [car, ...ex];
  const wide = free(o, theirFarWide(o, keep), keep);
  const deep = free(o, theirOtherBack(o, [...keep, wide]), [...keep, wide]);
  const via = free(o, theirSecondEngine(o, [...keep, wide, deep]), [...keep, wide, deep]);

  const flank = (inset: number) => (lean(o) === 0 ? 100 - inset : rail(o, inset));
  const legs: readonly (readonly [ManId, number, number])[] =
    route === 0
      ? [
          [wide, flank(16), 50],
          [deep, 50 - lean(o) * 14, 41],
          [car, o.lx, 52],
        ]
      : route === 1
        ? [
            [deep, 50 + lean(o) * 11, 37],
            [wide, flank(13), 47],
            [car, o.lx, 54],
          ]
        : [
            [via, 50, 44],
            [wide, flank(19), 51],
            [car, o.lx, 53],
          ];
  let from = car;
  legs.forEach(([to, x, y], i) => {
    o.beats.push(pass({ from, to, x, y, snd: "kick", say: lines[i], wait: i === 1 ? 540 : 520 }));
    from = to;
  });
}

export const TSEQ_11V11: readonly TurnoverSequence[] = [
  {
    key: "interception",
    ok: () => true,
    mech: "intercepted",
    beats(o) {
      const car = theirs(o);
      const target = theirSecondForward(o, [car]);
      const reader =
        pDraw(o.seed, o.index, 301) % 2 ? screener(o) : nearestMid(o, o.lx, [screener(o)]);
      circulate(
        o,
        car,
        0,
        [
          "…they go wide to stretch you, and your whole block slides with it as one…",
          "…nothing down there at all, so it comes all the way BACK. Start again.",
          `…and in to ${o.nm(car)} once more. Fourth time of asking, and now he wants the one that hurts you…`,
        ],
        [target, reader],
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 58,
          ms: 500,
          snd: "kick",
          say: `…they want this into feet — ${o.nm(target)} comes short and asks for it…`,
          wait: 560,
          also: [{ who: reader, x: o.lx + 3, y: 70, ms: 540, ease: "m" }],
        }),
      );
      o.beats.push(
        pass({
          from: car,
          to: target,
          x: o.lx,
          y: 66,
          snd: "kick",
          say: "…and he plays it, hard, into the gap—",
          wait: 520,
        }),
      );
      o.beats.push({
        kind: "cut",
        by: reader,
        fx: o.lx,
        fy: 66,
        say: `READ ALL THE WAY — ${o.nm(reader)} steps across the line of it. Never his.`,
        wait: 780,
      });
    },
  },

  {
    key: "press-trap",
    ok: () => true,
    mech: "stolen",
    beats(o) {
      const car = theirs(o);
      const outlet = theirSecondEngine(o, [car]);
      const shutBack = "y_st";
      const shutWide = farWide(o, [shutBack]);
      const jaws = nearestMid(o, o.lx, [shutWide]);
      circulate(
        o,
        car,
        1,
        [
          "They have had this ball for a minute and a half and gone nowhere with it — back to the centre-half again…",
          "…out to the touchline, because that is the only door anybody has left them…",
          "…and inside once more. Your block has not moved a yard. It has been WAITING.",
        ],
        [outlet],
      );
      o.beats.push(
        say({
          line: `The block has sat all half — and now it JUMPS: ${o.nm(shutBack)} cuts the ball back off, ${o.nm(shutWide)} kills the switch…`,
          wait: 580,
          also: [
            { who: shutBack, x: o.lx + (lean(o) >= 0 ? -9 : 9), y: 54, ms: 560, ease: "burst" },
            { who: shutWide, x: 50 - lean(o) * 22, y: 50, ms: 560, ease: "burst" },
            { who: jaws, x: o.lx, y: 62, ms: 560, ease: "chase" },
          ],
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx + (lean(o) >= 0 ? -5 : 5),
          y: 56,
          ms: 420,
          snd: "kick",
          say: "…two doors shut in a second and a half. There is ONE ball left on…",
          wait: 520,
        }),
      );
      flow(o, car, outlet, "…and he plays it, because there is nothing else—", o.lx, 60, 311);
      o.beats.push({
        kind: "steal",
        by: jaws,
        ms: 380,
        say: `…INTO THE JAWS — ${o.nm(jaws)} left that door open on purpose.`,
        wait: 800,
      });
    },
  },

  {
    key: "recovery-run",
    ok: () => true,
    mech: "tackled",
    beats(o) {
      const car = theirs(o);
      const beaten = o.lane === "CENTRE" ? screener(o) : laneHolder(o);
      circulate(o, car, 2, [
        "…through the middle first, one touch, looking for the door…",
        "…and out to the flank, because the middle is bolted…",
        `…back to ${o.nm(car)}, and this time he has decided he is going to GO…`,
      ]);
      o.beats.push(
        carry({
          who: car,
          x: rail(o, 24),
          y: 64,
          ms: 560,
          snd: "kick",
          say: `…he goes past ${o.nm(beaten)} on the outside, and that, you'd think, is that…`,
          wait: 600,
          rec: [beaten],
          also: [{ who: beaten, x: rail(o, 27), y: 59, ms: 560, ease: "chase" }],
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: rail(o, 19),
          y: 72,
          ms: 620,
          snd: "kick",
          say: `…except ${o.nm(beaten)} has NOT given up on it. Full stride, all the way back…`,
          wait: 640,
          also: [{ who: beaten, x: rail(o, 22), y: 70, ms: 600, ease: "burst" }],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: beaten,
        vic: car,
        say:
          pDraw(o.seed, o.index, 303) % 2
            ? `…and takes it off him FROM BEHIND. That is a tackle you hear from the back row.`
            : `…and nicks it off his toe at the last. He should not have got there. He got there.`,
        wait: 820,
      });
    },
  },

  {
    key: "clearance",
    ok: () => true,
    mech: "cleared",
    beats(o) {
      const car = theirs(o);
      const runner = theirSecondForward(o, [car]);
      const back = nearestBack(o, o.lx);
      const out = secondEngine(o);
      circulate(
        o,
        car,
        0,
        [
          "…they widen it out, patient, nothing forced…",
          "…and drop it right back to the halfway line to build again…",
          "…and now the tempo changes. He is not passing this one sideways—",
        ],
        [runner],
      );
      o.beats.push(
        pass({
          from: car,
          to: runner,
          x: o.lx,
          y: 74,
          pace: "drill",
          snd: "kick",
          say: `…DRILLED into the channel for ${o.nm(runner)} to chase—`,
          wait: 560,
          rec: [back],
        }),
      );
      o.beats.push({
        kind: "cut",
        by: back,
        fx: o.lx,
        fy: 74,
        snd: "kick",
        say: `—but ${o.nm(back)} is there first, and he is not interested in being clever.`,
        wait: 700,
      });
      o.beats.push(
        pass({
          from: back,
          to: out,
          x: o.lx + (lean(o) >= 0 ? -10 : 10),
          y: 56,
          pace: "drill",
          snd: "kick",
          say: `Hooked away first time, no fuss about it — and it runs to ${o.nm(out)}.`,
          wait: 640,
        }),
      );
    },
  },

  {
    key: "step-out",
    ok: () => true,
    mech: "intercepted",
    beats(o) {
      const car = theirs(o);
      const line = backLine(o);
      const taker = nearestBack(o, o.lx);
      circulate(o, car, 1, [
        "…they take it backwards to widen the angle. Nobody of yours follows it. Nobody has to…",
        "…and out to the touchline, twenty yards from anything…",
        "…and back into the middle, and they are going to try to play through you now—",
      ]);
      o.beats.push(
        say({
          line: "And the line goes as ONE — one stride, together, not a yard between them. The room he was aiming at has just closed.",
          wait: 600,
          also: lineRuns(line, 70, 620, "chase"),
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 60,
          ms: 480,
          snd: "kick",
          say: "…they try to play into it anyway…",
          wait: 560,
        }),
      );
      o.beats.push({
        kind: "cut",
        by: taker,
        fx: o.lx,
        fy: 68,
        say: `AND IT'S GONE — ${o.nm(taker)} steps out of the line and takes it in front of him.`,
        wait: 780,
      });
    },
  },

  {
    key: "block-tackle",
    ok: () => true,
    mech: "tackled",
    beats(o) {
      const car = theirs(o);
      const man = laneHolder(o);
      circulate(o, car, 2, [
        "…worked through the middle, nice and calm…",
        "…out to the wide man to see whether anybody bites…",
        "…and back to him, and he has looked up and found exactly ONE thing he fancies…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 66,
          ms: 540,
          snd: "kick",
          say: `…and he goes AT ${o.nm(man)}. One against one, nobody coming to help either of them…`,
          wait: 580,
          rec: [man],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: man,
        vic: car,
        say:
          pDraw(o.seed, o.index, 307) % 2
            ? `FRONT FOOT IN — the ball is wedged between the two of them, and it breaks ${o.nm(man)}'s way.`
            : `FRONT FOOT IN — dead stop, ball and man, and ${o.nm(man)} comes out of it upright and in possession.`,
        wait: 800,
      });
    },
  },

  {
    key: "slide-tackle",
    ok: (f) => f.lane !== "CENTRE",
    mech: "tackled",
    beats(o) {
      const car = theirs(o);
      const holder = laneHolder(o);
      const slider = nearestBack(o, 50, [holder]);
      circulate(o, car, 0, [
        "…they switch the point of it to find the one-against-one…",
        "…back through the middle, and every man of yours takes one step across with it…",
        "…and here it comes down the line again, and this time he is running at it—",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: rail(o, 14),
          y: 70,
          ms: 600,
          snd: "kick",
          say: `…he's outside ${o.nm(holder)} and driving for the byline, and this looks like a cross—`,
          wait: 620,
          rec: [holder],
          also: [{ who: slider, x: rail(o, 27), y: 74, ms: 600, ease: "burst" }],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: slider,
        vic: car,
        ms: 420,
        say: `—AND ${o.nm(slider)} ARRIVES. Off the deck, timed to the inch, all ball, and the noise tells you it was clean.`,
        wait: 820,
      });
    },
  },

  {
    key: "poke",
    ok: () => true,
    mech: "poked",
    beats(o) {
      const car = theirs(o);
      const man = screener(o);
      circulate(o, car, 1, [
        "…they take a breath with it — all the way back, no panic…",
        "…wide, to make you shuffle across for the tenth time this half…",
        "…and in to his feet again, and he has finally seen something he likes…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 62,
          ms: 520,
          snd: "kick",
          say: `…he knocks it past ${o.nm(man)} and goes to run round him…`,
          wait: 560,
          rec: [man],
          also: [{ who: man, x: o.lx + 2, y: 66, ms: 540, ease: "chase" }],
        }),
      );
      o.beats.push({
        kind: "steal",
        by: man,
        ms: 360,
        say: `…and the TOE comes round the front. No contact, no whistle — ${o.nm(man)} just takes it off his laces.`,
        wait: 760,
      });
    },
  },

  {
    key: "shot-block",
    ok: (f) => f.lane !== "LEFT",
    mech: "blocked",
    beats(o) {
      const car = theirs(o);
      const blocker = screener(o);
      const drop = nearestBack(o, o.lx);
      circulate(o, car, 2, [
        "…in front of the block, across the block, never THROUGH the block…",
        "…out to the flank, and it comes to nothing there either…",
        "…and back to him, thirty yards out, with that look on his face…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 64,
          ms: 540,
          snd: "kick",
          say: "…one touch out of his feet, a long way from goal, and he FANCIES this—",
          wait: 560,
          also: [{ who: blocker, x: o.lx, y: 68, ms: 420, ease: "burst" }],
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: blocker,
        to: drop,
        x: o.lx + (lean(o) >= 0 ? -7 : 7),
        y: 72,
        say: `—HE LETS FLY — and ${o.nm(blocker)} is THERE. Front on, everything behind it, and it drops for ${o.nm(drop)}.`,
        wait: 780,
      });
    },
  },

  {
    key: "jockey-shepherd",
    ok: (f) => f.lane !== "CENTRE",
    mech: "shepherded",
    beats(o) {
      const car = theirs(o);
      const man = laneHolder(o);
      const inside = nearestBack(o, 50, [man]);
      circulate(o, car, 0, [
        "…out to the wide man to stretch the block one more time…",
        "…and back inside, because there is nothing on out there and there never was…",
        "…so he takes it himself, and he is going to go down the outside—",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: rail(o, 8),
          y: 68,
          ms: 640,
          snd: "kick",
          say: `…${o.nm(man)} will not dive in. He shows him ONE way — outside, and outside again…`,
          wait: 660,
          also: [
            { who: man, x: rail(o, 13), y: 71, ms: 620, ease: "m" },
            { who: inside, x: rail(o, 31), y: 74, ms: 620, ease: "m" },
          ],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: man,
        vic: car,
        say: `…and the touchline defends WITH him. No lane, no foul, nowhere left — ${o.nm(man)} picks his moment and takes it.`,
        wait: 800,
      });
    },
  },

  {
    key: "shoulder-to-shoulder",
    ok: (f) => f.lane !== "CENTRE",
    mech: "tackled",
    beats(o) {
      const car = theirs(o);
      const man = laneHolder(o);
      circulate(o, car, 1, [
        "…all the way back to the first line. Patience, or nothing else left — hard to say which…",
        "…and out to the touchline again…",
        "…and returned to him, and he has stopped looking for a pass. He is going to CARRY it.",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: rail(o, 21),
          y: 66,
          ms: 600,
          snd: "kick",
          say: `…${o.nm(man)} goes with him stride for stride. Shoulder on shoulder, arm across, both of them leaning…`,
          wait: 620,
          also: [{ who: man, x: rail(o, 17), y: 66, ms: 600, ease: "chase" }],
        }),
      );
      o.beats.push({
        kind: "tackle",
        by: man,
        vic: car,
        ms: 360,
        say: `…and it is ${o.nm(man)} who comes out the other side of it with the ball. Fair, hard, won side-on.`,
        wait: 780,
      });
    },
  },

  {
    key: "cover-and-balance",
    ok: () => true,
    mech: "intercepted",
    beats(o) {
      const car = theirs(o);
      const press = nearestBack(o, o.lx);
      const cover = nearestBack(o, o.lx, [press]);
      const balance = farBack(o, o.lx, [press, cover]);
      const bx = o.lane === "CENTRE" ? 64 : 50 + (50 - o.lx) * 0.6;
      circulate(o, car, 2, [
        "…through the middle, and your shape absorbs it without a sound…",
        "…wide, and it absorbs that too…",
        "…and back into the middle, and NOW he goes forward with it—",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 60,
          ms: 540,
          snd: "kick",
          say: `…${o.nm(press)} goes to the ball — and watch what happens BEHIND him…`,
          wait: 580,
          also: [
            { who: press, x: o.lx, y: 66, ms: 540, ease: "chase" },
            { who: cover, x: o.lx + (lean(o) >= 0 ? -13 : 13), y: 74, ms: 560, ease: "m" },
            { who: balance, x: bx, y: 78, ms: 600, ease: "m" },
          ],
        }),
      );
      o.beats.push(
        say({
          line: `Behind him, ${o.nm(cover)} tucks in and ${o.nm(balance)} slides the whole way across. One presses, one covers, one balances — and the shape closes like a door.`,
          wait: 600,
        }),
      );
      o.beats.push({
        kind: "cut",
        by: cover,
        fx: o.lx + (lean(o) >= 0 ? -6 : 6),
        fy: 72,
        say: `…so when the ball finally goes where it was always going, ${o.nm(cover)} is already standing in it.`,
        wait: 780,
      });
    },
  },

  {
    key: "loose-touch-stolen",
    ok: () => true,
    mech: "stolen",
    beats(o) {
      const car = theirs(o);
      const man = laneHolder(o);
      circulate(o, car, 0, [
        "…out wide, and it comes to nothing…",
        "…back to the centre-half, and that comes to nothing either…",
        "…and in to him again, and this is the fourth time he has had it in ninety seconds…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 60,
          ms: 500,
          snd: "kick",
          say: "…he has a yard here, he has his head up, he has options…",
          wait: 520,
        }),
      );
      o.beats.push({
        kind: "bobble",
        who: car,
        ms: 300,
        say:
          pDraw(o.seed, o.index, 313) % 2
            ? "…and the touch RUNS AWAY from him. A yard too far. One yard."
            : "…and it gets away from him — one heavy touch, and the ball is nobody's.",
        wait: 560,
      });
      o.beats.push({
        kind: "steal",
        by: man,
        ms: 360,
        say: `…and ${o.nm(man)} does not need a second invitation. In, and gone.`,
        wait: 760,
      });
    },
  },

  {
    key: "screening-the-lane",
    ok: () => true,
    mech: "stolen",
    beats(o) {
      const car = theirs(o);
      const man = screener(o);
      const target = theirSecondForward(o, [car]);
      circulate(
        o,
        car,
        1,
        [
          "…they reset it to the back line and start the whole thing over…",
          "…out to the flank, where it dies…",
          "…and back into midfield, and the same pass is on again that has been on all half…",
        ],
        [target],
      );
      o.beats.push(
        say({
          line: `Watch ${o.nm(man)} here — he does the thing you only see if you are watching him, and puts his BODY in the line of the ball to ${o.nm(target)}. That pass has stopped existing.`,
          wait: 600,
          also: [{ who: man, x: o.lx + 2, y: 64, ms: 560, ease: "m" }],
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx + (lean(o) >= 0 ? -9 : 9),
          y: 56,
          ms: 520,
          snd: "kick",
          say: "…so he checks. And checks again. Nothing on, and the seconds are going…",
          wait: 580,
        }),
      );
      o.beats.push({
        kind: "steal",
        by: man,
        ms: 380,
        say: `…and by the time he has decided, ${o.nm(man)} has stepped out of the shadow and taken it.`,
        wait: 760,
      });
    },
  },

  {
    key: "last-ditch-block",
    ok: () => true,
    mech: "blocked",
    beats(o) {
      const car = theirs(o);
      const beaten = screener(o);
      const last = nearestBack(o, o.lx);
      const spare = nearestBack(o, 50, [last]);
      circulate(o, car, 2, [
        "…they finally get some speed into it — through the middle, first time…",
        "…wide, first time again, and your block is running now instead of standing…",
        "…and INSIDE to him, and this is the quickest they have moved it all night—",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 74,
          ms: 620,
          snd: "kick",
          say: `—he's THROUGH ${o.nm(beaten)}, he only has to slide it across, and there is ONE body left—`,
          wait: 640,
          rec: [beaten, last],
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: last,
        to: spare,
        x: rail(o, 32),
        y: 70,
        say: `AT FULL STRETCH — ${o.nm(last)} throws everything he owns at it and BLOCKS it. It squirts away to ${o.nm(spare)}.`,
        wait: 820,
      });
    },
  },

  {
    key: "header-clearance",
    ok: () => true,
    mech: "headed-clear",
    beats(o) {
      const car = theirs(o);
      const target = theirSecondForward(o, [car]);
      const back = nearestBack(o, o.lx);
      const drop =
        pDraw(o.seed, o.index, 319) % 2 ? secondEngine(o) : nearestMid(o, o.lx, [secondEngine(o)]);
      circulate(
        o,
        car,
        0,
        [
          "…out to the flank, and your man goes with him every step…",
          "…and back to the halfway line, because that flank is a dead end and they know it…",
          "…into midfield again, and they have run out of ideas on the floor…",
        ],
        [target],
      );
      o.beats.push(
        pass({
          from: car,
          to: target,
          x: o.lx,
          y: 78,
          air: true,
          pace: "loft",
          snd: "kick",
          say: "…so they go LONG instead — hung right up, dropping on your back line, and everybody is watching it come down…",
          wait: 660,
          also: [{ who: back, x: o.lx - 2, y: 76, ms: 620, ease: "chase" }],
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: back,
        to: drop,
        x: o.lx + (lean(o) >= 0 ? -12 : 12),
        y: 62,
        say: `…and ${o.nm(back)} ATTACKS it. Up, above the lot of them, headed away with his eyes shut — and ${o.nm(drop)} picks up the pieces.`,
        wait: 780,
      });
    },
  },

  {
    key: "drop-and-compact",
    ok: (f) => f.lane !== "LEFT",
    mech: "swept",
    beats(o) {
      const car = theirs(o);
      const sweeper = nearestMid(o, o.lx);
      circulate(o, car, 1, [
        "…back to the first line, and they will go again from there…",
        "…out to the touchline, and there is a man on him the moment it lands…",
        "…and in to the middle once more, and they are queueing up on the edge of your block—",
      ]);
      o.beats.push(
        say({
          line: "No press, no bite — the whole thing just DROPS. Back line onto the edge of the box, midfield right on top of them, and the pocket BETWEEN them, the one he has been aiming at all half, is gone.",
          wait: 640,
          also: [
            ...lineRuns(backLine(o), 80, 660, "settle"),
            ...bandRuns(midLine(o), 70, 660, 32, 68, "settle"),
          ],
        }),
      );
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 58,
          ms: 520,
          snd: "kick",
          say: "…he carries it right up to the front of it, and there is simply nothing to run at…",
          wait: 580,
        }),
      );
      o.beats.push({
        kind: "steal",
        by: sweeper,
        ms: 380,
        say: `…and ${o.nm(sweeper)} sweeps it off his toes. The shape did the work; he just collected.`,
        wait: 760,
      });
    },
  },

  {
    key: "block-wall",
    ok: (f) => f.lane !== "LEFT",
    mech: "blocked",
    beats(o) {
      const car = theirs(o);
      const line = backLine(o);
      const wall = nearestBack(o, o.lx);
      const second = secondEngine(o);
      circulate(o, car, 2, [
        "…through the middle, and it is like passing into a hedge…",
        "…out wide, where there are two of yours waiting for exactly that…",
        "…and back to him, twenty-five yards out, and he has stopped looking for a pass—",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 62,
          ms: 540,
          snd: "kick",
          say: "…he is lining this one up from distance — and look how many of them get in the way of it—",
          wait: 560,
          also: bandRuns(line, 70, 460, o.lx - 13, o.lx + 13, "burst"),
        }),
      );
      o.beats.push({
        kind: "deflect",
        off: wall,
        to: null,
        x: o.lx + (lean(o) >= 0 ? -11 : 11),
        y: 66,
        say: "—HE HITS IT — and it CANNONS back off the wall of them. A wall of bodies, one ball, no chance.",
        wait: 740,
      });
      o.beats.push({
        kind: "steal",
        by: second,
        ms: 360,
        say: `…and ${o.nm(second)} reacts first to the loose one. Yours again.`,
        wait: 740,
      });
    },
  },

  {
    key: "keeper-sweep",
    ok: () => true,
    mech: "swept",
    beats(o) {
      const car = theirs(o);
      const gk = o.lattice.yourGK;
      const runner = theirSecondForward(o, [car]);
      const back = nearestBack(o, o.lx);
      circulate(
        o,
        car,
        0,
        [
          "…they go wide and they go slow, and your line holds its height…",
          "…all the way back, and your line holds it again…",
          "…and in to him, and he has spotted the one thing your line has left open—",
        ],
        [runner],
      );
      o.beats.push(
        pass({
          from: car,
          to: runner,
          x: o.lx,
          y: 82,
          air: true,
          pace: "drill",
          snd: "kick",
          say: `…and they finally get one in behind — ${o.nm(runner)} running onto it with your line turned—`,
          wait: 600,
          rec: [back],
        }),
      );
      o.beats.push({
        kind: "cut",
        by: gk,
        fx: o.lx,
        fy: 81,
        ms: 520,
        say: `—AND ${o.gkY} IS OUT. Sixteen yards off his line, first to it, and he takes it off the striker's toe.`,
        wait: 800,
      });
      o.beats.push(
        carry({
          who: gk,
          x: 50,
          y: 94,
          ms: 620,
          ease: "settle",
          say: "…then walks it back into his own six yards like it was the plan all along.",
          wait: 620,
        }),
      );
    },
  },

  {
    key: "parry-scramble",
    ok: (f) => f.lane !== "LEFT",
    mech: "scrambled",
    beats(o) {
      const car = theirs(o);
      const gk = o.lattice.yourGK;
      const winner = nearestBack(o, o.lx);
      circulate(o, car, 1, [
        "…back to the centre-half, and you can hear their bench from here…",
        "…out to the flank, and it is the same picture it was five minutes ago…",
        "…and in to him, forty yards out, with absolutely nothing in front of him…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 63,
          ms: 540,
          snd: "kick",
          say: "…nothing on, nothing at all — so he just has a GO from fully forty—",
          wait: 540,
        }),
      );
      o.beats.push({
        kind: "dive",
        gk,
        x: o.lx > 50 ? 56 : 44,
        y: 93,
        family: "PARRY",
        ms: 420,
        say: `—and it DIPS on him, and ${o.gkY} goes full length to push it away. There is no holding that.`,
        wait: 760,
      });
      o.beats.push({
        kind: "steal",
        by: winner,
        ms: 380,
        say: `…SCRAMBLE — three of them at it, boots everywhere — and it is ${o.nm(winner)} who comes out with the ball at his feet.`,
        wait: 800,
      });
    },
  },

  {
    key: "smother",
    ok: () => true,
    mech: "smothered",
    beats(o) {
      const car = theirs(o);
      const taker = nearestBack(o, o.lx);
      circulate(o, car, 2, [
        "…square. Square again. Nothing has gone forward for a minute…",
        "…out to the flank, which is where the last four of these have died…",
        "…and back inside to him, and you can see him running out of ideas in real time…",
      ]);
      o.beats.push(
        carry({
          who: car,
          x: o.lx,
          y: 52,
          ms: 560,
          snd: "kick",
          say: "…and nobody bites. Nobody moves. Every man in his slot, every lane already shut in front of him…",
          wait: 620,
          also: [{ who: screener(o), x: o.lx, y: 66, ms: 400, ease: "settle" }],
        }),
      );
      o.beats.push(
        say({
          line:
            pDraw(o.seed, o.index, 317) % 2
              ? "…he looks up. Looks up again. Sideways, backwards — and the whole move dies standing still."
              : "…he waits for a run that nobody is going to make. Sideways. Backwards. It is dying on its feet.",
          wait: 660,
        }),
      );
      o.beats.push({
        kind: "steal",
        by: taker,
        say: `SMOTHERED by the shape — it never got going, and ${o.nm(taker)} strolls out with it.`,
        wait: 740,
      });
    },
  },
];
