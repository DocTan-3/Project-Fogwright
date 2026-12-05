// The Farhallow tutorial: seven beats, written as one async story. See lore/onboarding.md.
//   1 calm afternoon (chores)   2 the bell and the Fog   3 the first weapon   4 the Fog hounds
//   5 the half-changed neighbour   6 the Wrought smashes the gate   7 the last ship
// Items come from items.js, so armour, belts and weapons made elsewhere plug in without touching this file.
import * as THREE from 'three';
import { buildRigged, LOOKS } from '../rigged.js';
import { heightAt } from '../terrain.js';
import { makeLoadout } from './items.js';
import { makeUi } from './ui.js';
import { makeNav } from '../nav.js';
import { makeGate, makeShip, makeFire, makeHound, makeWrought, bell } from './set.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const BEATS = ['calm', 'bell', 'weapon', 'hounds', 'neighbour', 'gate', 'ship'];

export function makeTutorial(ctx) {
  const { scene, player, combat, solids, camera, hud, setGoal, buildings = [] } = ctx;
  const loadout = makeLoadout();
  const T = { timeScale: 1, speed: 3.4, cutscene: false, cutSpeed: 0, focus: null, beat: '', loadout };
  const ui = makeUi({ loadout, onEquipChange: (id, on) => { syncGate(); } });
  document.body.classList.add('play');
  const ectx = { combat, char: () => player };
  ui.equipOpen(ectx, false);

  // ---------- tiny async toolkit ----------
  const waiters = []; let dtReal = 0, clock = 0;
  const until = (cond) => new Promise((res) => waiters.push({ cond, res }));
  const wait = (s) => { let t = s; return until(() => T.skipping || (t -= dtReal) <= 0); };
  const keyOnce = (...keys) => new Promise((res) => { const f = (e) => { if (keys.includes(e.key.toLowerCase())) { removeEventListener('keydown', f); res(); } }; addEventListener('keydown', f); });
  const events = []; combat.on((t, d) => { for (const e of events) e(t, d); });
  const onEvent = (types) => new Promise((res) => { const f = (t) => { if (types.includes(t)) { events.splice(events.indexOf(f), 1); res(t); } }; events.push(f); });
  let respawned = false;
  events.push((t) => { if (t === 'respawn') { respawned = true; loadout.reapply(player, ectx); if (!loadout.worn.belt && player.userData.armour) player.userData.armour.setBelt(false); syncGate(); } });

  // ---------- world: NPCs and interactables ----------
  const npcs = {}, things = [];
  function npc(id, name, look, x, z, ry = 0) {
    const obj = buildRigged(look); obj.position.set(x, heightAt(x, z), z); obj.rotation.y = ry; scene.add(obj);
    const n = { id, name, obj, goal: null, speed: 2.2, label: ui.label(name), visible: true };
    if (look.armour) obj.userData.armour.setBelt(true);
    npcs[id] = n; return n;
  }
  function walk(n, x, z, speed = 2.2) { n.goal = V(x, 0, z); n.speed = speed; return until(() => { if (T.skipping && n.goal) { n.obj.position.set(x, n.obj.position.y, z); n.goal = null; } return !n.goal; }); }
  function face(a, b) { a.rotation.y = Math.atan2(b.x - a.position.x, b.z - a.position.z); }
  function hide(n) { n.visible = false; n.obj.visible = false; n.label.style.display = 'none'; }
  function show(n, x, z) { n.visible = true; n.obj.visible = true; if (x !== undefined) n.obj.position.set(x, heightAt(x, z), z); }
  // An interactable: a person or object you click, walk to, and use. Resolves when used.
  let pending = null;
  function interact(pos, label, { r = 1.9, npc: n = null, y = 1.1 } = {}) {
    return new Promise((res) => {
      const t = { pos, label, r, npc: n, y, mark: ui.label('◆', 'mark'), res };
      things.push(t);
    });
  }
  const useThing = (t) => { things.splice(things.indexOf(t), 1); t.mark.remove(); pending = null; setGoal(null); if (t.npc) face(t.npc.obj, player.position), face(player, t.npc.obj.position); t.res(t); };
  T.click = (ray) => {
    let best = null, bd = 1.0;
    for (const t of things) { const c = t.pos.clone(); c.y += t.y; const d = Math.sqrt(ray.ray.distanceSqToPoint(c)); if (d < bd) { bd = d; best = t; } }
    if (!best) return false;
    T.approach(best); return true;
  };
  T.approach = (best) => { pending = best; const to = player.position.clone().sub(best.pos).setY(0).normalize().multiplyScalar(best.r * 0.6).add(best.pos); setGoal(to); };
  T.cancel = () => { pending = null; };

  // ---------- gating the controls and the skill bar ----------
  function syncGate() {
    const g = combat.gate;
    g.basic = !!loadout.worn.main;
    if (!loadout.worn.belt) { g.skills = g.skills && new Set([...g.skills].filter((k) => !'12'.includes(k))); }
  }
  let lastLock = 0;
  function paintLocks() {
    const g = combat.gate;
    document.querySelectorAll('.slot[data-key]').forEach((s) => {
      const k = s.dataset.key; let lock = false;
      if (k === 'd') lock = !g.block; else if (k === 'f') lock = !g.dodge; else if (s.querySelector('b').textContent) lock = !!g.skills && !g.skills.has(k);
      s.classList.toggle('locked', lock);
    });
  }
  const setSkills = (...keys) => { combat.gate.skills = new Set(keys); paintLocks(); };
  function allLocked() { Object.assign(combat.gate, { basic: false, block: false, dodge: false }); setSkills(); }

  const HEW_TURNED = { ...LOOKS.fisher, skin: '#8a8a86', coat: '#4a4844', trim: '#3a3836', hairColor: '#4a4a48', idle: 'Zombie_Idle_Loop', move: 'Zombie_Walk_Fwd_Loop' };
  // ---------- set pieces ----------
  const CORNER = { gather: V(2.2, 0, 0.8), maren: V(1.2, 0, -2.4), jug: V(1.4, 0, -1.9), jugY: 0.62, lamp: V(8, 0, 6), dunn: V(-9.2, 0, 3.6),
    dunnRoutine: [V(-9.2, 0, 3.6), V(0.2, 0, 10.1), V(10.5, 0, 7.2), V(2.2, 0, 12.6)], hew: V(9.4, 0, 9), hewMeet: V(4.2, 0, 3.4), hewFocus: V(6, 0, 4), hewAppear: V(11.6, 0, 8),
    garrStart: V(-2.4, 0, -13), garrArrive: V(1.2, 0, -1.3), garrFace: V(9, 0, 6), hounds1: [V(-10, 0, -8)], hounds2: [V(-9, 0, -9), V(9, 0, -6)], respawn: V(2.2, 0, 0.8), start: V(2.2, 0, 0.8),
    gate: V(-2.3, 0, -14.2), roofFires: [V(-11.5, 0, 0.5), V(4.5, 0, 12.6), V(11.5, 0, 1.5)], pier: { x: 10.2, z: 10.6, ry: 0.34, len: 14 },
    bellRun: { hew: V(12.6, 0, 8.2), maren: V(0.6, 0, -3.2), dunn: V(-11, 0, 1.6) } };
  const A = ctx.anchors ? { ...CORNER, hewAppear: ctx.anchors.hew.clone().add(V(2, 0, -1)), ...ctx.anchors } : CORNER;
  T.A = A;
  const gate = makeGate(scene, solids, A.full ? { x: A.gate.x, z: A.gate.z, full: true } : {});
  const ship = makeShip(scene, A.pier);
  const nav = ctx.collide ? makeNav({ solids, collide: ctx.collide, bounds: A.full ? { x0: -62, x1: 78, z0: -52, z1: 62 } : undefined }) : null;
  T.nav = nav; T.solids = solids;
  // Everything that could add a light, a material or a model mid-game is built now, parked below the
  // ground, so nothing hitches (or recompiles shaders) when the Fog, fires and monsters arrive.
  const park = (o) => { o.position.set(0, -60, 0); scene.add(o); return o; };
  const fires = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xff8030, 0, 16, 1.6); scene.add(l); return makeFire(scene, V(0, -60, 0), { light: l }); });
  const lightFire = (pos, size = 1) => { const f = fires.find((q) => !q.on); if (f) f.ignite(pos, size); return f; };
  const roofTop = (x, z) => { let best = null, bd = 1e9; for (const b of buildings) { const d = Math.hypot(b.position.x - x, b.position.z - z); if (d < bd) { bd = d; best = b; } } if (!best) return V(x, heightAt(x, z) + 4, z); const bb = new THREE.Box3().setFromObject(best); return V(best.position.x, bb.max.y - 0.5, best.position.z); };
  let hewObj = park(buildRigged(HEW_TURNED)), wroughtObj = park(makeWrought()), houndSpare = [park(makeHound()), park(makeHound()), park(makeHound())];
  let mood = 0, moodTo = 0, moodRate = 0.1;
  const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.32, 8), new THREE.MeshLambertMaterial({ color: 0x6a4a2a })); jug.castShadow = true;
  const jugOnCrate = jug.clone(); jugOnCrate.position.set(A.jug.x, heightAt(A.jug.x, A.jug.z) + A.jugY, A.jug.z); scene.add(jugOnCrate);
  const carry = (on) => { const h = player.userData.bones.hand_l; if (on) { jug.position.set(0, 0.06, 0.02); jug.scale.setScalar(1.3); h.add(jug); } else h.remove(jug); };
  const cam = { shake: (a, t) => combat.vfx.shake(a, t) };

  // ---------- people ----------
  const mkNpcs = () => {
    npc('maren', 'Maren', LOOKS.keeper, A.maren.x, A.maren.z, 0.3);
    npc('dunn', 'Dunn', LOOKS.smith, A.dunn.x, A.dunn.z, 1.2);
    npc('hew', 'Hew', { ...LOOKS.fisher, move: 'Walk_Loop' }, A.hew.x, A.hew.z, 3.4);
    npc('garr', 'Warden Garr', { ...LOOKS.smith, hair: 'Hair_Buzzed', hairColor: '#7a6a50', skin: '#b08868', height: 1.04, weapon: 'sword', weapons: ['sword'], armour: 'medium' }, A.garrStart.x, A.garrStart.z, 0);
    hide(npcs.garr);
    // Dunn works the village: smokehouse rack, nets, woodpile, back to his bench.
    npcs.dunn.routine = A.dunnRoutine.map((p, i) => [p.x, p.z, 5 + (i % 2), !!A.full && i % 2 === 0]); npcs.dunn.ri = 0; npcs.dunn.rt = 2;
  };

  // ---------- fights that restart from a checkpoint if you fall ----------
  const alive = () => combat.enemies.filter((e) => e.alive);
  async function fight(setup, checkpoint, win = () => alive().length === 0) {
    for (;;) {
      combat.respawnAt = checkpoint; combat.clearEnemies(); respawned = false; setup();
      const r = await Promise.race([until(win).then(() => 'won'), until(() => respawned).then(() => 'died')]);
      if (r === 'won') return;
      ui.tip('You fell', 'You wake at the last safe spot. Try again, and watch the red shapes.');
      await ui.fade(false, 0.1);
    }
  }
  // A lesson freezes the world until the key is pressed (or the tip is tapped).
  async function lesson(cond, title, text, keys, ...key) {
    await until(cond); T.timeScale = 0; ui.tip(title, text, keys);
    const tipEl = document.getElementById('tip'); tipEl.style.pointerEvents = 'auto';
    await Promise.race([keyOnce(...key), new Promise((r) => tipEl.addEventListener('pointerdown', r, { once: true }))]);
    tipEl.style.pointerEvents = 'none'; T.timeScale = 1; document.body.classList.add('legend');
  }
  const struck = (kind) => () => { const s = combat.scan()[0]; return s && s.atkKind === kind && s.fill > 0.55 && s.dist < 5; };

  // Every spoken line gets an id (<beat>_<n>) so a voice file can be dropped in per line.
  const lineLog = []; let lineN = 0, lineBeat = '';
  const say = (who, text) => { if (lineBeat !== T.beat) { lineBeat = T.beat; lineN = 0; } const id = `${T.beat}_${String(++lineN).padStart(2, '0')}`; if (!lineLog.find((l) => l.id === id)) lineLog.push({ id, speaker: who, text }); return ui.say(who, text, id); };
  T.lines = () => lineLog;

  // A real cutscene: letterbox, controls off, player safe, Esc skips. Everything else stays walk-and-talk.
  async function cut(fn) {
    ui.cutscene(true); T.cutscene = true; T.cutSpeed = 0; T.skipping = false; setGoal(null);
    try { await fn(); } finally { T.skipping = false; T.focus = null; T.cutscene = false; combat.shield(0); ui.cutscene(false); }
  }
  addEventListener('keydown', (e) => { if (T.cutscene && e.key === 'Escape') T.skipping = true; });

  // ---------- the seven beats ----------
  const B = {
    async calm() {
      T.beat = 'calm'; allLocked(); ui.objective('Speak to Maren');
      await ui.fade(true, 0); ui.card('FARHALLOW', 'The Greying Coast. A late afternoon, before the Fog.', 3200); ui.fade(false, 1.6);
      ui.tip('Moving', 'Right-click to walk. Hold it to steer. Click a person or thing marked ◆ to go to it. Mouse wheel zooms.', 'Right-click');
      await interact(npcs.maren.obj.position, 'Maren', { npc: npcs.maren });
      await say('Maren', "There you are. The lamp at the lane corner is nearly dry, and the Fog doesn't wait for oil. Take the jug off the crate by the inn door and fill it.");
      ui.objective('Take the oil jug from the crate by the inn');
      await interact(jugOnCrate.position, 'Oil jug', { r: 1.4, y: 0.3 }); scene.remove(jugOnCrate); carry(true);
      ui.tip('Carrying', 'You can carry one thing at a time. Your hands are full until you set it down.', '');
      ui.objective('Fill the lamp at the lane corner');
      await interact(V(A.lamp.x, heightAt(A.lamp.x, A.lamp.z), A.lamp.z), 'Street lamp', { r: 1.6, y: 2.0 }); carry(false); player.userData.play('Consume', 1.0); await wait(1.6);
      ui.tip('The lamp', 'Lamps are what keep the Fog off a street. You will carry a lantern of your own soon enough.', '');
      ui.objective("Hew wants a hand with his net, down by the shore");
      await interact(npcs.hew.obj.position, 'Hew', { npc: npcs.hew });
      await say('Hew', "Ah, good, a pair of hands. The net is heavy with weed and I can't haul it alone. Pull when I call, not before.");
      ui.objective('Haul the net: press D, Space or click in the pale band');
      await ui.timing(3, 'Haul the net');
      ui.tip('Timing', 'That same sense of timing will save your life later: a press of D just as a blow lands is a parry.', 'D');
      await say('Hew', "There. Dead weight and no fish. The sea's been quiet since noon. No gulls, no wind. I don't like it.");
    },
    async bell() {
      T.beat = 'bell'; ui.objective('');
      await cut(async () => {
        await wait(0.6); npcs.dunn.routine = null; bell(6, 1.4); moodTo = 1; moodRate = 0.045; await wait(2.2);
        await say('Hew', "That's the Lampwatch bell. That's the... the Fog bell! Get to the square. Go! I'll see the boats are drawn up!");
      });
      ui.objective('The bell! Get to the square'); T.speed = 4.6;
      ui.tip('Danger', 'When the bell rings you move faster without being asked. Run to the well.', '');
      walk(npcs.hew, A.bellRun.hew.x, A.bellRun.hew.z, 4.4).then(() => hide(npcs.hew));
      walk(npcs.maren, A.bellRun.maren.x, A.bellRun.maren.z, 4.0).then(() => hide(npcs.maren));
      walk(npcs.dunn, A.bellRun.dunn.x, A.bellRun.dunn.z, 4.0).then(() => hide(npcs.dunn));
      await until(() => flat(player.position, A.gather) < 3);
    },
    async weapon() {
      T.beat = 'weapon'; ui.objective('');
      const g = npcs.garr; show(g, A.garrStart.x, A.garrStart.z);
      await walk(g, A.garrArrive.x, A.garrArrive.z, 4.6); face(g.obj, player.position);
      await say('Warden Garr', "Hollow-eyed things are coming off the shore, and the gate won't hold the night. You can't go out there with a fishing knife. Take these. They were the wardens' spares.");
      for (const id of ['sword', 'armour_light', 'belt_tool']) loadout.give(id);
      ctx.setBeltVisible && ctx.setBeltVisible(false);
      ui.tip('Equipment', 'Open the equipment screen with I. Click the sword to take it in hand, then the jerkin and belt to put them on.', 'I');
      ui.equipOpen(ectx, true); ui.objective('Equip the sword (press I)');
      await until(() => loadout.worn.main);
      ui.objective('Put on the jerkin and the belt, then close the screen (I)');
      await until(() => (loadout.worn.body && loadout.worn.belt) || !ui.equipShown && loadout.worn.main && T.pressedI);
      for (const id of ['armour_light', 'belt_tool']) if (!loadout.worn[id === 'belt_tool' ? 'belt' : 'body']) loadout.equip(id, player, ectx);
      ui.equipOpen(ectx, false); syncGate();
      await say('Warden Garr', "Better. Now keep your feet. Whatever comes, keep moving and hit it first.");
    },
    async hounds() {
      T.beat = 'hounds'; combat.gate.basic = true; combat.gate.block = true; combat.gate.dodge = true; setSkills(); combat.reset();
      ui.objective('Fog hound! Click it to target it, then Space to attack');
      ui.tip('Fighting', 'Left-click an enemy to target it. Press Space to attack with what is in your hand. Right-click to move out of the way.', 'Click  +  Space');
      const lessons = [
        lesson(struck('strike'), 'Block and parry', `<span class="sw" style="background:#f21f14"></span><b>Red shape</b> = a blow aimed at you. It fills up; when it is full, it lands.<br>Blockable: <b>hold D</b> to guard. <b>Tap D</b> just as it finishes filling for a parry (stuns the enemy).<br><span class="sw" style="background:#8fcbff"></span>Blue-white shapes are your own aim.<br><i>Press D now to continue. Or click this box.</i>`, 'D', 'd'),
        lesson(struck('charge'), 'Dodge', `<span class="sw" style="background:#bf26e6"></span><b>Purple</b> = a lunge or pounce. <span class="sw" style="background:#ff730d"></span><b>Orange</b> = a heavy slam. Neither can be blocked.<br>Step out of the shape, or <b>press F</b> to roll through it. You cannot be hurt mid-roll.<br><i>Press F now to continue. Or click this box.</i>`, 'F', 'f'),
      ];
      void lessons;
      (async () => { let last = -9; for (;;) { await wait(0.25); if (T.beat !== 'hounds' && T.beat !== 'neighbour') return; if (T.timeScale === 0) continue; const k = clock; if (k - last < 5) continue;
        if (struck('strike')() && combat.scan()[0].fill > 0.7) { last = k; ui.tip('Now!', 'Tap <b>D</b> as the red shape fills.', 'D'); }
        else if (struck('charge')() && combat.scan()[0].fill > 0.6) { last = k; ui.tip('Move!', 'Press <b>F</b> to roll, or walk out of the shape.', 'F'); } } })();
      const hound = (x, z, name = 'Fog hound') => { const o = houndSpare.pop() || makeHound(); combat.spawn('dog', x, z, { obj: o, name, hp: 70, speed: 3.0, threat: true }); };
      await fight(() => hound(A.hounds1[0].x, A.hounds1[0].z), A.respawn);
      ui.objective('Another one! Use a skill: press Q, aim, left-click'); setSkills('q', 'w');
      ui.tip('Skills', 'Press Q and a blue shape shows where it will land. Left-click to fire it. W is a lunge. They cost energy, which basic attacks refill.', 'Q  W');
      await fight(() => { for (const p of A.hounds2) hound(p.x, p.z, 'Fog hound'); }, A.respawn);
      combat.reset(); ui.objective('');
    },
    async neighbour() {
      T.beat = 'neighbour'; const g = npcs.garr; face(g.obj, A.garrFace);
      await say('Warden Garr', "Quiet now. Someone's coming up from the shore.");
      const hew = npcs.hew; show(hew, A.hewAppear.x, A.hewAppear.z); hew.goal = null;
      await cut(async () => {
        T.focus = A.hewFocus.clone();
        await walk(hew, A.hewMeet.x, A.hewMeet.z, 1.0); face(hew.obj, player.position);
        await say('Hew', "It bit me. Just a nip, on the arm. I shut the boat up and I ran. It doesn't hurt, which is... it doesn't hurt. Why is it so cold?");
        await say('Warden Garr', "Hew. Look at me. Don't come any closer. Your eyes...");
        await wait(1.0);
      });
      const p = hew.obj.position.clone(); hide(hew);
      await fight(() => { const o = hewObj; hewObj = null; combat.spawn('greyed', p.x, p.z, { look: HEW_TURNED, obj: o || undefined, name: 'Hew', hp: 110, threat: true }); }, A.respawn);
      await say('Warden Garr', "...Hew was a good man. He'd have wanted it quick. Gods keep him.");
    },
    async gate() {
      T.beat = 'gate'; ui.objective(''); const g = npcs.garr; face(g.obj, gate.pos);
      combat.gate.skills = new Set(['q', 'w', 'e', 'r', '1', '2']); syncGate(); paintLocks();
      await say('Warden Garr', "That sound... the gate!");
      let w;
      await cut(async () => {
      T.focus = gate.pos.clone().setY(2);
      await wait(1.2); gate.knockBrazier(); cam.shake(0.3, 0.4); await wait(0.8);
      w = combat.spawn('wrought', gate.pos.x, gate.pos.z - 4, { obj: wroughtObj, threat: false }); wroughtObj = null; w.obj.visible = true;
      for (let i = 0; i < 3; i++) { cam.shake(0.45, 0.3); await wait(0.5); }
      gate.burst(); cam.shake(0.9, 0.7); combat.vfx.dust(gate.pos.clone(), 4); lightFire(gate.brazierAt.clone().add(V(-0.7, -1.2, 0)), 0.9);
      w.obj.userData.play('Punch_Cross', 0.8); await wait(1.0);
      ui.tip('The Wrought', 'Some things you do not fight. Its blows are huge and unblockable. Run, and do not stop.', '');
      await say('Warden Garr', "Wrought. Gods, a Wrought. Nothing we have will stop that. Run to the pier. The last ship is loading. Go! I'll keep its attention.");
      });
      w.threat = true;
      // Garr runs at it and is thrown aside.
      walk(npcs.garr, gate.pos.x + 0.5, gate.pos.z + 5, 5).then(async () => { w.obj.userData.play('Punch_Cross', 0.9); await wait(0.5); npcs.garr.obj.userData.play('Hit_Knockback', 1.0); await wait(1.4); npcs.garr.obj.userData.die(); });
      ui.objective('Run to the last ship at the end of the pier. Do not fight!'); T.speed = 5.0;
      await wait(4); lightFire(roofTop(A.roofFires[0].x, A.roofFires[0].z), 1.6); await wait(5); lightFire(roofTop(A.roofFires[1].x, A.roofFires[1].z), 1.5); await wait(4); lightFire(roofTop(A.roofFires[2].x, A.roofFires[2].z), 1.4);
    },
    async ship() {
      T.beat = 'ship'; ui.objective('Reach the ship!');
      const lab = ui.label('◆ The last ship', 'mark'); const at = ship.boardAt;
      shipLabel = (cam) => ui.place(lab, V(at.x, at.y + 1.6, at.z), cam, 0);
      await fightChase();
      shipLabel = null; lab.remove();
    },
  };
  let shipLabel = null;
  // Running from the Wrought: a fall wakes you in the square with the Wrought back at the gate.
  async function fightChase() {
    for (;;) {
      respawned = false; combat.respawnAt = A.respawn.clone();
      const r = await Promise.race([until(() => flat(player.position, ship.boardAt) < 2.4).then(() => 'ok'), until(() => respawned).then(() => 'died')]);
      if (r === 'ok') break;
      combat.clearEnemies(); combat.spawn('wrought', gate.pos.x, gate.pos.z + 3, { obj: makeWrought(), threat: true });
      ui.tip('Run', 'The pier is south-east, past the smokehouse. Keep right-clicking ahead of you and do not stop.', '');
    }
    // Board: walk up the plank, cast off.
    ui.cutscene(true); T.cutscene = true; T.skipping = false; combat.gate.block = combat.gate.dodge = combat.gate.basic = false; setGoal(null);
    for (const e of alive()) if (e.kind !== 'wrought') e.alive = false;
    const w = alive()[0];
    const route = [ship.boardAt.clone(), V(ship.boardAt.x + 1.2, 0.72, ship.boardAt.z - 0.2), ship.deckAt.clone()];
    for (const p of route) { T.cutSpeed = 3.8; await moveTo(player.position, p, 3.8); }
    T.cutSpeed = 0; player.rotation.y += 0.0;
    show(npcs.maren, ship.deckSpots[0].x, ship.deckSpots[0].z); show(npcs.dunn, ship.deckSpots[1].x, ship.deckSpots[1].z); face(npcs.maren.obj, player.position); face(npcs.dunn.obj, player.position);
    for (const n of [npcs.maren, npcs.dunn]) { n.obj.position.y = 1.5; n.onShip = true; }
    ship.cast.on = true; T.focus = ship.g.position.clone(); ui.objective('');
    await wait(1.5);
    await say('Maren', "Cast off! Cast off, for the love of... Garr? Where's Garr?");
    await say('Dunn', "Gone. Keep your head down, lass. Farhallow's lost. All we can do now is get across the water.");
    await ui.fade(true, 2.5);
    ui.endCard('FARHALLOW BURNS', ['The ship slips into the Fog, and the glow behind it is all that is left of home.', 'Next: the crossing, Hollin\'s Cross, and the road north to Aldrath.', '<span style="opacity:.6">End of the tutorial build. Reload to play again.</span>']);
    T.done = true;
  }
  function moveTo(pos, to, speed) {
    return new Promise((res) => {
      const from = pos.clone(); const d = Math.hypot(to.x - from.x, to.z - from.z), dur = Math.max(0.2, d / speed); let t = 0;
      T.moveFn = (dt) => { t += dt; const k = Math.min(1, t / dur); pos.lerpVectors(from, to, k); player.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); if (k >= 1 || T.skipping) { pos.lerpVectors(from, to, 1); T.moveFn = null; res(); } };
    });
  }

  // ---------- run ----------
  T.start = async function (from = 0) {
    mkNpcs(); allLocked();
    // Fast-forward state for starting at a later beat (testing).
    if (from >= 1) { for (const n of ['maren', 'dunn', 'hew']) hide(npcs[n]); scene.remove(jugOnCrate); }
    if (from >= 2) { moodTo = mood = 1; ctx.setMood(1); T.speed = 4.6; player.position.set(A.start.x, heightAt(A.start.x, A.start.z), A.start.z); }
    if (from >= 3) { for (const id of ['sword', 'armour_light', 'belt_tool']) { loadout.give(id); loadout.equip(id, player, ectx); } syncGate(); show(npcs.garr, A.garrArrive.x, A.garrArrive.z); }
    if (from === 0) { ctx.setBeltVisible && ctx.setBeltVisible(false); }
    if (from === 0 && !/[?&]nopath/.test(location.search)) {
      const PATHS = [
        { id: 'fighter', name: 'Combat', line: 'You fight first and ask later.', node: 'Head start: a sturdier guard. Parries cost less.' },
        { id: 'crafter', name: 'Crafting', line: 'Hands that make and mend.', node: 'Head start: finer work and faster repairs.' },
        { id: 'gatherer', name: 'Gathering', line: 'You know the coast, the herbs and the ore.', node: 'Head start: richer hauls from every node.' },
        { id: 'utility', name: 'Utility', line: 'Scout, runner, fixer.', node: 'Head start: quicker feet, longer sight.' },
        { id: 'gunhand', name: 'Gunhand', line: 'A salvaged war-arm, fitted before the fall.', node: 'Head start: a cannon bracer (draft path).' },
      ];
      const i = await ui.choose('WHO WERE YOU?', 'Pick the path you walked before the Fog. It is a head start, not a lock: the skill web lets you wander later.', PATHS);
      T.path = PATHS[i]; ui.codex.push({ title: 'Path: ' + T.path.name, text: T.path.node + ' (Tutorial stand-in. The real node comes with the skill web.)', keys: '' });
      if (T.path.id === 'gunhand') { loadout.give('arm_veteran'); loadout.equip('arm_veteran', player, ectx); }
    }
    for (let i = from; i < BEATS.length; i++) { await B[BEATS[i]](); }
  };
  addEventListener('keydown', (e) => { if (e.key === 'i' || e.key === 'I') T.pressedI = true; });

  // ---------- per frame ----------
  T.update = function (dt, real, camera) {
    dtReal = real; clock += real;
    for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].cond()) { const w = waiters[i]; waiters.splice(i, 1); w.res(); }
    ui.update(real); if (T.cutscene) combat.shield(1); if (T.skipping) ui.skipLine();
    if (T.moveFn) T.moveFn(dt);
    for (const f of fires) f.update(dt);
    gate.update(dt); ship.update(dt, clock);
    // mood: the Fog rolls in
    if (mood !== moodTo) { mood += Math.sign(moodTo - mood) * Math.min(Math.abs(moodTo - mood), real * moodRate); ctx.setMood(mood); }
    // NPCs walk and animate
    for (const n of Object.values(npcs)) { // routines run even while an NPC is indoors
      if (!n.routine) continue;
      if (n.inside) { n.rt -= dt; if (n.rt <= 0) { n.inside = false; n.cur = null; show(n); n.rt = 1; } continue; }
      if (!n.visible) continue;
      if (n.cur && n.cur[3] && !n.goal && !n.arrived) { n.arrived = true; hide(n); n.inside = true; n.rt = n.cur[2]; n.arrived = false; continue; }
      if (!n.goal) { n.rt -= dt; if (n.rt <= 0) { const r = n.routine[n.ri++ % n.routine.length]; n.cur = r; n.rt = r[2]; n.speed = 1.8; n.goal = V(r[0], 0, r[1]); } }
    }
    for (const n of Object.values(npcs)) {
      if (!n.visible) continue; let sp = 0;

      if (n.goal) {
        const p = n.obj.position, onShip = !!n.onShip;
        if (nav && !onShip && n.pathFor !== n.goal) { n.pathFor = n.goal; n.path = nav.path(p, n.goal) || [{ x: n.goal.x, z: n.goal.z }]; n.stuckT = 0; n.lastP = p.clone(); }
        const tgt = (n.path && n.path.length && !onShip) ? n.path[0] : n.goal, last = !n.path || n.path.length <= 1 || onShip;
        const d = V(tgt.x - p.x, 0, tgt.z - p.z), L = d.length();
        if (L < (last ? 0.2 : 0.35)) { if (last) { n.goal = null; n.path = null; n.pathFor = null; } else n.path.shift(); }
        else {
          d.normalize(); const st = Math.min(L, n.speed * dt); p.x += d.x * st; p.z += d.z * st;
          if (nav && !onShip) { // keep apart from everyone, never inside a wall
            for (const o of [player, ...Object.values(npcs).filter((q) => q !== n && q.visible).map((q) => q.obj)]) { const dx = p.x - o.position.x, dz = p.z - o.position.z, dd = Math.hypot(dx, dz); if (dd < 0.7 && dd > 0.001) { const push = (0.7 - dd) * 0.5; p.x += dx / dd * push; p.z += dz / dd * push; } }
            ctx.collide(p, solids, 0.3);
          }
          n.obj.rotation.y = Math.atan2(d.x, d.z); sp = n.speed;
          // stuck: no progress for 1.5 s -> re-path once, then hop to the next waypoint
          n.stuckT = (n.stuckT || 0) + dt; if (n.stuckT > 1.5) { n.stuckT = 0; if (n.lastP && Math.hypot(p.x - n.lastP.x, p.z - n.lastP.z) < 0.3) { if (last && L < 1.6) { n.goal = null; n.path = null; n.pathFor = null; continue; } n.pathFor = null; if (n.path && n.path.length > 1) { const w = n.path.shift(); p.x = w.x; p.z = w.z; } } n.lastP = p.clone(); }
        }
      }
      if (!n.onShip) n.obj.position.y = heightAt(n.obj.position.x, n.obj.position.z);
      n.obj.userData.animate(dt, sp);
      ui.place(n.label, n.obj.position, camera, 2.15);
    }
    // markers over things you can use
    for (const t of things) ui.place(t.mark, t.npc ? t.npc.obj.position : t.pos, camera, t.npc ? 2.6 : t.y + 0.9);
    if (shipLabel) shipLabel(camera);
    // walking up to a clicked thing
    if (pending && flat(player.position, pending.pos) < pending.r) useThing(pending);
    if (clock - lastLock > 0.3) { lastLock = clock; paintLocks(); }
  };
  T.things = things; T.beats = BEATS; T.npcs = npcs; T.ui = ui; T.ship = ship; T.gate = gate; T.walk = walk; T.show = show;
  return T;
}
