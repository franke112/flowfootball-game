import { COHESION_COST_SIGNING } from "@flowfootball/career";
import { type Player, clubCardSpec } from "@flowfootball/core";

const surname = (name: string) => name.slice(name.lastIndexOf(" ") + 1);

export function menThere(roster: readonly Player[], at: string): string {
  const men = roster
    .filter((p) => (p.subPos ?? p.pos) === at)
    .sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
  if (men.length === 0) return `You have nobody at ${at}`;
  return `At ${at} you have, by level, ${men.map((p) => `${surname(p.name)} ${p.level}`).join(" · ")}`;
}

export function roomAfterSigning(cohesion: number): string {
  const after = Math.max(0, cohesion - COHESION_COST_SIGNING);
  const was = clubCardSpec(cohesion);
  const now = clubCardSpec(after);
  const same = was.count === now.count && was.value === now.value;
  const worth = `${now.count} club cards worth ${now.value} in a match`;
  return `A new face takes the dressing room from ${cohesion} to ${after}: ${
    same ? `still ${worth}.` : `${worth}, where you had ${was.count} worth ${was.value}.`
  }`;
}
