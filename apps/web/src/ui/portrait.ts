import { faceBucketOf } from "@flowfootball/core";
import { assetUrl } from "../assets";
import { type Head, loadHead } from "./heads";
import {
  FIGURE,
  type Framing,
  type Sheet,
  type Strip,
  drawFigure,
  drawMan,
  inksOf,
  readSheet,
} from "./man";

export type PortraitKit = "home" | "keeper";

const MAN = /^man\/([^/]+)\/(in-hand|showcase)\/(home|keeper)$/;

export const kitOf = (man: { readonly pos: string }): PortraitKit =>
  man.pos === "GK" ? "keeper" : "home";

export const manId = (faceId: string, framing: Framing, kit: PortraitKit = "home") =>
  `man/${faceId}/${framing}/${kit}`;

export const CREW = "card.club.gag";

let sheet: Promise<Sheet | null> | null = null;

export function loadBodies(): Promise<Sheet | null> {
  sheet ??= fetch(assetUrl("face.bodies"))
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))))
    .then(readSheet)
    .catch(() => {
      sheet = null;
      return null;
    });
  return sheet;
}

const blobUrl = (svg: string) =>
  URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));

const drawn = new Map<string, string>();

export function showPortrait(img: HTMLImageElement, artId: string): void {
  const m = MAN.exec(artId);
  if (!m) {
    img.src = assetUrl(artId);
    return;
  }
  img.dataset.man = artId;
  const ready = drawn.get(artId);
  if (ready) {
    img.src = ready;
    return;
  }
  const [, faceId = "", framing, kit = "home"] = m;
  void Promise.all([loadBodies(), loadHead(faceId)]).then(([bodies, head]) => {
    if (!bodies || !head) return;
    const build = faceBucketOf(faceId)?.build.toLowerCase() ?? "athletic";
    const url =
      drawn.get(artId) ??
      blobUrl(drawMan(bodies, head, { framing: framing as Framing, kit, build }));
    drawn.set(artId, url);
    if (img.dataset.man === artId) img.src = url;
  });
}

const FIGURE_SCALE = 0.5;
const figures = new Map<string, Promise<string | null>>();

function stripOf(bodies: Sheet, wears: string): Strip {
  const [shirt = "", trim = "", shade = shirt] = wears.startsWith("#")
    ? wears.split("/")
    : inksOf(bodies, `kit.${wears}`);
  return { shirt, trim, shade, shorts: trim, socks: shirt };
}

async function pictureOf(svg: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = blobUrl(svg);
  await img.decode();
  URL.revokeObjectURL(img.src);
  return img;
}

// Twenty-two men run at once, so each is drawn once and kept as a small picture. The head is the heavy part:
// it is drawn once and copied to every pose.
async function figureUrl(bodies: Sheet, head: Head, wears: string): Promise<string | null> {
  try {
    const layers = drawFigure(bodies, head, stripOf(bodies, wears));
    const [men, face] = await Promise.all([pictureOf(layers.bodies), pictureOf(layers.head)]);
    const w = FIGURE.w * FIGURE_SCALE;
    const h = FIGURE.h * FIGURE_SCALE;
    const [one, all] = [w, w * FIGURE.poses.length].map((width) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = h;
      return canvas;
    }) as [HTMLCanvasElement, HTMLCanvasElement];
    one.getContext("2d", { willReadFrequently: true })?.drawImage(face, 0, 0, w, h);
    const paint = all.getContext("2d", { willReadFrequently: true });
    paint?.drawImage(men, 0, 0, all.width, h);
    FIGURE.poses.forEach((_, i) => paint?.drawImage(one, i * w, 0));
    const png = await new Promise<Blob | null>((done) => all.toBlob(done));
    return png && URL.createObjectURL(png);
  } catch {
    return null;
  }
}

// One man in one pose, sharp at any size: the goal picture.
export function showCutOut(
  img: HTMLImageElement,
  faceId: string,
  wears: string,
  pose: (typeof FIGURE.poses)[number],
): void {
  void Promise.all([loadBodies(), loadHead(faceId)]).then(([bodies, head]) => {
    if (!bodies || !head) return;
    const url = blobUrl(drawFigure(bodies, head, stripOf(bodies, wears), [pose]).whole);
    img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
    img.src = url;
  });
}

export function showFigure(img: HTMLImageElement, faceId: string, wears: string): void {
  const id = `${faceId}|${wears}`;
  img.dataset.figure = id;
  void Promise.all([loadBodies(), loadHead(faceId)]).then(async ([bodies, head]) => {
    if (!bodies || !head) return;
    const job = figures.get(id) ?? figureUrl(bodies, head, wears);
    figures.set(id, job);
    const url = await job;
    if (url && img.dataset.figure === id) img.src = url;
  });
}
