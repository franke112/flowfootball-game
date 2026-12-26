import { contrastRatio, relativeLuminance } from "./palette.mjs";
import { clamp255, clampUnit, smoothstep } from "./seed.mjs";

export const TIERS = [
  { tier: 1, diameter: 22, alpha: 1, labelled: true, ring: true },
  { tier: 2, diameter: 15, alpha: 1, labelled: false, ring: true },

  {
    tier: 3,
    diameter: 12,
    alpha: 1,
    labelled: false,
    ring: true,
    striped: false,
    tokens: { ours: "TIER3_YOU", theirs: "TIER3_THEM" },
  },
];

export const STRIPE_DUTY = 0.28;

export const STRIPE_INK_ALPHA = 0.22;

export const ASSERTED_TIER = { 1: true, 2: true, 3: true };

export function probeContrast(probe, turfLuminance) {
  const against = (rgb, l) => contrastRatio(relativeLuminance(rgb[0], rgb[1], rgb[2]), l);
  if (probe.on) return against(probe.rgb, relativeLuminance(probe.on[0], probe.on[1], probe.on[2]));
  const fill = against(probe.rgb, turfLuminance);
  return probe.ring ? Math.max(fill, against(probe.ring, turfLuminance)) : fill;
}

export function buildChipProbes({
  fresh,
  rose,
  ink,
  paper,
  tier3You,
  tier3Them,
  floorGraphical,
  floorText,
  ringless = false,
}) {
  const out = [];
  for (const t of TIERS)
    for (const [side, rgb, token] of [
      ["ours", t.tokens ? tier3You : fresh, t.tokens ? "--ff-tier3-you" : "--ff-fresh"],
      ["theirs", t.tokens ? tier3Them : rose, t.tokens ? "--ff-tier3-them" : "--ff-rose"],
    ])
      out.push({
        name: `chip-${side}-t${t.tier}`,
        rgb,
        ring: ringless ? null : ink,
        floor: floorGraphical,
        token: `${token} in an --ff-ink ring @ tier ${t.tier}`,
        assert: ASSERTED_TIER[t.tier],
      });
  for (const [side, on, slip] of [
    ["ours", paper, "--ff-parch"],
    ["theirs", rose, "--ff-rose"],
  ])
    out.push({
      name: `label-${side}`,
      rgb: ink,
      on,
      floor: floorText,
      token: `--ff-ink on ${slip}`,
      assert: true,
    });
  return out;
}

export function blend(buf, w, h, x, y, rgb, a) {
  if (a <= 0 || x < 0 || y < 0 || x >= w || y >= h) return;
  const i = (y * w + x) * 3;
  const k = a > 1 ? 1 : a;
  buf[i] = clamp255(buf[i] * (1 - k) + rgb[0] * k);
  buf[i + 1] = clamp255(buf[i + 1] * (1 - k) + rgb[1] * k);
  buf[i + 2] = clamp255(buf[i + 2] * (1 - k) + rgb[2] * k);
}

export function fillRect(buf, w, h, x0, y0, rw, rh, rgb, a = 1) {
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(h, Math.round(y0 + rh)); y++)
    for (let x = Math.max(0, Math.round(x0)); x < Math.min(w, Math.round(x0 + rw)); x++)
      blend(buf, w, h, x, y, rgb, a);
}

export function fillDisc(buf, w, h, cx, cy, r, rgb, a = 1, soft = 1) {
  const x0 = Math.max(0, Math.floor(cx - r - soft - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + r + soft + 1));
  const y0 = Math.max(0, Math.floor(cy - r - soft - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + r + soft + 1));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const cov = 1 - smoothstep(clampUnit((d - r) / soft));
      if (cov > 0) blend(buf, w, h, x, y, rgb, a * cov);
    }
}

export function strokeCircle(buf, w, h, cx, cy, r, lw, rgb, a = 1) {
  const outer = r + lw / 2 + 1;
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(w - 1, Math.ceil(cx + outer));
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(h - 1, Math.ceil(cy + outer));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r);
      const cov = 1 - smoothstep(clampUnit((d - lw / 2) / 0.9));
      if (cov > 0) blend(buf, w, h, x, y, rgb, a * cov);
    }
}

export function stripeDisc(buf, w, h, cx, cy, r, rgb, a, period) {
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + r + 1));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const cov = 1 - smoothstep(clampUnit((d - r) / 1));
      if (cov <= 0) continue;
      const t = ((x + y) % Math.max(3, period)) / Math.max(3, period);
      if (t < STRIPE_DUTY) blend(buf, w, h, x, y, rgb, a * cov);
    }
}

const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "·": ["00000", "00000", "00100", "00000", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;

export function textWidth(text, s) {
  return text.length * (GLYPH_W + 1) * s - s;
}

export function drawText(buf, w, h, x, y, text, s, rgb, a = 1) {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const rows = FONT[ch] ?? FONT["·"];
    for (let ry = 0; ry < GLYPH_H; ry++)
      for (let rx = 0; rx < GLYPH_W; rx++) {
        if (rows[ry][rx] !== "1") continue;
        fillRect(buf, w, h, cx + rx * s, y + ry * s, s, s, rgb, a);
      }
    cx += (GLYPH_W + 1) * s;
  }
}
