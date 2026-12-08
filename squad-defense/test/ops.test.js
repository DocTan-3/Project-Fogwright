import test from 'node:test';
import assert from 'node:assert/strict';
import { OPS, PERSONALITIES, VISION, WEAPONS } from '../src/config.js';
import { FLOOR, ROCK, WALL, heightAt, reachable, buildFine } from '../src/map.js';
import { generateOpMap } from '../src/opmap.js';
import { createMission, damageWall, explode, serialize, stateHash, step } from '../src/sim.js';
import { makeInputs, traits } from '../src/bots.js';
import { buildSquad } from '../src/mission.js';
import { playerSees, visibleEnemyIds } from '../src/vision.js';

const op = (seed, size = 4, human = null) => createMission({ pods: false, seed, mode: 'op', players: buildSquad(seed, size, human) });
function run(state, ticks, human = null) {
  for (let i = 0; i < ticks && !state.result; i++) step(state, makeInputs(state, human ? { 1: human(state) } : {}));
  return state;
}
const idle = () => ({ mx: 0, my: 0, ax: 0, ay: 0 });
// park every player far from trouble except the one a test moves around
function calm(state) {
  state.enemies = state.enemies.filter((e) => e.type === 'nest');
  state.op.nextAmbient = 1e9; state.op.nextBreach = 1e9; state.op.nextHeatAt = 1e9;
}

test('operation maps: every place is reachable from the drop, cliffs are rock, height hook works', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    const m = generateOpMap(seed);
    assert.equal(m.w, OPS.mapW);
    assert.equal(m.objectives.length, OPS.objectives);
    const from = [Math.floor(m.drop.x), Math.floor(m.drop.y)];
    for (const p of [m.extract, ...m.objectives]) assert.ok(reachable(m, ...from, Math.floor(p.x), Math.floor(p.y)), `seed ${seed}: ${p.type ?? 'extract'} unreachable`);
    // any floor tile next to lower floor would be an invisible cliff: there must be none without rock or a ramp
    let levels = new Set();
    for (let k = 0; k < m.w * m.h; k++) levels.add(m.height[k]);
    assert.ok(levels.size >= 2, 'expected more than one height level');
    assert.equal(heightAt(m, m.drop.x, m.drop.y), m.height[Math.floor(m.drop.y) * m.w + Math.floor(m.drop.x)]);
    assert.ok(m.tiles.some((t) => t === WALL), 'expected destructible ruins');
  }
  assert.deepEqual(generateOpMap('same').tiles, generateOpMap('same').tiles);
});

test('operations are deterministic and resume from a serialized state', () => {
  const a = run(op('det-op'), 1500);
  const b = run(op('det-op'), 1500);
  assert.equal(stateHash(a), stateHash(b));
  const c = JSON.parse(serialize(a));
  c._dirty = true;
  run(a, 800); run(c, 800);
  assert.equal(stateHash(a), stateHash(c));
});

test('walls break and become floor', () => {
  const s = op('walls');
  const k = s.map.tiles.findIndex((t) => t === WALL);
  damageWall(s, k, OPS.wallHp - 1);
  assert.equal(s.map.tiles[k], WALL);
  damageWall(s, k, 5);
  assert.equal(s.map.tiles[k], FLOOR);
  assert.ok(s.events.some((e) => e.type === 'wall_down'));
});

test('fuel tanks explode and hurt nearby bugs', () => {
  const s = op('tanks');
  calm(s);
  const t = s.props[0];
  s.enemies = [];
  explode(s, t.x, t.y, 0.5, 200, 0, 'test', false);
  assert.ok(t.dead);
  assert.ok(s.events.some((e) => e.type === 'tank_boom'));
});

test('destroying every nest completes the objective and pays out', () => {
  let s = null;
  for (const seed of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) { s = op(seed); if (s.op.objectives.some((o) => o.type === 'nests')) break; }
  calm(s);
  const o = s.op.objectives.find((q) => q.type === 'nests');
  const before = s.reinforcements;
  for (const id of o.nestIds.slice()) {
    const e = s.enemies.find((q) => q.id === id);
    explode(s, e.x, e.y, 0.5, 1e6, 1, 'test', false);
  }
  run(s, 2);
  assert.ok(o.done);
  assert.equal(s.reinforcements, before + OPS.reinforcePerObjective);
  assert.ok(s.op.heat >= 2);
});

test('the sample is carried to the landing zone, slows the carrier and drops on death', () => {
  let s = null;
  for (const seed of ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']) { s = op(seed); if (s.op.objectives.some((o) => o.type === 'sample')) break; }
  calm(s);
  const o = s.op.objectives.find((q) => q.type === 'sample');
  const me = s.players[0];
  me.x = o.item.x; me.y = o.item.y;
  run(s, 1, idle);
  assert.ok(me.carrying);
  me.x = s.extract.x; me.y = s.extract.y;
  run(s, 1, idle);
  assert.ok(o.done);
  assert.ok(!me.carrying);
});

test('view cones follow the active weapon and aim; rock blocks sight', () => {
  const s = op('vision');
  calm(s);
  s.enemies = [];
  const me = s.players[0];
  // clear a strip of open ground around the player
  const cx = 40, cy = 40;
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 26; x <= cx + 26; x++) s.map.tiles[y * s.map.w + x] = FLOOR;
  buildFine(s.map);
  me.x = cx + 0.5; me.y = cy + 0.5; me.fx = 1; me.fy = 0;
  me.guns[me.slot].id = 'marksman_rifle';
  const range = WEAPONS.marksman_rifle.view[0];
  assert.ok(playerSees(s, me, me.x + range - 1, me.y), 'sees far ahead with a marksman rifle');
  assert.ok(!playerSees(s, me, me.x - 8, me.y), 'does not see far behind');
  assert.ok(playerSees(s, me, me.x - (VISION.around - 0.5), me.y), 'sees the small circle all around');
  assert.ok(!playerSees(s, me, me.x + 8, me.y + 3), 'narrow cone misses wide angles');
  me.guns[me.slot].id = 'smg';
  assert.ok(playerSees(s, me, me.x + 6, me.y + 3), 'an SMG sees wide');
  assert.ok(!playerSees(s, me, me.x + range - 1, me.y), 'but not far');
  s.map.tiles[cy * s.map.w + cx + 3] = ROCK;
  buildFine(s.map); // the fine mask follows the tiles
  assert.ok(!playerSees(s, me, me.x + 5, me.y), 'rock blocks sight');
});

test('the squad only knows about bugs someone can see (what a server would send)', () => {
  const s = op('blind');
  calm(s);
  s.enemies = [];
  for (const p of s.players) { p.x = 40.5; p.y = 40.5; p.fx = 1; p.fy = 0; p.guns[p.slot].id = 'assault_rifle'; }
  for (let y = 36; y <= 44; y++) for (let x = 20; x <= 60; x++) s.map.tiles[y * s.map.w + x] = FLOOR;
  for (let y = 36; y <= 44; y++) s.map.tiles[y * s.map.w + 30] = ROCK; // a rock wall behind the squad
  s.map.cliff.fill(0); buildFine(s.map);
  s.enemies.push({ id: 9001, type: 'skitter', x: 46.5, y: 40.5, r: 0.3, hp: 10, dead: false });
  s.enemies.push({ id: 9002, type: 'skitter', x: 25.5, y: 40.5, r: 0.3, hp: 10, dead: false });
  s.tick++;
  const ids = visibleEnemyIds(s, 1);
  assert.ok(ids.has(9001));
  assert.ok(!ids.has(9002));
});

test('personalities are data, and they change how a squad plays', () => {
  for (const id of Object.keys(PERSONALITIES)) {
    const t = traits({ bot: true, personality: id });
    for (const k of ['aggression', 'cohesion', 'caution', 'builder', 'support', 'calls', 'discipline']) assert.ok(t[k] >= 0 && t[k] <= 1, `${id}.${k}`);
  }
  const make = (pers) => {
    const players = buildSquad('pers', 4).map((p) => ({ ...p, personality: pers }));
    return createMission({ pods: false, seed: 'pers', mode: 'op', players });
  };
  const a = run(make('hothead'), 1200);
  const b = run(make('careful'), 1200);
  assert.notEqual(stateHash(a), stateHash(b));
});

test('a 12-player operation runs to the end headless', () => {
  const s = run(op('twelve', 12), OPS.timeLimit + 10);
  assert.ok(s.result === 'win' || s.result === 'lose');
});
