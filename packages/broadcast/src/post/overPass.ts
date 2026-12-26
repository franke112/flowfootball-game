import type { SceneBeat } from "../beats";
import { withFields } from "../beats";
import { pDraw } from "../patterns/select";

export interface OverEntry {
  readonly poss: number;
  readonly arrival: number;
  readonly over: number;
  readonly beat: number;
}

export interface OverResult {
  readonly beats: readonly SceneBeat[];
  readonly entry: OverEntry | null;
}

export function overPass(
  beats: readonly SceneBeat[],
  opts: {
    readonly arrival: number | null | undefined;
    readonly seed: number;
    readonly index: number;
    readonly off?: boolean;
  },
): OverResult {
  if (opts.off) return { beats, entry: null };
  const arr = opts.arrival;
  if (arr == null || arr >= 0) return { beats, entry: null };

  let gi = -1;
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i];
    if (b.kind === "gauge" && b.stage === "strike") {
      gi = i;
      break;
    }
  }
  if (gi < 0) return { beats, entry: null };

  let pick = -1;
  for (let j = gi - 1; j >= 0; j--) {
    const b = beats[j];
    if (b.kind === "pass" && !b.flick && !b.air && !b.cross && b.x != null) {
      pick = j;
      break;
    }
  }
  if (pick < 0) return { beats, entry: null };

  const d = 0.8 + (pDraw(opts.seed, opts.index, 57) % 601) / 1000;
  const over = Math.round(d * 1000) / 1000;
  const out = beats.slice();
  out[pick] = withFields(out[pick], { over });
  return { beats: out, entry: { poss: opts.index, arrival: arr, over, beat: pick } };
}
