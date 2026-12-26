import type { Coach } from "./coaches";
import { COACH_BY_ID, COACH_SLOTS } from "./coaches";
import type { CareerResult, CareerState } from "./state";
import { cloneState } from "./state";

export type StaffError =
  | "NO_SUCH_COACH"
  | "ALREADY_HIRED"
  | "STAFF_FULL"
  | "NOT_ENOUGH_COINS"
  | "NOT_ON_STAFF";

export function staffOf(state: CareerState): Coach[] {
  const out: Coach[] = [];
  for (const id of state.coaches) {
    const coach = COACH_BY_ID.get(id);
    if (coach) out.push(coach);
  }
  return out;
}

export function hireCoach(state: CareerState, id: string): CareerResult<StaffError> {
  const coach = COACH_BY_ID.get(id);
  if (!coach) return { error: "NO_SUCH_COACH" };
  if (state.coaches.includes(id)) return { error: "ALREADY_HIRED" };
  if (state.coaches.length >= COACH_SLOTS) return { error: "STAFF_FULL" };
  if (state.coins < coach.price) return { error: "NOT_ENOUGH_COINS" };
  const next = cloneState(state);
  next.coins -= coach.price;
  next.coaches.push(id);
  return next;
}

export function sackCoach(state: CareerState, id: string): CareerResult<StaffError> {
  if (!state.coaches.includes(id)) return { error: "NOT_ON_STAFF" };
  const next = cloneState(state);
  next.coaches = next.coaches.filter((c) => c !== id);
  return next;
}
