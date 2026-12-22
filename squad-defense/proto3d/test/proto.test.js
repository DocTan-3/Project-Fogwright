import test from 'node:test';
import assert from 'node:assert/strict';
import { basis, clampPitch, CAMERA, createRig, updateRig, freeFraction, rayCylinder, marchRay } from '../camera.js';
import { moveFromStick, stickFromKeys, resolveAim } from '../input.js';
import { stickVector } from '../touch.js';
import { createScenario, waveList, PROTO_TUNING } from '../game.js';
import { BUG_TYPES } from '../models/bugs3d.js';
import { solidAt } from '../../src/map.js';
import { makeRng } from '../../src/rng.js';
import { ENEMIES, WEAPONS } from '../../src/config.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('movement is relative to the camera: W forward, D to the right of the screen', () => {
  // yaw 0 looks along sim +y; right of the screen is -x
  let m = moveFromStick(0, 1, 0); near(m.mx, 0); near(m.my, 1);
  m = moveFromStick(1, 0, 0); near(m.mx, -1); near(m.my, 0);
  m = moveFromStick(0, 1, Math.PI / 2); near(m.mx, 1); near(m.my, 0);
  m = moveFromStick(1, 0, Math.PI / 2); near(m.mx, 0); near(m.my, 1);
  m = moveFromStick(1, 1, 0.3); near(Math.hypot(m.mx, m.my), 1);
  assert.deepEqual(stickFromKeys(new Set(['KeyW', 'KeyA'])), { sx: -1, sy: 1 });
});

test('aim goes where the crosshair points, and forward when the point is closer than the muzzle', () => {
  const me = { x: 10, y: 10 };
  const far = resolveAim(me, 0, { x: 9, y: 1, z: 30 });
  assert.deepEqual([far.x, far.y, far.forward], [9, 30, false]);
  const behind = resolveAim(me, 0, { x: 9.4, y: 0, z: 9 });
  assert.ok(behind.forward && behind.x === 10 && behind.y > 10);
  // a bug: the sideways offset is kept, but never wider than the sim's circle
  const hit = resolveAim(me, 0, { x: 10.6, y: 1, z: 19.6 }, { vx: 10, vz: 20, x: 10, y: 20.1, r: 0.3 });
  near(Math.abs(hit.x - 10), 0.24); near(hit.y, 20.1);
});

test('camera sits behind the right shoulder, aims closer, and never enters solids', () => {
  const open = () => false, feet = { x: 0, y: 0, z: 0 };
  const rig = createRig(); rig.pitch = 0;
  updateRig(rig, feet, false, 0, open);
  near(rig.x, -CAMERA.hip.side); near(rig.z, -CAMERA.hip.back); near(rig.y, CAMERA.hip.up); near(rig.fov, 65);
  updateRig(rig, feet, true, 0, open);
  near(rig.z, -CAMERA.aim.back); near(rig.fov, 48);
  rig.side = -1; updateRig(rig, feet, false, 0, open); assert.ok(rig.x > 0, 'swapped shoulder');
  // a wall 1 m behind the soldier and the ground below
  const wall = (x, y, z) => z < -1 || y < 0.18;
  for (const pitch of [-1, 0, 0.95]) {
    const r = createRig(); r.pitch = pitch;
    for (let i = 0; i < 60; i++) { updateRig(r, feet, false, 1 / 60, wall); assert.ok(!wall(r.x, r.y, r.z), `inside at pitch ${pitch}`); }
  }
  // moving into the wall from open ground, frame by frame
  const r = createRig(); r.pitch = 0;
  updateRig(r, feet, false, 0, open);
  updateRig(r, feet, false, 1 / 60, wall);
  assert.ok(!wall(r.x, r.y, r.z));
  assert.equal(freeFraction(0, 1, 0, 0, 1, 0, wall), 1);
  assert.ok(clampPitch(3) === CAMERA.pitchMax && clampPitch(-3) === CAMERA.pitchMin);
  near(basis(0).rightX, -1);
});

test('ray tests', () => {
  near(rayCylinder(0, 1, 0, 0, 0, 1, 0, 0, 10, 0.5, 2), 9.5);
  assert.equal(rayCylinder(0, 3, 0, 0, 0, 1, 0, 0, 10, 0.5, 2), null);
  assert.equal(rayCylinder(2, 1, 0, 0, 0, 1, 0, 0, 10, 0.5, 2), null);
  near(marchRay(0, 0, 0, 0, 0, 1, 20, (x, y, z) => z > 7), 7, 0.01);
  assert.deepEqual(stickVector(0, -60), { sx: 0, sy: 1, run: true, kx: 0, ky: -60 });
});

test('waves: ravagers from wave 3, growing', () => {
  const r = makeRng('t');
  assert.ok(!waveList(1, r).includes('ravager') && !waveList(2, r).includes('ravager'));
  assert.ok(waveList(3, r).includes('ravager'));
  assert.ok(waveList(6, r).length > waveList(2, r).length);
});

test('scenario: only modelled things, four bug types, 60 s headless with a standing human', () => {
  const sc = createScenario(), s = sc.state;
  assert.equal(WEAPONS.assault_rifle.range, PROTO_TUNING.arRange);
  assert.equal(s.players.length, 4);
  const seen = new Set();
  let peak = 0, shots = 0, kills = 0, spawnChecked = 0;
  const known = new Set();
  for (let i = 0; i < 60 * 20; i++) {
    const t = sc.human;
    // the human fires at the nearest bug
    let e = null, bd = 45;
    for (const q of s.enemies) { const d = Math.hypot(q.x - t.x, q.y - t.y); if (d < bd) { bd = d; e = q; } }
    for (const ev of sc.step(e ? { ax: e.x, ay: e.y, fire: true } : {})) { if (ev.type === 'shot') shots++; if (ev.type === 'kill') kills++; }
    assert.equal(s.result, null);
    for (const k of ['devices', 'props', 'pickups', 'zones', 'troopers', 'calls']) assert.equal(s[k].length, 0, k);
    peak = Math.max(peak, s.enemies.length);
    for (const q of s.enemies) {
      seen.add(q.type);
      assert.ok(BUG_TYPES.includes(q.type), q.type);
      if (!known.has(q.id)) {
        known.add(q.id); spawnChecked++;
        assert.ok(!solidAt(s.map, q.x, q.y), 'spawned on open ground');
        const d = Math.hypot(q.x - t.x, q.y - t.y);
        assert.ok(d > 12 && d < 34, `spawn distance ${d}`);
        assert.equal(q.hp, ENEMIES[q.type].hp);
      }
    }
    for (const p of s.players) assert.ok(p.guns[p.slot].id === 'assault_rifle' && !solidAt(s.map, p.x, p.y));
  }
  assert.ok(spawnChecked > 10 && shots > 20 && kills > 10, `spawned ${spawnChecked} shots ${shots} kills ${kills}`);
  assert.ok(peak <= PROTO_TUNING.maxLiveBugs);
});

test('a downed player comes back', () => {
  const sc = createScenario(), p = sc.human;
  sc.step({});
  p.alive = false; p.hp = 0; p.downAt = sc.state.tick; p.gibbed = true;
  for (let i = 0; i < PROTO_TUNING.respawnSeconds * 20 + 2; i++) sc.step({});
  assert.ok(p.alive && p.hp === p.maxHp);
});

test('bugs from the edge of the spawn ring reach the squad', () => {
  const sc = createScenario();
  sc.breather = 1e9;
  sc.step({});
  for (const type of BUG_TYPES) {
    const at = sc.spawnSpot();
    assert.ok(at);
    const e = sc.spawn(type, at);
    const walk = () => sc.state._flow[Math.floor(e.y) * sc.state.map.w + Math.floor(e.x)] / 10; // metres left to walk
    const d0 = walk();
    for (const p of sc.state.players) p.guns[0].mag = p.guns[0].reserve = 0; // nobody shoots it
    for (let i = 0; i < 20 * 8; i++) sc.step({});
    assert.ok(walk() < d0 - ENEMIES[type].speed * 8 * 0.5 || walk() < 7, `${type} closes in: ${d0} -> ${walk()}`);
    sc.state.enemies.length = 0;
  }
});
