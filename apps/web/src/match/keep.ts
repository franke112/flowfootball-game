import { type Session, view } from "./session";

export type Door = "career" | "friendly";

export const MATCH_KEY = "flowfootball.match.v1";

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function packSession(live: Session): string {
  return JSON.stringify(live, (_key, value) =>
    value instanceof Map ? { $map: [...value] } : value,
  );
}

export function unpackSession(text: string): Session | null {
  try {
    const live = JSON.parse(text, (_key, value) =>
      value && typeof value === "object" && Array.isArray(value.$map) ? new Map(value.$map) : value,
    ) as Session;
    return view(live).rung === live.rung ? live : null;
  } catch {
    return null;
  }
}

function read(): Partial<Record<Door, string>> {
  try {
    const all: unknown = JSON.parse(storage()?.getItem(MATCH_KEY) ?? "{}");
    return typeof all === "object" && all !== null ? all : {};
  } catch {
    return {};
  }
}

export function storeMatch(door: Door, live: Session | null): void {
  const store = storage();
  if (!store) return;
  const all = read();
  if (live) all[door] = packSession(live);
  else delete all[door];
  try {
    if (Object.keys(all).length === 0) store.removeItem(MATCH_KEY);
    else store.setItem(MATCH_KEY, JSON.stringify(all));
  } catch {
    try {
      store.removeItem(MATCH_KEY);
    } catch {}
  }
}

export function storedMatch(door: Door): Session | null {
  const text = read()[door];
  return typeof text === "string" ? unpackSession(text) : null;
}
