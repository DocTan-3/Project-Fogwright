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

  // spawns on three different edges
  const sides = shuffled(r, ['left', 'right', 'top', 'bottom']).slice(0, 3);
  const spawns = sides.map((side) => {
    let x, y;
    if (side === 'left') { x = 1; y = 3 + randInt(r, h - 6); }
    else if (side === 'right') { x = w - 2; y = 3 + randInt(r, h - 6); }
    else if (side === 'top') { y = 1; x = 3 + randInt(r, w - 6); }
    else { y = h - 2; x = 3 + randInt(r, w - 6); }
    clearDisc(tiles, w, h, x, y, 2.2);
    return { x: x + 0.5, y: y + 0.5, side };
  });

  const map = { w, h, tiles, base: { x: bx + 0.5, y: by + 0.5 }, spawns, seed: String(seed) };
  // guarantee connectivity: carve a wobbly corridor from any spawn that cannot reach the base
  for (const s of spawns) {
    if (!reachable(map, Math.floor(s.x), Math.floor(s.y), bx, by)) carve(map, r, Math.floor(s.x), Math.floor(s.y), bx, by);
  }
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
  return map.height[ty * map.w + tx];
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

// does a shot flying at height level `lvl` stop in this tile?
export function blocksShot(map, tx, ty, lvl) {
  if (!isRock(map, tx, ty)) return false;
  const k = ty * map.w + tx;
  return !(map.cliff && map.cliff[k] && map.height[k] <= lvl);
}

// true when a line from a to b is clear for fire and sight (not for walking)
export function fireClear(map, ax, ay, bx, by) {
  const top = Math.max(heightAt(map, ax, ay), heightAt(map, bx, by));
  const dx = bx - ax, dy = by - ay;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.5);
  for (let i = 1; i < n; i++) {
    if (blocksShot(map, Math.floor(ax + (dx * i) / n), Math.floor(ay + (dy * i) / n), top)) return false;
  }
  return true;
}
