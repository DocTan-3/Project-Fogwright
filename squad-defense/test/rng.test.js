import test from 'node:test';
import assert from 'node:assert/strict';
import { hashSeed, makeRng, rand, randInt, shuffled } from '../src/rng.js';

test('same seed gives the same sequence, different seeds differ', () => {
  const a = makeRng('alpha'), b = makeRng('alpha'), c = makeRng('beta');
  const sa = Array.from({ length: 20 }, () => rand(a));
  const sb = Array.from({ length: 20 }, () => rand(b));
  const sc = Array.from({ length: 20 }, () => rand(c));
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});

test('rng state is plain data that survives JSON', () => {
  const a = makeRng(42);
  rand(a); rand(a);
  const b = JSON.parse(JSON.stringify(a));
  assert.equal(rand(a), rand(b));
});

test('helpers stay in range', () => {
  const r = makeRng(7);
  for (let i = 0; i < 500; i++) { const v = randInt(r, 5); assert.ok(v >= 0 && v < 5 && Number.isInteger(v)); }
  assert.deepEqual(shuffled(r, [1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
  assert.equal(hashSeed('x'), hashSeed('x'));
});
