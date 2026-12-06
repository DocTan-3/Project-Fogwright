import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSquad } from '../src/mission.js';
import { createMission, step } from '../src/sim.js';
import { blobMult } from '../src/ops.js';
import { OPS } from '../src/config.js';

const make = (seed = 'g1', n = 4, difficulty) => createMission({ seed, mode: 'op', difficulty, players: buildSquad(seed, n, null, 1) });
const noInput = (s) => s.players.map(() => ({}));

test('operations place static packs and patrols from the seed', () => {
  const a = make(), b = make();
  const guards = a.enemies.filter((e) => e.ai);
  assert.ok(guards.length > 30, `guards ${guards.length}`);
  assert.ok(guards.some((e) => e.ai.mode === 'patrol') && guards.some((e) => e.ai.mode === 'idle'));
  assert.deepEqual(guards.map((e) => [e.type, e.x, e.y]), b.enemies.filter((e) => e.ai).map((e) => [e.type, e.x, e.y]));
  assert.ok(guards.every((e) => Math.hypot(e.x - a.map.drop.x, e.y - a.map.drop.y) > 15 || e.ai.pack > 0));
});

test('sleeping packs stay put until they hear a noise, then the whole pack hunts', () => {
  const s = make();
  const e = s.enemies.find((q) => q.ai && q.ai.mode === 'idle');
  const mates = s.enemies.filter((q) => q.ai && q.ai.pack === e.ai.pack);
  for (const p of s.players) { p.x = e.x + 40; p.y = e.y; }
  const x0 = e.x, y0 = e.y;
  for (let i = 0; i < 60; i++) step(s, noInput(s));
  assert.equal(e.ai.mode, 'idle');
  assert.ok(Math.hypot(e.x - x0, e.y - y0) < 0.01);
  s.noises = [{ x: e.x + 3, y: e.y, r: 14, until: s.tick + 60 }];
  step(s, noInput(s));
  assert.ok(mates.every((q) => q.ai.mode === 'hunt'));
  assert.ok(s.events.some((ev) => ev.type === 'alert'));
});

test('patrols walk their route while unaware', () => {
  const s = make('g2');
  const e = s.enemies.find((q) => q.ai && q.ai.mode === 'patrol');
  for (const p of s.players) { p.x = e.x + 60; p.y = e.y + 60; }
  const x0 = e.x, y0 = e.y;
  for (let i = 0; i < 100; i++) step(s, noInput(s));
  if (e.ai.mode === 'patrol') assert.ok(Math.hypot(e.x - x0, e.y - y0) > 0.5);
});

test('an operation gives 20 reinforcements and difficulty scales the bug budget', () => {
  assert.equal(make().reinforcements, OPS.reinforcements);
  assert.ok(make('g3', 4, 'easy').op.scale < make('g3', 4, 'normal').op.scale);
  assert.ok(make('g3', 4, 'hard').op.scale > make('g3', 4, 'normal').op.scale);
});

test('bunched squads past 6 draw +5% bugs per extra player', () => {
  const at = (n, spread) => Array.from({ length: n }, (_, i) => ({ x: (i % 4) * spread, y: Math.floor(i / 4) * spread }));
  assert.equal(blobMult(at(6, 1)), 1);
  assert.ok(Math.abs(blobMult(at(10, 1)) - 1.2) < 1e-9);
  assert.equal(blobMult(at(10, 30)), 1);
});
