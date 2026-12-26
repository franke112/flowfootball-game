import type { SceneBeat } from "@flowfootball/broadcast";
import type { PlayOutcome } from "./engine";
import { audio } from "./browser";
import { cueMeta } from "./cues";

export type MatchMoment =
  | "kick"
  | "strike"
  | "tackle"
  | "whistle"
  | "final-whistle"
  | "crowd"
  | "roar"
  | "hush"
  | "gasp"
  | "woodwork";

const MOMENTS: readonly MatchMoment[] = [
  "kick",
  "strike",
  "tackle",
  "whistle",
  "final-whistle",
  "crowd",
  "roar",
  "hush",
  "gasp",
  "woodwork",
];

const cueOf = (moment: MatchMoment): string => `cue.match.${moment}`;

export const MATCH_CUES: readonly string[] = MOMENTS.map(cueOf);

const CROWD_OVERLAP = 0.72;

let crowdAt = Number.NEGATIVE_INFINITY;

export function preloadMatchAudio(): void {
  audio()
    .preload(MATCH_CUES)
    .catch(() => undefined);
}

export function matchSound(
  moment: MatchMoment,
  now: number = performance.now(),
): PlayOutcome | null {
  if (moment === "crowd") {
    if (now - crowdAt < cueMeta(cueOf(moment)).durationMs * CROWD_OVERLAP) return null;
    const outcome = audio().play(cueOf(moment));

    if (outcome === "played") crowdAt = now;
    return outcome;
  }
  return audio().play(cueOf(moment));
}

export function knockOf(beat: SceneBeat, first: boolean): MatchMoment {
  switch (beat.kind) {
    case "shot":
      return first ? "strike" : "tackle";
    case "tackle":
    case "steal":
    case "deflect":
    case "rico":
      return "tackle";
    default:
      return "kick";
  }
}
