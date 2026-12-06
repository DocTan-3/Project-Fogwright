import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpMap } from '../src/opmap.js';
import { fireClear, blocksShot, isRock, heightAt, FLOOR } from '../src/map.js';
import { lineOfSight } from '../src/sim.js';

// a tiny hand-made map: a plateau (height 1) on the left with a cliff column at x = 4, ground (0) on the right
function ledgeMap() {
  const w = 12, h = 5, tiles = new Array(w * h).fill(FLOOR), height = new Array(w * h).fill(0), cliff = new Array(w * h).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x <= 4; x++) height[y * w + x] = 1;
    tiles[y * w + 4] = 1; cliff[y * w + 4] = 1;
  }
  return { w, h, tiles, height, cliff };
}

test('ledge fire: shots and sight cross a cliff in both directions, but not a plain rock', () => {
  const m = ledgeMap();
  assert.equal(heightAt(m, 2.5, 2.5), 1);
  assert.ok(fireClear(m, 2.5, 2.5, 9.5, 2.5), 'down');
  assert.ok(fireClear(m, 9.5, 2.5, 2.5, 2.5), 'up');
  m.tiles[2 * m.w + 6] = 1; // outcrop on the low ground, not a cliff
  assert.ok(!fireClear(m, 2.5, 2.5, 9.5, 2.5));
  m.tiles[2 * m.w + 6] = 0;
  // two points on the low ground with the plateau between them: blocked (the cliff is higher than both)
  const wide = ledgeMap();
  for (let y = 0; y < wide.h; y++) { wide.tiles[y * wide.w + 1] = 1; wide.cliff[y * wide.w + 1] = 1; wide.height[y * wide.w] = 0; wide.height[y * wide.w + 1] = 1; }
  assert.ok(!fireClear(wide, 0.5, 2.5, 8.5, 2.5));
});

test('a bullet flying at ground level stops at a cliff, one flying at plateau level passes', () => {
  const m = ledgeMap();
  assert.ok(blocksShot(m, 4, 2, 0));
  assert.ok(!blocksShot(m, 4, 2, 1));
});

test('melee bugs use the walking check: a cliff blocks them seeing across, ranged fire does not', () => {
  const m = ledgeMap();
  const state = { map: m };
  const a = { x: 2.5, y: 2.5 }, b = { x: 9.5, y: 2.5 };
  assert.equal(lineOfSight(state, a, b), false);
  assert.equal(lineOfSight(state, a, b, true), true);
});

test('every plateau of any size has a ramp, and ramps are open ground', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const m = generateOpMap(seed);
    assert.ok(m.ramps.length > 0);
    for (const q of m.ramps) assert.ok(!isRock(m, Math.floor(q.x), Math.floor(q.y)), `seed ${seed}: ramp tile is rock`);
    for (let k = 0; k < m.w * m.h; k++) if (m.cliff[k]) assert.ok(m.tiles[k] === 1, 'cliff mask only on rock');
    // every ramp leads somewhere lower
    for (const q of m.ramps) assert.ok([1.2, 2.2, 3.2].some((dd) => heightAt(m, q.x + q.down[0] * dd, q.y + q.down[1] * dd) < q.lvl), `seed ${seed}: ramp does not lead down`);
  }
});

test('level changes only happen on ramps: every open step down is within reach of a ramp record', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
    const m = generateOpMap(seed);
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      const k = y * m.w + x;
      if (m.tiles[k] !== FLOOR) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = (y + dy) * m.w + x + dx;
        if (m.tiles[nk] === FLOOR && m.height[nk] < m.height[k]) {
          assert.ok(m.ramps.some((q) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) <= 3.2), `seed ${seed}: open step down at ${x},${y} is not a ramp`);
        }
      }
    }
  }
});
