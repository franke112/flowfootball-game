import type { Player } from "@flowfootball/core";
import { AGE_MAX, SQUAD_MAX, repairLineup } from "@flowfootball/core";
import { playerPrice } from "./market";
import type { CareerResult, CareerState } from "./state";
import { cloneState } from "./state";

export type FarewellError =
  | "NOT_SUMMER"
  | "NOT_ASKED"
  | "TOO_OLD"
  | "NOT_ENOUGH_COINS"
  | "ROSTER_FULL";

export const yearPrice = (man: Player): number => playerPrice({ ...man, potential: man.level });

export function oneMoreYear(state: CareerState, id: string): CareerResult<FarewellError> {
  if (state.phase !== "OFFSEASON") return { error: "NOT_SUMMER" };
  const gone = state.offseasonNews?.retired.find((r) => r.man?.id === id);
  const man = gone?.man;
  if (!man || state.roster.some((p) => p.id === id)) return { error: "NOT_ASKED" };
  if (man.age > AGE_MAX) return { error: "TOO_OLD" };

  if (state.roster.length + (state.pendingPack ? 1 : 0) >= SQUAD_MAX)
    return { error: "ROSTER_FULL" };
  const price = yearPrice(man);
  if (state.coins < price) return { error: "NOT_ENOUGH_COINS" };

  const next = cloneState(state);
  next.coins -= price;
  next.roster = [...next.roster, { ...man }];
  next.lineup = repairLineup(next.roster, next.lineup, next.formation);
  next.retiredNames = next.retiredNames.filter((n) => n !== man.name);

  if (gone.bought && next.bought) next.bought = [...next.bought, id];
  if (next.offseasonNews)
    next.offseasonNews.retired = next.offseasonNews.retired.map((r) =>
      r.man?.id === id ? { name: r.name, age: r.age, pos: r.pos, stays: true } : r,
    );
  return next;
}
