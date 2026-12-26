import type { Formation, FormationName, Lineup, Player, SubPosition } from "../types";
import { SUBPOS_BY_BAND, BAND_OF_SUBPOS } from "./player";
import { BENCH_COUNT, OUTFIELD_COUNT, formationByName } from "./formations";
import { defaultSubPos } from "./squad";

export type LineupError =
  | "GK_MISSING"
  | "GK_NOT_A_KEEPER"
  | "WRONG_OUTFIELD_COUNT"
  | "UNKNOWN_PLAYER"
  | "DUPLICATE_PLAYER"
  | "OUTFIELD_KEEPER"
  | "BAND_MISSING"
  | "FORMATION_MISMATCH";

export function validateLineup(
  roster: readonly Player[],
  lineup: Lineup,
  formation?: FormationName,
): LineupError[] {
  const errs: LineupError[] = [];
  const byId = new Map(roster.map((p) => [p.id, p]));
  const gk = byId.get(lineup.gk);
  if (!gk) errs.push("GK_MISSING");
  else if (gk.pos !== "GK") errs.push("GK_NOT_A_KEEPER");
  if (lineup.out.length !== OUTFIELD_COUNT) errs.push("WRONG_OUTFIELD_COUNT");
  const seen = new Set<string>();
  const bands = new Set<string>();
  let def = 0;
  let mid = 0;
  let att = 0;
  for (const id of lineup.out) {
    const p = byId.get(id);
    if (!p) {
      errs.push("UNKNOWN_PLAYER");
      continue;
    }
    if (seen.has(id) || id === lineup.gk) errs.push("DUPLICATE_PLAYER");
    seen.add(id);
    if (p.pos === "GK") {
      errs.push("OUTFIELD_KEEPER");
      continue;
    }
    bands.add(p.pos);
    if (p.pos === "DEF") def += 1;
    else if (p.pos === "MID") mid += 1;
    else att += 1;
  }
  if (bands.size < 3 && lineup.out.length === OUTFIELD_COUNT) errs.push("BAND_MISSING");
  if (formation && lineup.out.length === OUTFIELD_COUNT) {
    const want = formationByName(formation).split;
    if (def !== want.def || mid !== want.mid || att !== want.att) errs.push("FORMATION_MISMATCH");
  }
  return errs;
}

export function isLegalLineup(
  roster: readonly Player[],
  lineup: Lineup,
  formation?: FormationName,
): boolean {
  return validateLineup(roster, lineup, formation).length === 0;
}

function affinityPools(slot: SubPosition): SubPosition[][] {
  const band = BAND_OF_SUBPOS[slot];
  if (band === "GK") return [["GK"]];
  const siblings = SUBPOS_BY_BAND[band].filter((s) => s !== slot);
  return [[slot], siblings];
}

type Ranked = { p: Player; sub: SubPosition };

function rank(a: Ranked, b: Ranked, byFitness: boolean): number {
  if (byFitness) {
    const fit = b.p.fitness - a.p.fitness;
    if (fit !== 0) return fit;
  }
  const lvl = b.p.level - a.p.level;
  if (lvl !== 0) return lvl;
  const fit = b.p.fitness - a.p.fitness;
  if (fit !== 0) return fit;
  return a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0;
}

function fillOutfield(
  roster: readonly Player[],
  formation: Formation,
  byFitness: boolean,
  preTaken: ReadonlySet<string>,
): string[] {
  const pool: Ranked[] = roster
    .filter((p) => p.pos !== "GK" && !preTaken.has(p.id))
    .map((p) => ({ p, sub: p.subPos ?? defaultSubPos(p) }));
  pool.sort((a, b) => rank(a, b, byFitness));
  const used = new Set<string>();
  const out: string[] = [];
  const takeFrom = (pred: (r: Ranked) => boolean): string | null => {
    const hit = pool.find((r) => !used.has(r.p.id) && pred(r));
    if (!hit) return null;
    used.add(hit.p.id);
    return hit.p.id;
  };
  for (const slot of formation.slots) {
    const band = BAND_OF_SUBPOS[slot];
    let id: string | null = null;
    for (const tier of affinityPools(slot)) {
      id = takeFrom((r) => tier.includes(r.sub));
      if (id) break;
    }

    id ??= takeFrom((r) => r.p.pos === band);
    id ??= takeFrom(() => true);
    if (id) out.push(id);
  }
  return out;
}

function bestKeeper(roster: readonly Player[], byFitness: boolean): string | null {
  const gks = roster
    .filter((p) => p.pos === "GK")
    .map((p) => ({ p, sub: "GK" as SubPosition }))
    .sort((a, b) => rank(a, b, byFitness));
  return gks[0]?.p.id ?? null;
}

export function autoLineup(roster: readonly Player[], formation: FormationName): Lineup {
  const shape = formationByName(formation);
  const gk = bestKeeper(roster, false) ?? "";
  const out = fillOutfield(roster, shape, false, new Set(gk ? [gk] : []));
  return { gk, out };
}

export function strongestLineup(roster: readonly Player[], formation: FormationName): Lineup {
  const shape = formationByName(formation);
  const gk = bestKeeper(roster, false) ?? "";
  const pool = roster
    .filter((p) => p.pos !== "GK")
    .map((p) => ({ p, sub: p.subPos ?? defaultSubPos(p) }))
    .sort((a, b) => rank(a, b, false));
  const chosen = new Set<string>();
  for (const band of ["DEF", "MID", "ATT"] as const) {
    const slots = shape.slots.filter((s) => BAND_OF_SUBPOS[s] === band);
    const men = pool.filter((r) => r.p.pos === band);
    const last = men[slots.length - 1]?.p.level ?? 0;
    const open = [...slots];
    const take = (r: Ranked) => {
      chosen.add(r.p.id);
      const at = open.indexOf(r.sub);
      if (at >= 0) open.splice(at, 1);
    };
    for (const r of men) if (r.p.level > last) take(r);
    const level = men.filter((r) => r.p.level === last);
    for (const wanted of [true, false])
      for (const r of level) {
        if ([...chosen].filter((id) => men.some((m) => m.p.id === id)).length >= slots.length)
          break;
        if (!chosen.has(r.p.id) && (!wanted || open.includes(r.sub))) take(r);
      }
  }

  const men = roster.filter((p) => chosen.has(p.id));
  const rest = roster.filter((p) => p.pos !== "GK" && !chosen.has(p.id));
  const short = shape.slots.length - men.length;
  const spare = short > 0 ? rest.sort((a, b) => b.level - a.level).slice(0, short) : [];
  return { gk, out: seated([...men, ...spare], shape) };
}

function seated(men: readonly Player[], shape: Formation): string[] {
  const seats: (string | null)[] = shape.slots.map(() => null);
  const left = [...men].sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  const seat = (fits: (p: Player, slot: SubPosition) => boolean) =>
    shape.slots.forEach((slot, i) => {
      if (seats[i]) return;
      const at = left.findIndex((p) => fits(p, slot));
      if (at >= 0) seats[i] = left.splice(at, 1)[0]?.id ?? null;
    });
  seat((p, slot) => (p.subPos ?? defaultSubPos(p)) === slot);
  seat((p, slot) => p.pos === BAND_OF_SUBPOS[slot]);
  seat(() => true);
  return seats.filter((id): id is string => id !== null);
}

export function restedLineup(roster: readonly Player[], formation: FormationName): Lineup {
  const shape = formationByName(formation);
  const gk = bestKeeper(roster, true) ?? "";
  const out = fillOutfield(roster, shape, true, new Set(gk ? [gk] : []));
  return { gk, out };
}

export function repairLineup(
  roster: readonly Player[],
  lineup: Lineup,
  formation: FormationName,
): Lineup {
  const shape = formationByName(formation);
  const byId = new Map(roster.map((p) => [p.id, p]));

  let gk = lineup.gk;
  if (!byId.has(gk) || byId.get(gk)?.pos !== "GK") gk = bestKeeper(roster, false) ?? "";

  const kept: Player[] = [];
  const seen = new Set<string>([gk]);
  for (const id of lineup.out) {
    const p = byId.get(id);
    if (!p || p.pos === "GK" || seen.has(id)) continue;
    seen.add(id);
    kept.push(p);
  }
  const want = shape.split;
  const byBand = { DEF: 0, MID: 0, ATT: 0 } as Record<string, number>;
  const out: string[] = [];
  for (const p of kept) {
    const cap = p.pos === "DEF" ? want.def : p.pos === "MID" ? want.mid : want.att;
    if (byBand[p.pos] < cap) {
      byBand[p.pos] += 1;
      out.push(p.id);
    }
  }

  const remaining = roster
    .filter((p) => p.pos !== "GK" && !out.includes(p.id) && p.id !== gk)
    .map((p) => ({ p, sub: p.subPos ?? defaultSubPos(p) }))
    .sort((a, b) => rank(a, b, false));
  const need = (band: string) =>
    (band === "DEF" ? want.def : band === "MID" ? want.mid : want.att) - byBand[band];
  for (const band of ["DEF", "MID", "ATT"]) {
    for (const r of remaining) {
      if (need(band) <= 0) break;
      if (out.includes(r.p.id) || r.p.pos !== band) continue;
      out.push(r.p.id);
      byBand[band] += 1;
    }
  }

  for (const r of remaining) {
    if (out.length >= OUTFIELD_COUNT) break;
    if (!out.includes(r.p.id)) out.push(r.p.id);
  }
  return { gk, out: out.slice(0, OUTFIELD_COUNT) };
}

export function fieldedPlayers(
  roster: readonly Player[],
  lineup: Lineup,
): { gk: Player | null; out: Player[]; all: Player[] } {
  const byId = new Map(roster.map((p) => [p.id, p]));
  const gk = byId.get(lineup.gk) ?? null;
  const out: Player[] = [];
  for (const id of lineup.out) {
    const p = byId.get(id);
    if (p) out.push(p);
  }
  return { gk, out, all: gk ? [...out, gk] : out };
}

export function benchOf(roster: readonly Player[], lineup: Lineup, size = BENCH_COUNT): Player[] {
  const inXI = new Set<string>([lineup.gk, ...lineup.out]);
  const rest = roster
    .filter((p) => !inXI.has(p.id))
    .map((p) => ({ p, sub: p.subPos ?? defaultSubPos(p) }))
    .sort((a, b) => rank(a, b, false));
  const bench: Player[] = [];
  const reserveKeeper = rest.find((r) => r.p.pos === "GK");
  if (reserveKeeper) bench.push(reserveKeeper.p);
  for (const r of rest) {
    if (bench.length >= size) break;
    if (bench.some((b) => b.id === r.p.id)) continue;
    bench.push(r.p);
  }
  return bench.slice(0, size);
}

export function canFieldFormation(roster: readonly Player[], formation: FormationName): boolean {
  const want = formationByName(formation).split;
  let def = 0;
  let mid = 0;
  let att = 0;
  for (const p of roster) {
    if (p.pos === "DEF") def++;
    else if (p.pos === "MID") mid++;
    else if (p.pos === "ATT") att++;
  }
  return (
    roster.some((p) => p.pos === "GK") && def >= want.def && mid >= want.mid && att >= want.att
  );
}

export function shapeLabel(roster: readonly Player[], lineup: Lineup): string {
  const byId = new Map(roster.map((p) => [p.id, p]));
  let d = 0;
  let m = 0;
  let a = 0;
  for (const id of lineup.out) {
    const p = byId.get(id);
    if (p?.pos === "DEF") d++;
    else if (p?.pos === "MID") m++;
    else if (p?.pos === "ATT") a++;
  }
  const intent = a - (d - 4);
  const mood = intent >= 3 ? "Attacking" : intent <= 1 ? "Defensive" : "Balanced";
  return `${d}-${m}-${a} — ${mood}`;
}
