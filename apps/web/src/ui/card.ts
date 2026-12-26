import { faceBucketOf, faceIdOf } from "@flowfootball/core";
import { allAssets, assetUrl } from "../assets";

import { type CrestSubject, crestSvg } from "./crest";
import { type PortraitKit, manId, showPortrait } from "./portrait";
import { type SkinTier, applySkin, skinFor } from "./skins";

export type CardFraming = "in-hand" | "showcase";

export type CardFlair = "live" | "calm";

export const FRAMING_RATIO: Readonly<Record<CardFraming, number>> = Object.freeze({
  "in-hand": 5 / 7,
  showcase: 1696 / 2528,
});

export function ratioDeviation(width: number, height: number, framing: CardFraming): number {
  if (height <= 0) return Number.POSITIVE_INFINITY;
  const want = FRAMING_RATIO[framing];
  return Math.abs(width / height - want) / want;
}

const FACE_ASSET_ID = /^face\.lib\.([a-z0-9]+(?:-[a-z0-9]+){3})-(\d+)\.(in-hand|showcase)$/;

let FACE_POOLS: Map<string, { ordinal: number; id: string }[]> | null = null;

function facePools() {
  if (FACE_POOLS) return FACE_POOLS;
  const pools = new Map<string, { ordinal: number; id: string }[]>();
  for (const asset of allAssets()) {
    const m = FACE_ASSET_ID.exec(asset.id);
    if (!m) continue;
    const key = `${m[1]}.${m[3]}`;
    const pool = pools.get(key) ?? [];
    pool.push({ ordinal: Number.parseInt(m[2] as string, 10), id: asset.id });
    pools.set(key, pool);
  }

  for (const pool of pools.values()) pool.sort((x, y) => x.ordinal - y.ordinal);
  FACE_POOLS = pools;
  return pools;
}

export function faceArtId(
  faceId: string,
  framing: CardFraming,
  kit: PortraitKit = "home",
): string | undefined {
  const man = faceBucketOf(faceId);
  if (!man || faceIdOf(man) !== faceId) return undefined;
  const bucket = [man.ageBand, man.skin, man.hair, man.build].join("-").toLowerCase();
  const pool = facePools().get(`${bucket}.${framing}`);
  return pool ? pool[man.ordinal % pool.length]?.id : manId(faceId, framing, kit);
}

export type CardBandName = "DEF" | "MID" | "ATT" | "CLUB" | "GK";

export interface CardFace {
  readonly id: string;
  readonly band: CardBandName;

  readonly value: number;

  readonly printed?: number;

  readonly offPhase: boolean;

  readonly surname: string;

  readonly meta?: string;

  readonly styleLine?: string;

  readonly pip: number;

  readonly pipCount: number;

  readonly potential?: number;

  readonly wonderkid?: boolean;

  readonly kind: "player" | "club";

  readonly artId?: string;

  readonly club?: CrestSubject;
}

export interface CardOptions {
  readonly framing: CardFraming;

  readonly flair?: CardFlair;

  readonly interactive?: boolean;
  readonly selected?: boolean;
  readonly spent?: boolean;

  readonly ariaName?: string;

  readonly fanIndex?: number;
}

export function tierOf(face: CardFace): SkinTier | null {
  if (face.potential === undefined) return null;
  return skinFor(face.potential, face.wonderkid ?? false);
}

function span(className: string, text?: string): HTMLElement {
  const node = document.createElement("span");
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const BEHIND = ["sk-ground", "sk-pattern", "sk-disc", "sk-sheen"] as const;

export function cardEl(face: CardFace, opts: CardOptions): HTMLElement {
  const interactive = opts.interactive ?? false;
  const root = document.createElement(interactive ? "button" : "div");

  root.className = "ff-card mcard";
  root.dataset.framing = opts.framing;
  if (opts.flair) root.dataset.flair = opts.flair;
  root.dataset.band = face.band;
  root.dataset.card = face.id;
  root.dataset.kind = face.kind;
  root.dataset.art = face.artId ? "asset" : "none";
  if (face.offPhase) root.dataset.offPhase = "true";
  if (opts.spent) root.dataset.spent = "true";
  if (opts.fanIndex !== undefined) root.style.setProperty("--i", `${opts.fanIndex}`);

  if (interactive) {
    (root as HTMLButtonElement).type = "button";
    root.dataset.testid = face.id.startsWith("card-") ? face.id : `card-${face.id}`;
    root.setAttribute("data-testid", root.dataset.testid);
    root.setAttribute("aria-pressed", opts.selected ? "true" : "false");
    if (opts.spent) (root as HTMLButtonElement).disabled = true;
  }
  const stateWord = opts.spent ? "Spent" : opts.selected ? "Picked" : "";
  const phase = face.offPhase ? "off its phase" : "at home";
  root.setAttribute(
    "aria-label",
    `${opts.ariaName ?? face.surname}, ${face.band} ${face.value}, ${phase}${
      stateWord ? `, ${stateWord}` : ""
    }`,
  );

  const tier = tierOf(face);
  if (tier) applySkin(root, tier);

  for (const layer of BEHIND) root.appendChild(span(`ff-card__layer ${layer}`));

  if (face.artId) {
    const img = document.createElement("img");
    img.className = "ff-card__art";
    img.alt = "";
    img.decoding = "async";
    showPortrait(img, face.artId);
    root.appendChild(img);
  }

  const furniture = span("ff-card__furniture");

  const plate = span("ff-card__plate");

  const value = span("ff-card__value mcard__value", `${face.value}`);
  plate.appendChild(value);
  furniture.appendChild(plate);

  furniture.appendChild(span("ff-card__pill", face.band));

  const name = span("ff-card__name");
  name.appendChild(span("ff-card__surname", face.surname));
  if (face.meta) name.appendChild(span("ff-card__meta", face.meta));
  furniture.appendChild(name);

  if (face.styleLine) furniture.appendChild(span("ff-card__style", face.styleLine));

  const pips = span("ff-card__pips");
  pips.setAttribute("aria-hidden", "true");
  for (let i = 1; i <= face.pipCount; i++) {
    const lozenge = span("ff-card__pip");
    lozenge.dataset.pip = i === face.pip ? "filled" : "empty";
    pips.appendChild(lozenge);
  }
  furniture.appendChild(pips);

  if (face.club) furniture.appendChild(crestSvg(face.club, { className: "ff-card__crest" }));

  if (opts.framing === "showcase") {
    if (face.printed !== undefined) {
      furniture.appendChild(span("ff-card__ghost", `${face.printed}`));
    }
    if (face.potential !== undefined) {
      const stars = span("ff-card__stars", "★".repeat(Math.max(1, Math.min(5, face.potential))));
      stars.setAttribute("aria-label", `${face.potential} of 5 potential`);
      furniture.appendChild(stars);
    }
  }

  if (stateWord) furniture.appendChild(span("ff-card__state", stateWord));

  root.appendChild(furniture);
  return root;
}

export function cardBackEl(framing: CardFraming = "in-hand"): HTMLElement {
  const back = document.createElement("div");
  back.className = "ff-card ff-card--back";
  back.dataset.framing = framing;
  back.setAttribute("aria-hidden", "true");
  const print = document.createElement("img");
  print.className = "ff-card__print";
  print.src = assetUrl("card.back");
  print.alt = "";
  print.draggable = false;
  back.appendChild(print);
  back.appendChild(span("ff-card__wordmark", "ELDERWICK"));
  return back;
}
