export interface ClubIdentity {
  readonly id: string;

  readonly name: string;

  readonly short: string;

  readonly division: number;

  readonly divisionName: string;

  readonly blurb: string;
}

export const CLUB: ClubIdentity = Object.freeze({
  id: "elderwick",
  name: "Elderwick Athletic",
  short: "ELD",
  division: 5,
  divisionName: "The Foundation",
  blurb:
    "The Wick. Green and white, broke and proud — eleven local lads and a hundred years " +
    "of doing it right.",
});

export function divisionLine(club: Pick<ClubIdentity, "division" | "divisionName">): string {
  const spelled = ["", "One", "Two", "Three", "Four", "Five"][club.division] ?? "";
  return `Division ${spelled} · ${club.divisionName}`;
}
