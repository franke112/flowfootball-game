import manifest from "../../../../assets/MANIFEST.json" with { type: "json" };

export interface CueEntry {
  id: string;
  path: string;

  format: string;
  sampleRate: number;
  channels: number;

  durationMs: number;

  budgetMs: number;

  peak: number;
  class: string;
  appearsIn: string;
  sha256: string;
  provenance: string;
  seed?: string;
}

const ENTRIES: readonly CueEntry[] = (manifest.audio ?? []) as readonly CueEntry[];

const BY_ID: ReadonlyMap<string, CueEntry> = new Map(ENTRIES.map((c) => [c.id, c]));

let bundledMemo: Record<string, string> | null = null;

function bundled(): Record<string, string> {
  if (bundledMemo === null) {
    bundledMemo = import.meta.glob("../../../../assets/audio/**/*.wav", {
      eager: true,
      query: "?url",
      import: "default",
    }) as Record<string, string>;
  }
  return bundledMemo;
}

function unknown(id: string): never {
  const known = ENTRIES.map((c) => c.id).sort();
  throw new Error(
    `cueUrl("${id}"): no such cue id in assets/MANIFEST.json.\n` +
      `The manifest lists SHIPPED cues only — if this slot is still PLANNED, see docs/AUDIO.md.\n` +
      `Known ids (${known.length}): ${known.join(", ")}`,
  );
}

export function cueMeta(id: string): CueEntry {
  return BY_ID.get(id) ?? unknown(id);
}

export function cueUrl(id: string): string {
  const entry = cueMeta(id);
  return bundled()[`../../../../${entry.path}`] ?? `/${entry.path}`;
}

export function allCues(): readonly CueEntry[] {
  return ENTRIES;
}
