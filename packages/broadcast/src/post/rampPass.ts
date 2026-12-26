import type { SceneBeat } from "../beats";
import { withFields } from "../beats";

export const RAMP = { rate: 1 / 0.45, inMs: 120, outMs: 180, floor: 120 } as const;

export interface RampEntry {
  readonly poss: number;
  readonly fired: boolean;
  readonly why: string;
  readonly rate?: number;
  readonly holdPct?: number;
  readonly borrowedMs?: number;
  readonly repaidMs?: number;
  readonly netMs?: number;
  readonly buildBeats?: number;
  readonly floorHits?: number;
  readonly poolMs?: number;
}

export interface RampResult {
  readonly beats: readonly SceneBeat[];
  readonly entry: RampEntry | null;
}

export function rampNom(b: SceneBeat): number {
  return b.wait ?? Math.max(620, (b.ms ?? 600) + 80);
}

export function rampPass(
  beats: readonly SceneBeat[],
  opts: {
    readonly index: number;
    readonly big: boolean;
    readonly atk: boolean;
    readonly off?: boolean;
  },
): RampResult {
  if (opts.off) return { beats, entry: null };

  let gi = -1;
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i];
    if (b.kind === "gauge" && b.stage === "strike") {
      gi = i;
      break;
    }
  }
  if (gi < 0) return { beats, entry: null };

  let outBeat: SceneBeat | null = null;
  for (let i = gi + 1; i < beats.length; i++) {
    if (beats[i].kind === "outcome") {
      outBeat = beats[i];
      break;
    }
  }
  if (outBeat?.kind !== "outcome") return { beats, entry: null };

  const gauge = beats[gi];
  const stamp = gauge.kind === "gauge" ? (gauge.clutchStamp ?? null) : null;
  const isClutch = !!stamp && (stamp.n == null || stamp.n < 3);
  const isGoal = outBeat.outcome === "goal" || outBeat.outcome === "concede";
  const isBigSave = outBeat.mech === "save" && opts.big;
  if (!(isGoal || isClutch || isBigSave)) return { beats, entry: null };

  let si = -1;
  for (let i = gi + 1; i < beats.length; i++) {
    if (beats[i].kind === "shot") {
      si = i;
      break;
    }
  }
  if (si < 0) return { beats, entry: null };

  let fz = -1;
  for (let i = gi - 1; i >= 0; i--) {
    if (beats[i].kind === "freeze") {
      fz = i;
      break;
    }
  }
  const end = fz < 0 ? gi : fz;
  const buildIdx: number[] = [];
  for (let i = 0; i < end; i++) {
    const k = beats[i].kind;
    if (k === "gauge" || k === "outcome" || k === "panelStrike" || k === "clutchMark") continue;
    buildIdx.push(i);
  }
  if (buildIdx.length === 0)
    return {
      beats,
      entry: { poss: opts.index, fired: false, why: "no build to borrow from" },
    };

  let pool = 0;
  for (const i of buildIdx) pool += rampNom(beats[i]);
  const maxRepay = pool - buildIdx.length * RAMP.floor;
  const shotNom = rampNom(beats[si]);
  let rate = RAMP.rate;
  const iN = RAMP.inMs;
  const oT = RAMP.outMs;
  let want = (rate - 1) * shotNom + iN + oT;
  if (want > maxRepay) {
    const avail = maxRepay - iN - oT;
    if (avail <= 0.05 * shotNom)
      return {
        beats,
        entry: {
          poss: opts.index,
          fired: false,
          why: "no slack",
          poolMs: Math.round(pool),
          buildBeats: buildIdx.length,
        },
      };
    rate = 1 + avail / shotNom;
    want = (rate - 1) * shotNom + iN + oT;
  }

  const pinned = new Set<number>();
  const scale = new Map<number, number>();
  for (const i of buildIdx) scale.set(i, 1);
  let rem = want;
  let guard = 0;
  while (guard++ < 12) {
    let liveNom = 0;
    for (const i of buildIdx) if (!pinned.has(i)) liveNom += rampNom(beats[i]);
    if (liveNom <= 0) break;
    const k = (liveNom - rem) / liveNom;
    let broke = false;
    for (const i of buildIdx) {
      if (pinned.has(i)) continue;
      const nom = rampNom(beats[i]);
      const v = nom * k;
      if (v < RAMP.floor) {
        pinned.add(i);
        scale.set(i, RAMP.floor / nom);
        rem -= nom - RAMP.floor;
        broke = true;
      } else scale.set(i, k);
    }
    if (!broke) break;
  }

  const out = beats.slice();
  let repaid = 0;
  for (const i of buildIdx) {
    const cut = Math.round(rampNom(beats[i]) * (1 - (scale.get(i) ?? 1)));
    if (cut > 0) {
      out[i] = withFields(out[i], { extra: (out[i].extra ?? 0) - cut });
      repaid += cut;
    }
  }
  out[si] = withFields(out[si], { rate: Math.round(rate * 1e6) / 1e6 });

  const pre = si - 1;
  const post = si + 1;
  if (pre > gi && out[pre] && out[pre].kind !== "gauge")
    out[pre] = withFields(out[pre], { extra: (out[pre].extra ?? 0) + iN });
  else out[si] = withFields(out[si], { extra: (out[si].extra ?? 0) + iN });
  if (post < out.length && out[post] && out[post].kind !== "outcome")
    out[post] = withFields(out[post], { extra: (out[post].extra ?? 0) + oT });
  else out[si] = withFields(out[si], { extra: (out[si].extra ?? 0) + oT });

  const spent = (rate - 1) * shotNom + iN + oT;
  return {
    beats: out,
    entry: {
      poss: opts.index,
      fired: true,
      why: isGoal ? "goal strike" : isClutch ? "clutch" : "big-chance save",
      rate: Math.round(rate * 1000) / 1000,
      holdPct: Math.round((1 / rate) * 1000) / 1000,
      borrowedMs: Math.round(repaid),
      repaidMs: Math.round(spent),
      netMs: Math.round(spent - repaid),
      buildBeats: buildIdx.length,
      floorHits: pinned.size,
      poolMs: Math.round(pool),
    },
  };
}
