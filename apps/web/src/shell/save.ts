import type { CareerRevivalOutcome, CareerState } from "@flowfootball/career";
import { reviveCareer, takenNames } from "@flowfootball/career";
import { PACKS, type PackTier, type Player, type Position, revealPack } from "@flowfootball/core";

export const STORAGE_KEY = "flowfootball.save.v1";

export const CORRUPT_BACKUP_KEY = "flowfootball.save.corrupt.v1";

export interface SigningRecord {
  readonly playerId: string;
  readonly seed: number;

  readonly packIndex: number;
  readonly tier: PackTier;
  readonly brief: Position | null;

  readonly division: number;

  readonly taken: readonly string[];

  readonly guaranteeWonderkid: boolean;

  readonly since: Partial<Record<PackTier, number>>;
}

export interface Save {
  readonly roster: readonly Player[];

  readonly signings: readonly SigningRecord[];

  readonly career?: CareerState | null;
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export interface SaveNotices {
  readonly saveParseFailed: boolean;

  readonly worldRestoreFailed: boolean;

  readonly saveWriteFailed: boolean;

  readonly matchAbandoned: boolean;

  readonly repairs: readonly string[];
}

const NO_NOTICES: SaveNotices = Object.freeze({
  saveParseFailed: false,
  worldRestoreFailed: false,
  saveWriteFailed: false,
  matchAbandoned: false,
  repairs: Object.freeze([]) as readonly string[],
});

let notices: SaveNotices = NO_NOTICES;

function raise(patch: Partial<SaveNotices>): void {
  notices = { ...notices, ...patch };
}

export function takeSaveNotices(addressed: boolean): SaveNotices {
  if (addressed) return NO_NOTICES;
  const was = notices;
  notices = NO_NOTICES;
  return was;
}

export function peekSaveNotices(): SaveNotices {
  return notices;
}

export function clearSaveNotices(): void {
  notices = NO_NOTICES;
}

export function noteMatchAbandoned(): void {
  raise({ matchAbandoned: true });
}

export function clearMatchAbandoned(): void {
  raise({ matchAbandoned: false });
}

function backupCorruptSave(raw: string): void {
  const store = storage();
  try {
    if (store && store.getItem(CORRUPT_BACKUP_KEY) === null) store.setItem(CORRUPT_BACKUP_KEY, raw);
  } catch {}
  raise({ saveParseFailed: true });
}

export function corruptBackup(addressed: boolean): string | null {
  if (addressed) return null;
  const store = storage();
  if (!store) return null;
  try {
    return store.getItem(CORRUPT_BACKUP_KEY);
  } catch {
    return null;
  }
}

function isPlayer(x: unknown): x is Player {
  if (typeof x !== "object" || x === null) return false;
  const p = x as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.pos === "string" &&
    typeof p.level === "number" &&
    typeof p.potential === "number" &&
    typeof p.ceiling === "number" &&
    typeof p.age === "number" &&
    typeof p.xp === "number" &&
    typeof p.fitness === "number"
  );
}

function isSigningRecord(x: unknown): x is SigningRecord {
  if (typeof x !== "object" || x === null) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.playerId === "string" &&
    r.playerId.length > 0 &&
    typeof r.seed === "number" &&
    Number.isFinite(r.seed) &&
    typeof r.packIndex === "number" &&
    Number.isInteger(r.packIndex) &&
    typeof r.tier === "string" &&
    (r.brief === null || typeof r.brief === "string") &&
    typeof r.division === "number" &&
    Number.isInteger(r.division) &&
    Array.isArray(r.taken) &&
    r.taken.every((n) => typeof n === "string") &&
    typeof r.guaranteeWonderkid === "boolean" &&
    typeof r.since === "object" &&
    r.since !== null
  );
}

export type SaveSource = "mint" | "saved" | "unreadable";

export interface SaveReading {
  readonly source: SaveSource;

  readonly save: Save | null;

  readonly career: CareerRevivalOutcome;

  readonly repairs: readonly string[];
}

const NO_SAVE: SaveReading = Object.freeze({
  source: "mint",
  save: null,
  career: "none",
  repairs: Object.freeze([]) as readonly string[],
});
const UNREADABLE: SaveReading = Object.freeze({
  source: "unreadable",
  save: null,
  career: "none",
  repairs: Object.freeze([]) as readonly string[],
});

export function readSaveState(): SaveReading {
  const store = storage();
  if (!store) return NO_SAVE;
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return NO_SAVE;
  }
  if (!raw) return NO_SAVE;

  const wreck = (): SaveReading => {
    backupCorruptSave(raw as string);
    return UNREADABLE;
  };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return wreck();
    const roster = (parsed as Record<string, unknown>).roster;
    if (!Array.isArray(roster) || roster.length === 0) return wreck();
    if (!roster.every(isPlayer)) return wreck();

    const rawSignings = (parsed as Record<string, unknown>).signings;
    const signings = Array.isArray(rawSignings) ? rawSignings.filter(isSigningRecord) : [];

    const revival = reviveCareer((parsed as Record<string, unknown>).career);
    if (revival.outcome === "repaired" || revival.outcome === "unreadable") {
      raise({ worldRestoreFailed: true, repairs: revival.repairs });
    }
    return {
      source: "saved",
      save: { roster: roster as Player[], signings, career: revival.state },
      career: revival.outcome,
      repairs: revival.repairs,
    };
  } catch {
    return wreck();
  }
}

export function readSave(): Save | null {
  return readSaveState().save;
}

export function writeSave(save: Save): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(
      STORAGE_KEY,
      JSON.stringify({
        roster: save.roster,
        signings: save.signings ?? [],
        career: save.career ?? null,
      }),
    );
    return true;
  } catch {
    raise({ saveWriteFailed: true });
    return false;
  }
}

export function clearSave(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
  } catch {}
}

export function rosterFor(addressed: boolean, mint: () => readonly Player[]): readonly Player[] {
  return readRoster(addressed, mint).roster;
}

export interface RosterReading {
  readonly roster: readonly Player[];
  readonly source: SaveSource;
}

export function readRoster(addressed: boolean, mint: () => readonly Player[]): RosterReading {
  if (addressed) return { roster: mint(), source: "mint" };
  const reading = readSaveState();
  return {
    roster: reading.save?.career?.roster ?? reading.save?.roster ?? mint(),
    source: reading.source,
  };
}

export function careerFor(addressed: boolean): CareerState | null {
  if (addressed) return null;
  return readSaveState().save?.career ?? null;
}

export function writeCareer(career: CareerState, mint: () => readonly Player[]): boolean {
  const current = readSave();
  const signed = current?.career ? signingBetween(current.career, career) : null;
  const signings = current?.signings ?? [];
  return writeSave({
    roster: current?.roster ?? mint(),

    signings: signed
      ? [...signings.filter((s) => s.playerId !== signed.playerId), signed]
      : signings,
    career,
  });
}

export function signingBetween(before: CareerState, after: CareerState): SigningRecord | null {
  const pack = before.pendingPack;
  if (!pack || after.pendingPack || before.seed !== after.seed) return null;
  const had = new Set(before.roster.map((p) => p.id));
  const man = pack.candidates.find(
    (c) => !had.has(c.id) && after.roster.some((p) => p.id === c.id),
  );
  if (!man) return null;
  const guaranteeWonderkid = pack.pitySlot !== null;
  const taken = [...takenNames({ ...before, pendingPack: null })];
  const again = revealPack(before.seed, pack.packIndex, pack.tier, before.division, {
    brief: pack.brief,
    guaranteeWonderkid,
    taken: new Set(taken),
  });
  const same =
    again.candidates.length === pack.candidates.length &&
    again.candidates.every((c, i) => {
      const was = pack.candidates[i];
      return c.id === was?.id && c.name === was.name && c.level === was.level;
    });
  if (!same) return null;

  const now = before.packsSinceWonderkid[pack.tier] ?? 0;
  const was = pack.wonderkid.some(Boolean)
    ? guaranteeWonderkid
      ? PACKS[pack.tier].pity - 1
      : 0
    : Math.max(0, now - 1);
  return {
    playerId: man.id,
    seed: before.seed,
    packIndex: pack.packIndex,
    tier: pack.tier,
    brief: pack.brief,
    division: before.division,
    taken,
    guaranteeWonderkid,
    since: { ...before.packsSinceWonderkid, [pack.tier]: was },
  };
}

export function clearCareer(mint: () => readonly Player[]): boolean {
  const current = readSave();
  return writeSave({
    roster: current?.roster ?? mint(),
    signings: current?.signings ?? [],
    career: null,
  });
}

export function exportSave(addressed: boolean): string | null {
  if (addressed) return null;
  const store = storage();
  if (!store) return null;
  try {
    return store.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export type ImportOutcome = "imported" | "repaired" | "unreadable" | "write-failed" | "addressed";

export interface ImportResult {
  readonly outcome: ImportOutcome;

  readonly repairs: readonly string[];
}

export function importSave(addressed: boolean, text: string): ImportResult {
  if (addressed) return { outcome: "addressed", repairs: [] };
  const nothing = (o: ImportOutcome): ImportResult => ({ outcome: o, repairs: [] });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return nothing("unreadable");
  }
  if (typeof parsed !== "object" || parsed === null) return nothing("unreadable");
  const rec = parsed as Record<string, unknown>;
  const roster = rec.roster;
  if (!Array.isArray(roster) || roster.length === 0 || !roster.every(isPlayer)) {
    return nothing("unreadable");
  }
  const revival = reviveCareer(rec.career);

  if (revival.outcome === "unreadable") return nothing("unreadable");
  const signings = Array.isArray(rec.signings) ? rec.signings.filter(isSigningRecord) : [];
  const landed = writeSave({ roster: roster as Player[], signings, career: revival.state });
  if (!landed) return nothing("write-failed");
  if (revival.outcome === "repaired") {
    raise({ worldRestoreFailed: true, repairs: revival.repairs });
    return { outcome: "repaired", repairs: revival.repairs };
  }
  return nothing("imported");
}

export function addToSavedRoster(
  player: Player,
  mint: () => readonly Player[],
  record?: Omit<SigningRecord, "playerId">,
): readonly Player[] {
  const current = readSave();
  const roster = [...(current?.roster ?? mint()), player];
  const signings = record
    ? [...(current?.signings ?? []), { ...record, playerId: player.id }]
    : (current?.signings ?? []);

  writeSave({ roster, signings, career: current?.career ?? null });
  return roster;
}

export function signingFor(addressed: boolean, playerId: string): SigningRecord | null {
  if (addressed) return null;
  const save = readSave();
  return save?.signings.find((s) => s.playerId === playerId) ?? null;
}

export function signingsFor(addressed: boolean): readonly SigningRecord[] {
  if (addressed) return [];
  return readSave()?.signings ?? [];
}
