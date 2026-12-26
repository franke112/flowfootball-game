const hex = (s) => [
  Number.parseInt(s.slice(1, 3), 16),
  Number.parseInt(s.slice(3, 5), 16),
  Number.parseInt(s.slice(5, 7), 16),
];

export const PITCH_DEEP = hex("#141f14");

export const PITCH_FELT = hex("#1c2a1c");

export const GRASS = hex("#4a8a45");

export const GRASS_2 = hex("#559649");

export const CHALK_LINE = hex("#efe9d2");

export const CREAM = hex("#f0ead8");

export const PARCH = hex("#ece3cc");

export const INK = hex("#1f1a15");

export const BRASS_LIT = hex("#d9b25f");

export const FRESH = hex("#7fd99a");

export const ROSE = hex("#ffa4a4");

export const TIER3_YOU = hex("#90c8a8");

export const TIER3_THEM = hex("#e3afac");

export const FLOOR_GRAPHICAL = 3.0;

export const FLOOR_TEXT = 4.5;

export function relativeLuminance(r, g, b) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(l1, l2) {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function contrastRgb(a, b) {
  return contrastRatio(relativeLuminance(a[0], a[1], a[2]), relativeLuminance(b[0], b[1], b[2]));
}

export function srgbLuma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const LIN = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const LAB_F = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);

export function rgbToLab(r, g, b) {
  const R = LIN(r);
  const G = LIN(g);
  const B = LIN(b);
  const x = LAB_F((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047);
  const y = LAB_F(0.2126729 * R + 0.7151522 * G + 0.072175 * B);
  const z = LAB_F((0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function deltaE00([L1, a1, b1], [L2, a2, b2]) {
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1;
  const ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  const hue = (ap, bb) => {
    if (ap === 0 && bb === 0) return 0;
    const h = (Math.atan2(bb, ap) * 180) / Math.PI;
    return h < 0 ? h + 360 : h;
  };
  const hp1 = hue(ap1, b1);
  const hp2 = hue(ap2, b2);
  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) {
    dh = hp2 - hp1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * Math.PI) / 360);
  const Lb = (L1 + L2) / 2;
  const Cpb = (Cp1 + Cp2) / 2;

  let Hb = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) > 180) Hb += Hb < 360 ? 360 : -360;
    Hb /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos(((Hb - 30) * Math.PI) / 180) +
    0.24 * Math.cos((2 * Hb * Math.PI) / 180) +
    0.32 * Math.cos(((3 * Hb + 6) * Math.PI) / 180) -
    0.2 * Math.cos(((4 * Hb - 63) * Math.PI) / 180);
  const dTheta = 30 * Math.exp(-(((Hb - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpb ** 7 / (Cpb ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const Sc = 1 + 0.045 * Cpb;
  const Sh = 1 + 0.015 * Cpb * T;
  const Rt = -Math.sin((2 * dTheta * Math.PI) / 180) * Rc;
  const tL = dL / Sl;
  const tC = dC / Sc;
  const tH = dH / Sh;
  return Math.sqrt(tL * tL + tC * tC + tH * tH + Rt * tC * tH);
}

export function deltaE00Rgb(a, b) {
  return deltaE00(rgbToLab(a[0], a[1], a[2]), rgbToLab(b[0], b[1], b[2]));
}

export function hslLightness(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return (100 * (mx + mn)) / 2 / 255;
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const mx = Math.max(rn, gn, bn);
  const mn = Math.min(rn, gn, bn);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (mx === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s, l };
}

export function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = (((h % 360) + 360) % 360) / 360;
  const f = (t0) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(hk + 1 / 3) * 255, f(hk) * 255, f(hk - 1 / 3) * 255];
}

export function worn(r, g, b, amount) {
  if (amount <= 0) return [r, g, b];
  const { h, s, l } = rgbToHsl(r, g, b);
  const l2 = Math.min(1, l + 0.06 * amount);
  const s2 = s * (1 - 0.2 * amount);
  return hslToRgb(h, s2, l2);
}

export function focusTint(r, g, b) {
  return cssFilterSaturateBrightness(r, g, b, TINT_SATURATE, TINT_BRIGHTNESS);
}

export const TINT_SATURATE = 0.85;
export const TINT_BRIGHTNESS = 0.96;

export function cssFilterSaturateBrightness(r, g, b, s, k) {
  const out = [
    (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
    (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b,
  ];
  return out.map((v) => Math.min(255, Math.max(0, v * k)));
}

export function rmsContrast(lums) {
  const n = lums.length;
  if (n === 0) return { rms: 0, mean: 0, min: 0, max: 0 };
  let sum = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    const l = lums[i];
    sum += l;
    if (l < min) min = l;
    if (l > max) max = l;
  }
  const mean = sum / n;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = lums[i] - mean;
    acc += d * d;
  }
  return { rms: Math.sqrt(acc / n) / mean, mean, min, max };
}
