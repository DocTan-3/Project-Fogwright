// Farhallow plan v3 (docs/settlements/farhallow.md, tools/map/farhallow_plan.py), in game metres.
// Plan space: 140 x 110 m, y down (south). World: x = px - 64, z = py - 50 (the well is the origin, the gate is north).
import { rng } from './util.js';
export const W = (px, py) => [px - 64, py - 50];
const pts = (a) => a.map(([x, y]) => W(x, y));

export const COAST = pts([[55, 110], [62, 96], [74, 88], [86, 84], [96, 76], [104, 64], [112, 58], [124, 56], [140, 52], [150, 52], [150, 120], [55, 120]]);
export const ROADS = [
  { n: 'gate road', w: 4.2, p: pts([[62, -6], [62, 4], [60, 14], [58, 26], [60, 40], [64, 50]]) },
  { n: 'harbour road', w: 3.6, p: pts([[64, 50], [72, 58], [80, 66], [84, 74], [86, 80]]) },
  { n: 'west road', w: 3.0, p: pts([[64, 50], [58, 54], [46, 60], [36, 64]]) },
  { n: 'rise road', w: 2.8, p: pts([[64, 50], [76, 45], [90, 38.5], [101, 31], [104.5, 25.5]]) },
  { n: 'shore lane', w: 2.2, p: pts([[80, 66], [72, 71], [64, 77], [54, 82.5]]) },
  { n: 'field lane', w: 2.2, p: pts([[58.3, 28], [50, 28], [38, 27]]) },
  { n: 'farm lane', w: 2.0, p: pts([[46, 60], [40, 52], [37, 45.5], [31.5, 44.5]]) },
  { n: 'salt path', w: 1.8, p: pts([[84, 41.3], [95, 46], [101, 46.5]]) },
];
export const SQUARE = { c: W(64, 50), r: 8.2 };
export const PALISADE = [pts([[10, 8], [40, 6], [60, 4]]), pts([[64, 4], [92, 6], [114, 13], [121, 40]]), pts([[10, 8], [6, 40], [8, 70], [20, 92]])];
export const GATE = { c: W(62, 4), half: 2 };
export const FIELD = { x0: 14 - 64, z0: 14 - 50, x1: 37 - 64, z1: 34 - 50 };
export const PLOTS = { x0: 16 - 64, z0: 38 - 50, x1: 30 - 64, z1: 46 - 50 };
export const SEAWALL = pts([[80, 82], [92, 76], [100, 70], [106, 62]]);
export const BREAKWATER = pts([[106, 62], [116, 64], [126, 70], [132, 80]]);
export const LIGHTHOUSE = W(132.5, 80.5);
export const PIER = { a: W(87.5, 81), len: 19 };

// Buildings: [type, plan x, plan y, plan angle, w, d, name], placed by the plan script (clash-checked there).
export const BUILDINGS = [
  ['inn', 47.8, 36.6, 1.429, 12, 16, 'The Gull & Lantern'],
  ['merchant_house_small', 93.72, 25.19, 2.543, 10, 12, "Harbour master's house"],
  ['merchant_house', 74.96, 33.46, 2.707, 14, 16, 'Dunmore house'],
  ['merrith_shrine', 107.3, 20.3, -2.58, 5, 5, 'Shrine of Merrith'],
  ['workshop', 84.87, 59.13, 3.927, 10, 10, 'Smithy'],
  ['smokehouse', 92, 67, -2.21, 6, 6, 'Smokehouse'],
  ['store', 78.01, 74.99, 1.107, 8, 6, 'Salt house and fish store'],
  ['boat_shed', 72, 84, -0.58, 8, 6, "Boatwright's shed"],
  ['salt_works', 104.5, 52.5, -0.64, 6, 9, 'Salt-boiling hut'],
  ['cottage', 70.12, 64.98, 2.583, 6, 8, "Net-mender's cottage"],
  ['cottage', 61.14, 71.52, 2.498, 6, 8, "Fishers' cottage"],
  ['cottage', 52.54, 76.34, 2.639, 6, 8, "Fishers' cottage"],
  ['cottage', 56.94, 87.84, 5.78, 6, 8, "Fishers' cottage"],
  ['granary', 54.29, 11.46, 1.768, 8, 6, 'Granary'],
  ['guard_post', 65.81, 10.96, 4.91, 4, 4, 'Guard post'],
  ['farmstead', 33.19, 55.97, 2.761, 12, 12, 'Farmstead'],
  ['cottage', 41.86, 68.66, 5.903, 6, 8, 'Farming cottage'],
  ['hen_house', 34, 38.5, 3.14, 4, 7, 'Hen house and goat pen'],
  ['street_house', 41.32, 20.15, -3.058, 6, 10, 'Old street house'],
];

// ---------- ground ----------
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
}
const inPoly = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
export function shoreDist(x, z) { // > 0 is seaward; signed distance to the coast line
  let d = 1e9; for (let i = 0; i < COAST.length - 1; i++) d = Math.min(d, segDist(x, z, COAST[i], COAST[i + 1]));
  d = Math.min(d, segDist(x, z, COAST[COAST.length - 1], COAST[0]));
  return inPoly(x, z, COAST) ? d : -d;
}
// Distance to the nearest worn way, measured from the edge of its bare strip (negative inside a road).
export function pathDist(x, z) {
  let d = Math.hypot(x - SQUARE.c[0], z - SQUARE.c[1]) - SQUARE.r + 1.1;
  for (const r of ROADS) for (let i = 0; i < r.p.length - 1; i++) d = Math.min(d, segDist(x, z, r.p[i], r.p[i + 1]) - (r.w / 2 - 1.1));
  return d;
}
const r0 = rng(99), bumps = Array.from({ length: 40 }, () => [r0() * 150 - 70, r0() * 120 - 55, 4 + r0() * 8, (r0() - 0.5) * 0.7]);
const RISE = W(101, 24);
export const SIZE = 190, CENTER = [8, 6];
export function heightAt(x, z) {
  let h = 0; for (const [bx, bz, rad, amp] of bumps) h += amp * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (rad * rad));
  const core = Math.hypot((x - 2) / 40, (z + 2) / 30); h *= sstep(0.4, 1.2, core) * 0.9 + 0.1;       // flat in the village core
  const dx = (x - RISE[0]) / 46, dz = (z - RISE[1]) / 34; h += 5.5 * Math.exp(-(dx * dx + dz * dz) * 1.3);
  h += Math.max(0, -z - 44) * 0.1;                                                                  // hills behind the gate
  h -= sstep(-2, 6, shoreDist(x, z)) * 1.8;
  return h;
}
// Extra ground colour: fields, plots, the square's cobbles.
export function paint(x, z, c, noise) {
  const f = x > FIELD.x0 && x < FIELD.x1 && z > FIELD.z0 && z < FIELD.z1, v = x > PLOTS.x0 && x < PLOTS.x1 && z > PLOTS.z0 && z < PLOTS.z1;
  if (f) { const fur = Math.sin(z * 2.2) * 0.5 + 0.5; c.setRGB(0.44 + fur * 0.05, 0.36 + fur * 0.04, 0.2); }
  else if (v) { const row = Math.sin(x * 2.6) * 0.5 + 0.5; c.setRGB(0.28, 0.27 + row * 0.1, 0.17); }
  else { // the square's cobbles: darker, with a broken edge so it does not read as a bright disc
    const rr = SQUARE.r + noise * 0.9 + Math.sin(Math.atan2(z - SQUARE.c[1], x - SQUARE.c[0]) * 7) * 0.5, d = Math.hypot(x - SQUARE.c[0], z - SQUARE.c[1]);
    if (d < rr) c.lerp(new c.constructor(0.17, 0.155, 0.13), (0.45 + noise * 0.1) * sstep(rr, rr - 2.2, d));
  }
}
