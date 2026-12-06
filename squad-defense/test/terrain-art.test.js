import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpMap } from '../src/opmap.js';
import { ROCK, FLOOR, solidAt, FS } from '../src/map.js';
import { buildFields } from '../client/terrain.js';

const SEEDS = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'];
const TOL = 0.13; // the art may soften a corner of the fine mask by at most this many tiles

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

// is there a cell of the opposite kind (solid vs open) within d tiles of the point?
function oppositeNear(m, x, y, wantSolid, d) {
  const n = Math.ceil(d * FS);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const qx = x + i / FS, qy = y + j / FS;
    if (Math.hypot(i / FS, j / FS) <= d + 0.5 / FS && solidAt(m, qx, qy) === wantSolid) return true;
  }
  return false;
}

test('terrain art and collision agree: what is drawn solid blocks, what is drawn open does not (within a corner softening)', () => {
  for (const seed of SEEDS) {
    const m = generateOpMap(seed);
    const f = buildFields(m);
    let samples = 0;
    for (let y = 1.03; y < m.h - 1; y += 0.25) for (let x = 1.03; x < m.w - 1; x += 0.25) {
      samples++;
      const art = f.solidArt(x, y), col = m.tiles[Math.floor(y) * m.w + Math.floor(x)] !== 2 && solidAt(m, x, y);
      if (art && !col) assert.ok(oppositeNear(m, x, y, true, TOL), `${seed}: art shows rock/cliff at ${x.toFixed(2)},${y.toFixed(2)} but you can walk there`);
      if (!art && col) assert.ok(oppositeNear(m, x, y, false, TOL), `${seed}: art shows open ground at ${x.toFixed(2)},${y.toFixed(2)} but it blocks`);
      if (f.rampArt(x, y)) {
        let near = false;
        for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2 && !near; i++) { const qx = Math.floor((x + i / FS) * FS), qy = Math.floor((y + j / FS) * FS); if (m.rampF[qy * m.w * FS + qx]) near = true; }
        assert.ok(near, `${seed}: art shows a ramp at ${x.toFixed(2)},${y.toFixed(2)} where the mask has none`);
      }
    }
    assert.ok(samples > 1000);
  }
});

test('fine mask keeps what the tiles promise: open tiles and their links stay walkable; the contour band never lets anyone change level except on a ramp', () => {
  for (const seed of SEEDS) {
    const m = generateOpMap(seed);
    const FW = m.w * FS;
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      if (m.tiles[y * m.w + x] === ROCK) {
        if (!m.cliff[y * m.w + x]) assert.ok(solidAt(m, x + 0.5, y + 0.5), `${seed}: outcrop tile ${x},${y} has an open centre`);
      } else if (m.tiles[y * m.w + x] === FLOOR) {
        for (const [ox, oy] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4], [0, 0]]) assert.ok(!solidAt(m, x + 0.5 + ox, y + 0.5 + oy), `${seed}: open tile ${x},${y} is blocked inside its core`);
        if (m.tiles[y * m.w + x + 1] === FLOOR) for (const oy of [-0.4, 0, 0.4]) assert.ok(!solidAt(m, x + 1, y + 0.5 + oy), `${seed}: path between ${x},${y} and ${x + 1},${y} is closed`);
        if (m.tiles[(y + 1) * m.w + x] === FLOOR) for (const ox of [-0.4, 0, 0.4]) assert.ok(!solidAt(m, x + 0.5 + ox, y + 1), `${seed}: path between ${x},${y} and ${x},${y + 1} is closed`);
      }
    }
    // walking cells: two open cells side by side may differ in level only where a ramp (or tunnel) cuts the band
    let leaks = 0;
    for (let cy = 1; cy < m.h * FS - 1; cy++) for (let cx = 1; cx < FW - 1; cx++) {
      const i = cy * FW + cx;
      if (m.fine[i]) continue;
      for (const j of [i + 1, i + FW]) if (!m.fine[j] && m.fineLvl[j] !== m.fineLvl[i] && !m.rampF[i] && !m.rampF[j]) leaks++;
    }
    assert.equal(leaks, 0, `${seed}: ${leaks} open cell pairs change level without a ramp`);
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
