import type { PlayStyle, RecordedCard } from "@flowfootball/core";
import type { EaseClass, ManId } from "../beats";
import { nameHash } from "../cast";
import { pmix } from "../patterns/select";
import type { CastNames, Lattice } from "../patterns/types";

export type SigBand = "GK" | "DEF" | "MID" | "ATT";

export type StyleName = PlayStyle;

export const STYLES: readonly StyleName[] = [
  "ANCHOR",
  "BALL_PLAYER",
  "WARHORSE",
  "ENFORCER",
  "HONEST_PRO",
  "ENGINE",
  "METRONOME",
  "MAVERICK",
  "DESTROYER",
  "FORWARD",
  "POACHER",
  "TARGET_MAN",
  "FLYER",
];

export interface Signature {
  readonly id: ManId;

  readonly name: string;
  readonly age: number | null;

  readonly eff: number | null;
  readonly band: SigBand;
  readonly style: StyleName | null;
  readonly gk: boolean;

  readonly known: boolean;

  readonly cad: number;

  readonly amp: number;

  readonly acc: EaseClass;

  readonly settle: number;

  readonly leanK: number;

  readonly recov: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function sigOf(opts: {
  id: ManId;
  name: string;
  age: number | null;
  eff: number | null;
  band: SigBand;
  style: StyleName | null;
  gk: boolean;
  known: boolean;
}): Signature {
  const A = opts.age == null ? 27 : opts.age;
  const E = opts.eff == null ? 3 : opts.eff;
  const youth = clamp01((31 - A) / 14);
  const q = clamp01((E - 1) / 4);
  return {
    id: opts.id,
    name: opts.name,
    age: opts.age,
    eff: opts.eff,
    band: opts.band,
    style: opts.style,
    gk: opts.gk,
    known: opts.known,
    cad: r3(0.7 + 0.55 * youth),
    amp: r3(1.25 - 0.45 * youth),
    acc: q > 0.66 ? "burst" : q > 0.33 ? "chase" : "m",
    settle: r3(1.35 - 0.85 * q),
    leanK: r3(0.7 + 0.45 * q + 0.25 * youth),
    recov: r3(0.75 + 0.5 * youth),
  };
}

export function bandOfId(id: ManId): SigBand {
  if (id.includes("GK")) return "GK";
  if (/fb|cb|fullback|spine|screen/.test(id)) return "DEF";
  if (/st|wg|strike|wing|late/.test(id)) return "ATT";
  return "MID";
}

export function sigRand(id: ManId, index: number, seed: number): number {
  const a = pmix((Math.imul(nameHash(id), 97) + Math.imul(index | 0, 40503)) | 0);
  return pmix((a + Math.imul(seed | 0, 2654435761)) | 0) / 4294967296;
}

export function matchLate(index: number, total: number): number {
  if (!(total > 0)) return 0;
  return clamp01(index / total);
}

export interface Tell {
  readonly lean?: number;

  readonly antic?: number;

  readonly settle?: number;

  readonly cad?: number;

  readonly idle?: number;
}

export const TELL: Readonly<
  Partial<Record<StyleName, (late: number, r: number, inBox: boolean) => Tell>>
> = {
  MAVERICK: (_late, r) => ({ lean: 0.55 + 1.6 * r, antic: 0.4 + 1.7 * r, settle: 0.5 + 1.6 * r }),

  WARHORSE: () => ({ cad: 1, lean: 1.05 }),
  ENGINE: () => ({ cad: 1, lean: 1.05 }),

  POACHER: (_late, _r, inBox) => ({ lean: inBox ? 1.55 : 0.45, antic: inBox ? 1.7 : 0.3 }),

  TARGET_MAN: () => ({ lean: 0.6, antic: 0.5, idle: 0.35 }),

  FLYER: (late) => ({ lean: 1.6 - 1.0 * late, antic: 1.7 - 1.1 * late, cad: 1.25 - 0.5 * late }),

  BALL_PLAYER: () => ({ lean: 1.25, settle: 0.7 }),

  DESTROYER: () => ({ lean: 1.3, antic: 1.55 }),
  ENFORCER: () => ({ lean: 1.3, antic: 1.55 }),
};

export function tellOf(
  sig: Signature | undefined,
  late: number,
  r: number,
  inBox: boolean,
): Tell | null {
  if (!sig?.style) return null;
  const f = TELL[sig.style];
  return f ? f(late, r, inBox) : null;
}

export const MET_FLOOR = 0.156;

export const LEAN_FLOOR: Readonly<Partial<Record<StyleName, number>>> = {
  TARGET_MAN: 0.09,
  ANCHOR: 0.11,
  HONEST_PRO: 0.135,
  METRONOME: MET_FLOOR,
  WARHORSE: 0.17,
  BALL_PLAYER: 0.18,
  ENFORCER: 0.18,
  DESTROYER: 0.185,
  FORWARD: 0.19,
  ENGINE: 0.205,
};

export const UNFLOORED: readonly StyleName[] = ["MAVERICK", "FLYER", "POACHER"];

export const LEAN_CEIL = 0.6;

export const LEAN_MIN = 0.02;

export interface Moment {
  readonly late: number;

  readonly rand: number;

  readonly inBox: boolean;
}

export function sigLean(sig: Signature | undefined, amt: number, m: Moment): number {
  const sign = amt < 0 ? -1 : 1;
  const mag = Math.abs(amt);
  if (!sig) return amt;
  let k = sig.leanK;
  const t = tellOf(sig, m.late, m.rand, m.inBox);
  if (t?.lean != null) k *= t.lean;

  const floor = sig.style ? (LEAN_FLOOR[sig.style] ?? 0) : 0;
  if (floor > 0) k *= 1 + (m.rand * 2 - 1) * floor;
  return sign * Math.max(LEAN_MIN, Math.min(LEAN_CEIL, mag * k));
}

export function sigAntic(sig: Signature | undefined, m: Moment): number {
  if (!sig) return 1;
  let k = sig.recov;
  const t = tellOf(sig, m.late, m.rand, m.inBox);
  if (t?.antic != null) k *= t.antic;
  return Math.max(0.15, Math.min(2.2, k));
}

export function sigSettle(sig: Signature | undefined, m: Moment): number {
  if (!sig) return 1;
  let k = sig.settle;
  const t = tellOf(sig, m.late, m.rand, m.inBox);
  if (t?.settle != null) k *= t.settle;
  return Math.max(0.2, Math.min(2.6, k));
}

interface DeckMan {
  readonly vals: number[];
  name?: string;
  age?: number;
  style?: StyleName;
  band?: string;
}

export function inBoxArea(y: number): boolean {
  return y <= 20 || y >= 80;
}

export function bindSignatures(
  deck: readonly RecordedCard[],
  lattice: Lattice,
  names: CastNames,
): Readonly<Record<ManId, Signature>> {
  const men = new Map<string, DeckMan>();
  for (const c of deck) {
    const pid = String(c.id ?? "").split("#")[0];
    if (!pid || pid.slice(0, 4) === "club") continue;
    let m = men.get(pid);
    if (!m) {
      m = { vals: [], name: c.playerName, age: c.age, style: c.style as StyleName, band: c.band };
      men.set(pid, m);
    }
    m.vals.push(c.value);
  }

  const bySurname = new Map<string, { man: DeckMan; eff: number }>();
  for (const m of men.values()) {
    const eff = Math.max(1, Math.min(5, Math.min(...m.vals) - 1));
    if (m.name) {
      const sn = String(m.name).trim().split(/\s+/).pop();

      if (sn && !bySurname.has(sn)) bySurname.set(sn, { man: m, eff });
    }
  }

  const out: Record<ManId, Signature> = {};
  for (const id of [...lattice.you, ...lattice.them]) {
    const shown = names[id] ?? lattice.roleWord[id] ?? id;
    const hit = bySurname.get(shown);
    const gk = id === lattice.yourGK || id === lattice.theirGK;
    const band: SigBand = hit?.man.band
      ? ((hit.man.band === "CLUB" ? "MID" : hit.man.band) as SigBand)
      : bandOfId(id);
    out[id] = sigOf({
      id,
      name: shown,
      age: hit?.man.age ?? null,
      eff: hit?.eff ?? null,
      band: gk ? "GK" : band,
      style: hit?.man.style ?? null,
      gk,
      known: hit != null,
    });
  }
  return out;
}
