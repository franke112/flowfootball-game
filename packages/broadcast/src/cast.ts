import { LAST_NAMES, type RivalLead, rivalLead, rivalMen } from "@flowfootball/core";
import type { HeaderRecord, PossessionRecord } from "@flowfootball/core";
import type { ManId } from "./beats";
import type { CastNames, Lattice } from "./patterns/types";

export const ANONYMOUS_KEEPER = "their keeper";

export function surname(full: string): string {
  const parts = String(full).trim().split(/\s+/);
  return parts[parts.length - 1] || String(full);
}

export function nameHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return h;
}

export function mintKeeperName(opp: string, seed: number): string {
  const h = nameHash(`${opp}|${seed}|gk`);
  return LAST_NAMES[h % LAST_NAMES.length];
}

const RIVAL_DOT: Readonly<Record<RivalLead, ManId>> = {
  striker: "t_strike",
  winger: "t_wing",
  midfielder: "t_late",
};

export function rivalDot(scorer: string | null): ManId | null {
  const lead = scorer ? rivalLead(scorer) : null;
  return lead ? RIVAL_DOT[lead] : null;
}

export function creditOf(scorer: string, names: Readonly<Record<ManId, string>>): string {
  const dot = rivalDot(scorer);
  return (dot && names[dot]?.match(/^their (\p{Lu}.*)$/u)?.[1]) || scorer;
}

export function rivalPlates(opp: string, lattice: Lattice): Readonly<Record<ManId, string>> {
  const { leads, rest } = rivalMen(opp);
  const spare = [...rest];
  const plates: Record<ManId, string> = {};
  for (const id of lattice.them) {
    if (id === lattice.theirGK) continue;
    const lead = (Object.keys(RIVAL_DOT) as RivalLead[]).find((l) => RIVAL_DOT[l] === id);
    const name = lead ? leads[lead] : spare.shift();
    if (name) plates[id] = `their ${name}`;
  }
  return plates;
}

export function asPrinted(line: string): string {
  return line.replace(
    /(^|[.!?]\s+)(their|the)(?= )/g,
    (_, before: string, word: string) => `${before}${word.charAt(0).toUpperCase()}${word.slice(1)}`,
  );
}

export function forename(full: string): string {
  const parts = String(full).trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
}

export function legalPlateForms(full: string): string[] {
  const s = surname(full);
  const f = forename(full);
  return f ? [s, `${f[0]}. ${s}`, `${f} ${s}`] : [s];
}

export const wears = (plate: string | undefined, full: string): boolean =>
  plate !== undefined && legalPlateForms(full).includes(plate);

export interface BoundCast {
  readonly names: CastNames;

  readonly yourGK: string;

  readonly theirGK: string;

  readonly minted: { readonly name: string; readonly opp: string; readonly seed: number } | null;

  readonly disambiguated: readonly {
    readonly surname: string;
    readonly dots: readonly ManId[];
    readonly shown: readonly string[];
  }[];

  readonly stillAmbiguous: readonly ManId[];
}

function resolveCollisions(
  names: Record<ManId, string>,
  fullByDot: ReadonlyMap<ManId, string>,
): { disambiguated: BoundCast["disambiguated"]; stillAmbiguous: ManId[] } {
  const byName = new Map<string, ManId[]>();
  for (const dot of fullByDot.keys()) {
    const shown = names[dot];
    const list = byName.get(shown);
    if (list) list.push(dot);
    else byName.set(shown, [dot]);
  }

  const disambiguated: { surname: string; dots: ManId[]; shown: string[] }[] = [];
  const stillAmbiguous: ManId[] = [];

  for (const [shown, dots] of byName) {
    if (dots.length < 2) continue;

    const withInitial = new Map<ManId, string>();
    for (const dot of dots) {
      const fore = forename(fullByDot.get(dot) ?? "");
      withInitial.set(dot, fore ? `${fore[0]}. ${shown}` : shown);
    }
    const tally = new Map<string, number>();
    for (const v of withInitial.values()) tally.set(v, (tally.get(v) ?? 0) + 1);
    for (const dot of dots) {
      const one = withInitial.get(dot) as string;
      if (tally.get(one) === 1) {
        names[dot] = one;
        continue;
      }
      const fore = forename(fullByDot.get(dot) ?? "");
      if (fore) names[dot] = `${fore} ${shown}`;
    }

    const finalTally = new Map<string, number>();
    for (const dot of dots) finalTally.set(names[dot], (finalTally.get(names[dot]) ?? 0) + 1);
    for (const dot of dots)
      if ((finalTally.get(names[dot]) as number) > 1) stillAmbiguous.push(dot);
    disambiguated.push({ surname: shown, dots: [...dots], shown: dots.map((d) => names[d]) });
  }

  return { disambiguated, stillAmbiguous };
}

export function bindCast(
  header: HeaderRecord,
  possessions: readonly PossessionRecord[],
  lattice: Lattice,
): BoundCast {
  const named = header.rules === "choices" ? rivalPlates(header.opp, lattice) : {};
  const names: Record<ManId, string> = { ...lattice.roleWord, ...named };
  const seen = new Set<ManId>();

  const fullByDot = new Map<ManId, string>();
  for (const p of possessions) {
    for (const m of p.boxMen ?? []) {
      const dot = lattice.slotDot[m.id];
      if (!dot || seen.has(dot)) continue;
      seen.add(dot);
      names[dot] = surname(m.name);
      fullByDot.set(dot, m.name);
    }
  }
  names[lattice.yourGK] = surname(header.yourGK.name);
  fullByDot.set(lattice.yourGK, header.yourGK.name);

  const recorded = header.theirGK?.name;
  let minted: BoundCast["minted"] = null;
  if (recorded && recorded !== ANONYMOUS_KEEPER) {
    names[lattice.theirGK] = surname(recorded);
    fullByDot.set(lattice.theirGK, recorded);
  } else {
    const n = mintKeeperName(header.opp, header.seed);
    names[lattice.theirGK] = n;

    fullByDot.set(lattice.theirGK, n);
    minted = { name: n, opp: header.opp, seed: header.seed };
  }

  const { disambiguated, stillAmbiguous } = resolveCollisions(names, fullByDot);

  return {
    names,
    yourGK: names[lattice.yourGK],
    theirGK: names[lattice.theirGK],
    minted,
    disambiguated,
    stillAmbiguous,
  };
}
