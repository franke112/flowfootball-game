import {
  DERBY_ID,
  DIVISION_NAME,
  YOU_ID,
  hashSeed,
  makeRng,
  type PackTier,
  type SubPosition,
} from "@flowfootball/core";
import {
  BLOOM,
  DECLINE,
  DERBY_DRAW,
  DERBY_LOSS_COMFORTABLE,
  DERBY_LOSS_NARROW,
  DERBY_LOSS_THRASHING,
  DERBY_PRE,
  DERBY_WIN_COMFORTABLE,
  DERBY_WIN_NARROW,
  DERBY_WIN_THRASHING,
  HEADLINES,
  HE_PLAYS,
  type Line,
  type LineFacts,
  PACK_FLAVOUR,
  RELEASED_COLD,
  RELEASED_WARM,
  RETIREMENT,
  SEASON_HEADLINES,
  STAYS,
  SIGNING,
  SOLD_COLD,
  SOLD_WARM,
  VOICES,
  YOUTH_JOINS,
} from "./bank";
import type { OffseasonNews } from "../state";

export type Vars = Record<string, string | number | undefined>;

const NO_FACTS: LineFacts = {
  margin: 0,
  cleanSheet: false,
  heroGoals: 0,
  division: 0,
  total: 0,
  home: null,
};

const NUMBER_WORD = ["Nought", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
export function numberWord(n: number): string {
  return NUMBER_WORD[n] ?? ["Nine", "Ten", "Eleven"][n - 9] ?? `${n}`;
}

export function ordinalOf(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["st", "nd", "rd"][(n % 10) - 1] ?? "th")}`;
}

export function fill(text: string, vars: Vars): string {
  return text.replace(/\{(\w+)\}/g, (whole, key) => `${vars[key] ?? whole}`);
}

export function linesFor(bank: readonly Line[], facts: LineFacts, vars: Vars): string[] {
  return bank
    .filter((l) => typeof l === "string" || l.when(facts))
    .map((l) => (typeof l === "string" ? l : l.text))
    .filter((t) => [...t.matchAll(/\{(\w+)\}/g)].every((m) => vars[m[1]] !== undefined));
}

export function pickLine(
  bank: readonly Line[],
  seed: number,
  vars: Vars = {},
  facts: LineFacts = NO_FACTS,
): string {
  const lines = linesFor(bank, facts, vars);
  if (lines.length === 0) return "";
  return fill(lines[makeRng(hashSeed(seed, "story")).int(0, lines.length - 1)], vars);
}

function nthLine(bank: readonly string[], seed: number, i: number, vars: Vars): string {
  const from = makeRng(hashSeed(seed, "story")).int(0, bank.length - 1);
  return fill(bank[(from + i) % bank.length], vars);
}

const CLUB_TAIL = new Set(
  "Town City Athletic United Albion Rovers Corinthians Harriers Works Mariners Borough Rangers Forest AFC FC Marine Wanderers Victoria County Colliery Welfare Vale".split(
    " ",
  ),
);

export function paperName(name: string): string {
  const words = name.split(" ");
  while (words.length > 1 && CLUB_TAIL.has(words[words.length - 1])) words.pop();
  return words.join(" ");
}

export function surname(name: string): string {
  return name.split(" ").pop() ?? name;
}

export type StoryGoal = {
  side: "you" | "them";
  scorer: string | null;

  minute: number;

  counter: boolean;
};

export type MatchFacts = {
  scoreYou: number;
  scoreOpp: number;

  goals: readonly StoryGoal[];
  youName: string;
  oppName: string;

  derby: boolean;
  division: number;

  home: boolean | null;
  seed: number;
};

export type FullTimeLine = { kind: "derby" | "headline"; text: string };

function trailed(goals: readonly StoryGoal[]): boolean {
  let lead = 0;
  for (const g of goals) {
    lead += g.side === "you" ? 1 : -1;
    if (lead < 0) return true;
  }
  return false;
}

function hero(yours: readonly StoryGoal[]): { name: string | null; goals: number } {
  const count = new Map<string, number>();
  for (const g of yours) if (g.scorer) count.set(g.scorer, (count.get(g.scorer) ?? 0) + 1);
  let best: { name: string | null; goals: number } = { name: null, goals: 0 };
  for (const [name, goals] of count) if (goals > best.goals) best = { name, goals };
  return best;
}

export function fullTimeLine(f: MatchFacts): FullTimeLine {
  const margin = Math.abs(f.scoreYou - f.scoreOpp);
  const won = f.scoreYou > f.scoreOpp;
  const yours = f.goals.filter((g) => g.side === "you");
  const star = hero(yours);

  const decider = won ? yours[f.scoreOpp] : undefined;
  const last = yours[yours.length - 1];
  const breaks = yours.filter((g) => g.counter);
  const facts: LineFacts = {
    margin,
    cleanSheet: won && f.scoreOpp === 0,
    heroGoals: star.goals,
    division: f.division,
    total: f.scoreYou + f.scoreOpp,
    home: f.home,
  };
  const up = (s: string | null | undefined) => (s ? surname(s).toUpperCase() : undefined);

  const score = `${Math.max(f.scoreYou, f.scoreOpp)}-${Math.min(f.scoreYou, f.scoreOpp)}`;

  if (f.derby) {
    const bank =
      margin === 0
        ? DERBY_DRAW
        : won
          ? margin >= 3
            ? DERBY_WIN_THRASHING
            : margin === 2
              ? DERBY_WIN_COMFORTABLE
              : DERBY_WIN_NARROW
          : margin >= 3
            ? DERBY_LOSS_THRASHING
            : margin === 2
              ? DERBY_LOSS_COMFORTABLE
              : DERBY_LOSS_NARROW;
    const vars: Vars = {
      score,
      decider: decider?.scorer ? surname(decider.scorer) : undefined,
      minute: decider ? ordinalOf(decider.minute) : undefined,
    };
    return { kind: "derby", text: pickLine(bank, f.seed, vars, facts) };
  }

  const vars: Vars = {
    you: f.youName.toUpperCase(),
    opp: paperName(f.oppName).toUpperCase(),
    score,
    goals: numberWord(f.scoreYou).toUpperCase(),
    haul: numberWord(star.goals).toUpperCase(),
    scorer: up(star.name),
    decider: up(decider?.scorer),
    minute: decider ? ordinalOf(decider.minute).toUpperCase() : undefined,
    last: up(last?.scorer),
    breaker: up(breaks[breaks.length - 1]?.scorer),
  };
  const bank =
    margin === 0
      ? HEADLINES.draw
      : !won
        ? margin >= 3
          ? HEADLINES.lossHeavy
          : margin === 2
            ? HEADLINES.lossTwo
            : HEADLINES.lossNarrow
        : trailed(f.goals)
          ? HEADLINES.winComeback
          : star.goals >= 3
            ? HEADLINES.winHatTrick
            : star.goals === 2
              ? HEADLINES.winHero
              : breaks.length * 2 >= yours.length && breaks.length > 0
                ? HEADLINES.winCounter
                : f.scoreOpp === 0
                  ? HEADLINES.winCleanSheet
                  : margin >= 3
                    ? HEADLINES.winBig
                    : margin === 2
                      ? HEADLINES.winTwo
                      : HEADLINES.winNarrow;
  return { kind: "headline", text: pickLine(bank, f.seed, vars, facts) };
}

export function seasonHeadline(
  s: { division: number; champion: boolean; promoted: boolean; relegated: boolean },
  result: "win" | "draw" | "loss",
  seed: number,
): string | null {
  const bank = s.champion
    ? SEASON_HEADLINES.champions
    : s.promoted
      ? SEASON_HEADLINES.up
      : s.relegated
        ? SEASON_HEADLINES.down
        : null;
  if (!bank) return null;
  const place = `THE ${(DIVISION_NAME[s.division] ?? "").toUpperCase()}`;
  const line = bank[result][Math.abs(seed) % bank[result].length] ?? "";
  return line.replace("{place}", place);
}

export function isSallowDerby(a: string, b: string): boolean {
  return (a === YOU_ID && b === DERBY_ID) || (a === DERBY_ID && b === YOU_ID);
}

export function homegrownWords(n: number | null): string {
  if (n === 11) return "eleven local lads";
  if (n !== null && n >= 6)
    return `${numberWord(n).toLowerCase()} local lads and the men who joined them`;
  return "the Wick's own eleven";
}

export function derbyPreview(division: number, homegrown: number | null): string {
  return fill(DERBY_PRE[division] ?? DERBY_PRE[5], { home: homegrownWords(homegrown) });
}

export function managerVoice(
  clubId: string,
  division: number,
  seed: number,
): { manager: string; quote: string } | null {
  const v = VOICES[clubId];
  if (!v) return null;
  const quote = pickLine(v.lines, seed, {}, { ...NO_FACTS, division });
  return quote ? { manager: v.manager, quote } : null;
}

function yearly(
  bank: readonly string[],
  seed: number,
  season: number,
  i: number,
  name: string,
): string {
  return nthLine(bank, seed, season * Math.floor((bank.length - 1) / 2) + i, { name });
}
export function youthLine(
  seed: number,
  season: number,
  i: number,
  name: string,
  subPos: string,
): string {
  const said = yearly(YOUTH_JOINS, hashSeed(seed, "youth"), season, i, name);
  const plays = HE_PLAYS[subPos as SubPosition];
  return plays ? `${said} ${plays}` : said;
}

export function summerNews(news: OffseasonNews): OffseasonNews {
  const stopped = new Set(news.retired.map((m) => m.name));
  const declined = news.declined.filter((m) => !stopped.has(m.name));
  const slower = new Set(declined.map((m) => m.name));
  return {
    ...news,
    declined,
    bloomed: news.bloomed.filter((m) => !stopped.has(m.name) && !slower.has(m.name)),
  };
}

export function retirementLine(seed: number, nth: number, name: string, age: number): string {
  return nthLine(RETIREMENT, hashSeed(seed, "retire"), nth, { name, age });
}
export function staysLine(seed: number, nth: number, name: string): string {
  return nthLine(STAYS, hashSeed(seed, "stays"), nth, { name });
}
export function declineLine(seed: number, season: number, i: number, name: string): string {
  return yearly(DECLINE, hashSeed(seed, "decline"), season, i, name);
}
export function bloomLine(seed: number, season: number, i: number, name: string): string {
  return yearly(BLOOM, hashSeed(seed, "bloom"), season, i, name);
}
export function packFlavour(tier: PackTier, seed: number): string {
  return pickLine(PACK_FLAVOUR[tier], hashSeed(seed, tier));
}
export function signingLine(seed: number, name: string): string {
  return pickLine(SIGNING, hashSeed(seed, name), { name });
}

export function departureLine(seed: number, name: string, coins: number, warm: boolean): string {
  const bank = coins > 0 ? (warm ? SOLD_WARM : SOLD_COLD) : warm ? RELEASED_WARM : RELEASED_COLD;
  return pickLine(bank, hashSeed(seed, name), { name, coins });
}
