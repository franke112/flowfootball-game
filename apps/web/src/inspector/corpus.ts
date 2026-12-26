import type {
  FullTimeRecord,
  HalfTimeRecord,
  HeaderRecord,
  PossessionRecord,
} from "@flowfootball/core";
import { parseTranscript } from "@flowfootball/core";

export type CorpusId = "7v7" | "11v11";

export interface CorpusEntry {
  readonly id: string;
  readonly corpus: CorpusId;
  readonly load: () => Promise<string>;
}

const stemOf = (path: string): string => path.replace(/^.*\//, "").replace(/\.jsonl$/, "");

let entriesMemo: readonly CorpusEntry[] | null = null;

export function corpusEntries(): readonly CorpusEntry[] {
  if (entriesMemo) return entriesMemo;
  const seven = import.meta.glob("../../../../fixtures/corpus-7v7/*.jsonl", {
    query: "?raw",
    import: "default",
  }) as Record<string, () => Promise<string>>;
  const eleven = import.meta.glob("../../../../fixtures/corpus-11v11/*.jsonl", {
    query: "?raw",
    import: "default",
  }) as Record<string, () => Promise<string>>;
  const build = (found: Record<string, () => Promise<string>>, corpus: CorpusId): CorpusEntry[] =>
    Object.entries(found)
      .map(([path, load]) => ({ id: stemOf(path), corpus, load }))
      .sort((a, b) => a.id.localeCompare(b.id));
  entriesMemo = [...build(seven, "7v7"), ...build(eleven, "11v11")];
  return entriesMemo;
}

export const PINNED_7V7 = 22;
export const PINNED_11V11 = 37;

export interface LoadedTranscript {
  readonly id: string;
  readonly corpus: CorpusId;
  readonly header: HeaderRecord;
  readonly poss: readonly PossessionRecord[];
  readonly halftime: HalfTimeRecord | null;
  readonly fulltime: FullTimeRecord | null;
}

const cache = new Map<string, LoadedTranscript>();

export async function loadTranscript(id: string): Promise<LoadedTranscript> {
  const hit = cache.get(id);
  if (hit) return hit;
  const entry = corpusEntries().find((e) => e.id === id);
  if (!entry) {
    throw new Error(
      `no pinned transcript named "${id}" — the two corpora hold ${corpusEntries().length} of them, ` +
        "in fixtures/corpus-7v7 and fixtures/corpus-11v11",
    );
  }
  const recs = parseTranscript(await entry.load());
  const header = recs.find((r) => r.t === "header") as HeaderRecord | undefined;
  if (!header) throw new Error(`${id} carries no header record`);
  const poss = recs.filter((r) => r.t === "poss") as PossessionRecord[];
  if (poss.length === 0) throw new Error(`${id} carries no possessions`);
  const parsed: LoadedTranscript = {
    id,
    corpus: entry.corpus,
    header,
    poss,
    halftime: (recs.find((r) => r.t === "halftime") as HalfTimeRecord | undefined) ?? null,
    fulltime: (recs.find((r) => r.t === "fulltime") as FullTimeRecord | undefined) ?? null,
  };
  cache.set(id, parsed);
  return parsed;
}

export function defaultTranscript(): string {
  const all = corpusEntries();
  return all.find((e) => e.corpus === "11v11")?.id ?? all[0]?.id ?? "";
}
