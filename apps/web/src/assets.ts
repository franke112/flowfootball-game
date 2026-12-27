import manifest from "../../../assets/MANIFEST.json" with { type: "json" };

export interface SafeArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AssetEntry {
  id: string;
  path: string;
  width: number;
  height: number;
  aspect: string;
  safeArea: SafeArea;
  transparency: boolean;
  class: string;
  appearsIn: string;
  sha256: string;
  provenance: string;
  seed?: string;
}

const ENTRIES: readonly AssetEntry[] = manifest.assets as readonly AssetEntry[];

const BY_ID: ReadonlyMap<string, AssetEntry> = new Map(ENTRIES.map((a) => [a.id, a]));

let bundledMemo: Record<string, string> | null = null;

function bundled(): Record<string, string> {
  if (bundledMemo === null) {
    // The players' heads are not here: ui/heads.ts knows them.
    bundledMemo = import.meta.glob(
      ["../../../assets/**/*.{png,jpg,jpeg,webp,avif,svg}", "!../../../assets/face/*/**"],
      { eager: true, query: "?url", import: "default" },
    ) as Record<string, string>;
  }
  return bundledMemo;
}

function bundledUrl(path: string): string | undefined {
  return bundled()[`../../../${path}`];
}

function unknown(id: string): never {
  const known = ENTRIES.map((a) => a.id).sort();
  throw new Error(
    `assetUrl("${id}"): no such asset id in assets/MANIFEST.json.\n` +
      `The manifest lists SHIPPED assets only — if this slot is still PLANNED, ` +
      `see assets/ASSET-SPEC.md. Adding the file and its manifest entry is one commit.\n` +
      `Known ids (${known.length}): ${known.join(", ")}`,
  );
}

export function assetMeta(id: string): AssetEntry {
  return BY_ID.get(id) ?? unknown(id);
}

export function assetUrl(id: string): string {
  const entry = assetMeta(id);
  return bundledUrl(entry.path) ?? `/${entry.path}`;
}

export function allAssets(): readonly AssetEntry[] {
  return ENTRIES;
}
