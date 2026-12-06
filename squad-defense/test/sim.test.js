import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MODS, RULES, SCRAP, STRATAGEMS, TICK_RATE, WEAPONS } from '../src/config.js';
import { createMission, serialize, stateHash, step, validateLoadout } from '../src/sim.js';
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

test('loadouts: weapon slots and support slots from the modifiers', () => {
  assert.throws(() => validateLoadout({ primary: 'sidearm' }), 'a sidearm is not a main weapon');
  assert.throws(() => validateLoadout({ secondary: 'lmg' }));
  assert.throws(() => validateLoadout({ stratagems: ['napalm', 'napalm'] }), 'no duplicates');
  assert.throws(() => validateLoadout({ stratagems: ['napalm', 'resupply'] }, { supportSlots: 1, itemSlots: 2 }), 'only one slot open');
  assert.equal(validateLoadout({ stratagems: [] }, { supportSlots: 0, itemSlots: 2 }).stratagems.length, 0, 'a level 1 cadet brings no support');
  assert.equal(validateLoadout({ primary: 'flamer' }).primary, 'flamer');
});

test('modifiers apply: health, frags, cooldowns, healing aura', () => {
  const players = [
    { mods: { ...DEFAULT_MODS, hp: 20, frag: 2 }, loadout: { items: ['frag', 'medkit'] } },
    { mods: { ...DEFAULT_MODS, cd_defense: 0.25 }, loadout: { stratagems: ['gun_sentry'] } },
    { mods: { ...DEFAULT_MODS } },
    { mods: { ...DEFAULT_MODS, aura: 3 } },
  ];
  const s = createMission({ seed: 'mods', players });
  const [a, eng, c, med] = s.players;
  assert.equal(a.maxHp, RULES.playerHp + 20);
  assert.equal(a.items.find((i) => i.id === 'frag').charges, 5);
  quiet(s);
  step(s, { 2: { strat: { slot: 0, x: eng.x + 2, y: eng.y } } });
  assert.equal(eng.strats[0].readyAt - s.tick, Math.round(STRATAGEMS.gun_sentry.cooldown * 0.75));
  c.x = med.x + 1; c.y = med.y; c.hp = 50;
  for (let i = 0; i < TICK_RATE * 2; i++) step(s, {});
  assert.ok(c.hp > 50);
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

test('support items are called in: sentries, mine fields and barricade lines drop at the beacon', () => {
  const s = testMission('dev', { cd_defense: 0.25 }, { stratagems: ['gun_sentry', 'minefield', 'barricades', 'rocket_drop'] });
  quiet(s);
  const p = s.players[0];
  p.x = s.base.x + 6.5; p.y = s.base.y + 0.5;
  const call = (slot, x, y) => { step(s, { 1: { strat: { slot, x, y } } }); for (let i = 0; i < TICK_RATE * 3; i++) step(s, {}); };
  call(0, p.x + 3, p.y);
  const sentry = s.devices.find((d) => d.type === 'turret');
  assert.ok(sentry, 'gun sentry landed');
  assert.ok(sentry.expiresAt > s.tick, 'sentries run out after a while');
  assert.ok(p.strats[0].readyAt - s.tick < STRATAGEMS.gun_sentry.cooldown, 'engineer cooldown is shorter');
  call(1, p.x + 6, p.y + 3);
  assert.equal(s.devices.filter((d) => d.type === 'mine').length, STRATAGEMS.minefield.deploy.count);
  call(2, p.x, p.y - 4);
  assert.equal(s.devices.filter((d) => d.type === 'barricade').length, 3);
  assert.equal(p.loot.scrap, 0, 'nothing costs scrap');
  // disposable rocket tubes land next to you; picking one up fills the third (support) slot
  call(3, p.x, p.y);
  const drop = s.pickups.find((k) => k.kind === 'weapon');
  assert.ok(drop);
  p.x = drop.x; p.y = drop.y;
  step(s, {});
  assert.equal(p.guns[2].id, 'eat');
  assert.equal(s.pickups.filter((k) => k.kind === 'weapon').length, 1, 'the second tube is still there for a squadmate');
  // one shot, then the tube is gone and the primary is back in hand
  s.pickups = []; // walk away from the second tube
  p.slot = 2;
  step(s, { 1: { ax: p.x + 8, ay: p.y, fire: true } });
  assert.equal(p.guns[2], null);
  assert.equal(p.slot, 0);
});

test('scrap is loot: picked up, dropped on death, banked only on extraction', () => {
  const s = testMission('loot');
  quiet(s);
  const p = s.players[0];
  assert.equal(p.loot.scrap, 0);
  const caches = s.pickups.filter((k) => k.kind === 'loot' && k.res === 'scrap');
  assert.ok(caches.length >= SCRAP.defenseCaches - 1, 'caches on the map');
  const cache = caches[0];
  p.x = cache.x; p.y = cache.y;
  step(s, {});
  assert.equal(p.loot.scrap, cache.amount);
  // going down drops it on the spot
  p.hp = 1;
  s.enemies.push({ id: 998, type: 'warrior', x: p.x + 0.5, y: p.y, fx: -1, fy: 0, ox: 0, oy: 0, hp: 9999, maxHp: 9999, cd: 0, dead: false, elite: false, r: 0.42, dmg: 50, broodAt: 0 });
  for (let i = 0; i < 40 && p.alive; i++) step(s, {});
  assert.ok(!p.alive);
  assert.equal(p.loot.scrap, 0);
  assert.ok(s.pickups.some((k) => k.kind === 'loot' && k.res === 'scrap' && k.amount === cache.amount));
});

test('charge stratagems run out; utility stratagems recharge', () => {
  const s = testMission('strat', null, { stratagems: ['napalm', 'resupply', 'repair', 'tar_pit'] });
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
  s.enemies.push({ id: 999, type: 'warrior', x: p.x + 0.5, y: p.y, ox: 0, oy: 0, hp: 9999, maxHp: 9999, cd: 0, dead: false, elite: false, r: 0.42, dmg: 50, broodAt: 0 });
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
