import test from 'node:test';
import assert from 'node:assert/strict';
import { basis, clampPitch, CAMERA, createRig, updateRig, freeFraction, rayCylinder, marchRay } from '../camera.js';
import { moveFromStick, stickFromKeys, resolveAim } from '../input.js';
import { stickVector } from '../touch.js';
import { createScenario, waveList, PROTO_TUNING } from '../game.js';
import { BUG_TYPES } from '../models/bugs3d.js';
import { createGait, wrap } from '../models/gait.js';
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

// walks a body through the world and returns how far planted feet moved over the ground
function walk(offsets, rests, o, seconds, path) {
  const g = createGait(offsets), dt = 1 / 60; let x = 0, z = 0, yaw = 0, slide = 0, steps = 0, air = 0, n = 0; const last = [];
  for (let t = 0; t < seconds; t += dt) {
    const { vx, vz, turn = 0 } = path(t);
    x += (vx * Math.cos(yaw) + vz * Math.sin(yaw)) * dt; z += (-vx * Math.sin(yaw) + vz * Math.cos(yaw)) * dt; yaw += turn * dt;
    g.update(dt, { vx, vz, yawRate: turn, ...o }, (i, f) => { [f.rx, f.rz] = rests[i]; f.ryaw = 0; });
    g.feet.forEach((f, i) => { const wx = x + f.x * Math.cos(yaw) + f.z * Math.sin(yaw), wz = z - f.x * Math.sin(yaw) + f.z * Math.cos(yaw); if (last[i] && !last[i].swing && !f.swing) slide = Math.max(slide, Math.hypot(wx - last[i].wx, wz - last[i].wz)); if (last[i]?.swing && !f.swing) steps++; last[i] = { wx, wz, swing: f.swing }; });
    n++; if (g.feet.every((f) => f.swing)) air++;
  }
  return { slide, steps, air: air / n, feet: g.feet };
}
const HUMAN = [[0.09, 0], [-0.09, 0]], TRIPOD = [0, 0.5, 0.5, 0, 0, 0.5], BUG = [[0.4, 0.4], [-0.4, 0.4], [0.5, 0], [-0.5, 0], [0.4, -0.4], [-0.4, -0.4]];

test('planted feet do not slide, straight, sideways or turning', () => {
  const run = { stride: 2.25, duty: 0.38 };
  for (const p of [() => ({ vx: 0, vz: 3.2 }), () => ({ vx: 3.2, vz: 0 }), () => ({ vx: 0, vz: 3.2, turn: 1.5 }), (t) => ({ vx: 0, vz: t % 2 < 1 ? 3.2 : 0 })]) assert.ok(walk([0, 0.5], HUMAN, run, 6, p).slide < 0.01);
  assert.ok(walk(TRIPOD, BUG, { stride: 0.85, duty: 0.52 }, 6, () => ({ vx: 0, vz: 3.2, turn: 1 })).slide < 0.01);
});
test('a jog is about 170 steps a minute and leaves the ground; turning on the spot takes steps', () => {
  const j = walk([0, 0.5], HUMAN, { stride: 2.25, duty: 0.38 }, 10, () => ({ vx: 0, vz: 3.2 }));
  assert.ok(j.steps > 25 && j.steps < 32, `${j.steps} steps in 10 s`); assert.ok(j.air > 0.1 && j.air < 0.4);
  const t = walk([0, 0.5], [[0.12, 0.13], [-0.12, -0.15]], { stride: 1.2, duty: 0.62 }, 3, (s) => ({ vx: 0, vz: 0, turn: s < 1.5 ? 2 : 0 }));
  assert.ok(t.steps >= 4 && t.slide < 0.01 && t.air === 0); for (const f of t.feet) assert.ok(Math.abs(wrap(f.yaw)) < 0.55);
});
test('a tripod always carries a bug', () => { const b = walk(TRIPOD, BUG, { stride: 0.85, duty: 0.55, support: true }, 5, () => ({ vx: 0, vz: 3.2 })); assert.equal(b.air, 0); assert.ok(b.steps > 60); });

test('bugs stay out of soldiers and every close fighter can hurt one', () => {
  for (const type of ['skitter', 'warrior', 'ravager']) {
    const sc = createScenario({}), me = sc.human; sc.breather = 1e9;
    for (const p of sc.state.players) if (p !== me) { p.alive = false; p.downAt = 1e9; }
    const e = sc.spawn(type, { x: me.x + Math.sin(sc.startYaw) * 5, y: me.y + Math.cos(sc.startYaw) * 5 }); e.hp = 1e6;
    let hurt = 0, close = Infinity;
    for (let i = 0; i < 300; i++) { me.hp = 1000; sc.step({ mx: 0, my: 0, ax: me.x + 1, ay: me.y }); if (me.hp < 1000) hurt++; if (i > 20) close = Math.min(close, Math.hypot(e.x - me.x, e.y - me.y)); }
    assert.ok(hurt > 0, `${type} never landed a hit`); assert.ok(close > PROTO_TUNING.standoff[type] - 0.25, `${type} came to ${close.toFixed(2)}`);
  }
});
test('switching left and right does not slide the feet or leave the body hanging', () => {
  const r = walk([0, 0.5], HUMAN, { stride: 2.25, duty: 0.38 }, 8, (t) => ({ vx: Math.floor(t / 0.55) % 2 ? 3.2 : -3.2, vz: 0 }));
  assert.ok(r.slide < 0.01); assert.ok(r.air < 0.35, `both feet up ${(r.air * 100).toFixed(0)}% of the time`);
});

// one bug held in front of a lone player; returns the ticks (from the click) at which it lost health
function duel(type, primary, slot, ticks, input = () => ({ fire: true })) {
  const sc = createScenario({ seed: 'v3d-8', primary }), me = sc.human;
  for (const p of sc.state.players) if (p !== me) { p.alive = false; p.downAt = 1e9; }
  sc.step({ slot }); for (let i = 0; i < 12; i++) { me.hp = 1000; sc.step({ ax: me.x + me.fx * 8, ay: me.y + me.fy * 8 }); }
  const e = sc.spawn(type, { x: me.x + me.fx * 2.4, y: me.y + me.fy * 2.4 }); e.hp = 1e6;
  for (let i = 0; i < 60; i++) { me.hp = 1000; sc.step({ ax: e.x, ay: e.y }); }
  const near = PROTO_TUNING.standoff[type] + 0.1, d = Math.hypot(e.x - me.x, e.y - me.y); // a Spitter keeps its distance: walk up to it
  if (d > near) { me.x = e.x + ((me.x - e.x) / d) * near; me.y = e.y + ((me.y - e.y) / d) * near; }
  const hits = [], t0 = sc.state.tick + 1; let rang = false;
  for (let i = 0; i < ticks; i++) { me.hp = 1000; const hp = e.hp; sc.step({ ax: e.x, ay: e.y, ...input(i) }); if (e.hp < hp) hits.push(sc.state.tick - t0); rang ||= sc.state.events.some((q) => q.type === 'deflect'); }
  return { sc, me, hits, rang };
}

test('each melee weapon reaches every bug on the tick the blade gets there', () => {
  for (const type of BUG_TYPES) {
    // the Saber cannot cut the Ravager's front plates (the sim's armour rule), but it does ring off them
    const cut = duel(type, 'assault_rifle', 1, 9);
    if (type === 'ravager') { assert.deepEqual(cut.hits, []); assert.ok(cut.rang); } else assert.deepEqual(cut.hits, [5], `saber on ${type}`);
    assert.deepEqual(duel(type, 'hammer', 0, 29).hits, [18], `pounder on ${type}`);
  }
});

test('one click is one swing, a click in the recovery is kept, and a switch waits for the blow', () => {
  assert.deepEqual(duel('warrior', 'hammer', 0, 90, (i) => ({ fire: i === 0 })).hits, [18]);
  assert.deepEqual(duel('warrior', 'hammer', 0, 90, (i) => ({ fire: i === 0 || i === 22 })).hits, [18, 48]);
  const d = duel('warrior', 'hammer', 0, 40, (i) => ({ fire: i === 0, slot: i === 4 ? 1 : undefined }));
  assert.deepEqual(d.hits, [18]); assert.equal(d.me.slot, 1); assert.equal(d.sc.swing, null);
});

test('the rifle keeps its rounds while the Pounder is out, and fires again after a switch back', () => {
  const sc = createScenario({ seed: 'v3d-8' }), me = sc.human, aim = () => ({ ax: me.x + me.fx * 9, ay: me.y + me.fy * 9 });
  for (let i = 0; i < 10; i++) sc.step({ ...aim(), fire: true });
  const mag = me.guns[0].mag; assert.ok(mag < WEAPONS.assault_rifle.mag);
  sc.setPrimary('hammer'); assert.equal(me.guns[0].id, 'hammer'); for (let i = 0; i < 40; i++) sc.step({ ...aim(), fire: true });
  sc.setPrimary('assault_rifle'); assert.equal(me.guns[0].mag, mag);
  sc.step({ ...aim(), slot: 1 }); assert.equal(me.slot, 1); sc.step({ ...aim(), slot: 0 });
  for (let i = 0; i < 12; i++) sc.step({ ...aim(), fire: true });
  assert.ok(me.guns[0].mag < mag);
});
