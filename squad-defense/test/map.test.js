import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, isRock, reachable } from '../src/map.js';

test('maps are deterministic per seed', () => {
  assert.deepEqual(generateMap('m1'), generateMap('m1'));
  assert.notDeepEqual(generateMap('m1').tiles, generateMap('m2').tiles);
});

test('every spawn and the landing zone can reach the base, and the base area is clear', () => {
  for (let i = 0; i < 60; i++) {
    const m = generateMap(`seed${i}`);
    const bx = Math.floor(m.base.x), by = Math.floor(m.base.y);
    assert.ok(m.spawns.length >= 8, `seed${i} spawns ${m.spawns.length}`);
    assert.ok(new Set(m.spawns.map((s) => s.side)).size >= 3, `seed${i} edges`);
    for (const s of m.spawns) assert.ok(reachable(m, Math.floor(s.x), Math.floor(s.y), bx, by), `seed${i} spawn ${s.side}`);
    assert.ok(reachable(m, Math.floor(m.extract.x), Math.floor(m.extract.y), bx, by), `seed${i} extract`);
    for (let y = by - 3; y <= by + 3; y++) for (let x = bx - 3; x <= bx + 3; x++) assert.ok(!isRock(m, x, y));
    assert.ok(isRock(m, 0, 0) && isRock(m, m.w - 1, m.h - 1));
  }
});
