// Landforms: the big shapes of an operation map. The old generator made one rolling noise field; this adds a
// macro layer on top so a large map has regions with their own character:
//
//   field    wide open ground, almost flat (room for a big battle, long sightlines)
//   rolling  the old terrain: low hills and shallow basins (the "valley" feel between the big shapes)
//   mesa     highlands: a broad flat plateau with cliffs all round (fortress ground)
//   range    mountain ranges: ridged high ground, the tallest peaks are impassable rock (massif)
//   canyon   a river-like gorge cut down to the lowest level through a mesa or a range, ~11+ tiles wide
//
// The pass only reshapes the noise field the generator already cuts into height levels, so everything after it
// (ledge spacing of 7 tiles, cliffs, designed ramps, biomes, landing pads, connectivity) works unchanged. It
// uses its own seeded streams, so it never disturbs the random numbers the rest of the generator draws.
//
// Feature size follows the map: U is about a quarter of the short side, so a 144 x 108 map gets one or two big
// shapes and a 400 x 300 map gets a whole continent's worth.

import { makeRng } from './rng.js';
import { hashCell } from './map.js';

export const ZONES = ['field', 'rolling', 'mesa', 'range', 'canyon'];
export const Z = { field: 0, rolling: 1, mesa: 2, range: 3, canyon: 4 };

export function vnoise(sd, x, y, cell) { // smooth value noise, 0..1
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = x / cell - gx, fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (ix, iy) => hashCell(sd, ix, iy);
  const a = v(gx, gy) + (v(gx + 1, gy) - v(gx, gy)) * sx;
  const b = v(gx, gy + 1) + (v(gx + 1, gy + 1) - v(gx, gy + 1)) * sx;
  return a + (b - a) * sy;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => a + (b - a) * t;

export const featureSize = (w, h) => Math.max(26, Math.min(84, Math.min(w, h) / 4.2));

// Reshape noiseF (FW x FH cells, FS per tile) in place. Returns per-tile { zone, massif }.
export function applyLandforms(seed, w, h, FS, noiseF, FW, FH, opts = {}) {
  const s1 = makeRng(`landzone:${seed}`).s, s2 = makeRng(`landcany:${seed}`).s, s3 = makeRng(`landridge:${seed}`).s, s4 = makeRng(`landwide:${seed}`).s;
  const U = opts.U ?? featureSize(w, h);
  const strength = opts.strength ?? 1;
  const N = w * h;
  // per-tile weights, sampled at tile centres and interpolated to the fine grid below
  const fw = new Float32Array(N), mw = new Float32Array(N), rw = new Float32Array(N), cw = new Float32Array(N), pk = new Float32Array(N), ridge = new Float32Array(N);
  const zone = new Uint8Array(N), massif = new Uint8Array(N);
  const cellZ = U * 1.7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, px = x + 0.5, py = y + 0.5;
    // region selector: two octaves, stretched so the whole range is used (value noise clusters near the middle)
    let z = 0.65 * vnoise(s1, px, py, cellZ) + 0.35 * vnoise(s1 ^ 0x2545f491, px, py, cellZ * 0.5);
    z = Math.min(1, Math.max(0, (z - 0.5) * 2.6 + 0.5));
    fw[k] = sstep(0.42, 0.27, z); // low z: open field
    mw[k] = sstep(0.5, 0.62, z) * sstep(0.88, 0.76, z); // middle-high: mesa
    rw[k] = sstep(0.76, 0.88, z); // high: mountain range
    // ridged noise for mountain crests, 1 at the crest line
    const r1 = 1 - Math.abs(2 * vnoise(s3, px, py, U * 0.7) - 1), r2 = 1 - Math.abs(2 * vnoise(s3 ^ 0x9e3779b9, px, py, U * 0.33) - 1);
    ridge[k] = Math.pow(0.7 * r1 + 0.3 * r2, 1.4);
    pk[k] = ridge[k];
    // canyon: distance (in tiles) to the zero-line of a smooth noise, from the value over the local gradient
    const c = U * 1.15, e = 1.5;
    const v0 = vnoise(s2, px, py, c), vx = vnoise(s2, px + e, py, c) - vnoise(s2, px - e, py, c), vy = vnoise(s2, px, py + e, c) - vnoise(s2, px, py - e, c);
    const grad = Math.hypot(vx, vy) / (2 * e) + 1e-4;
    const d = Math.abs(v0 - 0.5) / grad; // tiles to the crease
    const half = 5.6 + 2.6 * vnoise(s4, px, py, U * 0.9); // half width varies along the canyon
    cw[k] = sstep(half + 1.5, half - 1.5, d) * (d < 40 ? 1 : 0);
  }
  const bil = (a, x, y) => { // bilinear sample of a per-tile array at tile coordinates
    const fx = Math.min(w - 1.001, Math.max(0, x - 0.5)), fy = Math.min(h - 1.001, Math.max(0, y - 0.5));
    const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i = y0 * w + x0;
    return (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + w] * (1 - tx) + a[i + w + 1] * tx) * ty;
  };
  for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
    const x = (cx + 0.5) / FS, y = (cy + 0.5) / FS, i = cy * FW + cx;
    let n = noiseF[i];
    const f = bil(fw, x, y) * strength, m = bil(mw, x, y) * strength, r = bil(rw, x, y) * strength;
    // open field: pulled flat onto the lowest level (a faint swell of the original relief stays)
    n = mixv(n, 0.2 + (n - 0.5) * 0.12, f * 0.92);
    // mesa: a broad flat plateau at level 2
    n = mixv(n, 0.665 + (n - 0.5) * 0.1, m * 0.9);
    // mountain range: ridged relief, high overall
    const rg = bil(ridge, x, y);
    n = mixv(n, 0.14 + 0.84 * rg + (n - 0.5) * 0.15, r * 0.95);
    // canyon: cut down to the lowest ground through mesas and ranges only
    const can = bil(cw, x, y) * Math.min(1, (m + r) * 1.6) * strength;
    if (can > 0) n = mixv(n, 0.12, Math.min(1, can));
    noiseF[i] = n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    const dom = Math.max(fw[k], mw[k], rw[k]);
    let zn = Z.rolling;
    if (cw[k] > 0.5 && mw[k] + rw[k] > 0.3) zn = Z.canyon;
    else if (rw[k] > 0.45 && rw[k] >= mw[k] && rw[k] >= fw[k]) zn = Z.range;
    else if (mw[k] > 0.45 && mw[k] >= fw[k]) zn = Z.mesa;
    else if (fw[k] > 0.5 && fw[k] >= dom - 1e-6) zn = Z.field;
    zone[k] = zn;
    // the very tallest part of a range is impassable rock
    if (rw[k] > 0.5 && pk[k] > 0.74 && zn !== Z.canyon) massif[k] = 1;
  }
  return { zone, massif, U };
}
