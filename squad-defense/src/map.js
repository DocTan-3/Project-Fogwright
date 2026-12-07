// Procedural map from a seed: rock clusters on open ground, a 3x3 base in the middle,
// and three enemy spawn points on different edges. Every spawn is guaranteed a path to the base.

import { makeRng, rand, randInt, shuffled } from './rng.js';
import { RULES } from './config.js';

export const FLOOR = 0;
export const ROCK = 1; // permanent: rock, cliff faces
export const WALL = 2; // destructible: ruins, fences (hp kept in state.wallHp)

export function generateMap(seed, opts = {}) {
  const w = opts.w ?? RULES.mapW;
  const h = opts.h ?? RULES.mapH;
  const r = makeRng(`map:${seed}`);
  const tiles = new Array(w * h).fill(FLOOR);
  const bx = Math.floor(w / 2);
  const by = Math.floor(h / 2);

  // border wall
  for (let x = 0; x < w; x++) { tiles[x] = ROCK; tiles[(h - 1) * w + x] = ROCK; }
  for (let y = 0; y < h; y++) { tiles[y * w] = ROCK; tiles[y * w + w - 1] = ROCK; }

  // rock clusters grown by random walks
  const clusters = Math.round((w * h) / 70) + randInt(r, 8);
  for (let c = 0; c < clusters; c++) {
    let x = 2 + randInt(r, w - 4);
    let y = 2 + randInt(r, h - 4);
    const size = 3 + randInt(r, 12);
    for (let i = 0; i < size; i++) {
      tiles[y * w + x] = ROCK;
      const d = randInt(r, 4);
      x = Math.min(w - 2, Math.max(1, x + (d === 0 ? 1 : d === 1 ? -1 : 0)));
      y = Math.min(h - 2, Math.max(1, y + (d === 2 ? 1 : d === 3 ? -1 : 0)));
    }
  }

  // clear a ring around the base
  clearDisc(tiles, w, h, bx, by, 5.5);

  // spawns along every edge bugs can actually walk in from: a spawn goes every ~10 tiles of edge, only on
  // open ground that is connected to the base (a blocked stretch of edge simply gets none, so no bug
  // ever starts somewhere it cannot leave). Each spawn also needs a one-tile clear ring.
  const comp = new Uint8Array(w * h);
  { const q = [by * w + bx]; comp[q[0]] = 1;
    for (let i = 0; i < q.length; i++) { const k = q[i], x = k % w, y = (k - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + dy) * w + x + dx; if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h || comp[nk] || tiles[nk] !== FLOOR) continue; comp[nk] = 1; q.push(nk); } } }
  const roomy = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!comp[(y + j) * w + x + i]) return false; return true; };
  const GAP = 10;
  const spawns = [];
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const len = side === 'top' || side === 'bottom' ? w : h;
    for (let c = GAP / 2; c < len - 2; c += GAP) {
      let found = null;
      for (let off = 0; off <= GAP / 2 - 1 && !found; off++) for (const sgn of [1, -1]) {
        const t = Math.round(c + sgn * off);
        if (t < 3 || t > len - 4) continue;
        const x = side === 'left' ? 1 : side === 'right' ? w - 2 : t, y = side === 'top' ? 1 : side === 'bottom' ? h - 2 : t;
        const ix = side === 'left' ? 2 : side === 'right' ? w - 3 : x, iy = side === 'top' ? 2 : side === 'bottom' ? h - 3 : y; // one tile in from the border
        if (comp[iy * w + ix] && roomy(ix, iy)) { found = { x: ix, y: iy }; break; }
      }
      if (found) spawns.push({ x: found.x + 0.5, y: found.y + 0.5, side });
    }
  }
  if (!spawns.length) { // a sealed-in base (should not happen): fall back to one carved corridor from the left edge
    const y = 3 + randInt(r, h - 6);
    spawns.push({ x: 1.5, y: y + 0.5, side: 'left' });
    clearDisc(tiles, w, h, 1, y, 2.2);
  }
  const map = { w, h, tiles, base: { x: bx + 0.5, y: by + 0.5 }, spawns, seed: String(seed) };
  for (const s of spawns) if (!reachable(map, Math.floor(s.x), Math.floor(s.y), bx, by)) carve(map, r, Math.floor(s.x), Math.floor(s.y), bx, by);
  // extraction landing zone: open ground 9-14 tiles from the base, away from the spawns
  let ex = null;
  for (let tries = 0; tries < 400 && !ex; tries++) {
    const x = 3 + randInt(r, w - 6), y = 3 + randInt(r, h - 6);
    const d = Math.hypot(x - bx, y - by);
    if (d < 9 || d > 14) continue;
    if (spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 8)) continue;
    ex = { x, y };
  }
  ex = ex || { x: bx, y: Math.max(3, by - 10) };
  clearDisc(tiles, w, h, ex.x, ex.y, 2.6);
  map.extract = { x: ex.x + 0.5, y: ex.y + 0.5 };
  if (!reachable(map, ex.x, ex.y, bx, by)) carve(map, r, ex.x, ex.y, bx, by);
  buildFine(map);
  return map;
}

function clearDisc(tiles, w, h, cx, cy, rad) {
  for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
    for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) tiles[y * w + x] = FLOOR;
    }
  }
}

// Solid = blocks movement, shots and sight (rock, cliff or wall). Outside the map is solid.
export function isRock(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  return map.tiles[ty * map.w + tx] !== FLOOR;
}

// Hard = can never be broken (rock, cliff, outside the map). Walls are solid but not hard.
export function isHard(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  return map.tiles[ty * map.w + tx] === ROCK;
}

// Terrain height level of a tile (0 on maps without terrain). A hook for later high-ground rules.
export function heightAt(map, x, y) {
  if (!map.height) return 0;
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return 0;
  if (map.fineLvl) return map.fineLvl[Math.floor(y * FS) * map.w * FS + Math.floor(x * FS)]; // smooth contours
  return map.height[ty * map.w + tx];
}

// ---- Fine mask ------------------------------------------------------------------------
// The tile grid is the coarse layer (generation, pathing, building). What units and shots collide with, and
// what the client draws, is the fine mask: FS x FS cells per tile, shaped organically from the tiles by
// buildFine(). Code 0 = open, 1 = rock, 2 + level - 1... i.e. 1 + level for a cliff of that height level.
// Every open tile keeps a clear core and clear links to its open neighbours (so a path the tiles allow is
// always walkable), every solid tile keeps a solid core and links (so cliffs never get gaps).
export const FS = 4;

export function buildFine(map) {
  const { w, h } = map;
  const FW = w * FS, FH = h * FS;
  const hasBand = !!map.band;
  if (hasBand) map.rampF = new Uint8Array(FW * FH);
  // with a contour band, cliff tiles get their shape from the band; only outcrops and the border are smoothed from tiles
  const solidT = (x, y) => x < 0 || y < 0 || x >= w || y >= h || (map.tiles[y * w + x] === ROCK && !(hasBand && map.cliff && map.cliff[y * w + x] === 1));
  const codeOf = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 1;
    const k = y * w + x;
    return map.cliff && map.cliff[k] === 1 ? 1 + map.height[k] : 1;
  };
  // 1. smooth field of the solid tiles plus organic noise
  const a = new Float32Array(FW * FH);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solidT(x, y)) for (let j = 0; j < FS; j++) a.fill(1, (y * FS + j) * FW + x * FS, (y * FS + j) * FW + x * FS + FS);
  const t = new Float32Array(a.length);
  const R = 2;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < FH; y++) {
      const o = y * FW; let sum = 0;
      for (let x = -R; x <= R; x++) sum += a[o + Math.min(FW - 1, Math.max(0, x))];
      for (let x = 0; x < FW; x++) { t[o + x] = sum / (2 * R + 1); sum += a[o + Math.min(FW - 1, x + R + 1)] - a[o + Math.max(0, x - R)]; }
    }
    for (let x = 0; x < FW; x++) {
      let sum = 0;
      for (let y = -R; y <= R; y++) sum += t[Math.min(FH - 1, Math.max(0, y)) * FW + x];
      for (let y = 0; y < FH; y++) { a[y * FW + x] = sum / (2 * R + 1); sum += t[Math.min(FH - 1, y + R + 1) * FW + x] - t[Math.max(0, y - R) * FW + x]; }
    }
  }
  const sd = hashSeed(map.seed);
  const vn = (sdv, x, y, cell) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const p00 = hashCell(sdv, gx, gy), p10 = hashCell(sdv, gx + 1, gy), p01 = hashCell(sdv, gx, gy + 1), p11 = hashCell(sdv, gx + 1, gy + 1);
    const top = p00 + (p10 - p00) * sx;
    return top + (p01 + (p11 - p01) * sx - top) * sy;
  };
  const fine = new Uint8Array(FW * FH);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const n = 0.65 * vn(sd + 11, x, y, FS * 2.6) + 0.35 * vn(sd + 12, x, y, FS * 1.1);
    if (a[y * FW + x] + (n - 0.5) * 0.4 > 0.5) fine[y * FW + x] = 1;
  }
  const fill = (x0, y0, x1, y1, v) => { // cell box in tile units, half open
    const ax = Math.max(0, Math.round(x0 * FS)), bx = Math.min(FW, Math.round(x1 * FS));
    const ay = Math.max(0, Math.round(y0 * FS)), by = Math.min(FH, Math.round(y1 * FS));
    for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) fine[y * FW + x] = v;
  };
  const SC = 0.3, OC = 0.38; // solid core and open core half widths (tiles)
  // 2. solid cores, links, and the diagonal pinch fill
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solidT(x, y)) continue;
    fill(x + 0.5 - SC, y + 0.5 - SC, x + 0.5 + SC, y + 0.5 + SC, 1);
    if (x + 1 < w && solidT(x + 1, y)) fill(x + 0.5, y + 0.5 - SC, x + 1.5, y + 0.5 + SC, 1);
    if (y + 1 < h && solidT(x, y + 1)) fill(x + 0.5 - SC, y + 0.5, x + 0.5 + SC, y + 1.5, 1);
  }
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
    const a1 = solidT(x, y), b1 = solidT(x + 1, y), c1 = solidT(x, y + 1), d1 = solidT(x + 1, y + 1);
    if ((a1 && d1 && !b1 && !c1) || (b1 && c1 && !a1 && !d1)) fill(x + 1 - 0.3, y + 1 - 0.3, x + 1 + 0.3, y + 1 + 0.3, 1);
  }
  // 3. open cores and links win: a walkable tile path is never closed
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (solidT(x, y)) continue;
    fill(x + 0.5 - OC, y + 0.5 - OC, x + 0.5 + OC, y + 0.5 + OC, 0);
    if (x + 1 < w && !solidT(x + 1, y)) fill(x + 0.5, y + 0.5 - OC, x + 1.5, y + 0.5 + OC, 0);
    if (y + 1 < h && !solidT(x, y + 1)) fill(x + 0.5 - OC, y + 0.5, x + 0.5 + OC, y + 1.5, 0);
  }
  // 4. the border stays solid
  fill(0, 0, w, 1, 1); fill(0, h - 1, w, h, 1); fill(0, 0, 1, h, 1); fill(w - 1, 0, w, h, 1);
  // 4b. the contour band: cliff cells shaped by the terrain levels, trimmed off open tiles, cut through by ramps
  const bandCode = hasBand ? new Uint8Array(FW * FH) : null;
  if (hasBand) {
    for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
      const bc = map.band[cy * FW + cx];
      if (!bc) continue;
      if (map.tiles[Math.floor(cy / FS) * w + Math.floor(cx / FS)] === ROCK) bandCode[cy * FW + cx] = bc;
      else map.rampF[cy * FW + cx] = 1; // band cut open by a tunnel or ramp: a way between levels
    }
    for (const q of map.ramps ?? []) { // a gate through the band: an oriented slab around the ramp
      const dx = q.down[0], dy = q.down[1];
      for (let ty = Math.floor(q.y) - 4; ty <= Math.floor(q.y) + 4; ty++) for (let tx = Math.floor(q.x) - 4; tx <= Math.floor(q.x) + 4; tx++) for (let j = 0; j < FS; j++) for (let i = 0; i < FS; i++) {
        const cx = tx * FS + i, cy = ty * FS + j;
        if (cx < 0 || cy < 0 || cx >= FW || cy >= FH) continue;
        const ex = (cx + 0.5) / FS - q.x, ey = (cy + 0.5) / FS - q.y;
        const aa = ex * dx + ey * dy, bb = -ex * dy + ey * dx;
        if (Math.abs(aa) <= 2.0 && Math.abs(bb) <= 1.3) { bandCode[cy * FW + cx] = 0; if (map.rampF) map.rampF[cy * FW + cx] = 1; }
      }
    }
  }
  // 5. classify each solid cell by the nearest solid tile: rock (1) or a cliff of some level (1 + level)
  for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
    if (!fine[cy * FW + cx]) continue;
    const px = (cx + 0.5) / FS, py = (cy + 0.5) / FS, tx = Math.floor(px), ty = Math.floor(py);
    let best = 9, code = 1;
    if (hasBand) { fine[cy * FW + cx] = 1; continue; }
    for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) {
      if (!solidT(i, j)) continue;
      const dd = Math.hypot(Math.max(i - px, 0, px - (i + 1)), Math.max(j - py, 0, py - (j + 1)));
      if (dd < best - 1e-9) { best = dd; code = codeOf(i, j); }
    }
    fine[cy * FW + cx] = code;
  }
  if (hasBand) for (let i = 0; i < fine.length; i++) if (bandCode[i]) fine[i] = bandCode[i];
  map.fine = fine;
  return fine;
}

function hashSeed(seed) { let hh = 2166136261; const str = String(seed ?? ''); for (let i = 0; i < str.length; i++) hh = Math.imul(hh ^ str.charCodeAt(i), 16777619); return hh >>> 0; }

// the fine cell code at a world point (0 open, 1 rock, 1 + level for a cliff); outside the map is rock
export function fineAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return 1;
  if (!map.fine) return isRock(map, Math.floor(x), Math.floor(y)) ? (map.cliff && map.cliff[Math.floor(y) * map.w + Math.floor(x)] ? 1 + map.height[Math.floor(y) * map.w + Math.floor(x)] : 1) : 0;
  return map.fine[Math.floor(y * FS) * map.w * FS + Math.floor(x * FS)];
}

// Does this point stop walking (rock, cliff or a wall)?
export function solidAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  if (!map.fine) return isRock(map, Math.floor(x), Math.floor(y));
  return map.fine[Math.floor(y * FS) * map.w * FS + Math.floor(x * FS)] !== 0 || map.tiles[Math.floor(y) * map.w + Math.floor(x)] === WALL;
}

// Can something with body radius r walk the straight line from a to b? Same height level the whole way and
// nothing solid within r of the line. For patrol legs and other straight-line movers, which do not use the flow field.
export function walkClear(map, ax, ay, bx, by, r = 0.35) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, n = Math.ceil(len / 0.25), lvl = heightAt(map, ax, ay);
  for (let i = 0; i <= n; i++) {
    const x = ax + (dx * i) / n, y = ay + (dy * i) / n;
    if (heightAt(map, x, y) !== lvl) return false;
    for (const o of [-r, 0, r]) if (solidAt(map, x + nx * o, y + ny * o)) return false;
  }
  return true;
}

// does a shot flying at height level `lvl` stop at this point?
export function blocksShotAt(map, x, y, lvl) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  if (map.tiles[Math.floor(y) * map.w + Math.floor(x)] === WALL) return true;
  const c = fineAt(map, x, y);
  return c === 1 || (c > 1 && c - 1 > lvl);
}

export function reachable(map, sx, sy, tx, ty) {
  const { w, h } = map;
  const seen = new Uint8Array(w * h);
  const q = [sy * w + sx];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const k = q[i];
    const x = k % w, y = (k - x) / w;
    if (x === tx && y === ty) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isRock(map, nx, ny)) continue;
      const nk = ny * w + nx;
      if (!seen[nk]) { seen[nk] = 1; q.push(nk); }
    }
  }
  return false;
}

export function carve(map, r, x, y, tx, ty) {
  let guard = 0;
  while ((x !== tx || y !== ty) && guard++ < 1000) {
    map.tiles[y * map.w + x] = FLOOR;
    if (y + 1 < map.h - 1) map.tiles[(y + 1) * map.w + x] = FLOOR; // 2 wide
    const goX = rand(r) < Math.abs(tx - x) / (Math.abs(tx - x) + Math.abs(ty - y));
    if (goX) x += Math.sign(tx - x); else y += Math.sign(ty - y);
  }
}

// Deterministic hash of a lattice cell to [0, 1), for noise and per-tile variation.
export function hashCell(seed, ix, iy) {
  let h = (seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---- Ledge fire -----------------------------------------------------------------------
// A cliff tile (map.cliff) still stops walking, but shots and sight may cross it when the shooter
// or the target stands at least as high as the cliff. Outcrops, walls and ruins block as always.

// does a shot flying at height level `lvl` stop in this tile? (tile level; units and shots use blocksShotAt)
export function blocksShot(map, tx, ty, lvl) {
  if (!isRock(map, tx, ty)) return false;
  const k = ty * map.w + tx;
  return !(map.cliff && map.cliff[k] && map.height[k] <= lvl);
}

// true when a line from a to b is clear for fire and sight (not for walking)
export function fireClear(map, ax, ay, bx, by) {
  const top = Math.max(heightAt(map, ax, ay), heightAt(map, bx, by));
  const dx = bx - ax, dy = by - ay;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.25);
  for (let i = 1; i < n; i++) {
    if (blocksShotAt(map, ax + (dx * i) / n, ay + (dy * i) / n, top)) return false;
  }
  return true;
}
