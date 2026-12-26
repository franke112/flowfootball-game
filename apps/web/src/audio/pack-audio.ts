import type { BeatCue, CeremonyBeat, CeremonyPlan } from "../ui/ceremony";
import type { PlayOutcome } from "./engine";
import { audio } from "./browser";
import { cueMeta } from "./cues";

export const CUE_TEAR = "cue.pack.tear";
export const CUE_CHARGE_CONCURRENT = "cue.pack.charge-concurrent";
export const CUE_CHARGE_SEQUENTIAL = "cue.pack.charge-sequential";
export const CUE_ROOM_TONE = "cue.pack.room-tone";
export const CUE_FLIP_SNAP = "cue.pack.flip-snap";
export const CUE_WALKOUT_STING = "cue.pack.walkout-sting";

export const PACK_CUES: readonly string[] = [
  CUE_TEAR,
  CUE_CHARGE_CONCURRENT,
  CUE_CHARGE_SEQUENTIAL,
  CUE_ROOM_TONE,
  CUE_FLIP_SNAP,
  CUE_WALKOUT_STING,
];

export interface CueForBeat {
  readonly id: string;

  readonly releaseAfterMs: number | null;
}

export interface BeatCueReading extends BeatCue {
  outcome: PlayOutcome;
}

export function cueForBeat(beat: CeremonyBeat, plan: CeremonyPlan): CueForBeat | null {
  switch (beat.kind) {
    case "tear":
      return { id: CUE_TEAR, releaseAfterMs: beat.ms > 0 ? beat.ms : null };
    case "charge":
      return {
        id: plan.chargeMode === "sequential" ? CUE_CHARGE_SEQUENTIAL : CUE_CHARGE_CONCURRENT,
        releaseAfterMs: beat.ms > 0 ? beat.ms : null,
      };
    case "pause":
      return { id: CUE_ROOM_TONE, releaseAfterMs: beat.ms > 0 ? beat.ms : null };
    case "flip":
      return { id: CUE_FLIP_SNAP, releaseAfterMs: null };
    case "hold":
      return beat.walkout ? { id: CUE_WALKOUT_STING, releaseAfterMs: beat.ms } : null;
    case "faces":
      return plan.walkouts.some(Boolean)
        ? { id: CUE_WALKOUT_STING, releaseAfterMs: null }
        : { id: CUE_FLIP_SNAP, releaseAfterMs: null };
    case "land":
    case "fan":
    case "drip-chip":
    case "drip-crest":
    case "calm":
      return null;
    default:
      return null;
  }
}

export function preloadPackAudio(): void {
  audio()
    .preload(PACK_CUES)
    .catch(() => undefined);
}

export function packBeatAudio(
  beat: CeremonyBeat,
  plan: CeremonyPlan | null,
): BeatCueReading | null {
  if (plan === null) return null;
  const cue = cueForBeat(beat, plan);
  if (cue === null) return null;
  const reading: BeatCueReading = {
    id: cue.id,
    releaseAfterMs: cue.releaseAfterMs,
    gain: null,
    outcome: "not-loaded",
  };
  reading.outcome = audio().play(cue.id, {
    releaseAfterMs: cue.releaseAfterMs,
    ...packCueDeferral(beat, cue.id),

    onSettled: (settled) => {
      reading.outcome = settled;
    },
  });
  return reading;
}

export function packCueDeferral(beat: CeremonyBeat, id: string): { deferUntilLoadedMs?: number } {
  return beat.kind === "faces" ? { deferUntilLoadedMs: cueMeta(id).durationMs } : {};
}
