// Flow-field pathing, carried over from Squad Defense: Dijkstra outward over the tile grid.
// Zombies follow one flow field toward the colonists on a map; walls and doors are passable at a
// high cost, so the dead walk around a wall when the detour is short and smash through when not.
// Colonists use distanceTo() with walls blocked and doors open.

import { WALL, DOOR, HARD, isHard, isRock } from './map.js';

export const BLOCKED_COST = 90; // extra cost to path through a blocking device
export const WALL_COST = 70; // extra cost for bugs to path through a destructible wall
const NB = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

// Dijkstra over the tile grid from `sources` (tile indices). extra(k) is the added cost of
// entering tile k: 0 for open ground, Infinity for impassable.
export function dijkstra(map, sources, extra) {
  const { w } = map;
  const dist = new Float64Array(w * map.h).fill(Infinity);
  // binary heap in two parallel arrays (keys and distances) to avoid allocations
  const hk = [], hd = [];
  const push = (k, d) => {
    let i = hk.length;
    hk.push(k); hd.push(d);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= d) break;
      hk[i] = hk[p]; hd[i] = hd[p];
      i = p;
    }
    hk[i] = k; hd[i] = d;
  };
  const pop = () => {
    const k = hk[0];
    const lk = hk.pop(), ld = hd.pop();
    const n = hk.length;
    if (n) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = -1, md = ld;
        if (l < n && hd[l] < md) { m = l; md = hd[l]; }
        if (r < n && hd[r] < md) { m = r; md = hd[r]; }
        if (m < 0) break;
        hk[i] = hk[m]; hd[i] = hd[m];
        i = m;
      }
      hk[i] = lk; hd[i] = ld;
    }
    return k;
  };
  for (const k of sources) { dist[k] = 0; push(k, 0); }
  const rock = map.tiles;
  while (hk.length) {
    const d = hd[0];
    const k = pop();
    if (d > dist[k]) continue;
    const x = k % w, y = (k - x) / w;
    for (let j = 0; j < 8; j++) {
      const dx = NB[j][0], dy = NB[j][1];
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= map.h) continue;
      const nk = ny * w + nx;
      if (HARD[rock[nk]]) continue; // rock and trees are impassable; walls cost extra(nk)
      if (dx && dy && (rock[y * w + nx] || rock[ny * w + x])) continue; // no corner cutting
      const nd = d + NB[j][2] + extra(nk);
      if (nd < dist[nk]) { dist[nk] = nd; push(nk, nd); }
    }
  }
  return dist;
}

// Flow field toward any set of tiles (the colonists on a map).
export function computeFlowTo(map, sources, blockedTiles) {
  return dijkstra(map, sources, flowCost(map, blockedTiles));
}

function flowCost(map, blockedTiles) {
  return (k) => (map.tiles[k] === WALL || map.tiles[k] === DOOR ? WALL_COST : 0) + (blockedTiles && blockedTiles.has(k) ? BLOCKED_COST : 0);
}

// Best neighbouring tile centre to walk to from (x, y). Returns null at the goal or if stuck.
export function flowStep(map, dist, x, y) {
  const w = map.w;
  const tx = Math.floor(x), ty = Math.floor(y);
  const here = dist[ty * w + tx];
  if (!(here < Infinity)) { // standing on a rock tile's open edge (the fine mask is rounder than the tiles): head for the nearest open tile
    let bd = Infinity, bx = -1, by = -1;
    for (let r = 1; r <= 2 && bx < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const nx = tx + i, ny = ty + j;
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
      const d = dist[ny * w + nx];
      if (d < bd) { bd = d; bx = nx; by = ny; }
    }
    return bx < 0 ? null : { tx: bx, ty: by, x: bx + 0.5, y: by + 0.5 };
  }
  let best = here, bx = -1, by = -1;
  for (const [dx, dy] of NB) {
    const nx = tx + dx, ny = ty + dy;
    if (isHard(map, nx, ny)) continue;
    if (dx && dy && (isRock(map, tx + dx, ty) || isRock(map, tx, ty + dy))) continue;
    const d = dist[ny * w + nx];
    if (d < best) { best = d; bx = nx; by = ny; }
  }
  if (bx < 0) return null;
  return { tx: bx, ty: by, x: bx + 0.5, y: by + 0.5 };
}

// Tiles a walker from (sx, sy) would cross on its way to the goal.
export function tracePath(map, dist, sx, sy, maxSteps = 400) {
  const path = [];
  let x = sx, y = sy;
  for (let i = 0; i < maxSteps; i++) {
    const s = flowStep(map, dist, x, y);
    if (!s) break;
    path.push(s);
    x = s.x; y = s.y;
  }
  return path;
}

// Walking distance (in tenths of a tile) to goal tiles, for colonists finding their way around
// rocks, trees and walls. `blocked(k)` says whether tile index k cannot be entered.
export function distanceTo(map, gx, gy, blocked) {
  return dijkstra(map, [gy * map.w + gx], (k) => (blocked(k) ? Infinity : 0));
}

export function distanceToMany(map, sources, blocked) {
  return dijkstra(map, sources, (k) => (blocked(k) ? Infinity : 0));
}
