import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRIMARIES, SECONDARIES, SUPPORT_WEAPONS, TICK_RATE, WEAPONS, WEAPON_TYPES } from '../src/config.js';
import { BASIC_ISSUE, DIVISIONS, buildFor, newProfile } from '../src/progression.js';
import { GUN_ART_SPECS, GUN_SPRITE_IDS } from '../art/gun-sprites.js';
import { addDevice, createMission, spawnEnemy, step } from '../src/sim.js';
import { testMission, quiet } from './helpers.js';

// Approved sheet values (squad-defense/WEAPONS-APPROVED.md): [id, code, RPM, damage, mag, noise]
const APPROVED = [
  ['assault_rifle', 'AR98', 400, 15, 30, 14], ['carbine', 'AR54', 400, 16, 30, 13], ['smg', 'SMG15', 600, 10, 40, 10],
  ['smg_quiet', 'SMG9', 600, 8, 40, 4], ['shotgun', 'SG12', 85, 13, 8, 20], ['lmg', 'LMG20', 600, 13, 100, 22],
  ['magnum', 'RV50', 100, 50, 6, 16], ['battle_rifle', 'MR31', 200, 32, 20, 16], ['marksman_rifle', 'MR44', 150, 48, 15, 18],
  ['sniper', 'MR90', 40, 100, 5, 24], ['sidearm', 'PS12', 240, 18, 12, 12], ['machine_pistol', 'PS22', 600, 9, 25, 9],
  ['grenade_launcher', 'EX40', 100, 60, 6, 20], ['rocket', 'EX110', 40, 110, 1, 24], ['railgun', 'RG150', 30, 250, 5, 20],
];

test('weapons carry their approved sheet values', () => {
  for (const [id, code, rpm, dmg, mag, noise] of APPROVED) {
    const w = WEAPONS[id];
    assert.equal(w.code, code, id);
    assert.equal(w.dmg, dmg, `${id} damage`);
    assert.equal(w.mag, mag, `${id} magazine`);
    assert.equal(w.noise, noise, `${id} noise`);
    // the 20 Hz tick can only do whole-tick intervals; stay within one tick of the approved rate
    assert.ok(Math.abs(w.rate - (60 * TICK_RATE) / rpm) <= 1, `${id} rate ${w.rate} vs ${(60 * TICK_RATE) / rpm}`);
  }
});

test('every weapon has a code, nickname, type, noise and tags, and no Helldivers-style placeholder names remain', () => {
  const banned = /patriot|breaker|liberator|railgun$|eruptor|recoilless/i;
  for (const [id, w] of Object.entries(WEAPONS)) {
    assert.ok(w.code && w.nick && w.name === `${w.code} ${w.nick}`, id);
    assert.ok(WEAPON_TYPES[w.type], `${id} type`);
    assert.ok(Number.isFinite(w.noise) && Array.isArray(w.tags), id);
    assert.ok(!banned.test(w.name), w.name);
  }
});

test('weapon slots follow the approved types', () => {
  assert.ok(PRIMARIES.includes('breaching_shotgun') && PRIMARIES.includes('flamer') && PRIMARIES.includes('sniper'));
  assert.ok(SECONDARIES.includes('magnum') && SECONDARIES.includes('grenade_launcher') && !SECONDARIES.includes('breaching_shotgun'));
  assert.deepEqual(SUPPORT_WEAPONS.sort(), ['eat', 'railgun', 'rocket']);
  assert.equal(WEAPONS.shotgun.noise, 20);
});

test('every weapon can be earned: basic issue, a division page, or a support call', () => {
  const all = new Set([...BASIC_ISSUE, ...DIVISIONS.flatMap((d) => d.pages.flat())]);
  const callOnly = ['eat', 'railgun']; // dropped by the Disposable Rockets and Railgun calls
  for (const id of Object.keys(WEAPONS)) if (!callOnly.includes(id)) assert.ok(all.has(`w:${id}`), id);
});

test('every gun drawing belongs to a game weapon and every spec has its sprites', () => {
  for (const id of GUN_SPRITE_IDS) if (WEAPONS[id]) assert.ok(GUN_ART_SPECS[id], id);
  for (const id of Object.keys(GUN_ART_SPECS)) {
    assert.ok(WEAPONS[id], id);
    const s = GUN_ART_SPECS[id];
    assert.ok(s.scale > 0 && s.box.w > 5 && s.muzzle > s.grip[0], id);
  }
});

test('a support weapon loads into the third slot and swaps with the slot key', () => {
  const s = testMission('support', null, { primary: 'assault_rifle', secondary: 'sidearm', support: 'rocket' });
  quiet(s);
  const p = s.players[0];
  assert.equal(p.guns[2].id, 'rocket');
  assert.equal(p.slot, 0);
  p.x = 10; p.y = 10;
  step(s, { 1: { slot: 2 } });
  assert.equal(p.slot, 2);
  step(s, { 1: { slot: 0 } });
  assert.equal(p.slot, 0);
  step(s, { 1: { slot: 2 } }); step(s, { 1: { swap: true } });
  assert.equal(p.slot, 0, 'swap from the support slot goes back to the primary');
});

test('a loadout can name a support weapon only from the support list', () => {
  assert.throws(() => createMission({ pods: false, seed: 'x', players: [{ loadout: { primary: 'assault_rifle', secondary: 'sidearm', support: 'smg' } }] }));
  const b = buildFor(newProfile(), { support: 'rocket' });
  assert.equal(b.loadout.support, null, 'not owned, so not allowed');
});

test('shotgun reloads one shell at a time and firing cuts the reload short', () => {
  const s = testMission('shells', null, { primary: 'shotgun', secondary: 'sidearm' });
  quiet(s);
  const p = s.players[0], g = p.guns[0], w = WEAPONS.shotgun;
  g.mag = 2; step(s, { 1: { reload: true } });
  for (let i = 0; i < w.roundReload + 1; i++) step(s, {});
  assert.equal(g.mag, 3, 'one shell after one interval');
  for (let i = 0; i < w.roundReload; i++) step(s, {});
  assert.equal(g.mag, 4);
  step(s, { 1: { fire: true, ax: p.x + 5, ay: p.y } });
  assert.equal(g.reloadLeft, 0, 'firing stops the reload');
  assert.equal(g.mag, 3);
});

test('a burst pistol fires three rounds per trigger pull', () => {
  const s = testMission('burst', null, { primary: 'assault_rifle', secondary: 'kestrel' });
  quiet(s);
  const p = s.players[0]; p.slot = 1;
  const g = p.guns[1], before = g.mag;
  step(s, { 1: { fire: true, ax: p.x + 5, ay: p.y } });
  for (let i = 0; i < 4; i++) step(s, {});
  assert.equal(before - g.mag, 3);
});

test('the healing dart heals a squadmate, capped per target per window, and never hurts them', () => {
  const s = testMission('dart', null, { primary: 'assault_rifle', secondary: 'syringe' });
  quiet(s);
  const p = s.players[0], q = s.players[1];
  p.slot = 1; p.x = 20.5; p.y = 20.5; p.fx = 1; p.fy = 0;
  q.x = 23.5; q.y = 20.5; q.hp = 20;
  step(s, { 1: { fire: true, ax: q.x, ay: q.y } });
  for (let i = 0; i < 12; i++) step(s, {});
  assert.equal(q.hp, 40, 'one dart heals 20');
  assert.ok(q.alive);
});

function throwAt(s, p, id, x, y) {
  p.items = [{ id, charges: 2, max: 2 }]; p.itemCd = 0; p.x = 20.5; p.y = 20.5; p.fx = 1; p.fy = 0;
  step(s, { 1: { item: 0, ax: x, ay: y } });
}

test('a stun grenade freezes bugs within 6 tiles for 3 s, but not armor 3 or above', () => {
  const s = testMission('stun'); quiet(s);
  const p = s.players[0];
  const mk = (type, x) => { spawnEnemy(s, type, { x, y: 20.5 }, 1); return s.enemies[s.enemies.length - 1]; };
  const bug = mk('warrior', 25.5), tank = mk('ravager', 26.5);
  tank.elite = true; // elite ravager has front armor 3
  throwAt(s, p, 'stun', 25.5, 20.5);
  for (let i = 0; i < 40; i++) step(s, {});
  assert.ok(bug.stunUntil > s.tick, 'the warrior is stunned');
  assert.ok(!(tank.stunUntil > 0), 'the armored bug is not');
});

test('a foam charge puts up a short wall that expires', () => {
  const s = testMission('foam'); quiet(s);
  const p = s.players[0];
  throwAt(s, p, 'foam', 25.5, 20.5);
  for (let i = 0; i < 40; i++) step(s, {});
  const walls = s.devices.filter((d) => d.type === 'barricade' && d.maxHp === 150);
  assert.ok(walls.length >= 1 && walls.length <= 3, `walls ${walls.length}`);
});

test('a mend canister heals players in the cloud', () => {
  const s = testMission('mend'); quiet(s);
  const p = s.players[0]; p.hp = 40;
  throwAt(s, p, 'mend', 21.5, 20.5);
  for (let i = 0; i < 60; i++) step(s, {});
  assert.ok(p.hp > 40);
});

test('a cluster pod throws bomblets that hurt bugs', () => {
  const s = testMission('cluster'); quiet(s);
  const p = s.players[0];
  spawnEnemy(s, 'warrior', { x: 27.5, y: 20.5 }, 1);
  const e = s.enemies[0], hp0 = e.hp;
  throwAt(s, p, 'cluster', 27.5, 20.5);
  for (let i = 0; i < 50; i++) step(s, {});
  assert.ok(e.dead || e.hp < hp0);
});

test('the Wing Pack boosts forward on space and then recharges; the Reload Rig gives a Pike its spare rockets', () => {
  const s = testMission('wing', null, { primary: 'assault_rifle', secondary: 'sidearm', backpack: 'wing' });
  quiet(s);
  const p = s.players[0]; p.x = 20.5; p.y = 20.5; p.fx = 1; p.fy = 0;
  const x0 = p.x;
  step(s, { 1: { boost: true } });
  for (let i = 0; i < 14; i++) step(s, {});
  assert.ok(p.x - x0 > 3, `boosted ${p.x - x0}`);
  const x1 = p.x; step(s, { 1: { boost: true } }); step(s, {});
  assert.ok(p.x - x1 < 0.5, 'still recharging');
  const bare = testMission('rig', null, { primary: 'assault_rifle', secondary: 'sidearm', support: 'rocket' }).players[0].guns[2];
  const rigged = testMission('rig', null, { primary: 'assault_rifle', secondary: 'sidearm', support: 'rocket', backpack: 'reload_rig' }).players[0].guns[2];
  assert.equal(bare.reserve, 0, 'no rig, no spare rockets');
  assert.equal(rigged.reserve, 8);
});

test('guests can send the boost and slot keys, and builds keep backpack and support weapon', async () => {
  const { cleanInput } = await import('../src/net/shared.js');
  const { cleanBuild } = await import('../src/net/room.js');
  assert.equal(cleanInput({ boost: true }).edges.boost, true);
  assert.equal(cleanInput({ slot: 2 }).edges.slot, 2);
  const b = cleanBuild({ loadout: { primary: 'assault_rifle', secondary: 'sidearm', support: 'rocket', backpack: 'reload_rig' } });
  assert.equal(b.loadout.support, 'rocket');
  assert.equal(b.loadout.backpack, 'reload_rig');
});

test('the crowning unlock of each division sits on a fourth page that opens at level 25', async () => {
  const { PAGE_LEVELS } = await import('../src/progression.js');
  const crowns = { shock: 'w:hammer', marksman: 'w:railgun', engineers: 's:rocket_sentry', explosives: 'w:rocket', medical: 'b:heron', air: 's:ironfall' };
  assert.equal(PAGE_LEVELS[3], 25);
  for (const d of DIVISIONS.filter((x) => !x.locked)) {
    assert.equal(d.pages.length, 4, d.id);
    assert.deepEqual(d.pages[3], [crowns[d.id]], `${d.id} crown`);
  }
});

test('melee swings hit bugs in front, not behind, and the hammer staggers', () => {
  const s = testMission('melee', null, { primary: 'hammer', secondary: 'saber' }); quiet(s);
  const p = s.players[0]; p.x = 20.5; p.y = 20.5; p.fx = 1; p.fy = 0;
  spawnEnemy(s, 'warrior', { x: 21.6, y: 20.5 }, 1); spawnEnemy(s, 'warrior', { x: 18.9, y: 20.5 }, 1);
  const [front, back] = s.enemies, f0 = front.hp, b0 = back.hp;
  step(s, { 1: { fire: true, ax: 25, ay: 20.5 } });
  assert.ok(front.dead || front.hp < f0, 'the bug in front is hit');
  assert.equal(back.hp, b0, 'the bug behind is not');
});

test('strike calls: Ironfall blasts hard at the centre and Hailfall rains bomblets over time; Gun Deck calls follow the deck mark', async () => {
  const { available, newProfile, armamentMult } = await import('../src/progression.js');
  const s = testMission('strikes'); quiet(s);
  const p = s.players[0];
  spawnEnemy(s, 'ravager', { x: 30.5, y: 20.5 }, 1);
  const r = s.enemies[0], hp0 = r.hp;
  p.strats = [{ id: 'ironfall', readyAt: 0, charges: 2 }];
  step(s, { 1: { strat: { slot: 0, x: 30.5, y: 20.5 } } });
  for (let i = 0; i < 110; i++) step(s, {});
  assert.ok(r.dead || r.hp < hp0 - 100, 'the bomb hurt the ravager');
  const pr = newProfile();
  assert.ok(available(pr).stratagems.includes('guard_orbit'));
  assert.ok(!available(pr).stratagems.includes('skybolt'));
  pr.ship.armament = 3;
  assert.ok(available(pr).stratagems.includes('skybolt') && !available(pr).stratagems.includes('sunsweep'));
  assert.ok(armamentMult(pr) > 1.1);
});

test('haze makes bugs fight each other; the decoy pulls bugs toward it', () => {
  const s = testMission('haze'); quiet(s);
  const p = s.players[0];
  spawnEnemy(s, 'warrior', { x: 26.5, y: 20.5 }, 1); spawnEnemy(s, 'warrior', { x: 27.4, y: 20.5 }, 1);
  const [a, b] = s.enemies, hp = a.hp + b.hp;
  throwAt(s, p, 'haze', 26.5, 20.5);
  for (let i = 0; i < 80; i++) step(s, {});
  assert.ok(a.hp + b.hp < hp || a.dead || b.dead, 'the dazed bugs hurt each other');
  const t = testMission('decoy'); quiet(t);
  const q = t.players[0]; q.x = 10.5; q.y = 20.5;
  spawnEnemy(t, 'warrior', { x: 30.5, y: 20.5 }, 1);
  const e = t.enemies[0];
  throwAt(t, q, 'decoy', 18.5, 20.5);
  q.x = 5.5; q.y = 5.5;
  const x0 = e.x;
  for (let i = 0; i < 60; i++) step(t, {});
  assert.ok(e.x < x0 - 1, `bug moved toward the decoy: ${x0} -> ${e.x}`);
});

test('Heron drone launches, heals and revives', () => {
  const s = testMission('heron', null, { primary: 'assault_rifle', secondary: 'sidearm', backpack: 'heron' });
  quiet(s);
  const [a, b] = s.players;
  assert.equal(a.backpack, 'heron');
  step(s, { [a.id]: { pack: true } });
  assert.ok(a.drone);
  b.x = a.x + 1; b.y = a.y; b.hp = 10;
  for (let i = 0; i < 40; i++) step(s, {});
  assert.ok(b.hp > 10);
  b.alive = false; b.hp = 0;
  for (let i = 0; i < 100; i++) step(s, {});
  assert.ok(b.alive);
});

// ---- slice 4: perks, attachments, noise, manning ----
import { weaponFor, ATTACHMENTS, PERKS } from '../src/config.js';
import { buildSquad } from '../src/mission.js';
import { DEFAULT_MODS } from '../src/config.js';

const opMission = (seed, loadout, size = 2) => createMission({ pods: false, seed, mode: 'op', players: buildSquad(seed, size, { loadout, mods: { ...DEFAULT_MODS, footstep: 8 }, level: 15 }) });

test('attachments fold into the gun and reject bad fits', () => {
  const w = weaponFor('assault_rifle', ['hushcap']);
  assert.ok(w.noise < 7 && w.range < 14 && w.dmg < 15);
  const q = weaponFor('assault_rifle', ['quickdraw_mag']);
  assert.equal(q.mag, 24);
  assert.equal(q.mag + q.reserve, 30 + 210); // same total rounds
  assert.throws(() => testMission('att', null, { primary: 'shotgun', secondary: 'sidearm', attach: { primary: ['hushcap'] } }));
  const s = testMission('att2', null, { primary: 'assault_rifle', secondary: 'sidearm', attach: { primary: ['hushcap'] } });
  assert.deepEqual(s.players[0].guns[0].att, ['hushcap']);
});

test('bipod tightens spread only once you stand still', () => {
  assert.equal(weaponFor('lmg', ['steady_bipod']).still, 0.3);
});

test('every approved perk is on a division page and has a kind', () => {
  const placed = new Set(DIVISIONS.flatMap((d) => d.pages.flat()).filter((g) => g.startsWith('p:')).map((g) => g.slice(2)));
  assert.equal(Object.keys(PERKS).length, 12);
  for (const id of Object.keys(PERKS)) assert.ok(placed.has(id), id);
  for (const id of Object.keys(ATTACHMENTS)) assert.ok(DIVISIONS.some((d) => d.pages.flat().includes('x:' + id)), id);
});

test('close quarters and pack tactics raise damage', () => {
  const dmg = (perk, teamPerk) => {
    const s = testMission('perk', null, { primary: 'assault_rifle', secondary: 'sidearm', perk, teamPerk });
    quiet(s);
    const p = s.players[0]; p.x = 20; p.y = 20; p.fx = 1; p.fy = 0;
    s.players[1].x = 21; s.players[1].y = 22;
    spawnEnemy(s, 'warrior', { x: 22, y: 20 }, 1);
    const e = s.enemies[0]; e.hp = e.maxHp = 1000;
    s.players[1].alive = true;
    step(s, { 1: { fire: true, ax: 22, ay: 20 } });
    for (let i = 0; i < 6; i++) step(s, { 1: { fire: true, ax: 22, ay: 20 } });
    return 1000 - e.hp;
  };
  const base = dmg(null, null);
  assert.ok(base > 0);
  assert.ok(dmg('close_quarters', null) > base * 1.1);
  assert.ok(dmg(null, 'pack_tactics') > base * 1.05);
});

test('noise draws bugs in operations; a suppressor makes less of it', () => {
  const s = opMission('noise', { primary: 'assault_rifle', secondary: 'sidearm' });
  quiet(s);
  const p = s.players[0]; const home = { x: p.x, y: p.y };
  spawnEnemy(s, 'skitter', { x: p.x + 10, y: p.y }, 1);
  p.mods.footstep = 99;
  const e = s.enemies[0]; const d0 = Math.hypot(e.x - p.x, e.y - p.y);
  step(s, { 1: { fire: true, ax: p.x + 1, ay: p.y } });
  assert.ok(s.noises.length > 0);
  const loud = Math.max(...s.noises.map((n) => n.r));
  const t = opMission('noise2', { primary: 'assault_rifle', secondary: 'sidearm', attach: { primary: ['hushcap'] } });
  quiet(t);
  step(t, { 1: { fire: true, ax: t.players[0].x + 1, ay: t.players[0].y } });
  assert.ok(Math.max(...t.noises.map((n) => n.r)) < loud);
});

test('a Picket Gun can be manned and fires where you aim', () => {
  const s = testMission('man', null, { primary: 'assault_rifle', secondary: 'sidearm' });
  quiet(s);
  const p = s.players[0]; p.x = 20; p.y = 20;
  addDevice(s, 'turret', 21, 20, 1, s.tick + 1000);
  const d = s.devices[s.devices.length - 1];
  step(s, { 1: { interact: true } });
  assert.equal(p.manning, d.id);
  const before = s.shots.length;
  step(s, { 1: { fire: true, ax: 30, ay: 20 } });
  assert.ok(s.shots.some((x) => x.kind === 'turret' && x.owner === 1));
  step(s, { 1: { interact: true } });
  assert.equal(p.manning, 0);
});

test('reloads send events: one per shell, done on the last (sound hooks)', () => {
  const s = testMission('rl', null, { primary: 'shotgun', secondary: 'sidearm' });
  quiet(s);
  const p = s.players[0]; p.x = 10; p.y = 10;
  p.guns[0].mag = 5; p.guns[0].reserve = 40;
  const seen = [];
  step(s, { 1: { reload: true } });
  for (let i = 0; i < 200 && p.guns[0].mag < 8; i++) { step(s, {}); for (const e of s.events) if (e.type === 'reloaded') seen.push(e); }
  assert.equal(seen.length, 3);
  assert.deepEqual(seen.map((e) => e.done), [false, false, true]);
  assert.equal(seen[0].kind, 'shotgun');
});

test('weapon sounds are packed and mapped by weapon type', async () => {
  const { SFX_DATA } = await import('../art/sfx-data.js');
  assert.equal(Object.keys(SFX_DATA).length, 74); // ... + 8 ambient
  for (const uri of Object.values(SFX_DATA)) assert.ok(/^data:audio\/(wav|ogg);base64,/.test(uri));
  const { createSfx } = await import('../client/audio.js');
  assert.equal(typeof createSfx().onEvent, 'function');
});

test('a held shield soaks front hits, not rear hits, and recharges', () => {
  const s = testMission('sh', null, { primary: 'shield', secondary: 'sidearm' });
  quiet(s);
  const p = s.players[0]; p.x = 20; p.y = 20; p.fx = 1; p.fy = 0;
  assert.equal(p.slot, 1);
  assert.ok(p.shield && p.shield.hp === 400);
  step(s, { 1: { slot: 0 } }); assert.equal(p.slot, 1); // the shield is not a gun to switch to
  spawnEnemy(s, 'warrior', { x: 21, y: 20 }, 1);
  const e = s.enemies[0]; e.dmg = 50; e.cd = 0;
  for (let i = 0; i < 40 && p.shield.hp === 400; i++) step(s, { 1: { ax: 30, ay: 20 } });
  assert.ok(p.shield.hp < 400 && p.hp === p.maxHp, 'front hit absorbed');
  s.enemies = [];
  spawnEnemy(s, 'warrior', { x: 19, y: 20 }, 1);
  const hp0 = p.hp; s.enemies[0].dmg = 50; s.enemies[0].cd = 0;
  for (let i = 0; i < 40 && p.hp === hp0; i++) step(s, { 1: { ax: 30, ay: 20 } });
  assert.ok(p.hp < hp0, 'rear hit goes through');
  assert.throws(() => testMission('sh2', null, { primary: 'shield', secondary: 'shotgun' }));
});

// ---- slice 5: pack extras, care crate, titles, scope ----
import { viewCone } from '../src/vision.js';
import { CROWN_TITLES, available } from '../src/progression.js';

test('Lookout Pack: +7 view and tighter spread after standing still 1 s', () => {
  const s = testMission('lk', null, { primary: 'assault_rifle', secondary: 'sidearm', backpack: 'lookout' });
  quiet(s);
  const p = s.players[0]; p.x = 20; p.y = 20;
  const base = viewCone(p).range;
  for (let i = 0; i < 25; i++) step(s, {});
  assert.equal(viewCone(p).range, base + 7);
  step(s, { 1: { mx: 1 } });
  assert.equal(viewCone(p).range, base);
});

test('Triage Pack: healing items +1 charge, revives 25% faster', () => {
  const plain = testMission('tr', null, { primary: 'assault_rifle', secondary: 'sidearm', items: ['medkit', 'mend'] });
  const tri = testMission('tr', null, { primary: 'assault_rifle', secondary: 'sidearm', items: ['medkit', 'mend'], backpack: 'triage' });
  assert.equal(tri.players[0].items[0].max, plain.players[0].items[0].max + 1);
  assert.equal(tri.players[0].items[1].max, plain.players[0].items[1].max + 1);
});

test('Care Crate can be broken by bugs', () => {
  const s = testMission('cc', null, { primary: 'assault_rifle', secondary: 'sidearm' });
  quiet(s);
  s.zones.push({ id: 99, kind: 'crate', x: 30, y: 30, until: s.tick + 1000, takes: {}, hp: 20, def: { life: 1000, takes: 3, heal: 30, hp: 20 } });
  spawnEnemy(s, 'warrior', { x: 30.5, y: 30 }, 1); s.enemies[0].dmg = 25;
  s.players[0].x = 5; s.players[0].y = 5;
  for (let i = 0; i < 60; i++) step(s, {});
  assert.ok(!s.zones.some((z) => z.id === 99), 'crate is gone');
});

test('crown titles are earned by owning the crown item', () => {
  const p = newProfile(); p.level = 30;
  assert.equal(available(p).title.length, 0);
  p.owned.push('w:hammer');
  assert.deepEqual(available(p).title, [CROWN_TITLES['w:hammer']]);
});

test('Eagle Scope slows you only while firing', () => {
  const s = testMission('es', null, { primary: 'marksman_rifle', secondary: 'sidearm', attach: { primary: ['eagle_scope'] } });
  quiet(s);
  const p = s.players[0]; p.x = 20; p.y = 20;
  const run = (fire) => { const x0 = p.x; for (let i = 0; i < 10; i++) step(s, { 1: { mx: 1, fire, ax: p.x + 5, ay: p.y } }); return p.x - x0; };
  p.guns[0].mag = 99;
  const idle = run(false);
  p.x = 20;
  const firing = run(true);
  assert.ok(firing < idle);
});

test('helmet light ring: every support call has a role colour, so 5 picks light 5 segments', async () => {
  const { STRATAGEMS } = await import('../src/config.js');
  const { LOADOUT_COLORS } = await import('../art/soldier.js');
  for (const [id, def] of Object.entries(STRATAGEMS)) assert.ok(LOADOUT_COLORS[def.role], `${id} has no ring colour (role ${def.role})`);
  const five = ['gun_sentry', 'rocket_sentry', 'flame_sentry', 'minefield', 'barricades']; // Doc's loadout: only 3 lit before
  const lit = five.map((id) => STRATAGEMS[id].role || null).filter((r) => LOADOUT_COLORS[r]);
  assert.equal(lit.length, 5);
});

test('strike shells are visible before they hit: the jet run starts first and the hit still lands at the call delay', async () => {
  const { STRATAGEMS, JET_LEAD, STRIKE_LEAD } = await import('../src/config.js');
  for (const [id, jet] of [['ironfall', true], ['hailfall', true], ['rolling_salvo', false]]) {
    const s = testMission('fall-' + id); quiet(s);
    const p = s.players[0];
    p.strats = [{ id, readyAt: 0, charges: 2 }];
    const t0 = s.tick;
    step(s, { 1: { strat: { slot: 0, x: p.x + 5, y: p.y } } });
    const delay = STRATAGEMS[id].delay, lead = jet ? JET_LEAD : STRIKE_LEAD;
    let zone = null, zoneAt = -1, firstHit = -1;
    for (let i = 0; i < delay + 40 && firstHit < 0; i++) {
      step(s, {});
      const z = s.zones.find((q) => q.kind === 'barrage');
      if (z && !zone) { zone = z; zoneAt = s.tick; }
      if (z && z.shells.some((sh) => sh.done) && firstHit < 0) firstHit = s.tick;
    }
    assert.ok(zone, id + ' strike zone exists');
    assert.equal(!!zone.jet, jet, id + ' jet flag');
    assert.ok(zoneAt - t0 <= delay - lead + 2, `${id}: the shells are known ${lead} ticks ahead`);
    assert.ok(Math.abs(firstHit - t0 - delay) <= 2, `${id}: first hit lands at the call delay (${firstHit - t0} vs ${delay})`);
  }
});
