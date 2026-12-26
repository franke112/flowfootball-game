import type { Club, Rng } from "@flowfootball/core";
import { DIVISION_BASE, clubById, stream } from "@flowfootball/core";
import { CAREER_AXES } from "./constants";
import { strengthOf } from "./opponent";

export type Fixture = { home: string; away: string };

export function fixturesForSeason(seed: number, season: number, clubIds: string[]): Fixture[][] {
  const ids = clubIds.slice();
  const n = ids.length;
  if (n < 2) return [];
  const rng = stream(seed, CAREER_AXES.fixtures, season, ids.join(","));
  const offset = rng.int(0, n - 2);
  const fixed = ids[0];
  const rest = ids.slice(1);
  const rounds: Fixture[][] = [];
  for (let r = 0; r < n - 1; r++) {
    const rr = (r + offset) % (n - 1);
    const ring = rest.slice(rr).concat(rest.slice(0, rr));
    const round: Fixture[] = [];

    const flip = (r + season) % 2 === 0;
    const b = ring[ring.length - 1];
    round.push(flip ? { home: fixed, away: b } : { home: b, away: fixed });
    for (let i = 0; i < (n - 2) / 2; i++) {
      const h = ring[i];
      const w = ring[ring.length - 2 - i];
      round.push(i % 2 === 0 ? { home: h, away: w } : { home: w, away: h });
    }
    rounds.push(round);
  }
  return rounds;
}

export type TableRow = {
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
};

export function emptyTable(clubIds: readonly string[]): Record<string, TableRow> {
  const t: Record<string, TableRow> = {};
  for (const id of clubIds) t[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  return t;
}

export function applyResult(
  table: Record<string, TableRow>,
  home: string,
  away: string,
  hg: number,
  ag: number,
): void {
  const h = table[home];
  const a = table[away];
  if (!h || !a) return;
  h.p += 1;
  a.p += 1;
  h.gf += hg;
  h.ga += ag;
  a.gf += ag;
  a.ga += hg;
  if (hg > ag) {
    h.w += 1;
    h.pts += 3;
    a.l += 1;
  } else if (hg < ag) {
    a.w += 1;
    a.pts += 3;
    h.l += 1;
  } else {
    h.d += 1;
    a.d += 1;
    h.pts += 1;
    a.pts += 1;
  }
}

export function tableOrder(table: Record<string, TableRow>, clubIds: readonly string[]): string[] {
  return clubIds.slice().sort((x, y) => {
    const a = table[x];
    const b = table[y];
    if (!a || !b) return x < y ? -1 : x > y ? 1 : 0;
    if (b.pts !== a.pts) return b.pts - a.pts;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

export function paperStrength(clubId: string, division: number): number {
  const club: Club | null = clubById(clubId);
  return club ? strengthOf(club, division) : (DIVISION_BASE[division] ?? 8);
}

export function paperGoals(strength: number, oppStrength: number, rng: Rng): number {
  const edge = (strength - oppStrength) / 10;
  const lambda = Math.max(0.35, 1.25 + edge);

  let p = Math.exp(-lambda);
  let cum = p;
  const u = rng.next();
  for (let k = 0; k < 6; k++) {
    if (u < cum) return k;
    p = (p * lambda) / (k + 1);
    cum += p;
  }
  return 6;
}

export function paperSimFixture(
  seed: number,
  season: number,
  division: number,
  round: number,
  fx: Fixture,
): { hg: number; ag: number } {
  const rng = stream(seed, CAREER_AXES.paper, season, division, round, fx.home, fx.away);
  const hs = paperStrength(fx.home, division) + 1;
  const as = paperStrength(fx.away, division);
  return { hg: paperGoals(hs, as, rng), ag: paperGoals(as, hs, rng) };
}
