// Tile maps. Carried over from Squad Defense's map.js (tile codes, isRock/isHard, reachable, carve,
// hashCell, line-of-sight raycast) and landforms.js (value noise), trimmed to a flat world with
// trees, doors and buildable walls.
//
// Tile codes: FLOOR open ground, ROCK permanent (boulders, pumps, shelving), WALL breakable (built
// walls and building walls), TREE choppable (blocks walking, not sight), DOOR (colonists pass,
// zombies must break it).

import { rand } from './rng.js';

export const FLOOR = 0;
export const ROCK = 1;
export const WALL = 2;
export const TREE = 3;
export const DOOR = 4;

// codes nothing can ever walk through or break (pathing skips them)
export const HARD = [0, 1, 0, 1, 0];

export function makeMap(id, w, h) {
  return { id, w, h, tiles: new Array(w * h).fill(FLOOR), floor: new Array(w * h).fill(0), hp: {}, nodes: [], structs: [], spawns: [], exit: null, nextId: 1 };
}

export const idx = (map, tx, ty) => ty * map.w + tx;
export const inside = (map, tx, ty) => tx >= 0 && ty >= 0 && tx < map.w && ty < map.h;
export function tileAt(map, tx, ty) { return inside(map, tx, ty) ? map.tiles[ty * map.w + tx] : ROCK; }

// Solid = blocks walking for a colonist (anything but open ground and doors). Outside the map is solid.
export function isRock(map, tx, ty) {
  const t = tileAt(map, tx, ty);
  return t !== FLOOR && t !== DOOR;
}

// Hard = can never be broken (rock, trees, outside the map). Walls and doors are solid but not hard.
export function isHard(map, tx, ty) {
  return !!HARD[tileAt(map, tx, ty)];
}

export function blocksSight(map, tx, ty) {
  const t = tileAt(map, tx, ty);
  return t === ROCK || t === WALL || t === DOOR;
}

export function walkable(map, tx, ty) {
  const t = tileAt(map, tx, ty);
  return t === FLOOR || t === DOOR;
}

// true when sight is clear from a to b (sampled every quarter tile; the end tiles never block)
export function clearLine(map, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.25);
  const ex = Math.floor(bx), ey = Math.floor(by), sx = Math.floor(ax), sy = Math.floor(ay);
  for (let i = 1; i < n; i++) {
    const tx = Math.floor(ax + (dx * i) / n), ty = Math.floor(ay + (dy * i) / n);
    if ((tx === ex && ty === ey) || (tx === sx && ty === sy)) continue;
    if (blocksSight(map, tx, ty)) return false;
  }
  return true;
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
      if (!walkable(map, nx, ny)) continue;
      const nk = ny * w + nx;
      if (!seen[nk]) { seen[nk] = 1; q.push(nk); }
    }
  }
  return false;
}

export function carve(map, r, x, y, tx, ty) {
  let guard = 0;
  while ((x !== tx || y !== ty) && guard++ < 1000) {
    if (map.tiles[y * map.w + x] !== DOOR) map.tiles[y * map.w + x] = FLOOR;
    if (x + 1 < map.w && map.tiles[y * map.w + x + 1] === TREE) map.tiles[y * map.w + x + 1] = FLOOR; // 2 wide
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

export function vnoise(sd, x, y, cell) { // smooth value noise, 0..1
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = x / cell - gx, fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (ix, iy) => hashCell(sd, ix, iy);
  const a = v(gx, gy) + (v(gx + 1, gy) - v(gx, gy)) * sx;
  const b = v(gx, gy + 1) + (v(gx + 1, gy + 1) - v(gx, gy + 1)) * sx;
  return a + (b - a) * sy;
}

// nearest walkable tile to (tx, ty), searching outward in rings
export function nearestWalkable(map, tx, ty, maxR = 6) {
  if (walkable(map, tx, ty)) return { tx, ty };
  for (let r = 1; r <= maxR; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    if (walkable(map, tx + i, ty + j)) return { tx: tx + i, ty: ty + j };
  }
  return null;
}
