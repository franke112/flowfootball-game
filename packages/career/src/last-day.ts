import { DIVISION_NAME, YOU_ID, clubById } from "@flowfootball/core";
import {
  BOTTOM_DIVISION,
  PROMOTED_PER_SEASON,
  RELEGATED_PER_SEASON,
  ROUNDS_PER_SEASON,
  TOP_DIVISION,
} from "./constants";
import { fixturesForSeason } from "./league";
import type { CareerState } from "./state";

export type LastDayGoal = "title" | "climb" | "safety";

export type LastDayNeeds = "loss" | "draw" | "win" | "help" | "gone";

const POINTS = { loss: 0, draw: 1, win: 3 } as const;
const RESULTS = ["loss", "draw", "win"] as const;

export function lastDay(state: CareerState): Record<LastDayGoal, LastDayNeeds> | null {
  if (state.phase !== "SEASON" || state.round !== ROUNDS_PER_SEASON - 1) return null;
  const clubs = state.clubsByDivision[state.division] ?? [];
  const others = (fixturesForSeason(state.seed, state.season, clubs)[state.round] ?? []).filter(
    (f) => f.home !== YOU_ID && f.away !== YOU_ID,
  );
  const table = state.tables[state.division] ?? {};
  const pts = (id: string): number => table[id]?.pts ?? 0;

  const inOthers = new Set(others.flatMap((f) => [f.home, f.away]));
  const opponent = clubs.find((id) => id !== YOU_ID && !inOthers.has(id));

  const range = (mine: (typeof RESULTS)[number]): { best: number; worst: number } => {
    const own = pts(YOU_ID) + POINTS[mine];
    const theirs = mine === "win" ? 0 : mine === "draw" ? 1 : 3;
    let best = clubs.length;
    let worst = 1;
    for (let n = 0; n < 3 ** others.length; n++) {
      const end = new Map(clubs.map((id) => [id, pts(id)]));
      if (opponent) end.set(opponent, pts(opponent) + theirs);
      let code = n;
      for (const f of others) {
        const out = code % 3;
        code = Math.floor(code / 3);
        end.set(f.home, pts(f.home) + (out === 0 ? 3 : out === 1 ? 1 : 0));
        end.set(f.away, pts(f.away) + (out === 2 ? 3 : out === 1 ? 1 : 0));
      }
      const rest = clubs.filter((id) => id !== YOU_ID).map((id) => end.get(id) ?? 0);
      const above = rest.filter((p) => p > own).length;
      const level = rest.filter((p) => p === own).length;
      best = Math.min(best, above + 1);
      worst = Math.max(worst, above + level + 1);
    }
    return { best, worst };
  };
  const reach = RESULTS.map((r) => ({ r, ...range(r) }));
  const needs = (place: number): LastDayNeeds =>
    reach.find((x) => x.worst <= place)?.r ??
    (reach.some((x) => x.best <= place) ? "help" : "gone");
  return {
    title: needs(1),
    climb: needs(PROMOTED_PER_SEASON),
    safety: needs(clubs.length - RELEGATED_PER_SEASON),
  };
}

const WHEN: Record<"draw" | "win", string> = { draw: "A point makes", win: "A win makes" };

export function lastDayLine(state: CareerState): string | null {
  const day = lastDay(state);
  if (!day) return null;
  const { title, climb, safety } = day;
  const place = `the ${DIVISION_NAME[state.division]}`;
  const table = state.tables[state.division] ?? {};
  const own = table[YOU_ID]?.pts ?? 0;
  const says = (line: string): string => `The last day. ${line}`;

  if (title === "loss") return says(`You are champions of ${place} already.`);
  const up =
    state.division === TOP_DIVISION || climb === "gone"
      ? null
      : climb === "loss"
        ? "You are going up already."
        : climb === "help"
          ? null
          : `${WHEN[climb]} sure you go up.`;

  if (title === "draw" || title === "win")
    return says(
      [climb === title ? null : up, `${WHEN[title]} you champions of ${place}.`]
        .filter(Boolean)
        .join(" "),
    );

  if (climb === "help" && state.division !== TOP_DIVISION)
    return says("You can still go up, if the other grounds are kind.");
  if (title === "help") {
    const lead = (state.clubsByDivision[state.division] ?? [])
      .filter((id) => id !== YOU_ID)
      .sort((a, b) => (table[b]?.pts ?? 0) - (table[a]?.pts ?? 0))[0];
    const gap = (lead ? (table[lead]?.pts ?? 0) : own) - own;
    const top = lead ? clubById(lead)?.name : null;
    const chase =
      gap > 0 && top
        ? `The title can still be yours: ${top} are ${gap} ${gap === 1 ? "point" : "points"} ahead.`
        : `You are level at the top with ${top}, and goals can settle it.`;
    return says([up, chase].filter(Boolean).join(" "));
  }
  if (up) return says(up);

  if (state.division < BOTTOM_DIVISION) {
    if (safety === "help") return says("You can still stay up, if the other grounds are kind.");
    if (safety === "draw" || safety === "win") return says(`${WHEN[safety]} sure you stay up.`);
    if (safety === "gone") return says("You are going down, whatever happens.");
  }
  return says("Nothing is left to settle but this one.");
}
