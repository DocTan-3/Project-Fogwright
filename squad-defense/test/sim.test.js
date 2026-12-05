import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, STRATAGEMS, TICK_RATE, WEAPONS } from '../src/config.js';
import { canPlace, createMission, serialize, stateHash, step, validateLoadout } from '../src/sim.js';
import { makeInputs } from '../src/bots.js';
import { buildSquad, runMission } from '../src/mission.js';
import { quiet, testMission } from './helpers.js';

function run(state, ticks) {
  for (let i = 0; i < ticks && !state.result; i++) step(state, makeInputs(state));
  return state;
}

test('same seed and inputs give the same mission, tick for tick', () => {
  const a = run(createMission({ seed: 'det', players: buildSquad('det', 4) }), 3000);
  const b = run(createMission({ seed: 'det', players: buildSquad('det', 4) }), 3000);
  assert.equal(stateHash(a), stateHash(b));
  const c = run(createMission({ seed: 'det2', players: buildSquad('det2', 4) }), 3000);
  assert.notEqual(stateHash(a), stateHash(c));
});

test('a serialized state resumes identically (what a server would send or store)', () => {
  const a = run(createMission({ seed: 'snap', players: buildSquad('snap', 4) }), 1500);
  const b = JSON.parse(serialize(a));
  b._dirty = true;
  run(a, 1500); run(b, 1500);
  assert.equal(stateHash(a), stateHash(b));
});

test('classes only carry their own weapon families', () => {
  assert.throws(() => validateLoadout('assault', { primary: 'lmg' }));
  assert.throws(() => validateLoadout('engineer', { secondary: 'rocket' }));
  assert.throws(() => validateLoadout('medic', { devices: ['turret', 'turret'] }));
  assert.equal(validateLoadout('vanguard', { primary: 'flamer' }).primary, 'flamer');
});

test('class perks apply', () => {
  const s = createMission({ seed: 'perk', players: [{ cls: 'vanguard' }, { cls: 'engineer' }, { cls: 'assault' }, { cls: 'medic' }] });
  const [van, eng, ass, med] = s.players;
  assert.equal(van.maxHp, 150);
  assert.equal(ass.items.find((i) => i.id === 'frag').charges, 4);
  // engineer turret is cheaper
  assert.ok(canPlace(s, eng, 'turret', eng.x, eng.y) !== 'not enough scrap' || eng.scrap < 30);
  // medic aura heals a hurt squadmate standing close
  quiet(s);
  ass.x = med.x + 1; ass.y = med.y; ass.hp = 50;
  for (let i = 0; i < TICK_RATE * 2; i++) step(s, {});
  assert.ok(ass.hp > 50);
});

test('firing uses ammo and reloading refills from reserve', () => {
  const s = testMission('fire');
  quiet(s);
  const p = s.players[0];
  const g = p.guns[0], w = WEAPONS[g.id];
  step(s, { 1: { fire: true, ax: p.x + 5, ay: p.y } });
  assert.equal(g.mag, w.mag - 1);
  step(s, { 1: { reload: true } });
  for (let i = 0; i < w.reload + 2; i++) step(s, {});
  assert.equal(g.mag, w.mag);
  assert.equal(g.reserve, w.reserve - 1);
});

test('friendly fire: shooting through a squadmate hurts them', () => {
  const s = testMission('ff');
  quiet(s);
  const [p, q, ...rest] = s.players;
  const bx = s.base.x, by = s.base.y;
  p.x = bx - 3; p.y = by + 3; q.x = bx; q.y = by + 3;
  rest.forEach((r, i) => { r.x = bx - 3 + i * 2; r.y = by - 3; });
  for (let i = 0; i < 10; i++) step(s, { 1: { fire: true, ax: bx + 4, ay: by + 3 } });
  assert.ok(q.hp < q.maxHp, 'teammate took damage');
  assert.ok(p.stats.teamDamage > 0);
});

test('running is faster, drains stamina and exhausts', () => {
  const s = testMission('run');
  quiet(s);
  const p = s.players[0];
  p.x = s.base.x + 3.5; p.y = s.base.y + 3.5;
  let x0 = p.x;
  step(s, { 1: { mx: 1, my: 0 } });
  const walk = p.x - x0;
  x0 = p.x;
  step(s, { 1: { mx: 1, my: 0, run: true } });
  const run = p.x - x0;
  assert.ok(Math.abs(run / walk - RULES.runSpeedMult) < 1e-9);
  assert.ok(p.stamina < RULES.stamina);
  p.stamina = 0.5;
  step(s, { 1: { mx: -1, my: 0, run: true } });
  assert.equal(p.stamina, 0);
  assert.ok(p.exhausted);
  step(s, { 1: { mx: -1, my: 0, run: true } });
  assert.equal(p.running, false, 'cannot run while exhausted');
  for (let i = 0; i < TICK_RATE * 3; i++) step(s, {});
  assert.ok(p.stamina > RULES.exhaustedUntil);
  step(s, { 1: { mx: 1, my: 0, run: true } });
  assert.ok(p.running && !p.exhausted, 'rested enough to run again');
});

test('device placement checks scrap, range, rock and overlap', () => {
  const s = testMission('dev', 'assault', { devices: ['barricade', 'turret'] });
  quiet(s);
  const p = s.players[0];
  p.x = s.base.x + 4; p.y = s.base.y + 0.5;
  const tx = p.x + 1.2, ty = p.y;
  assert.equal(canPlace(s, p, 'mine', tx, ty), 'not in loadout');
  assert.equal(canPlace(s, p, 'barricade', p.x + 9, ty), 'too far');
  assert.equal(canPlace(s, p, 'barricade', s.base.x + 1.6, s.base.y), 'too close to base');
  const before = p.scrap;
  step(s, { 1: { device: { slot: 0, x: tx, y: ty } } });
  assert.equal(s.devices.length, 1);
  assert.equal(p.scrap, before - 10);
  assert.ok(p.stamina < RULES.stamina, 'placing is exertion');
  assert.equal(canPlace(s, p, 'turret', tx, ty), 'occupied');
  p.scrap = 0;
  assert.equal(canPlace(s, p, 'turret', tx, ty + 1), 'not enough scrap');
});

test('charge stratagems run out; utility stratagems recharge', () => {
  const s = testMission('strat', 'assault', { stratagems: ['napalm', 'resupply'] });
  quiet(s);
  const p = s.players[0];
  const napalm = p.strats[0];
  for (let i = 0; i < STRATAGEMS.napalm.charges + 1; i++) {
    s.tick = napalm.readyAt;
    step(s, { 1: { strat: { slot: 0, x: p.x + 10, y: p.y } } });
  }
  assert.equal(napalm.charges, 0);
  assert.equal(p.stats.stratsUsed, STRATAGEMS.napalm.charges);
  step(s, { 1: { strat: { slot: 1, x: p.x, y: p.y } } });
  assert.equal(p.strats[1].charges, null);
  assert.ok(p.strats[1].readyAt > s.tick);
});

test('downed players come back by spending squad reinforcements', () => {
  const s = testMission('reinf');
  quiet(s);
  const p = s.players[0];
  const pool = s.reinforcements;
  p.hp = 1;
  s.enemies.push({ id: 999, type: 'warrior', x: p.x + 0.5, y: p.y, ox: 0, oy: 0, hp: 9999, maxHp: 9999, cd: 0, dead: false, elite: false, r: 0.42, dmg: 50, scrap: 0, broodAt: 0 });
  step(s, {});
  assert.equal(p.alive, false);
  s.enemies = [];
  for (let i = 0; i < RULES.reinforceDelay + 1; i++) step(s, {});
  assert.equal(p.alive, true);
  assert.equal(s.reinforcements, pool - 1);
});

test('squad wiped with no reinforcements loses the mission', () => {
  const s = testMission('wipe');
  quiet(s);
  s.reinforcements = 0;
  for (const p of s.players) { p.alive = false; p.hp = 0; }
  step(s, {});
  assert.equal(s.result, 'lose');
  assert.equal(s.endReason, 'squad wiped out');
});

test('base destroyed loses the mission', () => {
  const s = testMission('base');
  s.base.hp = 0;
  step(s, {});
  assert.equal(s.result, 'lose');
});

test('extraction: only players inside the landing zone get out', () => {
  const s = testMission('ext');
  quiet(s);
  s.phase = 'extract'; s.waveIndex = s.waves.length;
  const [a, b] = s.players;
  a.x = s.extract.x; a.y = s.extract.y;
  step(s, {});
  assert.ok(s.extract.calledAt > 0);
  while (!s.result) { s.enemies = []; step(s, {}); a.x = s.extract.x; a.y = s.extract.y; }
  assert.equal(s.result, 'win');
  assert.ok(a.extracted);
  assert.ok(!b.extracted);
});

test('full bot missions finish with a result at 4 and 12 players', () => {
  for (const size of [4, 12]) {
    const s = runMission({ seed: `full${size}`, players: buildSquad(`full${size}`, size) });
    assert.ok(s.result === 'win' || s.result === 'lose');
    assert.notEqual(s.endReason, 'timeout');
  }
});
