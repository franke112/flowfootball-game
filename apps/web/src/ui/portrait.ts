import { assetUrl } from "../assets";
import type { PenHand } from "../shell/settings";
import {
  FIGURE,
  type PenSheet,
  type PortraitFraming,
  type Strip,
  drawFigure,
  drawMan,
  paintsOf,
  readSheet,
} from "./caricature";

export type PortraitKit = "home" | "keeper";

const MAN = /^man\/([^/]+)\/(in-hand|showcase)\/(home|keeper)$/;

export const kitOf = (man: { readonly pos: string }): PortraitKit =>
  man.pos === "GK" ? "keeper" : "home";

export const manId = (faceId: string, framing: PortraitFraming, kit: PortraitKit = "home") =>
  `man/${faceId}/${framing}/${kit}`;

const PENS: Record<PenHand, string> = { gag: "face.pen.gag", strip: "face.pen.strip" };

export const CREW = "card.club";
const CREWS: Record<PenHand, string> = { gag: "card.club.gag", strip: "card.club.strip" };

let hand: PenHand = "gag";
const sheets = new Map<PenHand, PenSheet>();
const coming = new Map<PenHand, Promise<PenSheet | null>>();
const drawn = new Map<string, string>();

export function loadPens(which: PenHand = hand): Promise<PenSheet | null> {
  const under = coming.get(which);
  if (under) return under;
  const job = fetch(assetUrl(PENS[which]))
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))))
    .then((svg) => {
      const sheet = readSheet(svg);
      sheets.set(which, sheet);
      return sheet;
    })
    .catch(() => {
      coming.delete(which);
      return null;
    });
  coming.set(which, job);
  return job;
}

function drawnUrl(id: string, by: PenHand): string | undefined {
  const key = `${by}/${id}`;
  const ready = drawn.get(key);
  if (ready) return ready;
  const sheet = sheets.get(by);
  const m = MAN.exec(id);
  if (!sheet || !m) return undefined;
  const svg = drawMan(sheet, m[1] as string, { framing: m[2] as PortraitFraming, kit: m[3] });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  drawn.set(key, url);
  return url;
}

export function showPortrait(img: HTMLImageElement, artId: string, by?: PenHand): void {
  const crew = artId === CREW;
  if (!crew && !MAN.test(artId)) {
    img.src = assetUrl(artId);
    return;
  }
  img.dataset.man = artId;
  if (by) img.dataset.hand = by;
  const which = by ?? hand;
  if (crew) {
    img.src = assetUrl(CREWS[which]);
    return;
  }
  const url = drawnUrl(artId, which);
  if (url) {
    img.src = url;
    return;
  }
  void loadPens(which).then(() => {
    const late = drawnUrl(artId, which);
    if (late && img.dataset.man === artId && (by ?? hand) === which) img.src = late;
  });
}

const FIGURE_SCALE = 0.5;
const figures = new Map<string, Promise<string>>();

function stripOf(sheet: PenSheet, wears: string): Strip {
  const [shirt = "", trim = "", shade = shirt] = wears.startsWith("#")
    ? wears.split("/")
    : paintsOf(sheet, `kit.${wears}`);
  return { shirt, trim, shade, shorts: trim, socks: shirt };
}

async function figureUrl(sheet: PenSheet, faceId: string, wears: string): Promise<string> {
  const svg = drawFigure(sheet, faceId, stripOf(sheet, wears));
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = FIGURE.w * FIGURE.poses.length * FIGURE_SCALE;
    canvas.height = FIGURE.h * FIGURE_SCALE;
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done));
    if (!png) return url;
    URL.revokeObjectURL(url);
    return URL.createObjectURL(png);
  } catch {
    return url;
  }
}

export function showCutOut(img: HTMLImageElement, faceId: string, wears: string): void {
  void loadPens(hand).then((sheet) => {
    if (!sheet) return;
    const svg = drawFigure(sheet, faceId, stripOf(sheet, wears));
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
    img.src = url;
  });
}

export function showFigure(img: HTMLImageElement, faceId: string, wears: string): void {
  const id = `${faceId}|${wears}`;
  img.dataset.figure = id;
  const which = hand;
  void loadPens(which).then(async (sheet) => {
    if (!sheet) return;
    const key = `${which}/${id}`;
    const job = figures.get(key) ?? figureUrl(sheet, faceId, wears);
    figures.set(key, job);
    const url = await job;
    if (img.dataset.figure === id && which === hand) img.src = url;
  });
}

export function setHand(next: PenHand, doc?: Document): void {
  if (next === hand) return;
  hand = next;
  if (!doc) return;
  for (const img of doc.querySelectorAll<HTMLImageElement>("img[data-man]:not([data-hand])"))
    showPortrait(img, img.dataset.man as string);
  for (const img of doc.querySelectorAll<HTMLImageElement>("img[data-figure]")) {
    const [faceId = "", wears = ""] = (img.dataset.figure as string).split("|");
    showFigure(img, faceId, wears);
  }
}
