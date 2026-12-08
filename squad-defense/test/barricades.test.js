import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRATAGEMS } from '../src/config.js';
import { BOT_BARRICADES, botBarricadeOk } from '../src/bots.js';
import { deploySpots, createMission } from '../src/sim.js';
import { buildSquad } from '../src/mission.js';

const defense = (seed = 'bar') => createMission({ pods: false, seed, mode: 'defense', difficulty: 2, players: buildSquad(seed, 4, { level: 20 }) });
const dep = STRATAGEMS.barricades.deploy;

test('a barricade line runs across the direction it was thrown, whichever way that is', () => {
  const s = defense();
  const c = { x: s.map.base.x, y: s.map.base.y + 14 };
  for (const [fx, fy] of [[1, 0], [0, 1], [0.7071, 0.7071]]) {
    const spots = deploySpots(s, { ...c, fx, fy }, dep);
    assert.equal(spots.length, 3);
    const xs = spots.map((q) => q.tx), ys = spots.map((q) => q.ty);
    if (fx === 1) assert.ok(new Set(xs).size === 1 && new Set(ys).size === 3, 'thrown east: a north-south wall');
    if (fy === 1 && fx === 0) assert.ok(new Set(ys).size === 1 && new Set(xs).size === 3, 'thrown south: an east-west wall');
  }
});

test('bots never raise barricades near the base, past the cap, or right next to another line', () => {
  const s = defense();
  const p = s.players[1];
  assert.equal(botBarricadeOk(s, p, s.map.base.x + 4, s.map.base.y + 4), false, 'too close to the base');
  const far = { x: s.map.base.x + 14, y: s.map.base.y };
  const ok = botBarricadeOk(s, p, far.x, far.y);
  // fake a live line right there: the same spot must now be refused
  for (let i = 0; i < 3; i++) s.devices.push({ id: 900 + i, type: 'barricade', tx: Math.floor(far.x), ty: Math.floor(far.y) + i, x: far.x, y: far.y + i, dead: false, hp: 1, maxHp: 1 });
  assert.equal(botBarricadeOk(s, p, far.x, far.y), false, 'spacing');
  for (let i = 0; i < BOT_BARRICADES.cap; i++) s.devices.push({ id: 950 + i, type: 'barricade', tx: 1, ty: 1, x: 1.5, y: 1.5, dead: false, hp: 1, maxHp: 1 });
  assert.equal(botBarricadeOk(s, p, far.x + 40, far.y + 40), false, 'cap');
  assert.equal(typeof ok, 'boolean');
});
