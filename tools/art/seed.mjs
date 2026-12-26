export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function hash2(seed, x, y) {
  let h = seed ^ 0x9e3779b9;
  h = Math.imul(h ^ (x + 0x85ebca6b), 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h ^ (y + 0xc2b2ae35), 0x165667b1);
  h ^= h >>> 13;
  h = Math.imul(h ^ (h >>> 7), 0x9e3779b1);
  h ^= h >>> 16;
  return h >>> 0;
}

export function u01(h) {
  return h / 4294967296;
}

export function draw(stream, x, y) {
  return u01(hash2(fnv1a(stream), x, y));
}

export function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clampUnit(t) {
  if (t < 0) return 0;
  if (t > 1) return 1;
  return t;
}

export function clamp255(v) {
  const r = Math.round(v);
  if (Number.isNaN(r))
    throw new TypeError("clamp255: NaN — a silent zero would ship as a black pixel");
  if (r < 0) return 0;
  if (r > 255) return 255;
  return r;
}

export function valueNoise(seed, x, y, cell, size) {
  const period = size / cell;
  const fx = x / cell;
  const fy = y / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = smoothstep(fx - ix);
  const ty = smoothstep(fy - iy);
  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const v00 = u01(hash2(seed, x0, y0));
  const v10 = u01(hash2(seed, x1, y0));
  const v01 = u01(hash2(seed, x0, y1));
  const v11 = u01(hash2(seed, x1, y1));
  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
}

export function valueNoiseAniso(seed, x, y, cellX, cellY, size) {
  const px = size / cellX;
  const py = size / cellY;
  const fx = x / cellX;
  const fy = y / cellY;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = smoothstep(fx - ix);
  const ty = smoothstep(fy - iy);
  const x0 = ((ix % px) + px) % px;
  const y0 = ((iy % py) + py) % py;
  const x1 = (x0 + 1) % px;
  const y1 = (y0 + 1) % py;
  const v00 = u01(hash2(seed, x0, y0));
  const v10 = u01(hash2(seed, x1, y0));
  const v01 = u01(hash2(seed, x0, y1));
  const v11 = u01(hash2(seed, x1, y1));
  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
}

export function fieldNoise(seed, x, y, cell) {
  const fx = x / cell;
  const fy = y / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = smoothstep(fx - ix);
  const ty = smoothstep(fy - iy);
  const v00 = u01(hash2(seed, ix, iy));
  const v10 = u01(hash2(seed, ix + 1, iy));
  const v01 = u01(hash2(seed, ix, iy + 1));
  const v11 = u01(hash2(seed, ix + 1, iy + 1));
  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
}
