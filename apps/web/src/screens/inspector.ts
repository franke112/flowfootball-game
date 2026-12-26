import type { ScreenDef } from "./registry";

import { stillMounted } from "../shell/dom";

export const OVERLAY_KEYS = ["lanes", "anchors", "labels", "odds"] as const;

export type OverlayKey = (typeof OVERLAY_KEYS)[number];

export type OverlaySet = Record<OverlayKey, boolean>;

const NONE = "none";

const DECLARED: Record<string, OverlaySet> = {
  default: { lanes: false, anchors: false, labels: true, odds: false },
  overlays: { lanes: true, anchors: true, labels: true, odds: true },
};

export function declaredOverlays(state: string): OverlaySet {
  return { ...(DECLARED[state] ?? DECLARED.default) };
}

function queryOf(hash: string): URLSearchParams {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const q = raw.indexOf("?");
  return new URLSearchParams(q < 0 ? "" : raw.slice(q + 1));
}

export function overlaysFromHash(hash: string, state: string): OverlaySet {
  const named = queryOf(hash).get("overlays");
  if (named === null) return declaredOverlays(state);
  const on = new Set(named.split(",").map((token) => token.trim()));
  const out = {} as OverlaySet;
  for (const key of OVERLAY_KEYS) out[key] = on.has(key);
  return out;
}

function hashWith(hash: string, patch: Record<string, string>): string {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const q = raw.indexOf("?");
  const path = q < 0 ? raw : raw.slice(0, q);
  const params = queryOf(hash);
  for (const [name, value] of Object.entries(patch)) params.set(name, value);

  return `#${path}?${params.toString().replace(/%2C/g, ",")}`;
}

export function hashWithOverlays(hash: string, overlays: OverlaySet): string {
  const on = OVERLAY_KEYS.filter((key) => overlays[key]);
  return hashWith(hash, { overlays: on.length === 0 ? NONE : on.join(",") });
}

export function hashWithBeat(hash: string, at: number): string {
  return hashWith(hash, { at: String(at) });
}

export function beatFromHash(hash: string): number | null {
  const raw = queryOf(hash).get("at");
  if (raw === null || raw.trim() === "") return null;
  const at = Number(raw);
  return Number.isFinite(at) && at >= 0 ? Math.floor(at) : null;
}

function overlayAddress(state: string): {
  overlays: OverlaySet;
  at: number | null;
  toggled(next: OverlaySet): void;
  beat(at: number): void;
  picked(record: string, next: OverlaySet): void;
} {
  const hash = (): string => globalThis.location?.hash ?? "";
  const replace = (want: string): void => {
    const loc = globalThis.location;
    if (!loc || !stillMounted("inspector") || want === loc.hash) return;
    globalThis.history?.replaceState(null, "", `${loc.pathname}${loc.search}${want}`);
  };
  return {
    overlays: overlaysFromHash(hash(), state),
    at: beatFromHash(hash()),
    toggled(next) {
      replace(hashWithOverlays(hash(), next));
    },
    beat(at) {
      replace(hashWithBeat(hash(), at));
    },
    picked(record, next) {
      const loc = globalThis.location;
      if (!loc) return;
      loc.hash = hashWithOverlays(`#/inspector?state=${state}&record=${record}`, next);
    },
  };
}

export const inspectorScreen: ScreenDef = {
  id: "inspector",
  route: "/inspector",
  title: "Match inspector",

  states: [
    { id: "default", label: "A frozen beat, with what the engine recorded" },
    { id: "overlays", label: "The same beat with lanes, anchors, labels and odds drawn" },
  ],
  async mount(host, state) {
    const mod = await import("../inspector/screen");
    await mod.mountInspector(host, state, overlayAddress(state));
  },
};
