import { type Card, bankIsEvCorrect, bankOdds, duelRule, savedCards } from "@flowfootball/core";
import {
  type Rung,
  type Session,
  arrivalNow,
  bank,
  bestPush,
  commitBox,
  commitBuild,
  commitDefend,
  kickOff,
  next,
  placeOwnLanes,
  push,
} from "./session";

const BUILD_COMMIT = 2;

const byValue = (cards: readonly Card[]): Card[] => [...cards].sort((a, b) => b.value - a.value);

function buildPick(hand: readonly Card[]): string[] {
  const home = byValue(hand.filter((c) => c.band === "MID" || c.band === "CLUB"));
  const rest = byValue(hand.filter((c) => c.band !== "MID" && c.band !== "CLUB"));
  return [...home, ...rest].slice(0, BUILD_COMMIT).map((c) => c.id);
}

function pushPick(remaining: readonly Card[]): string[] {
  if (remaining.length < 2) return [];
  const home = byValue(remaining.filter((c) => c.band === "ATT" || c.band === "CLUB"));
  const best = home[0] ?? byValue(remaining)[0];
  return best ? [best.id] : [];
}

export function autoSelect(s: Session): void {
  if (s.rung === "build") {
    s.selected = buildPick(s.hand);
    return;
  }
  if (s.rung === "break") {
    s.selected = pushPick(savedCards(s.hand, new Set(s.build)));
    return;
  }
  if (s.rung === "box" || s.rung === "defend") placeOwnLanes(s);
  if (s.rung === "defend") {
    s.press = s.state.scoreYou <= s.state.scoreThem;
  }
}

export interface StepOptions {
  preferPush?: boolean;
}

export function autoCommit(s: Session, opts: StepOptions = {}): void {
  switch (s.rung) {
    case "pre-kickoff":
      kickOff(s);
      return;
    case "build":
      commitBuild(s);
      return;
    case "break": {
      const remaining = savedCards(s.hand, new Set(s.build));
      const theirDefBase = s.friendly.cfg.matchday.theirDefBase;
      const best = bestPush(
        remaining,
        arrivalNow(s),
        theirDefBase,
        duelRule(s.friendly.cfg.matchday),
      );
      if (
        !opts.preferPush &&
        bankIsEvCorrect(bankOdds(s.state, remaining, arrivalNow(s)).p, best.p)
      )
        bank(s);
      else push(s);
      return;
    }
    case "box":
      commitBox(s);
      return;
    case "defend":
      commitDefend(s);
      return;
    case "verdict":
    case "half-time":
      next(s);
      return;
    default:
      return;
  }
}

export function autoStep(s: Session, opts: StepOptions = {}): void {
  autoSelect(s);
  autoCommit(s, opts);
}

export function playTo(s: Session, target: Rung): Session {
  const opts: StepOptions = { preferPush: target === "box" };
  let guard = 0;
  while (s.rung !== target) {
    if (guard++ > 256) throw new Error(`the reference line never reached the ${target} rung`);
    if (s.rung === "full-time") throw new Error(`the friendly ended before the ${target} rung`);
    autoStep(s, opts);
  }
  autoSelect(s);
  return s;
}

export function playOut(s: Session): Session {
  return playTo(s, "full-time");
}
