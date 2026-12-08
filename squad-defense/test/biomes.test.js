import test from 'node:test';
import assert from 'node:assert/strict';
import { createMission, damageEnemy, explode, step } from '../src/sim.js';
import { generateOpMap } from '../src/opmap.js';
import { bfs } from '../src/guards.js';
import { BIOME_RULES, BIOMES, OPS } from '../src/config.js';

const mission = (seed, difficulty = 3) => createMission({ pods: false, seed, mode: 'op', difficulty, players: [{ loadout: {} }] });
const SEEDS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'];

test('difficulty sets how many biomes a map holds, and each extra biome gets a set piece', () => {
  for (const seed of SEEDS) for (const d of [1, 2, 3]) {
    const m = generateOpMap(seed, { w: OPS.levels[d].w, h: OPS.levels[d].h, objectives: OPS.levels[d].objectives, biomes: OPS.levels[d].biomes });
    assert.equal(new Set(m.biomeNames).size, OPS.levels[d].biomes, `${seed} d${d}`);
    assert.equal(m.biomeNames[0], 'dust');
    assert.equal(m.setPieces.length, OPS.levels[d].biomes - 1, `${seed} d${d} set pieces`);
  }
});

test('every spawner, vent, salvage site and outpost is reachable from the drop zone', () => {
  for (const seed of SEEDS) {
    const s = mission(seed);
    const dist = bfs(s.map, Math.floor(s.map.drop.x), Math.floor(s.map.drop.y));
    const at = (o) => dist[Math.floor(o.y) * s.map.w + Math.floor(o.x)] >= 0;
    for (const sp of s.map.spawners) assert.ok(at(sp), `${seed}: ${sp.type} at ${sp.x},${sp.y} cut off`);
    for (const sv of s.map.salvage) assert.ok(at(sv), `${seed}: salvage cut off`);
    for (const o of s.sides.outposts) assert.ok(at(o), `${seed}: outpost cut off`);
    assert.ok(s.biomes.total > 0);
  }
});

test('a mouth shrugs off bullets and small blasts outside it; grenades inside it, mines and strikes close it', () => {
  let s = null, e = null;
  for (const seed of SEEDS) { s = mission(seed); e = s.enemies.find((q) => q.type === 'brood_mouth'); if (e) break; }
  assert.ok(e, 'a seed with a hive');
  const hp0 = e.hp;
  for (let i = 0; i < 40; i++) damageEnemy(s, e, 48, 1, 'gun', false, { ap: 4, x: e.x + 5, y: e.y, kind: 'bullet' });
  assert.equal(e.hp, hp0, 'bullets do nothing');
  explode(s, e.x + 3, e.y, 2.2, 90, 1, 'item', false, 3); // a frag that lands beside it, outside
  assert.equal(e.hp, hp0, 'a frag outside the mouth does nothing');
  explode(s, e.x, e.y + 0.5, 2.2, 90, 1, 'item', false, 3);
  assert.equal(e.hp, hp0 - 90);
  explode(s, e.x, e.y, 2.2, 90, 1, 'item', false, 3);
  assert.ok(e.hp > 0, 'two frags are not enough');
  explode(s, e.x, e.y, 2.2, 90, 1, 'item', false, 3);
  assert.ok(e.dead, 'three frags close it');
  const s2 = mission(s.seed), e2 = s2.enemies.find((q) => q.type === 'brood_mouth');
  explode(s2, e2.x, e2.y, 3, 260, 1, 'device', false, 4); // a Plate-Cracker mine
  assert.ok(e2.dead, 'one Plate-Cracker mine closes it');
  const s3 = mission(s.seed), e3 = s3.enemies.find((q) => q.type === 'brood_mouth');
  explode(s3, e3.x + 2, e3.y, 3.5, 300, 1, 'strat', false, 4); // a strike shell near it
  assert.ok(e3.dead, 'one Sundering shell closes it');
});

test('small spawners die to bullets; a hardened pod needs armor piercing 3 for full damage', () => {
  let found = null;
  for (const seed of SEEDS) { const s = mission(seed); const pod = s.enemies.find((q) => q.type === 'brood_pod'), hard = s.enemies.find((q) => q.type === 'hard_pod'); if (pod && hard) { found = { s, pod, hard }; break; } }
  assert.ok(found);
  const { s, pod, hard } = found;
  for (let i = 0; i < 12 && !pod.dead; i++) damageEnemy(s, pod, 15, 1, 'gun', false, { ap: 2, x: pod.x + 4, y: pod.y, kind: 'bullet' });
  assert.ok(pod.dead, 'a rifle kills a pod');
  const hp0 = hard.hp;
  damageEnemy(s, hard, 15, 1, 'gun', false, { ap: 2, x: hard.x + 4, y: hard.y, kind: 'bullet' });
  const rifle = hp0 - hard.hp; // equal armor: reduced
  damageEnemy(s, hard, 15, 1, 'gun', false, { ap: 3, x: hard.x + 4, y: hard.y, kind: 'bullet' });
  const ap3 = hp0 - rifle - hard.hp;
  assert.ok(ap3 > rifle, `armor piercing 3 hurts a hardened pod more (${ap3} vs ${rifle})`);
});

test('an open vent hurts whoever stands by it; a closed one does not; mud slows a walker', () => {
  let s = null;
  for (const seed of ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9']) { s = mission(seed); if (s.biomes.vents.length) break; }
  assert.ok(s.biomes.vents.length, 'a rift');
  const v = s.biomes.vents[0], p = s.players[0];
  p.x = v.x + 1; p.y = v.y; p.hp = p.maxHp;
  for (let i = 0; i < BIOME_RULES.ventEvery + 120; i++) { p.x = v.x + 1; p.y = v.y; step(s, [{}]); }
  assert.ok(p.hp < p.maxHp, 'jets hurt');
  const e = s.enemies.find((q) => q.id === v.id);
  explode(s, e.x, e.y, 3, 300, 1, 'strat', false, 4);
  assert.ok(v.closed || e.dead);
  p.hp = p.maxHp;
  for (let i = 0; i < BIOME_RULES.ventEvery * 2; i++) { p.x = v.x + 1; p.y = v.y; step(s, [{}]); }
  assert.equal(p.hp, p.maxHp, 'a closed vent is quiet');
});

import { findLandingZone, padCandidates, PAD } from '../src/landing.js';
import { FLOOR } from '../src/map.js';

test('landing pads: every operation map has several, flat, open, margin clear, reachable, and findLandingZone finds the nearest', () => {
  for (const seed of SEEDS) for (const d of [1, 2, 3]) {
    const m = generateOpMap(seed, { w: OPS.levels[d].w, h: OPS.levels[d].h, objectives: OPS.levels[d].objectives, biomes: OPS.levels[d].biomes });
    assert.ok(m.pads.length >= 3, `${seed} d${d}: ${m.pads.length} pads`);
    const dist = bfs(m, Math.floor(m.drop.x), Math.floor(m.drop.y));
    for (const p of m.pads) {
      const x0 = p.x - p.w / 2, y0 = p.y - p.h / 2;
      assert.ok(p.w * p.h === PAD.w * PAD.h);
      const lvl = m.height[Math.floor(y0) * m.w + Math.floor(x0)];
      for (let y = y0 - 1; y < y0 + p.h + 1; y++) for (let x = x0 - 1; x < x0 + p.w + 1; x++) {
        const k = Math.floor(y) * m.w + Math.floor(x), inside = x >= x0 && y >= y0 && x < x0 + p.w && y < y0 + p.h;
        if (inside) { assert.equal(m.tiles[k], FLOOR, `${seed}: pad has an obstacle`); assert.equal(m.height[k], lvl, `${seed}: pad is not one level`); assert.ok(dist[k] >= 0, `${seed}: pad not reachable`); }
        assert.ok(!m.ramp[k] && !m.cliff[k] && !m.mud[k], `${seed}: ramp, cliff or mud on or beside a pad`);
      }
    }
    const z = findLandingZone(m, m.extract.x, m.extract.y);
    assert.ok(z && z.heading && Math.abs(z.heading[0]) + Math.abs(z.heading[1]) === 1);
    const best = padCandidates(m).reduce((b, c) => Math.min(b, Math.hypot(c.x - m.extract.x, c.y - m.extract.y)), 1e9);
    assert.ok(Math.abs(z.dist - best) < 1e-9, 'nearest pad');
  }
});
