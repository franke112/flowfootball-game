import { probeContrast } from "./draw.mjs";
import {
  CHALK_LINE,
  GRASS,
  focusTint as tintPixel,
  hslLightness,
  relativeLuminance,
  rgbToHsl,
  hslToRgb,
  worn,
} from "./palette.mjs";
import {
  clamp255,
  clampUnit,
  draw,
  fieldNoise,
  fnv1a,
  hash2,
  lerp,
  smoothstep,
  u01,
} from "./seed.mjs";

export const PITCH_W = 680;
export const PITCH_H = 1050;

export const PX_PER_M = 10;

export const TURF_THROUGH_MIN = 0.16;

const INSET_X = (PITCH_W / 100) * 1;
const INSET_Y = (PITCH_H / 100) * 1;

const FIELD_L = INSET_X;
const FIELD_R = PITCH_W - INSET_X;
const FIELD_T = INSET_Y;
const FIELD_B = PITCH_H - INSET_Y;
const MID_X = (FIELD_L + FIELD_R) / 2;
const MID_Y = (FIELD_T + FIELD_B) / 2;

const LINE_PX = 0.24 * PX_PER_M;

const EDGE_BLUR = 0.5 / (880 / PITCH_W);

const CHALK_ALPHA = 0.82;

const PAINT_EROSION = 0.55;

const SOIL_GRAIN = 0.15;

const GOAL_W_M = 7.32;
const GOAL_AREA_W_M = 18.32;
const GOAL_AREA_D_M = 5.5;
const PEN_AREA_W_M = 40.32;
const PEN_AREA_D_M = 16.5;
const PEN_SPOT_M = 11;
const ARC_R_M = 9.15;
const CORNER_R_M = 1;

const SPOT_R_M = 0.16;

const m = (v) => v * PX_PER_M;

function segCoverage(px, py, x0, y0, x1, y1, halfW) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / len2;
  t = clampUnit(t);
  const cx = x0 + t * dx;
  const cy = y0 + t * dy;
  const d = Math.hypot(px - cx, py - cy);
  return edge(d, halfW);
}

function rectOutlineCoverage(px, py, l, t, r, b, halfW) {
  return Math.max(
    segCoverage(px, py, l, t, r, t, halfW),
    segCoverage(px, py, l, b, r, b, halfW),
    segCoverage(px, py, l, t, l, b, halfW),
    segCoverage(px, py, r, t, r, b, halfW),
  );
}

function arcCoverage(px, py, cx, cy, radius, halfW, a0, a1) {
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  const span = a1 - a0;
  if (span < Math.PI * 2 - 1e-9) {
    let rel = a - a0;
    while (rel < 0) rel += Math.PI * 2;
    while (rel >= Math.PI * 2) rel -= Math.PI * 2;
    if (rel > span) {
      const e0x = cx + radius * Math.cos(a0);
      const e0y = cy + radius * Math.sin(a0);
      const e1x = cx + radius * Math.cos(a1);
      const e1y = cy + radius * Math.sin(a1);
      const d0 = Math.hypot(px - e0x, py - e0y);
      const d1 = Math.hypot(px - e1x, py - e1y);
      return edge(Math.min(d0, d1), halfW);
    }
  }
  return edge(Math.abs(d - radius), halfW);
}

function discCoverage(px, py, cx, cy, radius) {
  const d = Math.hypot(px - cx, py - cy);
  return 1 - smoothstep(clampUnit((d - radius) / EDGE_BLUR));
}

function edge(d, halfW) {
  return 1 - smoothstep(clampUnit((d - halfW) / EDGE_BLUR));
}

let MARKING_FIELD = null;
export function markingField() {
  if (MARKING_FIELD) return MARKING_FIELD;
  const f = new Float32Array(PITCH_W * PITCH_H);
  for (let y = 0; y < PITCH_H; y++)
    for (let x = 0; x < PITCH_W; x++) f[y * PITCH_W + x] = markingCoverage(x + 0.5, y + 0.5);
  MARKING_FIELD = f;
  return f;
}

let SPOT_FIELD = null;
export function spotField() {
  if (SPOT_FIELD) return SPOT_FIELD;
  const f = new Float32Array(PITCH_W * PITCH_H);
  for (let y = 0; y < PITCH_H; y++)
    for (let x = 0; x < PITCH_W; x++) f[y * PITCH_W + x] = spotCoverage(x + 0.5, y + 0.5);
  SPOT_FIELD = f;
  return f;
}

export function spotCoverage(px, py) {
  let c = discCoverage(px, py, MID_X, MID_Y, m(SPOT_R_M));
  for (const top of [true, false]) {
    const line = top ? FIELD_T : FIELD_B;
    const dir = top ? 1 : -1;
    const v = discCoverage(px, py, MID_X, line + m(PEN_SPOT_M) * dir, m(SPOT_R_M));
    if (v > c) c = v;
  }
  return c;
}

export function markingCoverage(px, py) {
  const hw = LINE_PX / 2;
  let c = 0;
  const put = (v) => {
    if (v > c) c = v;
  };

  put(rectOutlineCoverage(px, py, FIELD_L, FIELD_T, FIELD_R, FIELD_B, hw));

  put(segCoverage(px, py, FIELD_L, MID_Y, FIELD_R, MID_Y, hw));

  put(arcCoverage(px, py, MID_X, MID_Y, m(ARC_R_M), hw, 0, Math.PI * 2));
  put(discCoverage(px, py, MID_X, MID_Y, m(SPOT_R_M)));

  for (const top of [true, false]) {
    const line = top ? FIELD_T : FIELD_B;
    const dir = top ? 1 : -1;

    const gaW = m(GOAL_AREA_W_M) / 2;
    const gaD = m(GOAL_AREA_D_M) * dir;
    put(segCoverage(px, py, MID_X - gaW, line, MID_X - gaW, line + gaD, hw));
    put(segCoverage(px, py, MID_X + gaW, line, MID_X + gaW, line + gaD, hw));
    put(segCoverage(px, py, MID_X - gaW, line + gaD, MID_X + gaW, line + gaD, hw));
    const paW = m(PEN_AREA_W_M) / 2;
    const paD = m(PEN_AREA_D_M) * dir;
    put(segCoverage(px, py, MID_X - paW, line, MID_X - paW, line + paD, hw));
    put(segCoverage(px, py, MID_X + paW, line, MID_X + paW, line + paD, hw));
    put(segCoverage(px, py, MID_X - paW, line + paD, MID_X + paW, line + paD, hw));

    const spotY = line + m(PEN_SPOT_M) * dir;
    put(discCoverage(px, py, MID_X, spotY, m(SPOT_R_M)));

    const beyond = top ? py > line + paD : py < line + paD;
    if (beyond) put(arcCoverage(px, py, MID_X, spotY, m(ARC_R_M), hw, 0, Math.PI * 2));
  }

  const r = m(CORNER_R_M);
  put(arcCoverage(px, py, FIELD_L, FIELD_T, r, hw, 0, Math.PI / 2));
  put(arcCoverage(px, py, FIELD_R, FIELD_T, r, hw, Math.PI / 2, Math.PI));
  put(arcCoverage(px, py, FIELD_R, FIELD_B, r, hw, Math.PI, Math.PI * 1.5));
  put(arcCoverage(px, py, FIELD_L, FIELD_B, r, hw, Math.PI * 1.5, Math.PI * 2));

  return c;
}

export function stadiumParams(stadiumSeed) {
  const s = (tag) => draw(`ff.pitch.v1/stadium#${stadiumSeed}#${tag}`, 0, 0);
  return {
    wear: lerp(0.45, 1, s("wear")),

    endBias: lerp(-0.34, 0.34, s("end-bias")),

    wearSpread: lerp(0.82, 1.24, s("wear-spread")),
    wearCore: lerp(0.3, 0.54, s("wear-core")),
    centreBias: lerp(0.55, 1.35, s("wear-centre")),
    cornerBias: lerp(0.4, 1.4, s("wear-corner")),

    sunDeg: lerp(-28, 28, s("sun")),

    sunPP: lerp(2.6, 3.4, s("sun-amp")),

    mottleCell: lerp(190, 340, s("mottle-cell")),
    mottlePP: lerp(0.5, 1, s("mottle-amp")),
    mottleSeed: fnv1a(`ff.pitch.v1/stadium#${stadiumSeed}#mottle`),
    wearSeed: fnv1a(`ff.pitch.v1/stadium#${stadiumSeed}#wear-noise`),

    vignettePP: lerp(1.2, 2.5, s("vignette")),
    vignetteR: lerp(0.42, 0.6, s("vignette-r")),
    vignetteSoft: lerp(0.48, 0.78, s("vignette-soft")),
    vignetteAniso: lerp(0.78, 0.98, s("vignette-aniso")),

    mowFlip: draw(`ff.pitch.v1/stadium#${stadiumSeed}#mow-flip`, 0, 0) < 0.5,
  };
}

export const PER_STADIUM_AXES = [
  "mowFlip — which way the mower drove (the band parity flip; 14 bands, so no half-band moves)",
  "wear — overall wear strength, a newly relaid pitch against a late-season one",
  "endBias — which end has taken more traffic",
  "wearSpread — how far the scars reach: a narrow trench against a wide apron",
  "wearCore — how much of a scar is bald body and how much is torn skirt",
  "centreBias — the kickoff circle's own strength, independent of the goalmouths",
  "cornerBias — how cut up the corner arcs are",
  "sunDeg / sunPP — the sun's bearing and the daylight ramp's amplitude",
  "vignettePP / vignetteR / vignetteSoft / vignetteAniso — the bowl's frame, as a shape",
  "mottleCell / mottlePP — the groundsman's large-scale unevenness",
];

const WEAR_PATCHES = 13;

let PATCH_FOR = null;
let PATCH_TABLE = null;

export function wearPatches(p) {
  if (PATCH_FOR === p && PATCH_TABLE) return PATCH_TABLE;
  const sp = p.wearSpread;
  const t = new Float64Array(WEAR_PATCHES * 5);
  let i = 0;
  const put = (cx, cy, rx0, ry0, strength) => {
    t[i] = cx;
    t[i + 1] = cy;
    t[i + 2] = rx0 * sp;
    t[i + 3] = ry0 * sp;
    t[i + 4] = strength;
    i += 5;
  };

  put(MID_X, MID_Y, m(13.5), m(11), 0.74 * p.centreBias);

  for (const top of [true, false]) {
    const line = top ? FIELD_T : FIELD_B;
    const dir = top ? 1 : -1;
    const bias = 1 + (top ? p.endBias : -p.endBias);
    put(MID_X, line + m(2.4) * dir, m(GOAL_W_M * 0.95), m(6.4), 1 * bias);
    put(MID_X, line + m(7) * dir, m(13), m(8), 0.72 * bias);
    put(MID_X, line + m(14) * dir, m(19), m(9), 0.4 * bias);

    put(MID_X, line + m(PEN_SPOT_M) * dir, m(3), m(3), 0.86 * bias);
  }

  for (const [cx, cy] of [
    [FIELD_L, FIELD_T],
    [FIELD_R, FIELD_T],
    [FIELD_R, FIELD_B],
    [FIELD_L, FIELD_B],
  ]) {
    put(cx, cy, m(4.4), m(4.4), 0.66 * p.cornerBias);
  }
  PATCH_FOR = p;
  PATCH_TABLE = t;
  return t;
}

export function wearAmount(px, py, p) {
  const CORE = p.wearCore;

  const RIM = Math.min(0.98, CORE + 0.3);

  const REACH2 = RIM * 1.6 * (RIM * 1.6);

  let nCoarse = 0;
  let nMid = 0;
  let nFine = 0;
  let bald = 0;
  let drawn = false;

  let w = 0;

  const T = wearPatches(p);
  for (let i = 0; i < T.length; i += 5) {
    const dx = (px - T[i]) / T[i + 2];
    const dy = (py - T[i + 1]) / T[i + 3];

    if (dx * dx + dy * dy > REACH2) continue;
    if (!drawn) {
      drawn = true;
      nCoarse = fieldNoise(p.wearSeed, px, py, 58) * 2 - 1;
      nMid = fieldNoise(p.wearSeed, px, py, 19) * 2 - 1;
      nFine = fieldNoise(p.wearSeed, px, py, 7) * 2 - 1;
      bald = 0.82 + 0.25 * (fieldNoise(p.wearSeed ^ 0x27d4eb2f, px, py, 41) * 2 - 1);
    }
    const d0 = Math.hypot(dx, dy);
    const at = clampUnit(d0);
    const tear = 1 + 0.24 * nCoarse + 0.2 * nMid * at + 0.13 * nFine * at * at;
    const d = d0 / tear;
    const v =
      T[i + 4] * bald * (d <= CORE ? 1 : 1 - smoothstep(clampUnit((d - CORE) / (RIM - CORE))));
    if (v > w) w = v;
  }

  if (w > 0) {
    const grit =
      0.4 +
      1.2 *
        (0.58 * fieldNoise(p.wearSeed ^ 0x1b873593, px, py, 6) +
          0.42 * fieldNoise(p.wearSeed ^ 0x85ebca6b, px, py, 2));
    w = clampUnit(w * grit);
  }
  return clampUnit(w * p.wear);
}

function lightingScale(x, y, p) {
  const rad = ((225 + p.sunDeg) * Math.PI) / 180;
  const bx = Math.cos(rad);
  const by = Math.sin(rad);
  const t = clampUnit(0.5 + 0.5 * ((x / PITCH_W - 0.5) * bx + (y / PITCH_H - 0.5) * by) * 1.9);

  const baseL = hslLightness(GRASS[0], GRASS[1], GRASS[2]);
  const dayPP = (t - 0.5) * p.sunPP;

  const vigPP = -vignetteAmount(x, y, p) * p.vignettePP;

  const mot =
    ((fieldNoise(p.mottleSeed, x, y, p.mottleCell) * 2 - 1) * 0.68 +
      (fieldNoise(p.mottleSeed ^ 0x5bf03635, x, y, p.mottleCell * 0.42) * 2 - 1) * 0.32) *
    p.mottlePP;
  return {
    scale: 1 + (dayPP + vigPP + mot) / baseL,
    dayScale: 1 + dayPP / baseL,
    warm: clampUnit(t),
  };
}

export function vignetteAmount(x, y, p) {
  const dx = (x / PITCH_W - 0.5) * 2;
  const dy = (y / PITCH_H - 0.5) * 2;
  const rr = Math.hypot(dx * p.vignetteAniso, dy);
  return smoothstep(clampUnit((rr - p.vignetteR) / p.vignetteSoft));
}

const SUN_HUE_SWING_DEG = 7.5;
const SUN_SAT_SWING = 0.055;
function warmShift(r, g, b, warm) {
  const k = 2 * clampUnit(warm) - 1;
  const { h, s, l } = rgbToHsl(r, g, b);

  const h2 = h - SUN_HUE_SWING_DEG * k;
  const s2 = clampUnit(s + SUN_SAT_SWING * k);
  return hslToRgb(h2, s2, l);
}

function litReferenceL(lit, dayOnly) {
  const sc = dayOnly ? lit.dayScale : lit.scale;
  const c = warmShift(GRASS[0] * sc, GRASS[1] * sc, GRASS[2] * sc, lit.warm);
  return hslLightness(c[0], c[1], c[2]);
}

export function composePitch({ turf, mask, stadiumSeed }) {
  const s = composeSurface({
    turf,
    mask,
    cov: markingField(),
    spot: spotField(),
    stadiumSeed,
  });
  return { ...s, px: Buffer.from(s.px.buffer, s.px.byteOffset, s.px.length) };
}

export function composeSurface({ turf, mask, cov: marks, spot: spots, stadiumSeed }) {
  if (turf.channels !== 3) throw new Error("composePitch: the turf tile must be RGB");
  if (mask.channels !== 4) throw new Error("composePitch: the stripe mask must be RGBA");
  if (mask.width !== PITCH_W || mask.height !== PITCH_H)
    throw new Error(
      `composePitch: the stripe mask must be ${PITCH_W}×${PITCH_H}, got ${mask.width}×${mask.height}`,
    );
  if (marks.length !== PITCH_W * PITCH_H || spots.length !== PITCH_W * PITCH_H)
    throw new Error(
      `composeSurface: the coverage fields must be ${PITCH_W * PITCH_H} long, got ${marks.length} and ${spots.length}`,
    );
  const p = stadiumParams(stadiumSeed);
  const out = new Uint8Array(PITCH_W * PITCH_H * 3);

  const covField = new Float32Array(PITCH_W * PITCH_H);
  const wearField = new Float32Array(PITCH_W * PITCH_H);

  MASK_PLATEAU_ALPHA = mask.px[3];
  const tw = turf.width;
  const th = turf.height;

  let dayMin = Number.POSITIVE_INFINITY;
  let dayMax = Number.NEGATIVE_INFINITY;
  let litMin = Number.POSITIVE_INFINITY;
  let litMax = Number.NEGATIVE_INFINITY;

  for (let y = 0; y < PITCH_H; y++) {
    const ty = y % th;
    const maskRow = (p.mowFlip ? PITCH_H - 1 - y : y) * PITCH_W;
    for (let x = 0; x < PITCH_W; x++) {
      const ti = (ty * tw + (x % tw)) * 3;
      let r = turf.px[ti];
      let g = turf.px[ti + 1];
      let b = turf.px[ti + 2];

      const mi = (maskRow + x) * 4;
      const a = mask.px[mi + 3] / 255;

      const nr = r * (1 - a) + GRASS[0] * a;
      const ng = g * (1 - a) + GRASS[1] * a;
      const nb = b * (1 - a) + GRASS[2] * a;
      if (a > 0) {
        r = r * (1 - a) + mask.px[mi] * a;
        g = g * (1 - a) + mask.px[mi + 1] * a;
        b = b * (1 - a) + mask.px[mi + 2] * a;
      }

      const w = wearAmount(x + 0.5, y + 0.5, p);
      wearField[y * PITCH_W + x] = w;

      const spot = spots[y * PITCH_W + x];
      const cov = Math.max(marks[y * PITCH_W + x] * (1 - PAINT_EROSION * w), spot);
      covField[y * PITCH_W + x] = cov;
      if (cov > 0) {
        const k = cov * CHALK_ALPHA;
        r = r * (1 - k) + CHALK_LINE[0] * k;
        g = g * (1 - k) + CHALK_LINE[1] * k;
        b = b * (1 - k) + CHALK_LINE[2] * k;
      }

      if (w > 0 && spot < 1) {
        const nap = clampUnit((w - 0.3) / 0.7) * 0.78;
        if (nap > 0) {
          r = r * (1 - nap) + nr * nap;
          g = g * (1 - nap) + ng * nap;
          b = b * (1 - nap) + nb * nap;
        }

        const c = worn(r, g, b, w * (1 - spot));

        const soilW = w * (1 - spot) * (1 - cov);
        const soil =
          SOIL_GRAIN *
          soilW *
          (2 *
            (0.52 * u01(hash2(p.wearSeed ^ 0x27d4eb2f, x, y)) +
              0.28 * fieldNoise(p.wearSeed ^ 0x165667b1, x + 0.5, y + 0.5, 3) +
              0.2 * fieldNoise(p.wearSeed ^ 0x9e3779b1, x + 0.5, y + 0.5, 7)) -
            1);
        r = c[0] * (1 + soil);
        g = c[1] * (1 + soil * 0.9);
        b = c[2] * (1 + soil * 0.7);
      }

      const lit = lightingScale(x + 0.5, y + 0.5, p);
      const dayL = litReferenceL(lit, true);
      const allL = litReferenceL(lit, false);
      if (dayL < dayMin) dayMin = dayL;
      if (dayL > dayMax) dayMax = dayL;
      if (allL < litMin) litMin = allL;
      if (allL > litMax) litMax = allL;
      r *= lit.scale;
      g *= lit.scale;
      b *= lit.scale;

      const c = warmShift(r, g, b, lit.warm);
      r = c[0];
      g = c[1];
      b = c[2];

      const oi = (y * PITCH_W + x) * 3;
      out[oi] = clamp255(r);
      out[oi + 1] = clamp255(g);
      out[oi + 2] = clamp255(b);
    }
  }

  return {
    px: out,
    width: PITCH_W,
    height: PITCH_H,
    params: p,
    fields: { cov: covField, wear: wearField },

    turfThrough: 1 - MASK_PLATEAU_ALPHA / 255,
    measures: {
      daylightSwingPP: dayMax - dayMin,

      totalLightingSwingPP: litMax - litMin,
    },
  };
}

export const ZONES = ["plain", "stripe-boundary", "wear", "marking", "marking-under-wear"];

function zoneOf(cov, wear, y) {
  const onMark = cov >= 0.5;
  const onWear = wear >= 0.35;
  if (onMark && onWear) return "marking-under-wear";
  if (onMark) return "marking";
  if (onWear) return "wear";
  const off = y % BAND_PX;
  if (off < 3 || off > BAND_PX - 3) return "stripe-boundary";
  return "plain";
}

export const MICRO_WIN = 4;

function localSigma(lum, width, height, relative) {
  const w1 = width + 1;
  const s1 = new Float64Array(w1 * (height + 1));
  const s2 = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = lum[y * width + x];
      const i = (y + 1) * w1 + (x + 1);
      s1[i] = v + s1[i - 1] + s1[i - w1] - s1[i - w1 - 1];
      s2[i] = v * v + s2[i - 1] + s2[i - w1] - s2[i - w1 - 1];
    }
  const box = (s, x0, y0, x1, y1) =>
    s[y1 * w1 + x1] - s[y0 * w1 + x1] - s[y1 * w1 + x0] + s[y0 * w1 + x0];
  const out = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - MICRO_WIN);
    const y1 = Math.min(height, y + MICRO_WIN + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - MICRO_WIN);
      const x1 = Math.min(width, x + MICRO_WIN + 1);
      const n = (x1 - x0) * (y1 - y0);
      const mean = box(s1, x0, y0, x1, y1) / n;
      const varr = Math.max(0, box(s2, x0, y0, x1, y1) / n - mean * mean);
      const sd = Math.sqrt(varr);
      out[y * width + x] = relative ? (mean > 0 ? sd / mean : 0) : sd;
    }
  }
  return out;
}

export function bandGrainRatio(px, width, height) {
  const luma = new Float64Array(width * height);
  for (let i = 0; i < width * height; i++)
    luma[i] = 0.2126 * px[i * 3] + 0.7152 * px[i * 3 + 1] + 0.0722 * px[i * 3 + 2];
  const field = localSigma(luma, width, height, false);
  const n = [0, 0];
  const s = [0, 0];
  for (let y = 0; y < height; y++) {
    const off = y % BAND_PX;
    if (off < MICRO_WIN + 4 || off > BAND_PX - (MICRO_WIN + 4)) continue;
    const isB = Math.floor(y / BAND_PX) % 2;
    for (let x = MICRO_WIN; x < width - MICRO_WIN; x++) {
      n[isB]++;
      s[isB] += field[y * width + x];
    }
  }
  const sigmaA = n[0] ? s[0] / n[0] : 0;
  const sigmaB = n[1] ? s[1] / n[1] : 0;
  return {
    sigmaA,
    sigmaB,
    ratio: sigmaA === 0 ? Number.POSITIVE_INFINITY : sigmaB / sigmaA,
    nA: n[0],
    nB: n[1],
  };
}

export function measureTurfContrast({ px, width, height, fields, probes, tint = false }) {
  const acc = {};
  for (const z of [...ZONES, "ALL"])
    acc[z] = { n: 0, worst: {}, worstAt: {}, sumL: 0, sumL2: 0, sumMicro: 0 };
  for (const z of Object.keys(acc))
    for (const p of probes) acc[z].worst[p.name] = Number.POSITIVE_INFINITY;

  const lum = new Float64Array(width * height);
  const luma = new Float64Array(width * height);
  for (let i = 0; i < width * height; i++) {
    let r = px[i * 3];
    let g = px[i * 3 + 1];
    let b = px[i * 3 + 2];
    if (tint) {
      const c = tintPixel(r, g, b);
      r = c[0];
      g = c[1];
      b = c[2];
    }
    lum[i] = relativeLuminance(r, g, b);
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const micro = localSigma(lum, width, height, true);

  const grainField = localSigma(luma, width, height, false);

  const w1 = width + 1;
  const dirty = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = fields.cov[y * width + x] > 0.02 || fields.wear[y * width + x] > 0.05 ? 1 : 0;
      const i = (y + 1) * w1 + (x + 1);
      dirty[i] = v + dirty[i - 1] + dirty[i - w1] - dirty[i - w1 - 1];
    }
  const dirtyIn = (x0, y0, x1, y1) =>
    dirty[y1 * w1 + x1] - dirty[y0 * w1 + x1] - dirty[y1 * w1 + x0] + dirty[y0 * w1 + x0];

  const bandN = [0, 0];
  const bandS = [0, 0];
  const bandL = [0, 0];

  const plateauMicro = [];
  let bladeS = 0;
  let bladeS2 = 0;
  let bladeN = 0;

  for (let y = 0; y < height; y++) {
    const isB = Math.floor(y / BAND_PX) % 2;
    const offEdge = y % BAND_PX;

    const inPlateau = offEdge >= MICRO_WIN + 4 && offEdge <= BAND_PX - (MICRO_WIN + 4);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      let r = px[i];
      let g = px[i + 1];
      let b = px[i + 2];
      if (tint) {
        const c = tintPixel(r, g, b);
        r = c[0];
        g = c[1];
        b = c[2];
      }
      const L = lum[y * width + x];
      const zone = zoneOf(fields.cov[y * width + x], fields.wear[y * width + x], y);
      for (const key of [zone, "ALL"]) {
        const a = acc[key];
        a.n++;
        a.sumL += L;
        a.sumL2 += L * L;
        a.sumMicro += micro[y * width + x];
        for (let p = 0; p < probes.length; p++) {
          const cr = probeContrast(probes[p], L);
          if (cr < a.worst[probes[p].name]) {
            a.worst[probes[p].name] = cr;
            a.worstAt[probes[p].name] = { x, y };
          }
        }
      }
      if (
        inPlateau &&
        x >= MICRO_WIN &&
        x < width - MICRO_WIN &&
        dirtyIn(x - MICRO_WIN, y - MICRO_WIN, x + MICRO_WIN + 1, y + MICRO_WIN + 1) === 0
      ) {
        bandN[isB]++;
        bandS[isB] += grainField[y * width + x];
        bandL[isB] += L;
        plateauMicro.push(micro[y * width + x]);
        if (y > 0 && y < height - 1 && x > 0 && x < width - 1) {
          const d =
            luma[y * width + x] -
            (luma[(y - 1) * width + x] +
              luma[(y + 1) * width + x] +
              luma[y * width + x - 1] +
              luma[y * width + x + 1]) /
              4;
          bladeS += d;
          bladeS2 += d * d;
          bladeN++;
        }
      }
    }
  }

  for (const z of Object.keys(acc)) {
    const a = acc[z];
    if (a.n === 0) {
      a.rms = 0;
      a.micro = 0;
      a.meanL = 0;
      continue;
    }
    a.meanL = a.sumL / a.n;
    const varL = Math.max(0, a.sumL2 / a.n - a.meanL * a.meanL);

    a.rms = Math.sqrt(varL) / a.meanL;
    a.micro = a.sumMicro / a.n;
  }

  const sigmaA = bandN[0] ? bandS[0] / bandN[0] : 0;
  const sigmaB = bandN[1] ? bandS[1] / bandN[1] : 0;

  const meanA = bandN[0] ? bandL[0] / bandN[0] : 0;
  const meanB = bandN[1] ? bandL[1] / bandN[1] : 0;

  plateauMicro.sort((a, b) => a - b);
  const pick = (q) =>
    plateauMicro.length
      ? plateauMicro[Math.min(plateauMicro.length - 1, Math.floor(q * plateauMicro.length))]
      : 0;
  const microMean = plateauMicro.length
    ? plateauMicro.reduce((s, v) => s + v, 0) / plateauMicro.length
    : 0;
  const bladeMean = bladeN ? bladeS / bladeN : 0;

  return {
    zones: acc,

    plateau: {
      microMean,
      microP50: pick(0.5),
      microP99: pick(0.99),
      blade: bladeN ? Math.sqrt(bladeS2 / bladeN - bladeMean * bladeMean) : 0,
      n: plateauMicro.length,
    },
    grain: {
      sigmaA,
      sigmaB,
      ratio: sigmaA === 0 ? Number.POSITIVE_INFINITY : sigmaB / sigmaA,
      nA: bandN[0],
      nB: bandN[1],
    },

    stripe: {
      meanA,
      meanB,
      stepRelative: meanA + meanB > 0 ? Math.abs(meanB - meanA) / ((meanA + meanB) / 2) : 0,
    },
  };
}

export function luminanceField(px, count) {
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++)
    out[i] = relativeLuminance(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]);
  return out;
}

let MASK_PLATEAU_ALPHA = 192;

export const BANDS = 14;
export const BAND_PX = PITCH_H / BANDS;
export function bandOf(y) {
  return Math.min(BANDS - 1, Math.floor(y / BAND_PX));
}

export const FOCUS_FEATHER = 27;
export function focusWeight(y, activeThird) {
  const third = PITCH_H / 3;
  const lo = activeThird * third;
  const hi = lo + third;
  if (y >= lo && y <= hi) return 0;
  const d = y < lo ? lo - y : y - hi;
  return smoothstep(clampUnit(d / FOCUS_FEATHER));
}

export function applyFocusTint(px, width, height, activeThird) {
  for (let y = 0; y < height; y++) {
    const w = focusWeight(y, activeThird);
    if (w <= 0) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const c = tintPixel(px[i], px[i + 1], px[i + 2]);
      px[i] = clamp255(px[i] * (1 - w) + c[0] * w);
      px[i + 1] = clamp255(px[i + 1] * (1 - w) + c[1] * w);
      px[i + 2] = clamp255(px[i + 2] * (1 - w) + c[2] * w);
    }
  }
  return px;
}

export function resampleRgb(src, sw, sh, dw, dh) {
  const out = Buffer.alloc(dw * dh * 3);
  const fx = sw / dw;
  const fy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const y0 = y * fy;
    const y1 = (y + 1) * fy;
    const iy0 = Math.floor(y0);
    const iy1 = Math.min(sh, Math.ceil(y1));
    for (let x = 0; x < dw; x++) {
      const x0 = x * fx;
      const x1 = (x + 1) * fx;
      const ix0 = Math.floor(x0);
      const ix1 = Math.min(sw, Math.ceil(x1));
      let r = 0;
      let g = 0;
      let b = 0;
      let wsum = 0;
      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (wy <= 0) continue;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (wx <= 0) continue;
          const w = wx * wy;
          const i = (sy * sw + sx) * 3;
          r += src[i] * w;
          g += src[i + 1] * w;
          b += src[i + 2] * w;
          wsum += w;
        }
      }
      const o = (y * dw + x) * 3;
      out[o] = clamp255(r / wsum);
      out[o + 1] = clamp255(g / wsum);
      out[o + 2] = clamp255(b / wsum);
    }
  }
  return out;
}
