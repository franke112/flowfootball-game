import { CLUBS } from "@flowfootball/core";

const CHIP = "#ffa4a4";
const INK = "#1f1a15";
const PAPER = "#f4ecd8";

const FLOOR = 3;

const rgb = (hex: string): number[] =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

const light = (hex: string): number[] =>
  rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

const times = (m: readonly (readonly number[])[], v: readonly number[]): number[] =>
  m.map((row) => row.reduce((sum, k, i) => sum + k * (v[i] ?? 0), 0));

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = light(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mixed(hex: string, towards: string, share: number): string {
  const to = rgb(towards);
  return `#${rgb(hex)
    .map((v, i) =>
      Math.round(v + ((to[i] ?? 0) - v) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const hue = (hex: string): { h: number; s: number } => {
  const [r = 0, g = 0, b = 0] = rgb(hex);
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  if (span === 0) return { h: 0, s: 0 };
  const h = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return { h: (h * 60 + 360) % 360, s: span / top };
};

const isGreen = (hex: string): boolean => {
  const { h, s } = hue(hex);
  return s > 0.15 && h > 75 && h < 172;
};

export const OUR_SHIRT = "#2b7a4b";

const SAME = 0.07;

const EYES = [
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
] as const;

const CONES = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
] as const;
const LAB = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
] as const;

export function apart(a: string, b: string): number {
  return Math.min(
    ...EYES.map((eye) => {
      const seen = (hex: string) =>
        times(
          LAB,
          times(
            CONES,
            times(eye, light(hex)).map((v) => Math.max(0, v)),
          ).map(Math.cbrt),
        );
      const [p, q] = [seen(a), seen(b)];
      return Math.hypot(...p.map((v, i) => v - (q[i] ?? 0)));
    }),
  );
}

const isOurs = (hex: string): boolean => isGreen(hex) || apart(hex, OUR_SHIRT) < SAME;

export function shirtOf(short: string): string {
  const [first, second] = CLUBS.find((c) => c.short === short)?.colors ?? [CHIP, INK];
  const [shirt, trim] = isOurs(first) ? [second, first] : [first, second];

  const fold = luminance(shirt) < 0.03 ? mixed(shirt, PAPER, 0.25) : mixed(shirt, INK, 0.35);
  return `${shirt}/${trim}/${fold}`;
}

export function bandOf(colors: readonly [string, string]): string {
  const own = colors.find((c) => luminance(c) < luminance(CHIP)) ?? INK;
  for (let share = 0; share < 1; share += 0.05) {
    const band = mixed(own, INK, share);
    if (contrast(band, CHIP) >= FLOOR) return band;
  }
  return INK;
}

export function coloursOf(short: string): { first: string; second: string; band: string } | null {
  const club = CLUBS.find((c) => c.short === short);
  return club ? { first: club.colors[0], second: club.colors[1], band: bandOf(club.colors) } : null;
}
