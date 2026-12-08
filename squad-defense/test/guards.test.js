import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSquad } from '../src/mission.js';
import { createMission, step } from '../src/sim.js';
import { blobMult } from '../src/ops.js';
import { OPS } from '../src/config.js';

const make = (seed = 'g1', n = 4, difficulty) => createMission({ pods: false, seed, mode: 'op', difficulty, players: buildSquad(seed, n, null, 1) });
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

test('five difficulties: reinforcements shrink, maps and bug counts grow, bug types never get stronger', () => {
  assert.equal(OPS.levels[2].reinforcements, 20);
  const m = [1, 2, 3, 4, 5].map((d) => make('g3', 4, d));
  assert.deepEqual(m.map((s) => s.reinforcements), [24, 20, 14, 10, 6]);
  for (let i = 1; i < 5; i++) {
    assert.ok(m[i - 1].map.w < m[i].map.w);
    assert.ok(m[i - 1].op.objectives.length <= m[i].op.objectives.length);
    assert.ok(m[i - 1].op.scale < m[i].op.scale);
  }
  assert.ok(m[0].op.objectives.length < m[4].op.objectives.length);
  assert.deepEqual([...new Set(m.map((s) => s.op.hpMult))], [m[0].op.hpMult]);
});

test('bunched squads past 6 draw +5% bugs per extra player', () => {
  const at = (n, spread) => Array.from({ length: n }, (_, i) => ({ x: (i % 4) * spread, y: Math.floor(i / 4) * spread }));
  assert.equal(blobMult(at(6, 1)), 1);
  assert.ok(Math.abs(blobMult(at(10, 1)) - 1.2) < 1e-9);
  assert.equal(blobMult(at(10, 30)), 1);
});

test('Hold the base grows with difficulty and adds optional outposts and derelict turrets', async () => {
  const mk = (d) => createMission({ pods: false, seed: 'd1', mode: 'defense', difficulty: d, players: buildSquad('d1', 4, null, 1) });
  const a = mk(1), b = mk(2), c = mk(3);
  assert.ok(a.map.w < b.map.w && b.map.w < c.map.w);
  assert.equal(a.sides.outposts.length + a.sides.turrets.length, 0);
  assert.equal(b.sides.outposts.length, 2); assert.equal(b.sides.turrets.length, 3);
  assert.equal(c.sides.outposts.length, 3); assert.equal(c.sides.turrets.length, 5);
  assert.ok(b.waves.length < c.waves.length);
  // repair: press E beside a derelict turret and stay a few seconds
  const t = b.devices.find((d) => d.dormant);
  b.phaseEndsAt = 1e9; b.enemies = [];
  b.players.forEach((p) => { p.x = t.x + 1; p.y = t.y; });
  const inputs = (press) => (press ? { 1: { interact: true } } : {});
  step(b, inputs(true));
  for (let i = 0; i < 70; i++) step(b, inputs(false));
  assert.equal(t.dormant, false);
  assert.equal(b.sides.done, 1);
  // outpost: standing in the ring long enough takes it
  const o = b.sides.outposts[0], before = b.reinforcements;
  b.players.forEach((p) => { p.x = o.x; p.y = o.y; });
  for (let i = 0; i < 12 * 20 + 5; i++) step(b, inputs(false));
  assert.ok(o.done);
  assert.equal(b.reinforcements, before + 1);
});

test('Hold the base: every spawn can path to the base, on every difficulty', async () => {
  const { flowField } = await import('../src/sim.js');
  for (const d of [1, 2, 3]) for (const seed of ['e1', 'e2', 'e3', 'e4']) {
    const s = createMission({ pods: false, seed, mode: 'defense', difficulty: d, players: buildSquad(seed, 4, null, 1) });
    const flow = flowField(s);
    for (const sp of s.map.spawns) assert.ok(flow[Math.floor(sp.y) * s.map.w + Math.floor(sp.x)] < Infinity, `${seed} d${d} spawn ${sp.x},${sp.y}`);
  }
});

test('taking an outpost drops a working turret there that shoots bugs', () => {
  const s = createMission({ pods: false, seed: 'd1', mode: 'defense', difficulty: 2, players: buildSquad('d1', 4, null, 1) });
  s.phaseEndsAt = 1e9; s.enemies = [];
  const o = s.sides.outposts[0];
  s.players.forEach((p) => { p.x = o.x; p.y = o.y; });
  for (let i = 0; i < 12 * 20 + 5; i++) step(s, {});
  assert.ok(o.done && o.turretId);
  const t = s.devices.find((d) => d.id === o.turretId);
  assert.ok(t && !t.dormant && !t.dead);
  assert.ok(Math.hypot(t.x - o.x, t.y - o.y) < 2);
  assert.equal(s.sides.dropIns.length, 1);
});

test('difficulty adds and swaps bug types but never changes a type', async () => {
  const { levelRoster, swapForLevel, ENEMIES } = await import('../src/config.js');
  const types = (lv) => new Set(levelRoster(lv, 8, false).map(([t]) => t));
  assert.deepEqual([...types(1)].sort(), ['skitter', 'spitter', 'warrior']);
  assert.ok(types(2).has('ravager') && !types(2).has('stalker'));
  assert.ok(types(3).has('stalker') && !types(3).has('bulwark'));
  assert.ok(types(4).has('bulwark') && types(5).has('bulwark'));
  assert.equal(swapForLevel('warrior', 1, () => 0), 'warrior');
  assert.equal(swapForLevel('spitter', 4, () => 0), 'bile_spitter');
  // one definition per type: no per-level stat tables
  assert.ok(ENEMIES.warrior.hp === 80 && ENEMIES.plated_warrior.hp === 100);
});
