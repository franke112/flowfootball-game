import type {
  FullTimeRecord,
  HalfTimeRecord,
  HeaderRecord,
  PossessionRecord,
} from "@flowfootball/core";
import { parseTranscript } from "@flowfootball/core";

const stemOf = (path: string): string => path.replace(/^.*\//, "").replace(/\.jsonl$/, "");

let byIdMemo: Record<string, () => Promise<string>> | null = null;
let idsMemo: readonly string[] | null = null;

function byId(): Record<string, () => Promise<string>> {
  if (byIdMemo) return byIdMemo;
  const found = import.meta.glob("../../../../fixtures/corpus-11v11/*.jsonl", {
    query: "?raw",
    import: "default",
  }) as Record<string, () => Promise<string>>;
  byIdMemo = Object.fromEntries(Object.entries(found).map(([path, load]) => [stemOf(path), load]));
  return byIdMemo;
}

export function recordIds(): readonly string[] {
  if (!idsMemo) idsMemo = Object.keys(byId()).sort();
  return idsMemo;
}

export const PINNED_11V11 = 37;

export function familyOf(id: string): string {
  return id.split("-")[1] ?? id;
}

export function genSeedOf(id: string): number {
  const m = /seed(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
}

export interface LoadedRecord {
  readonly id: string;
  readonly header: HeaderRecord;
  readonly poss: readonly PossessionRecord[];
  readonly halftime: HalfTimeRecord | null;
  readonly fulltime: FullTimeRecord | null;
}

const cache = new Map<string, LoadedRecord>();

export async function loadRecord(id: string): Promise<LoadedRecord> {
  const hit = cache.get(id);
  if (hit) return hit;
  const load = byId()[id];
  if (!load) {
    throw new Error(
      `no pinned record named "${id}" — the archive holds ${recordIds().length} of them, in fixtures/corpus-11v11`,
    );
  }
  const recs = parseTranscript(await load());
  const header = recs.find((r) => r.t === "header") as HeaderRecord | undefined;
  if (!header) throw new Error(`${id} carries no header record`);
  const poss = recs.filter((r) => r.t === "poss") as PossessionRecord[];
  if (poss.length === 0) throw new Error(`${id} carries no possessions`);
  const parsed: LoadedRecord = {
    id,
    header,
    poss,
    halftime: (recs.find((r) => r.t === "halftime") as HalfTimeRecord | undefined) ?? null,
    fulltime: (recs.find((r) => r.t === "fulltime") as FullTimeRecord | undefined) ?? null,
  };
  cache.set(id, parsed);
  return parsed;
}

export function defaultRecord(): string {
  return recordIds()[0] ?? "";
}
