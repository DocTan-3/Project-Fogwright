import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSquad } from '../src/mission.js';
import { createMission, spawnEnemy, step } from '../src/sim.js';
import { ENEMY_IDS, DEFAULT_MODS, GARRISON, STRATAGEMS } from '../src/config.js';
import { newProfile, owns, statsFor, upgradeModule, shipTier, available } from '../src/progression.js';
import { squadFor, carrierPose, carrierGroundTicks } from '../src/garrison.js';

function make(tier = 1, seed = 'gd1') {
  const lo = { primary: 'assault_rifle', secondary: 'sidearm', support: null, backpack: 'none', items: [], stratagems: ['garrison_drop'] };
  const s = createMission({ pods: false, seed, mode: 'op', players: buildSquad(seed, 2, { loadout: lo, mods: { ...DEFAULT_MODS, barracks: tier }, level: 15 }, 1) });
  s.enemies = [];
  return s;
}
const call = (s, x, y) => step(s, { 1: { strat: { slot: 0, x, y } } });
const idle = (s, n) => { for (let i = 0; i < n; i++) step(s, {}); };

test('Barracks sets the squad: Mk I is 2 rifles, SMG, medic, then +rifle, +SMG, +rifle, +medic', () => {
  assert.deepEqual(squadFor(1), ['ar', 'ar', 'smg', 'medic']);
  assert.equal(squadFor(2).length, 5); assert.equal(squadFor(3).at(-1), 'smg');
  assert.equal(squadFor(5).length, 8); assert.equal(squadFor(5).filter((k) => k === 'medic').length, 2);
});

test('the call needs the Barracks deck and uses the orange role', () => {
  const p = newProfile();
  assert.ok(!owns(p, 'g:barracks') && !available(p).stratagems.includes('garrison_drop'));
  p.level = 40; p.bank.data = 500;
  assert.ok(upgradeModule(p, 'barracks') && shipTier(p, 'barracks') === 1);
  assert.ok(available(p).stratagems.includes('garrison_drop'));
  assert.equal(statsFor(p).barracks, 1);
  assert.equal(STRATAGEMS.garrison_drop.role, 'garrison');
});

test('the carrier lands on a pad, lets the squad out and flies off', () => {
  const s = make(1);
  const p = s.players[0];
  const pad = s.map.pads[0];
  call(s, pad.x, pad.y); // the nearest pad to the throw point is used
  idle(s, STRATAGEMS.garrison_drop.delay + 2);
  assert.equal(s.carriers.length, 1, 'carrier inbound');
  const cr = s.carriers[0];
  assert.ok(s.map.pads.some((q) => Math.abs(q.x - cr.x) < 0.01) || cr.w === 14 || cr.h === 14);
  let landed = 0, outAt = null;
  for (let i = 0; i < 400; i++) {
    idle(s, 1);
    const pose = carrierPose(cr, s.tick);
    if (pose.stage === 'unload' && !landed) landed = s.tick;
    if (s.troopers.length === 4 && outAt === null) outAt = s.tick;
  }
  assert.equal(s.troopers.length, 4);
  assert.deepEqual(s.troopers.map((t) => t.kind).sort(), ['ar', 'ar', 'medic', 'smg']);
  assert.equal(s.carriers.length, 0, 'carrier gone');
  const t = s.troopers[0];
  assert.equal(t.maxHp, 35); assert.ok(p.maxHp >= 100);
  assert.ok(carrierGroundTicks(4) / 20 < 6);
});

test('troopers shoot bugs, bugs hurt troopers, and they never shoot the squad', () => {
  const s = make(1);
  const pad = s.map.pads[0];
  call(s, pad.x, pad.y);
  idle(s, 400);
  for (const q of s.players) { q.x = pad.x + 3; q.y = pad.y; }
  s.enemies = [];
  const rifle = s.troopers.find((t) => t.kind === 'ar');
  const before = s.players.map((p) => p.hp);
  spawnEnemy(s, ENEMY_IDS[0], { x: rifle.x + 5, y: rifle.y }, 1, false);
  const e = s.enemies.at(-1);
  e.ai = null;
  e.dmg = 0; // this bug is harmless: the point is that the squad takes nothing from trooper fire
  const hp0 = e.hp;
  let shots = 0;
  for (let i = 0; i < 80 && !e.dead; i++) { idle(s, 1); s.enemies = s.enemies.filter((q) => q === e); shots += s.events.filter((ev) => ev.type === 'trooper_shot').length; }
  assert.ok(shots > 0, 'troopers fired');
  assert.ok(e.dead || e.hp < hp0, 'the bug took hits');
  assert.deepEqual(s.players.map((p) => p.hp), before, 'no friendly fire');
  // a bug in melee range hurts a trooper
  const victim = s.troopers[0];
  spawnEnemy(s, ENEMY_IDS[0], { x: victim.x + 0.5, y: victim.y }, 1, false);
  const bug = s.enemies.at(-1);
  bug.ai = null; bug.dmg = 10; for (const q of s.players) { q.x = victim.x - 30; q.y = victim.y; }
  const hp1 = victim.hp;
  for (let i = 0; i < 40; i++) { idle(s, 1); s.enemies = s.enemies.filter((q) => q === bug); }
  assert.ok(victim.hp < hp1 || victim.dead || bug.dead);
});

test('the roster is capped and a full roster refuses the call without spending it', () => {
  const s = make(1);
  const pad = s.map.pads[0];
  s.troopers = Array.from({ length: GARRISON.cap - 2 }, (_, i) => ({ id: 9000 + i, owner: 1, kind: 'ar', x: 0, y: 0, hp: 1, maxHp: 1, dead: false, leaveAt: 1e9, cd: 0, reload: 0, shots: 0, slot: i, dx: 1, dy: 1, born: 0 }));
  const before = s.players[0].strats[0].readyAt;
  call(s, pad.x, pad.y);
  assert.equal(s.carriers.length, 0); assert.equal(s.players[0].strats[0].readyAt, before);
});

test('troopers leave after their tour', () => {
  const s = make(1);
  s.op.nextAmbient = 1e9; s.op.nextBreach = 1e9; // an idle squad must survive the whole tour, whatever the map

  const pad = s.map.pads[0];
  call(s, pad.x, pad.y);
  idle(s, 400);
  assert.ok(s.troopers.length === 4);
  idle(s, GARRISON.stay);
  assert.equal(s.troopers.length, 0);
});
