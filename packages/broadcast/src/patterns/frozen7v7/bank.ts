import type { CarryBeat, DiveBeat, PassBeat } from "../../beats";
import type { BankVariant, Scope } from "../types";
import { boxRuns } from "../write";

const carry = (b: Omit<CarryBeat, "kind">): CarryBeat => ({ kind: "carry", ...b });
const pass = (b: Omit<PassBeat, "kind">): PassBeat => ({ kind: "pass", ...b });
const dive = (b: Omit<DiveBeat, "kind">): DiveBeat => ({ kind: "dive", ...b });
const runs = (o: Scope, ex1?: string, ex2?: string) => boxRuns(o.lattice, true, ex1, ex2);

export const BANK_7V7: readonly BankVariant[] = [
  {
    key: "bank-claim",
    beats(o) {
      o.beats.push(
        pass({
          from: o.start,
          to: "y_wg",
          x: Math.max(13, o.lx - 20),
          y: 30,
          snd: "kick",
          say: `No risk — out wide to ${o.nm("y_wg")}…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: Math.max(11, o.lx - 22),
          y: 24,
          ms: 520,
          say: "…to the byline — the early cross…",
          wait: 600,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: o.fin,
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
        dive({
          gk: "tGK",
          x: 47,
          y: 11,
          gather: true,
          family: "CLAIM",
          snd: "thunk",
          wait: 760,
          say: "…claimed off his head. But the tenth is POCKETED — banked. The safe ball never faces the roulette.",
        }),
      );
    },
  },
  {
    key: "bank-smother",
    beats(o) {
      o.beats.push(
        pass({
          from: o.start,
          to: "y_wg",
          x: Math.max(13, o.lx - 20),
          y: 30,
          snd: "kick",
          say: `The percentage ball — ${o.nm("y_wg")} wide…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: Math.max(11, o.lx - 22),
          y: 22,
          ms: 520,
          say: "…to the chalk — he whips it LOW and hard…",
          wait: 600,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: o.fin,
          x: 44,
          y: 9,
          snd: "kick",
          flick: true,
          say: "…skidding across the six-yard line…",
          wait: 640,
        }),
      );
      o.beats.push(
        dive({
          gk: "tGK",
          x: 44,
          y: 8,
          gather: true,
          close: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "SMOTHERED at the near post — but the tenth is POCKETED. Banked, and no counter coming.",
        }),
      );
    },
  },
  {
    key: "bank-header-held",
    beats(o) {
      o.beats.push(
        pass({
          from: o.start,
          to: "y_wg",
          x: Math.max(13, o.lx - 18),
          y: 34,
          snd: "kick",
          say: `Safe and early — ${o.nm("y_wg")} doesn't wait…`,
          wait: 560,
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: o.fin,
          x: 50,
          y: 14,
          air: true,
          cross: true,
          snd: "kick",
          say: "…the first-time cross, floated to the spot…",
          wait: 700,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      o.beats.push(
        pass({
          from: o.fin,
          to: "tGK",
          x: 50,
          y: 6,
          air: true,
          snd: "kick",
          say: `…${o.nm(o.fin)} RISES — a real header on it—`,
          wait: 560,
        }),
      );
      o.beats.push(
        dive({
          gk: "tGK",
          x: 50,
          y: 5,
          gather: true,
          family: "GATHER",
          snd: "thunk",
          wait: 700,
          say: "—straight AT the keeper. Held. The tenth is POCKETED all the same — banked.",
        }),
      );
    },
  },
  {
    key: "bank-overhit",
    beats(o) {
      o.beats.push(
        pass({
          from: o.start,
          to: "y_wg",
          x: Math.max(13, o.lx - 20),
          y: 30,
          snd: "kick",
          say: `Nothing risked — ${o.nm("y_wg")} on the touchline…`,
          wait: 560,
        }),
      );
      o.beats.push(
        carry({
          who: "y_wg",
          x: Math.max(11, o.lx - 22),
          y: 24,
          ms: 520,
          say: "…he shapes the cross, bodies queuing up…",
          wait: 600,
          also: runs(o, "y_wg", o.fin),
        }),
      );
      o.beats.push(
        pass({
          from: "y_wg",
          to: "tGK",
          x: 54,
          y: 6,
          air: true,
          cross: true,
          snd: "kick",
          say: "…too much on it — it sails long…",
          wait: 700,
        }),
      );
      o.beats.push(
        dive({
          gk: "tGK",
          x: 54,
          y: 5,
          gather: true,
          family: "CLAIM",
          wait: 720,
          say: "…and the keeper strolls across to collect. No matter — the tenth is POCKETED. Banked.",
        }),
      );
    },
  },
];
