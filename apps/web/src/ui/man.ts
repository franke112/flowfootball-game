import type { Head } from "./heads";

// The body sheet: shirts and running men, drawn with holes for the colours (--k1 and so on).
export interface Sheet {
  readonly parts: ReadonlyMap<string, { readonly art: string; readonly inks: readonly string[] }>;
}

export function readSheet(svg: string): Sheet {
  const parts = new Map<string, { art: string; inks: readonly string[] }>();
  for (const m of svg.matchAll(/^<g id="([^"]+)"(?: data-inks="([^"]*)")?>(.*)<\/g>$/gm))
    parts.set(m[1] as string, { art: m[3] as string, inks: (m[2] ?? "").split(" ") });
  return { parts };
}

export type Framing = "in-hand" | "showcase";

const FRAME: Record<Framing, { h: number; eyes: number; collar: number; size: number }> = {
  "in-hand": { h: 896, eyes: 296, collar: 640, size: 0.95 },
  showcase: { h: 954, eyes: 362, collar: 746, size: 1.02 },
};
const WIDE = 640;
const EDGE = 20;

const f = (v: number) => String(Math.round(v * 1000) / 1000);
const page = (w: number, h: number, vars: string, art: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="${vars}">${art}</svg>`;

// The chin stays where the neck is; a tall quiff or wide ears make the whole head smaller.
function headAt(head: Head, w: number, eyes: number, chin: number, edge: number): string {
  const [left, top, right] = head.box;
  const [x, y] = head.eyes;
  const by = Math.min(
    (chin - eyes) / (head.chin - y),
    (chin - edge) / (head.chin - top),
    (w - 2 * edge) / (right - left),
  );
  const over = Math.min(Math.max(w / 2 - x * by, edge - left * by), w - edge - right * by);
  return `translate(${f(over)} ${f(chin - head.chin * by)}) scale(${f(by)})`;
}

// The sheet has two tones of every colour, a club gives only one.
const shaded = (hex = "#888888") =>
  `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * 0.76).toString(16).padStart(2, "0")).join("")}`;

const skinOf = (head: Head) => `--s1:${head.skin[0]};--s2:${head.skin[1]}`;

export const inksOf = (sheet: Sheet, id: string): readonly string[] =>
  sheet.parts.get(id)?.inks ?? [];

export function drawMan(
  sheet: Sheet,
  head: Head,
  opts: { readonly framing: Framing; readonly kit: string; readonly build: string },
): string {
  const F = FRAME[opts.framing];
  const [k1, k2, k3] = inksOf(sheet, `kit.${opts.kit}`);
  const body = sheet.parts.get(`body.${opts.build}`)?.art ?? "";
  return page(
    WIDE,
    F.h,
    `${skinOf(head)};--k1:${k1};--k2:${k2};--k3:${k3};--k4:${shaded(k2)}`,
    `<g transform="translate(${WIDE / 2} ${F.collar}) scale(${F.size})">${body}</g><g transform="${headAt(head, WIDE, F.eyes, F.collar + 6, EDGE)}">${head.art}</g>`,
  );
}

export interface Strip {
  readonly shirt: string;
  readonly trim: string;
  readonly shade: string;
  readonly shorts: string;
  readonly socks: string;
}

export const FIGURE = {
  w: 240,
  h: 424,
  poses: ["stand", "run-a", "run-b", "cheer", "dive"],
} as const;
const PAPER = "#f4ecd8";

const paper = (art: string, by: number) =>
  `<g stroke="${PAPER}" stroke-width="${by}" stroke-linejoin="round">${art
    .replace(/ (fill|stroke)="(?!none)[^"]*"/g, ` $1="${PAPER}"`)
    .replace(/ stroke-width="([\d.]+)"/g, (_, w) => ` stroke-width="${f(Number(w) + by)}"`)
    .replace(/ (?:fill-)?opacity="[^"]*"/g, "")}</g>`;

const FEET = "translate(120 244)";

function wearing(head: Head, strip: Strip): string {
  return `${skinOf(head)};--k1:${strip.shirt};--k2:${strip.trim};--k3:${strip.shade};--kb:${strip.shorts};--ks:${strip.socks};--k4:${shaded(strip.trim)};--kc:${shaded(strip.shorts)};--kt:${shaded(strip.socks)}`;
}

// A strip of poses in two layers: the men without heads, and the one head they all share. With a single pose
// the two together are the whole man.
export function drawFigure(
  sheet: Sheet,
  head: Head,
  strip: Strip,
  poses: readonly string[] = FIGURE.poses,
): { readonly bodies: string; readonly head: string; readonly whole: string } {
  const at = headAt(head, FIGURE.w, 150, 246, 13);
  const by = Number(/scale\(([\d.]+)\)/.exec(at)?.[1] ?? 1);
  const outline = /<path id="s"[^>]*\bd="([^"]*)"/.exec(head.art)?.[1] ?? "";
  const men = poses.map((pose, i) => {
    const body = `<g transform="${FEET}">${sheet.parts.get(`figure.${pose}`)?.art ?? ""}</g>`;
    return `<g transform="translate(${i * FIGURE.w} 0)" clip-path="url(#pose)">${paper(body, 22)}<path transform="${at}" d="${outline}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${f(24 / by)}" stroke-linejoin="round"/>${body}</g>`;
  });
  const under = `<defs><clipPath id="pose"><rect width="${FIGURE.w}" height="${FIGURE.h}"/></clipPath></defs>${men.join("")}`;
  // A heavier outline than on the card: on the pitch he is only as tall as a thumbnail.
  const over = `<g transform="${at}"><path d="${outline}" fill="#1f1a15" stroke="#1f1a15" stroke-width="${f(5 / by)}" stroke-linejoin="round"/>${head.art}</g>`;
  const wide = FIGURE.w * men.length;
  return {
    bodies: page(wide, FIGURE.h, wearing(head, strip), under),
    head: page(FIGURE.w, FIGURE.h, skinOf(head), over),
    whole: page(wide, FIGURE.h, wearing(head, strip), under + over),
  };
}
