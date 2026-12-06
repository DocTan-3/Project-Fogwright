import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, WEAPONS } from '../src/config.js';
import { FRONT, REAR, SIDE, armorOf, hitMult, hitSide, penMult } from '../src/armor.js';
import { explode, spawnEnemy, step } from '../src/sim.js';
import { makeInputs } from '../src/bots.js';
import { quiet, testMission } from './helpers.js';

const bug = (type, fx = 1, fy = 0, elite = false) => ({ type, x: 10, y: 10, fx, fy, elite });

test('penetration above armor does full damage, equal is reduced, below bounces', () => {
  assert.equal(penMult(3, 2), 1);
  assert.equal(penMult(2, 2), ARMOR.equalMult);
  assert.equal(penMult(1, 2), 0);
});

test('hits land on the front, side or rear plate by where they come from', () => {
  const e = bug('ravager'); // facing +x
  assert.equal(hitSide(e, 15, 10), FRONT);
  assert.equal(hitSide(e, 10, 15), SIDE);
  assert.equal(hitSide(e, 5, 10), REAR);
  const [front, side, rear] = ENEMIES.ravager.armor;
  assert.equal(armorOf(e, FRONT), front);
  assert.equal(armorOf(bug('ravager', 1, 0, true), FRONT), front + ARMOR.eliteFront);
  // a medium rifle bounces off a ravager's front but does bonus damage from behind
  assert.equal(hitMult(e, WEAPONS.assault_rifle.ap, 15, 10), front >= 2 ? (front === 2 ? ARMOR.equalMult : 0) : 1);
  assert.equal(hitMult(e, WEAPONS.assault_rifle.ap, 5, 10), (rear < 2 ? 1 : 0) * ARMOR.rearBonus);
  assert.ok(side >= 0);
  // anti-tank goes through any plate
  for (const s of [[15, 10], [10, 15], [5, 10]]) assert.ok(hitMult(e, WEAPONS.rocket.ap, ...s) >= 1);
});

test('light shots bounce off armored plates in the simulation; flanking gets through', () => {
  const s = testMission('armor', 'engineer', { primary: 'smg' });
  quiet(s);
  const me = s.players[0];
  spawnEnemy(s, 'ravager', { x: me.x + 4, y: me.y }, 1);
  const e = s.enemies[0];
  e.x = me.x + 4; e.y = me.y; e.fx = -1; e.fy = 0; // facing the player
  for (const p of s.players.slice(1)) p.alive = false;
  const hp = e.hp;
  const fire = (ticks) => { for (let i = 0; i < ticks; i++) { e.x = me.x + 4; e.y = me.y; step(s, { 1: { mx: 0, my: 0, ax: e.x, ay: e.y, fire: true } }); } };
  e.fx = -1; fire(1);
  ENEMIES.ravager.turn = 0; // hold its facing still for the test
  try {
    let deflects = 0;
    for (let i = 0; i < 10; i++) { fire(1); deflects += s.events.filter((v) => v.type === 'deflect').length; }
    assert.equal(e.hp, hp, 'SMG bounces off the front');
    assert.ok(deflects > 0, 'bounces are reported for the renderer');
    e.fx = 1; e.fy = 0; // now it faces away: we are behind it
    fire(10);
    assert.ok(e.hp < hp, 'SMG hurts it from behind');
  } finally { ENEMIES.ravager.turn = 0.1; }
});

test('blasts use the side plate; heavy explosives hurt armored bugs', () => {
  const s = testMission('blast');
  quiet(s);
  spawnEnemy(s, 'ravager', { x: 20, y: 20 }, 1);
  const e = s.enemies[0];
  const hp = e.hp;
  explode(s, e.x + 1, e.y, 2, 100, 1, 'test', false, ENEMIES.ravager.armor[1] - 1);
  assert.equal(e.hp, hp, 'a blast below the side armor bounces');
  explode(s, e.x + 1, e.y, 2, 100, 1, 'test', false, 4);
  assert.ok(e.hp < hp);
});

test('bugs turn toward where they walk, at their own pace', () => {
  const s = testMission('turn');
  s.phaseEndsAt = 0;
  for (let i = 0; i < 400 && !s.enemies.length; i++) step(s, makeInputs(s));
  const e = s.enemies[0];
  e.fx = 0; e.fy = -1;
  const x0 = e.x, y0 = e.y;
  for (let i = 0; i < 30; i++) step(s, makeInputs(s));
  const mx = e.x - x0, my = e.y - y0, l = Math.hypot(mx, my);
  if (l > 0.5) assert.ok((e.fx * mx + e.fy * my) / l > 0.3, 'facing follows movement');
  assert.ok(Math.abs(Math.hypot(e.fx, e.fy) - 1) < 1e-6);
});
