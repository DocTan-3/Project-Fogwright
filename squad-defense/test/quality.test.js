import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, autoStart, createGovernor, stepDown } from '../client/quality.js';

test('quality levels get cheaper going down', () => {
  assert.ok(LEVELS.low.dprCap <= LEVELS.medium.dprCap && LEVELS.medium.dprCap <= LEVELS.high.dprCap);
  assert.ok(LEVELS.low.fxCap < LEVELS.high.fxCap);
  assert.equal(stepDown('high'), 'medium');
  assert.equal(stepDown('low'), 'low');
});

test('auto start picks a level from the device', () => {
  const env = (coarse, cores, mem, dpr) => ({ matchMedia: () => ({ matches: coarse }), navigator: { hardwareConcurrency: cores, deviceMemory: mem }, devicePixelRatio: dpr });
  assert.equal(autoStart(env(false, 16, 8, 1)), 'high');
  assert.equal(autoStart(env(true, 8, 8, 2.8)), 'medium');
  assert.equal(autoStart(env(true, 4, 3, 2)), 'low');
});

test('governor drops one level after sustained slow frames, never from low', () => {
  const drops = [];
  let lvl = 'high';
  const g = createGovernor((q) => { drops.push(q); lvl = q; });
  let t = 1000;
  for (let i = 0; i < 100; i++) { t += 60; g.frame(t, lvl, true); } // 60 ms frames for six seconds
  assert.deepEqual(drops, ['medium']);
  const g2 = createGovernor((q) => drops.push(q));
  for (let i = 0; i < 400; i++) { t += 60; g2.frame(t, 'low', true); }
  assert.equal(drops.length, 1);
  const g3 = createGovernor((q) => drops.push(q)); // fixed choice: never auto-drops
  for (let i = 0; i < 400; i++) { t += 60; g3.frame(t, 'high', false); }
  assert.equal(drops.length, 1);
  const g4 = createGovernor((q) => drops.push(q)); // smooth frames: no drop
  for (let i = 0; i < 400; i++) { t += 16.7; g4.frame(t, 'high', true); }
  assert.equal(drops.length, 1);
});
