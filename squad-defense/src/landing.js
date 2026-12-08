// Landing pads for the troop carrier (TC-1). A pad is flat, open and obstacle free: 14 x 9 tiles on one height
// level, with a one tile margin clear of cliffs, ramps and mud, away from spawners, vents, salvage sites, fuel
// tanks, objective sites and the drop and extraction zones, and reachable on foot from the squad's start (so
// it is never an enclosed pocket). The carrier is untouchable while it lands and does not block movement
// afterwards, so nothing here is reserved at run time.
//
//   padCandidates(map)                every valid pad on the map (cached on the map)
//   findLandingZone(map, x, y, opts)  the valid pad nearest to a point: { x, y, w, h, heading }
//   choosePads(map)                   a spread of pads (one near each place, filling the gaps), stored on map.pads
// heading is a unit vector along the pad's long side, pointing from the nearer map edge toward the pad's far end,
// so the carrier can fly in from the edge.

import { FLOOR } from './map.js';

export const PAD = { w: 14, h: 9, margin: 1 };

export function padCandidates(map, size = PAD) {
  if (map._padCand && map._padSize === size) return map._padCand;
  const { w, h, tiles, height } = map, N = w * h;
  const bad = new Uint8Array(N);
  const start = map.drop ?? map.base;
  // reachable on foot
  const reach = new Uint8Array(N);
  if (start) {
    const q = [Math.floor(start.y) * w + Math.floor(start.x)];
    if (tiles[q[0]] === FLOOR) reach[q[0]] = 1;
    for (let i = 0; i < q.length; i++) {
      const k = q[i], x = k % w, y = (k - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx;
        if (!reach[nk] && tiles[nk] === FLOOR) { reach[nk] = 1; q.push(nk); }
      }
    }
  }
  const hazard = new Uint8Array(N); // things the margin must clear
  const stamp = (arr, x, y, r) => {
    for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(h - 1, Math.floor(y + r)); ty++) for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(w - 1, Math.floor(x + r)); tx++) if ((tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 <= r * r) arr[ty * w + tx] = 1;
  };
  for (let k = 0; k < N; k++) {
    if ((map.cliff && map.cliff[k]) || (map.ramp && map.ramp[k]) || (map.mud && map.mud[k])) hazard[k] = 1;
  }
  const solidish = new Uint8Array(N);
  for (let k = 0; k < N; k++) solidish[k] = tiles[k] !== FLOOR || !reach[k] ? 1 : 0;
  for (const t of map.tanks || []) stamp(bad, t.x, t.y, 1.5);
  for (const s of map.spawners || []) stamp(bad, s.x, s.y, 4);
  for (const s of map.salvage || []) stamp(bad, s.x, s.y, 5);
  for (const o of map.objectives || []) stamp(bad, o.x, o.y, 6);
  for (const z of [map.drop, map.extract, map.base]) if (z) stamp(bad, z.x, z.y, 6);
  // dilate hazards by the margin
  const m = size.margin;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!hazard[y * w + x]) continue;
    for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) bad[ny * w + nx] = 1; }
  }
  for (let k = 0; k < N; k++) if (solidish[k]) bad[k] = 1;
  // prefix sums of bad tiles, and of each height level
  const W1 = w + 1;
  const pre = (f) => { const p = new Int32Array(W1 * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[(y + 1) * W1 + x + 1] = f(y * w + x) + p[y * W1 + x + 1] + p[(y + 1) * W1 + x] - p[y * W1 + x]; return p; };
  const sum = (p, x0, y0, x1, y1) => p[y1 * W1 + x1] - p[y0 * W1 + x1] - p[y1 * W1 + x0] + p[y0 * W1 + x0];
  const pBad = pre((k) => bad[k]);
  const maxL = height ? height.reduce((a, b) => (b > a ? b : a), 0) : 0;
  const pL = []; for (let l = 0; l <= maxL; l++) pL.push(pre((k) => ((height ? height[k] : 0) === l ? 1 : 0)));
  const out = [];
  for (const [pw, ph] of [[size.w, size.h], [size.h, size.w]]) {
    for (let y = 1; y + ph <= h - 1; y += 2) for (let x = 1; x + pw <= w - 1; x += 2) {
      if (sum(pBad, x, y, x + pw, y + ph)) continue;
      let flat = false;
      for (let l = 0; l <= maxL && !flat; l++) if (sum(pL[l], x, y, x + pw, y + ph) === pw * ph) flat = true;
      if (!flat) continue;
      out.push({ x: x + pw / 2, y: y + ph / 2, w: pw, h: ph });
    }
  }
  map._padCand = out; map._padSize = size;
  return out;
}

export function findLandingZone(map, x, y, opts = {}) {
  const list = padCandidates(map, opts.size ?? PAD);
  const avoid = opts.avoid || [];
  let best = null, bd = Infinity;
  for (const c of list) {
    if (avoid.some((a) => Math.hypot(a.x - c.x, a.y - c.y) < (opts.apart ?? 16))) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bd) { bd = d; best = c; }
  }
  if (!best) return null;
  // fly-in direction: along the long side, from whichever end is nearer a map edge
  const long = best.w >= best.h ? [1, 0] : [0, 1];
  const toEdge = long[0] ? Math.min(best.x, map.w - best.x) : Math.min(best.y, map.h - best.y);
  const fromLow = long[0] ? best.x <= map.w - best.x : best.y <= map.h - best.y;
  void toEdge;
  return { ...best, heading: fromLow ? long : [-long[0], -long[1]], dist: bd };
}

// a spread of pads: one near each place that matters, then fill the biggest gaps
export function choosePads(map, wanted) {
  const sites = [map.drop ?? map.base, map.extract, ...(map.objectives || []), ...(map.setPieces || []), ...(map.salvage || [])].filter(Boolean);
  const pads = [];
  const add = (x, y) => { const z = findLandingZone(map, x, y, { avoid: pads, apart: 18 }); if (z) pads.push(z); return !!z; };
  for (const s of sites) add(s.x, s.y);
  const want = wanted ?? Math.max(2, Math.round((map.w * map.h) / 3200));
  for (let t = 0; pads.length < want && t < 40; t++) {
    let best = null, bd = -1; // farthest sample point from any pad
    for (let y = 8; y < map.h - 8; y += 6) for (let x = 8; x < map.w - 8; x += 6) {
      const d = Math.min(...pads.map((p) => Math.hypot(p.x - x, p.y - y)), 1e9);
      if (d > bd) { bd = d; best = { x, y }; }
    }
    if (!best || bd < 24 || !add(best.x, best.y)) break;
  }
  map.pads = pads;
  return pads;
}
