import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpMap } from '../src/opmap.js';
import { ROCK, FLOOR } from '../src/map.js';
import { buildFields } from '../client/terrain.js';

const SEEDS = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'];
const TOL = 0.32; // the art may round a corner by at most this many tiles

// distance from a point to the nearest tile (in the 3x3 around it) for which pred is true
function distToTile(map, x, y, pred) {
  let best = 9;
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) {
    if (i < 0 || j < 0 || i >= map.w || j >= map.h || !pred(i, j)) continue;
    const dx = Math.max(i - x, 0, x - (i + 1)), dy = Math.max(j - y, 0, y - (j + 1));
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

test('terrain art and collision agree: solid and ramp are drawn where the tiles say, within a corner rounding', () => {
  for (const seed of SEEDS) {
    const m = generateOpMap(seed);
    const f = buildFields(m);
    const solidTile = (i, j) => m.tiles[j * m.w + i] === ROCK;
    const openTile = (i, j) => m.tiles[j * m.w + i] !== ROCK;
    const rampTile = (i, j) => m.ramp[j * m.w + i] === 1;
    let samples = 0;
    for (let y = 1; y < m.h - 1; y += 0.25) for (let x = 1; x < m.w - 1; x += 0.25) {
      samples++;
      const art = f.solidArt(x + 0.01, y + 0.01), px = x + 0.01, py = y + 0.01;
      const tile = solidTile(Math.floor(px), Math.floor(py));
      if (art && !tile) assert.ok(distToTile(m, px, py, solidTile) <= TOL, `${seed}: art shows rock/cliff at ${px.toFixed(2)},${py.toFixed(2)} but the tile is open`);
      if (!art && tile) assert.ok(distToTile(m, px, py, openTile) <= TOL, `${seed}: art shows open ground at ${px.toFixed(2)},${py.toFixed(2)} but the tile blocks`);
      if (f.rampArt(px, py)) assert.ok(distToTile(m, px, py, rampTile) <= TOL, `${seed}: art shows a ramp at ${px.toFixed(2)},${py.toFixed(2)} where no ramp tile is`);
    }
    assert.ok(samples > 1000);
  }
});

test('every level change between open tiles happens on a drawn ramp tile, and every ramp leads somewhere', () => {
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const seed of SEEDS) {
    const m = generateOpMap(seed);
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      const k = y * m.w + x;
      if (m.tiles[k] !== FLOOR) continue;
      for (const [dx, dy] of D) {
        const n = k + dy * m.w + dx;
        if (m.tiles[n] === FLOOR && m.height[n] !== m.height[k]) assert.ok(m.ramp[k] || m.ramp[n], `${seed}: step at ${x},${y} is not drawn as a ramp`);
      }
    }
    for (const q of m.ramps) {
      const cx = Math.floor(q.x), cy = Math.floor(q.y);
      let near = false;
      for (let yy = cy - 4; yy <= cy + 4; yy++) for (let xx = cx - 4; xx <= cx + 4; xx++) if (m.ramp[yy * m.w + xx]) near = true;
      assert.ok(near, `${seed}: ramp at ${q.x},${q.y} has no ramp tiles`);
    }
  }
});

test('a drawn ramp can really be walked: from its upper end to its lower end over open tiles', () => {
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const seed of SEEDS) {
    const m = generateOpMap(seed);
    for (const q of m.ramps) {
      const cx = Math.floor(q.x), cy = Math.floor(q.y);
      const start = [];
      for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) if (m.tiles[yy * m.w + xx] === FLOOR) start.push(yy * m.w + xx);
      const seen = new Set(start), st = [...start];
      let hi = -1, lo = 99;
      for (let i = 0; i < st.length; i++) {
        const k = st[i], x = k % m.w, y = (k - x) / m.w;
        hi = Math.max(hi, m.height[k]); lo = Math.min(lo, m.height[k]);
        for (const [dx, dy] of D) {
          const nx = x + dx, ny = y + dy, n = ny * m.w + nx;
          if (Math.hypot(nx - cx, ny - cy) > 6 || m.tiles[n] !== FLOOR || seen.has(n)) continue;
          seen.add(n); st.push(n);
        }
      }
      assert.ok(hi > lo, `${seed}: ramp at ${q.x},${q.y} does not join two levels`);
    }
  }
});
