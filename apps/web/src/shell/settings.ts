import { setHand } from "../ui/portrait";

export type PenHand = "gag" | "strip";

export interface ShellSettings {
  sound: boolean;

  reducedMotion: boolean;

  pens: PenHand;
}

export const STORAGE_KEY = "flowfootball.settings.v1";

export const DEFAULT_SETTINGS: ShellSettings = {
  sound: true,
  reducedMotion: false,
  pens: "gag",
};

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readSettings(): ShellSettings {
  const store = storage();
  if (!store) return { ...DEFAULT_SETTINGS };
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_SETTINGS };
    const record = parsed as Record<string, unknown>;
    return {
      sound: typeof record.sound === "boolean" ? record.sound : DEFAULT_SETTINGS.sound,
      reducedMotion:
        typeof record.reducedMotion === "boolean"
          ? record.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
      pens: record.pens === "strip" ? "strip" : DEFAULT_SETTINGS.pens,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(settings: ShellSettings): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export function applySettings(settings: ShellSettings, doc: Document): void {
  doc.body.classList.toggle("no-motion", settings.reducedMotion);
  doc.body.dataset.sound = settings.sound ? "on" : "off";
  setHand(settings.pens, doc);
}
