import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWaves } from '../src/waves.js';
import { ENEMIES } from '../src/config.js';

const cost = (w) => w.spawns.reduce((a, s) => a + ENEMIES[s.type].cost, 0);

test('waves are deterministic and escalate', () => {
  const a = generateWaves('w', 4, 3), b = generateWaves('w', 4, 3);
  assert.deepEqual(a, b);
  for (let i = 1; i < a.length; i++) assert.ok(a[i].budget > a[i - 1].budget);
  for (const w of a) for (let i = 1; i < w.spawns.length; i++) assert.ok(w.spawns[i].at >= w.spawns[i - 1].at);
});

test('the last wave has a boss and early waves have none', () => {
  for (let i = 0; i < 20; i++) {
    const ws = generateWaves(`b${i}`, 4, 3);
    assert.ok(ws.at(-1).spawns.some((s) => s.type === 'broodmother'));
    assert.ok(!ws[0].spawns.some((s) => s.type === 'broodmother' || s.elite));
  }
});

test('difficulty scales with headcount', () => {
  const four = generateWaves('h', 4, 3), twelve = generateWaves('h', 12, 3), twenty = generateWaves('h', 20, 3);
  for (let i = 0; i < four.length; i++) {
    assert.ok(cost(twelve[i]) > cost(four[i]) * 2);
    assert.ok(cost(twenty[i]) > cost(twelve[i]));
    assert.ok(twelve[i].hpMult > four[i].hpMult);
  }
  assert.equal(twelve.at(-1).spawns.filter((s) => s.type === 'broodmother').length, 2);
});
