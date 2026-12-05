// Sample fight: action-aimed skills, telegraphed enemy attacks, threat, hits and deaths.
// Design (design.md "Combat"): action aim everywhere, gear gives skills, energy for skills,
// stamina for defence, enemies keep threat, no friendly fire.
import * as THREE from 'three';
import { makeDummy } from './dummy.js';
import { makeTelegraph, AIM } from './telegraph.js';
import { makeVfx } from './vfx.js';
import { buildRigged, LOOKS } from '../rigged.js';
import { heightAt } from '../terrain.js';
import { collide } from '../village.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const fwd = (ry) => V(Math.sin(ry), 0, Math.cos(ry));
const flat = (v) => V(v.x, 0, v.z);
function angDiff(a, b) { let d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); }

function inCone(src, ry, p, r, deg, pad = 0.4) {
  const d = flat(p).sub(flat(src)); const len = d.length();
  if (len > r + pad) return false;
  return len < 0.6 || Math.abs(angDiff(Math.atan2(d.x, d.z), ry)) < THREE.MathUtils.degToRad(deg / 2) + pad / Math.max(len, 0.6);
}
const inCircle = (c, p, r, pad = 0.4) => flat(p).distanceTo(flat(c)) < r + pad;
function inLine(src, ry, w, len, p, pad = 0.4) {
  const d = flat(p).sub(flat(src)), f = fwd(ry), side = V(f.z, 0, -f.x);
  const along = d.dot(f), across = Math.abs(d.dot(side));
  return along > -pad && along < len + pad && across < w / 2 + pad;
}

// Skill shots (Dota/LoL style): the key shows the indicator, left-click fires.
// D blocks (hold) and parries (timed press), F dodges: quick cast toward the cursor (Doc Tan, 2026-12-04).
// Weapon stats. interval = seconds between auto-attack swings; anim = swing animation speed.
// Each weapon type gets its own (daggers fast, hammers slow); the sword is the middle.
export const WEAPONS = {
  sword: { name: 'Iron sword', interval: 1.35, anim: 0.8, reach: 2.1, dmg: 16 },
  // Ranged: the shot flies to the target. Bow: draw then loose. Crossbow: big hit, slow reload.
  bow: { name: 'Ash bow', ranged: true, interval: 1.5, anim: 1.6, reach: 11, dmg: 14, speed: 30 },
  // Guns: a shot, smoke, then a reload every time (single-shot flintlocks).
  // Flintlock pistol: one ball, a steady aim, then a slow ramrod reload (shots: later pepperboxes hold more).
  pistol: { name: 'Flintlock pistol', ranged: true, gun: true, shots: 1, aim: 0.6, reload: 4, interval: 5.1, anim: 1.0, reach: 9, dmg: 58 },
  rifle: { name: 'Flintlock rifle', ranged: true, gun: true, hold: true, interval: 3.2, anim: 1.0, reach: 16, dmg: 48 },
  blunderbuss: { name: 'Blunderbuss', ranged: true, gun: true, hold: true, spread: 50, interval: 2.6, anim: 1.0, reach: 6.5, dmg: 26 },
  crossbow: { name: 'Heavy crossbow', ranged: true, hold: true, interval: 2.4, anim: 1.0, reach: 13, dmg: 30, speed: 42 },
};
// uses: what the skill acts through. Basic attacks always use the weapon; skills may not
// (thrown items, belt tools; later cybernetic limbs and attachments).
export const SKILLS = {
  q: { name: 'Cleave', uses: 'weapon', icon: '⚔', cd: 6, energy: 20, aim: { shape: 'cone', r: 3.2, angle: 120 } },
  w: { name: 'Lunge', uses: 'weapon', icon: '➶', cd: 12, energy: 25, aim: { shape: 'line', w: 1.6, len: 6.5 } },
  e: { name: 'Hurled Lantern', uses: 'thrown', icon: '✸', cd: 10, energy: 30, aim: { shape: 'line', w: 0.7, len: 12, end: 2.4 } },
  r: { name: 'Ironbreaker', uses: 'weapon', icon: '✺', cd: 30, energy: 45, aim: { shape: 'circle', r: 3.6, self: true } },
  1: { name: 'Smoke Flask', uses: 'thrown', icon: '☁', cd: 20, energy: 20, aim: { shape: 'circle', r: 2.8, range: 10 } },
  2: { name: 'Tonic', uses: 'belt', icon: '✚', cd: 45 },
  d: { name: 'Block / Parry', icon: '⛨', cd: 0, defence: true },
  f: { name: 'Dodge', icon: '↻', cd: 2, stamina: 30, defence: true },
};

// Enemy attack kinds (design.md "Defence: telegraphs"), each with its own colour and counter.
// Colours are placeholders until the art pass.
export const NAMES = { greyed: 'Greyed', wrought: 'Wrought', dummy: 'Training dummy', dog: 'Fog hound' };
export const KINDS = {
  strike: { color: new THREE.Color(0.95, 0.12, 0.08), counter: 'block, parry or dodge' },
  heavy: { color: new THREE.Color(1.0, 0.45, 0.05), counter: 'dodge (unblockable, knocks down)' },
  charge: { color: new THREE.Color(0.75, 0.15, 0.9), counter: 'dodge or step aside (unblockable, knocks down)' },
};

export function makeCombat({ scene, camera, player, solids, hud, waves = true }) {
  const vfx = makeVfx(scene, camera);
  const P = { obj: player, team: 'p', hp: 320, max: 320, energy: 100, stamina: 100, radius: 0.45, lockT: 0, castT: 0, castRy: 0, blocking: false, blockAt: -9, invulnT: 0, healT: 0, dead: false, staminaIdle: 0 };
  let now = 0, target = null, autoOn = false, autoT = 0;
  // Tutorial hooks: events out ('block','parry','dodge','hurt','hit','kill','death','respawn'), gates in.
  const listeners = [];
  const emit = (t, d) => { for (const f of listeners) f(t, d); };
  const gate = { basic: true, block: true, dodge: true, skills: null }; // skills: null = all, or a Set of keys
  let respawnAt = null;
  const ring = makeTelegraph('circle', { r: 0.8 }, new THREE.Color(0.95, 0.2, 0.1)); ring.userData.u.uFill.value = 0; ring.visible = false; scene.add(ring);
  const cds = Object.fromEntries(Object.keys(SKILLS).map((k) => [k, 0]));
  const enemies = [];
  const timers = [];
  const dashes = [];
  const smokes = [];
  let cursor = V(0, 0, 5);
  let aiming = null, aimTele = null, aimEnd = null;
  let waveT = 2.0, waveN = 0;
  const later = (t, fn) => timers.push({ t, fn });

  // ---------- damage ----------
  const chest = (e) => e.obj.position.clone().add(V(0, e.kind === 'wrought' ? 1.9 : 1.2, 0));
  function hitEnemy(e, dmg, { knock = 0.3, stun = 0, from = P.obj.position, color = 0xffc070 } = {}) {
    if (!e.alive) return;
    const crit = Math.random() < 0.15; if (crit) dmg = Math.round(dmg * 1.6);
    e.hp -= dmg; e.obj.userData.flash(); emit('hit', { e, dmg });
    vfx.sparks(chest(e), color, crit ? 18 : 10); vfx.number(e.obj.position, String(dmg), crit ? 'crit' : 'hit');
    e.threat = true;
    e.quietT = 0;
    if (e.kind === 'dummy') { e.obj.userData.play('hit'); if (e.hp <= 0) e.hp = e.max; }
    else if (e.kind !== 'wrought') {
      const away = flat(e.obj.position).sub(flat(from)).normalize();
      e.obj.position.addScaledVector(away, knock);
      if (!e.atk && Math.random() < 0.5) e.obj.userData.play('Hit_Chest', 1.4);
    }
    if (stun) { e.stunT = Math.max(e.stunT, stun); cancelAttack(e); vfx.number(e.obj.position.clone().add(V(0, 0.4, 0)), 'Stunned', 'status'); }
    if (e.hp <= 0) kill(e);
  }
  function knockdown() { P.lockT = Math.max(P.lockT, 1.1); P.blocking = false; P.obj.userData.play('Hit_Knockback', 1.1); vfx.number(P.obj.position.clone().add(V(0, 0.4, 0)), 'Knocked down', 'status'); }
  function hitPlayer(dmg, src, kind = 'strike') {
    if (P.dead) return;
    if (P.invulnT > 0) { vfx.number(P.obj.position, 'Dodged', 'status'); emit('dodge', { src }); return; }
    const unblockable = kind === 'heavy' || kind === 'charge';
    if (P.blocking && !unblockable) {
      const parry = now - P.blockAt <= 0.2;
      const cost = parry ? 30 : 10;
      if (P.stamina < cost) { P.blocking = false; P.lockT = Math.max(P.lockT, 0.8); vfx.number(P.obj.position, 'Guard broken', 'status'); }
      else {
        P.stamina -= cost; P.staminaIdle = 0;
        emit(parry ? 'parry' : 'block', { src });
        if (parry) {
          dmg = Math.round(dmg * 0.05); vfx.sparks(chest(P), 0xffe080, 22, 7); vfx.number(P.obj.position, 'Parry!', 'crit');
          if (src) { src.stunT = Math.max(src.stunT, 1.2); cancelAttack(src); src.obj.userData.play('Hit_Head', 1.2); }
        } else { dmg = Math.round(dmg * 0.35); vfx.sparks(chest(P), 0x9ab8ff, 14); vfx.number(P.obj.position, 'Blocked ' + dmg, 'block'); }
        P.hp -= dmg; P.obj.userData.flash(); if (P.hp <= 0) die();
        return;
      }
    } else if (P.blocking && unblockable) vfx.number(P.obj.position.clone().add(V(0, 0.4, 0)), 'Unblockable', 'status');
    vfx.number(P.obj.position, String(dmg), 'hurt'); emit('hurt', { dmg, src, kind });
    P.hp -= dmg; P.obj.userData.flash(); vfx.shake(dmg > 25 ? 0.35 : 0.15, 0.25); hud.hurt();
    if (unblockable && P.hp > 0) knockdown();
    if (P.hp <= 0) die();
  }
  function die() { P.hp = 0; P.dead = true; autoOn = false; P.obj.userData.die(); emit('death'); later(3.5, respawn); }
  function kill(e) {
    e.alive = false; emit('kill', { e }); cancelAttack(e); e.obj.userData.die(); e.bar.remove();
    later(1.3, () => { vfx.fogDeath(e.obj.position, e.kind === 'wrought'); e.sinking = true; });
    later(2.6, () => { scene.remove(e.obj); const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); });
  }
  function respawn() {
    scene.remove(P.obj);
    const rp = respawnAt || V(-0.8, 0, 0.6); const fresh = buildRigged(LOOKS.hero); fresh.position.set(rp.x, heightAt(rp.x, rp.z), rp.z);
    P.obj.userData = fresh.userData; P.obj.remove(...P.obj.children); P.obj.add(...fresh.children);
    P.obj.position.copy(fresh.position); scene.add(P.obj);
    Object.assign(P, { hp: P.max, energy: 100, stamina: 100, dead: false, lockT: 0 });
    emit('respawn');
  }

  // ---------- player skills ----------
  function aimDir() { return yawTo(P.obj.position, cursor); }
  // Facing: the body turns quickly toward ry (main.js eases it); standing still it snaps.
  function face(ry) { P.castRy = ry; P.track = false; if (!P.moving) P.obj.rotation.y = ry; }
  function lock(t) { P.lockT = Math.max(P.lockT, t); }
  // Casting: no other skill for a moment, but the player keeps running (upper-body animation).
  function busy(t) { P.castT = Math.max(P.castT, t); }
  function ready(k) {
    const s = SKILLS[k];
    if (P.dead || P.lockT > 0.05 || P.castT > 0.05 || cds[k] > 0) return false;
    if (s.energy && P.energy < s.energy) { vfx.number(P.obj.position, 'No energy', 'status'); return false; }
    if (s.stamina && P.stamina < s.stamina) { vfx.number(P.obj.position, 'No stamina', 'status'); return false; }
    return true;
  }
  function spend(k) { const s = SKILLS[k]; cds[k] = s.cd; if (s.energy) P.energy -= s.energy; if (s.stamina) P.stamina -= s.stamina; hud.flash(k); }
  const alive = () => enemies.filter((e) => e.alive);

  // Basic attack (Space auto-attack): a three-swing chain, each with its own arc. Builds energy.
  let chain = 0, chainT = 0;
  let weapon = WEAPONS[player.userData.weapon] || WEAPONS.sword; // equipped weapon
  const SWINGS = [['Sword_Attack', 1.5, 0.22, 0.15], ['Sword_Regular_B', 1.6, 0.2, -0.25], ['Sword_Regular_A', 1.5, 0.22, 0.35]];
  // Ranged basic: bow draws, then looses; crossbow shoots at once, then reloads.
  function shoot(ry) {
    const ud = P.obj.userData, tgt = target && target.alive ? target : null;
    const fire = (len) => {
      const from = P.obj.position.clone().add(V(0, 1.35, 0)).addScaledVector(fwd(ry), 0.5);
      vfx.arrow(from, tgt ? tgt.obj : null, fwd(ry), weapon.reach, weapon.speed, len, (e) => {
        const hitE = e || (tgt && tgt.alive ? tgt : null); if (!hitE) return;
        hitEnemy(hitE, weapon.dmg + Math.round(Math.random() * 5), { knock: weapon === WEAPONS.crossbow ? 0.4 : 0.1, from: P.obj.position });
        P.energy = Math.min(100, P.energy + 8);
      });
    };
    if (weapon.gun) return gun(ry, tgt);
    if (weapon === WEAPONS.bow) {
      const draw = ud.play('KK_Ranged_Bow_Draw', weapon.anim); busy(draw);
      later(0.12, () => { ud.drawing = true; });
      later(draw, () => { ud.drawing = false; ud.play('KK_Ranged_Bow_Release', weapon.anim * 1.9); vfx.sparks(P.obj.position.clone().add(V(0, 1.4, 0)).addScaledVector(fwd(ry), 0.6), 0xd8cfb8, 4, 2); fire(0.72); });
    } else {
      busy(0.5); if (ud.raise) ud.raise(1.4);
      later(0.06, () => { fire(0.4); ud.kick(); vfx.shake(0.08, 0.12); });
      later(0.45, () => { const bolt = ud.weaponObj().userData.bolt; bolt.visible = false; ud.reload(1.2); later(1.0, () => { bolt.visible = true; }); });
    }
  }
  function gun(ry, tgt) {
    const ud = P.obj.userData, obj = ud.weaponObj(), dir = fwd(ry);
    const muzzle = () => obj.localToWorld(obj.userData.muzzle.clone());
    const chestOf = (e) => e.obj.position.clone().add(V(0, e.kind === 'wrought' ? 1.9 : 1.2, 0));
    const fireAt = weapon.aim || 0.08;
    if (weapon === WEAPONS.pistol) { ud.play('Pistol_Aim_Neutral', 1); busy(fireAt + 0.35); later(fireAt, () => ud.play('Pistol_Shoot', 1.3)); }
    else { busy(0.4); if (ud.raise) ud.raise(1.4); }
    later(fireAt, () => {
      const m = muzzle();
      if (weapon.spread) { // blunderbuss: everything in the cone takes a load of shot
        const hits = alive().filter((e) => inCone(P.obj.position, ry, e.obj.position, weapon.reach, weapon.spread));
        const ends = []; for (let i = 0; i < 7; i++) { const a = ry + ((Math.random() - 0.5) * weapon.spread * Math.PI) / 180; ends.push(m.clone().addScaledVector(fwd(a), weapon.reach * (0.6 + Math.random() * 0.4)).setY(m.y - 0.2 + Math.random() * 0.4)); }
        vfx.gunshot(m, dir, ends, true); vfx.shake(0.25, 0.2);
        for (const e of hits) hitEnemy(e, weapon.dmg + Math.round(Math.random() * 6), { knock: 0.9, from: P.obj.position, color: 0xffd090 });
        if (hits.length) P.energy = Math.min(100, P.energy + 8);
      } else {
        const end = tgt ? chestOf(tgt) : m.clone().addScaledVector(dir, weapon.reach);
        vfx.gunshot(m, dir, end, weapon === WEAPONS.rifle); vfx.shake(weapon === WEAPONS.rifle ? 0.18 : 0.1, 0.15);
        if (tgt && tgt.alive) later(0.03, () => { hitEnemy(tgt, weapon.dmg + Math.round(Math.random() * 6), { knock: weapon === WEAPONS.rifle ? 0.5 : 0.25, from: P.obj.position, color: 0xffd090 }); P.energy = Math.min(100, P.energy + 8); });
      }
      if (ud.kick) ud.kick();
    });
    // Reload after every shot: the pistol re-primes in hand; long guns ram a new charge down the muzzle.
    later(fireAt + 0.45, () => { if (weapon === WEAPONS.pistol) ud.flintReload(weapon.reload); else ud.reload(weapon === WEAPONS.rifle ? 2.0 : 1.5); });
  }
  function basic() {
    if (P.dead || P.lockT > 0.05 || P.castT > 0.05 || !gate.basic) return;
    if (weapon.ranged) { const ry = target && target.alive ? yawTo(P.obj.position, target.obj.position) : aimDir(); face(ry); P.track = true; return shoot(ry); }
    const ry = target && target.alive ? yawTo(P.obj.position, target.obj.position) : aimDir(); face(ry); busy(0.55 / weapon.anim);
    if (now - chainT > weapon.interval + 1) chain = 0;
    const [clip, sp, hitAt, tilt] = SWINGS[chain % 3]; chain++; chainT = now;
    P.obj.userData.play(clip, sp * weapon.anim);
    later(hitAt / weapon.anim, () => {
      vfx.slash(P.obj.position, ry, 2.5, 0xf0e0c0, 1.7, tilt);
      let hit = false;
      for (const e of alive()) if (inCone(P.obj.position, ry, e.obj.position, 2.4, 100)) { hitEnemy(e, Math.round(weapon.dmg * (chain % 3 === 0 ? 1.6 : 1)) + Math.round(Math.random() * 6)); hit = true; }
      if (hit) P.energy = Math.min(100, P.energy + 8);
    });
  }

  const CAST = {
    q() { // Cleave: wide arc in front
      const ry = aimDir(); face(ry); busy(0.55);
      P.obj.userData.play('Sword_Regular_A', 1.35);
      later(0.25, () => {
        vfx.slash(P.obj.position, ry, 3.2, 0xffe2a0, 2.1, 0.2);
        for (const e of alive()) if (inCone(P.obj.position, ry, e.obj.position, 3.2, 120)) hitEnemy(e, 34, { knock: 0.6 });
      });
    },
    w() { // Lunge: dash along the line, cut everything in it
      const ry = aimDir(); face(ry); lock(0.55);
      P.obj.userData.play('Sword_Dash', 1.4);
      const from = P.obj.position.clone(), to = from.clone().addScaledVector(fwd(ry), 6.5);
      dashes.push({ obj: P.obj, from, to, t: 0, dur: 0.3, delay: 0.08 });
      later(0.35, () => {
        vfx.trail(from, P.obj.position.clone());
        for (const e of alive()) if (inLine(from, ry, 1.6, 6.5, e.obj.position)) hitEnemy(e, 38, { knock: 0.8, from });
      });
    },
    e() { // Hurled Lantern: skill shot, bursts into fire on the first enemy or at range
      const ry = aimDir(); face(ry); busy(0.5);
      P.obj.userData.play('OverhandThrow', 1.6);
      later(0.32, () => {
        const dir = fwd(ry);
        vfx.lanternShot(P.obj.position.clone(), dir, 12, 18, (pos, end) => {
          const target = alive().find((e) => inCircle(e.obj.position, pos, 0.5, 0.3));
          if (!target && !end) return false;
          const at = V(pos.x, heightAt(pos.x, pos.z), pos.z);
          vfx.burst(at, 0xff7a2a, 2.4); vfx.shake(0.12, 0.2);
          for (const e of alive()) if (inCircle(at, e.obj.position, 2.4)) hitEnemy(e, 48, { knock: 0.7, from: at, color: 0xff9a40 });
          return true;
        });
      });
    },
    r() { // Ironbreaker: two ground slams around you, stuns
      lock(1.5);
      P.obj.userData.play('Sword_Heavy_Combo', 1.6);
      const slam = (dmg) => {
        const at = P.obj.position.clone();
        vfx.dust(at, 3.6); vfx.shake(0.3, 0.3); vfx.sparks(at.clone().add(V(0, 0.3, 0)), 0xffd090, 20, 7);
        for (const e of alive()) if (inCircle(at, e.obj.position, 3.6)) hitEnemy(e, dmg, { knock: 1.0, stun: 1.4, from: at });
      };
      later(0.55, () => slam(40)); later(1.15, () => slam(55));
    },
    1() { // Smoke flask: blinds and slows inside the cloud
      const ry = aimDir(); face(ry); busy(0.45);
      const d = Math.min(10, flat(cursor).distanceTo(flat(P.obj.position)));
      const at = P.obj.position.clone().addScaledVector(fwd(ry), d); at.y = heightAt(at.x, at.z);
      P.obj.userData.play('OverhandThrow', 1.6);
      later(0.4, () => { smokes.push({ at, r: 2.8, t: 4 }); vfx.burst(at, 0x7a7a74, 2.8, false); smokeCloud(at, 2.8, 4); });
    },
    2() { // Tonic: drink, heal over time
      busy(0.9); P.obj.userData.play('Consume', 1.3); later(0.5, () => { P.healT = 2.5; vfx.heal(P.obj.position); });
    },
  };
  function smokeCloud(at, r, life) {
    const mat = new THREE.SpriteMaterial({ map: null, color: 0x8a8a84, transparent: true, opacity: 0.0, depthWrite: false });
    void mat;
    for (let i = 0; i < 9; i++) later(i * 0.05, () => vfx.burst(at.clone().add(V((Math.random() - 0.5) * r, 0, (Math.random() - 0.5) * r)), 0x55554f, 1.2, false));
    for (let k = 1; k < life; k += 0.6) later(k, () => vfx.fogDeath(at.clone().add(V((Math.random() - 0.5) * r, -0.6, (Math.random() - 0.5) * r))));
  }
  function cast(k) { if (gate.skills && !gate.skills.has(k)) return false; if (!ready(k)) return false; spend(k); CAST[k](); return true; }
  // Defence verbs (placeholder keys 1 and 2): hold to block, tap just before a hit to parry; dodge rolls toward the cursor.
  function blockDown() {
    if (P.dead || P.lockT > 0.3 || !gate.block) return;
    P.blocking = true; P.blockAt = now; aimStop(); face(aimDir());
    P.obj.userData.play('Sword_Block', 1.2); hud.flash('d');
  }
  function blockUp() { P.blocking = false; }
  function dodge() {
    if (P.dead || P.lockT > 0.3 || cds.f > 0 || P.stamina < 25 || !gate.dodge) return;
    cds.f = SKILLS.f.cd; P.stamina -= 25; P.staminaIdle = 0; hud.flash('f'); aimStop(); P.blocking = false;
    const ry = aimDir(); face(ry); P.lockT = 0.5; P.invulnT = 0.45;
    P.obj.userData.play('Roll', 1.6);
    dashes.push({ obj: P.obj, from: P.obj.position.clone(), to: P.obj.position.clone().addScaledVector(fwd(ry), 5), t: 0, dur: 0.45, delay: 0 });
  }
  // Left-click: confirm the skill being aimed, otherwise target the enemy under the cursor.
  function pick(ray) {
    let best = null, bd = 1e9;
    for (const e of alive()) {
      const h = e.kind === 'wrought' ? 2.6 : 1.7, r = e.kind === 'wrought' ? 1.1 : 0.6;
      const a = e.obj.position.clone(), b = a.clone().add(V(0, h, 0));
      const d = ray.ray.distanceSqToSegment(a, b);
      if (d < r * r && d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function leftClick(ray) {
    if (aiming) { const k = aiming; aimStop(); cast(k); return; }
    const e = pick(ray);
    if (e) { target = e; e.threat = true; }
    else target = null;
  }
  function autoAttack() {
    if (P.dead || !gate.basic) return;
    if (!target || !target.alive) { const list = alive().sort((a, b) => flat(a.obj.position).distanceTo(flat(P.obj.position)) - flat(b.obj.position).distanceTo(flat(P.obj.position))); target = list[0] || null; }
    if (target) autoOn = true;
  }

  // Aim preview while a key is held; cast on release (quick-cast also fine on phones).
  function aimStart(k) {
    const s = SKILLS[k]; if (!s || s.defence) return false;
    if (gate.skills && !gate.skills.has(k)) return false;
    if (aiming === k) { aimStop(); return false; }           // press again to cancel
    if (!s.aim) { cast(k); return false; }                    // self skills (tonic) fire at once
    if (cds[k] > 0 || P.dead) return false;
    aimStop(); aiming = k;
    aimTele = makeTelegraph(s.aim.shape, s.aim, AIM); scene.add(aimTele);
    if (s.aim.end) { aimEnd = makeTelegraph('circle', { r: s.aim.end }, AIM); scene.add(aimEnd); }
    return true;
  }
  function aimStop() { if (aimTele) scene.remove(aimTele); if (aimEnd) scene.remove(aimEnd); aimTele = aimEnd = null; aiming = null; }
  function updateAim() {
    if (!aimTele) return;
    const s = SKILLS[aiming], p = P.obj.position, ry = aimDir();
    if (s.aim.shape === 'circle' && !s.aim.self) {
      const d = Math.min(s.aim.range, flat(cursor).distanceTo(flat(p)));
      const at = p.clone().addScaledVector(fwd(ry), d); aimTele.position.set(at.x, heightAt(at.x, at.z) + 0.05, at.z);
    } else { aimTele.position.set(p.x, p.y + 0.05, p.z); aimTele.userData.face(ry); }
    aimTele.userData.u.uFill.value = 0; aimTele.userData.u.uAlpha.value = 0.75;
    if (aimEnd) { const at = p.clone().addScaledVector(fwd(ry), s.aim.len); aimEnd.position.set(at.x, heightAt(at.x, at.z) + 0.05, at.z); aimEnd.userData.u.uAlpha.value = 0.75; }
  }

  // ---------- enemies ----------
  function makeBar(kind, name) {
    const el = document.createElement('div'); el.className = 'ebar' + (kind === 'wrought' ? ' boss' : '');
    el.innerHTML = `<span class="name">${name || NAMES[kind]}</span><i></i>`;
    document.body.appendChild(el); return el;
  }
  function spawnDummy(x, z) {
    const obj = makeDummy(); obj.position.set(x, heightAt(x, z), z); obj.rotation.y = yawTo(obj.position, P.obj.position); scene.add(obj);
    const e = { obj, kind: 'dummy', alive: true, hp: 600, max: 600, radius: 0.45, speed: 0, stunT: 0, cdT: 1e9, atk: null, threat: false, bar: makeBar('dummy'), next: 'claw', quietT: 0 };
    enemies.push(e); return e;
  }
  function spawn(kind, x, z, o = {}) {
    const look = o.look || (kind === 'wrought' ? LOOKS.wrought : (Math.random() < 0.5 ? LOOKS.greyed : LOOKS.greyedB));
    const obj = o.obj || buildRigged(look); obj.position.set(x, heightAt(x, z), z); obj.rotation.y = yawTo(obj.position, P.obj.position);
    scene.add(obj);
    const hp = o.hp || (kind === 'wrought' ? 560 : 95);
    const e = { obj, kind, name: o.name, alive: true, hp, max: hp, radius: kind === 'wrought' ? 1.4 : 0.45,
      speed: o.speed || (kind === 'wrought' ? 1.7 : 2.1 + Math.random() * 0.4), stunT: 0, cdT: 1 + Math.random(), atk: null, threat: !!o.threat, bar: makeBar(kind, o.name), next: kind === 'dog' ? 'claw' : 'slam' };
    enemies.push(e); return e;
  }
  function wave() {
    waveN++;
    [[-7, 10], [-3, 11], [6, 10.5], [9, 8.5], [-10, 7.5]].slice(0, waveN === 1 ? 4 : 5).forEach(([x, z]) => spawn('greyed', x, z));
    spawn('wrought', -1, 13);
  }
  function cancelAttack(e) { if (e.atk) { scene.remove(e.atk.tele); e.atk = null; } }
  function startAttack(e) {
    const p = P.obj.position, ry = yawTo(e.obj.position, p); e.obj.rotation.y = ry;
    let a;
    if (e.kind === 'dummy') {
      // The dummy throws whichever telegraph the showcase asks for: strike, heavy or charge.
      const t = e.next;
      a = t === 'claw' ? { type: 'claw', kind: 'strike', wind: 0.9, rec: 0.5, tele: makeTelegraph('cone', { r: 2.6, angle: 90 }, KINDS.strike.color) }
        : t === 'slam' ? { type: 'slam', kind: 'heavy', wind: 1.35, rec: 0.6, tele: makeTelegraph('circle', { r: 3.2 }, KINDS.heavy.color) }
        : { type: 'beam', kind: 'charge', wind: 1.1, rec: 0.5, tele: makeTelegraph('line', { w: 2.4, len: 10 }, KINDS.charge.color) };
      e.obj.userData.play(a.kind);
    } else if (e.kind === 'dog') {
      if (e.next === 'claw') { a = { type: 'claw', kind: 'strike', wind: 0.75, rec: 0.5, tele: makeTelegraph('cone', { r: 2.0, angle: 80 }, KINDS.strike.color) }; e.next = 'pounce'; e.obj.userData.play('bite'); }
      else { a = { type: 'charge', kind: 'charge', len: 5, wind: 0.95, rec: 0.6, tele: makeTelegraph('line', { w: 1.6, len: 5 }, KINDS.charge.color) }; e.next = 'claw'; e.obj.userData.play('crouch'); }
    } else if (e.kind === 'greyed') {
      a = { type: 'claw', kind: 'strike', wind: 0.8, rec: 0.6, tele: makeTelegraph('cone', { r: 2.1, angle: 80 }, KINDS.strike.color) };
      e.obj.userData.play('Zombie_Scratch', 1.5);
    } else if (e.next === 'slam') {
      a = { type: 'slam', kind: 'heavy', wind: 1.35, rec: 0.9, tele: makeTelegraph('circle', { r: 3.2 }, KINDS.heavy.color) };
      e.obj.userData.play('Punch_Cross', 0.75); e.next = 'charge';
    } else {
      a = { type: 'charge', kind: 'charge', wind: 1.1, rec: 0.7, tele: makeTelegraph('line', { w: 2.4, len: 10 }, KINDS.charge.color) };
      e.obj.userData.play('Hit_Knockback', 0.6); e.next = 'slam';
    }
    a.t = 0; a.ry = ry; a.origin = e.obj.position.clone();
    if (a.type === 'slam') { a.center = a.origin.clone().addScaledVector(fwd(ry), 1.8); a.tele.position.set(a.center.x, heightAt(a.center.x, a.center.z) + 0.05, a.center.z); }
    else { a.tele.position.set(a.origin.x, a.origin.y + 0.05, a.origin.z); a.tele.userData.face(ry); }
    scene.add(a.tele); e.atk = a;
  }
  function resolveAttack(e) {
    const a = e.atk, p = P.obj.position;
    if (a.type === 'claw') {
      vfx.slash(e.obj.position, a.ry, 2.0, 0xb0b8b0, 1.4, -0.2);
      if (inCone(a.origin, a.ry, p, e.kind === 'dummy' ? 2.6 : 2.1, e.kind === 'dummy' ? 90 : 80, 0.2)) hitPlayer(12 + Math.round(Math.random() * 4), e, 'strike');
    } else if (a.type === 'slam') {
      vfx.dust(a.center, 3.2); vfx.shake(0.4, 0.35); vfx.sparks(a.center.clone().add(V(0, 0.2, 0)), 0xb0a890, 16, 6);
      if (inCircle(a.center, p, 3.2, 0.1)) hitPlayer(38, e, 'heavy');
    } else if (a.type === 'beam') { // dummy's stand-in for a charge: a rushing shockwave down the line
      const to = a.origin.clone().addScaledVector(fwd(a.ry), 10);
      vfx.trail(a.origin, to, 0xd070ff); for (let i = 1; i < 6; i++) later(i * 0.04, () => vfx.dust(a.origin.clone().lerp(to, i / 6), 0.9));
      if (inLine(a.origin, a.ry, 2.4, 10, p, 0.1)) hitPlayer(30, e, 'charge');
    } else {
      e.charging = { from: e.obj.position.clone(), to: e.obj.position.clone().addScaledVector(fwd(a.ry), a.len || 10), t: 0, hit: false, dur: e.kind === 'dog' ? 0.3 : 0.55 };
      if (e.kind === 'dog') e.obj.userData.play('leap');
    }
  }
  function updateEnemy(e, dt) {
    const ud = e.obj.userData;
    if (!e.alive) { if (e.sinking) e.obj.position.y -= dt * 0.6; ud.animate(dt, 0); return; }
    if (smokes.some((s) => inCircle(s.at, e.obj.position, s.r, 0))) e.blind = 0.3; else e.blind = Math.max(0, (e.blind || 0) - dt);
    if (e.stunT > 0) { e.stunT -= dt; ud.animate(dt, 0); return; }
    if (e.kind === 'dummy') {
      e.quietT += dt; if (e.quietT > 2.5) e.hp = e.max; // heals up when left alone
      if (e.atk) {
        const a = e.atk; a.t += dt;
        a.tele.userData.u.uFill.value = Math.min(1, a.t / a.wind); a.tele.userData.u.uTime.value += dt;
        if (!a.done && a.t >= a.wind) { a.done = true; scene.remove(a.tele); resolveAttack(e); }
        if (a.t >= a.wind + a.rec) e.atk = null;
      } else if ((e.cdT -= dt) <= 0) { e.cdT = 1e9; e.obj.rotation.y = yawTo(e.obj.position, P.obj.position); startAttack(e); }
      ud.animate(dt, 0); return;
    }
    if (e.charging) {
      const c = e.charging; c.t += dt / c.dur; const k = Math.min(1, c.t);
      e.obj.position.lerpVectors(c.from, c.to, k); collide(e.obj.position, solids, e.radius);
      if (Math.random() < 0.5) vfx.dust(e.obj.position, 0.8);
      if (!c.hit && flat(e.obj.position).distanceTo(flat(P.obj.position)) < 1.5) { c.hit = true; hitPlayer(30, e, 'charge'); }
      ud.animate(dt, 5);
      if (k >= 1) { e.charging = null; cancelAttack(e); e.cdT = 1.2; }
      return;
    }
    if (e.atk) {
      const a = e.atk; a.t += dt;
      a.tele.userData.u.uFill.value = Math.min(1, a.t / a.wind); a.tele.userData.u.uTime.value += dt;
      if (!a.done && a.t >= a.wind) { a.done = true; scene.remove(a.tele); resolveAttack(e); if (a.type === 'charge') { e.atk = null; return; } }
      if (a.t >= a.wind + a.rec) { e.atk = null; e.cdT = e.kind === 'wrought' ? 1.6 : 1.2 + Math.random() * 0.6; }
      ud.animate(dt, 0); return;
    }
    const p = P.obj.position, d = flat(p).distanceTo(flat(e.obj.position));
    if (!e.threat && d < 15) e.threat = true;
    e.cdT -= dt;
    let speed = 0;
    const reach = e.kind === 'wrought' ? (e.next === 'slam' ? 3.2 : 8) : e.kind === 'dog' && e.next === 'pounce' ? 4.2 : 1.7;
    if (e.threat && !P.dead) {
      let want = yawTo(e.obj.position, p);
      // No pathfinding: if a prop or wall blocks the straight line, swing round it for a moment.
      if (e.detourT > 0) { e.detourT -= dt; want += e.detourDir * 1.2; }
      e.obj.rotation.y += angDiff(want, e.obj.rotation.y) * Math.min(1, dt * 8);
      if (d > reach * 0.85) {
        speed = e.speed * (e.blind > 0 ? 0.4 : 1);
        const before = e.obj.position.clone();
        e.obj.position.addScaledVector(fwd(e.obj.rotation.y), speed * dt);
        collide(e.obj.position, solids, e.radius);
        if (flat(e.obj.position).distanceTo(flat(before)) < speed * dt * 0.4) { e.blockedT = (e.blockedT || 0) + dt; if (e.blockedT > 0.35 && !(e.detourT > 0)) { e.detourT = 1.0; e.detourDir = Math.random() < 0.5 ? 1 : -1; e.blockedT = 0; } } else e.blockedT = 0;
      } else if (e.cdT <= 0 && !e.blind && !ud.busy) startAttack(e);
      if (e.kind === 'wrought' && e.next === 'charge' && d < 3 && e.cdT <= 0 && !ud.busy) e.next = 'slam';
    }
    // Keep a little space between bodies.
    for (const o of enemies) if (o !== e && o.alive) {
      const dd = flat(e.obj.position).sub(flat(o.obj.position)); const L = dd.length(), min = e.radius + o.radius;
      if (L > 0 && L < min) e.obj.position.addScaledVector(dd.normalize(), (min - L) * 0.5);
    }
    collide(e.obj.position, solids, e.radius);
    e.obj.position.y = heightAt(e.obj.position.x, e.obj.position.z);
    ud.animate(dt, speed);
  }

  const proj = V();
  function updateBars() {
    for (const e of enemies) {
      if (!e.alive) continue;
      proj.copy(e.obj.position).add(V(0, e.kind === 'wrought' ? 3.2 : 2.15, 0)).project(camera);
      e.bar.style.transform = `translate(${(proj.x * 0.5 + 0.5) * innerWidth}px, ${(-proj.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`;
      e.bar.querySelector('i').style.width = `${Math.max(0, e.hp / e.max) * 100}%`;
      e.bar.classList.toggle('stun', e.stunT > 0);
    }
  }

  return {
    vfx,
    setCursor(p) { cursor.copy(p); },
    basic, cast, aimStart, aimStop,
    leftClick, blockDown, blockUp, dodge, autoAttack, aimStop,
    stopAuto() { autoOn = false; },
    targetPos() { return target && target.alive ? target.obj.position.clone() : null; },
    setTarget(e) { target = e; },
    get aiming() { return aiming; },
    confirm() { if (aiming) { const k = aiming; aimStop(); cast(k); } },
    get locked() { return P.lockT > 0 || P.dead || P.blocking; },
    get dashing() { return dashes.length > 0; },
    get casting() { return P.castT > 0 || P.engaged; },
    get castYaw() { return P.castRy; },
    set moving(v) { P.moving = v; },
    on(f) { listeners.push(f); }, gate, set respawnAt(v) { respawnAt = v; }, get player() { return P; }, get enemies() { return enemies; },
    state() { return { hp: P.hp, max: P.max, energy: P.energy, stamina: P.stamina, cds, skills: SKILLS, enemies: alive().length, blocking: P.blocking, target: target ? target.kind : null, auto: autoOn, tgt: target && target.alive ? { kind: target.kind, name: target.name || NAMES[target.kind], hp: target.hp, max: target.max, obj: target.obj } : null }; },
    spawnWave: wave,
    spawnDummy, spawn,
    setWeapon(w) { if (!WEAPONS[w]) return; weapon = WEAPONS[w]; P.obj.userData.setWeapon(w); },
    get weapon() { return weapon; },
    // Showcase helpers: queue one dummy attack ('claw' | 'slam' | 'charge') after a delay; reset the player.
    dummyAttack(e, type, delay = 0.6) { e.next = type; e.cdT = delay; },
    reset() { Object.assign(P, { hp: P.max, energy: 100, stamina: 100, lockT: 0, castT: 0, blocking: false, healT: 0 }); for (const k in cds) cds[k] = 0; target = null; autoOn = false; aimStop(); },
    setHp(f) { P.hp = P.max * f; },
    clearEnemies() { for (const e of enemies) { e.alive = false; cancelAttack(e); scene.remove(e.obj); e.bar.remove(); } enemies.length = 0; },
    // For the demo autopilot: where enemies are and whether an incoming hit would land.
    scan() {
      const p = P.obj.position;
      return alive().map((e) => {
        let danger = false;
        if (e.atk && !e.atk.done) {
          const a = e.atk, f = a.t / a.wind;
          danger = f > 0.45 && (a.type === 'claw' ? inCone(a.origin, a.ry, p, 2.1, 80, 0.3) : a.type === 'slam' ? inCircle(a.center, p, 3.2, 0.3) : inLine(a.origin, a.ry, 2.4, 10, p, 0.3));
        }
        return { e, pos: e.obj.position.clone(), kind: e.kind, atkKind: e.atk && e.atk.kind, fill: e.atk ? e.atk.t / e.atk.wind : 0, dist: flat(e.obj.position).distanceTo(flat(p)), danger, side: e.atk ? fwd(e.atk.ry) : null };
      }).sort((a, b) => a.dist - b.dist);
    },
    ready(k) { return cds[k] <= 0 && P.lockT <= 0.05 && P.castT <= 0.05 && !P.dead && (!SKILLS[k].energy || P.energy >= SKILLS[k].energy) && (!SKILLS[k].stamina || P.stamina >= SKILLS[k].stamina); },
    update(dt) {
      for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
      now += dt;
      for (const k in cds) cds[k] = Math.max(0, cds[k] - dt);
      P.lockT = Math.max(0, P.lockT - dt); P.castT = Math.max(0, P.castT - dt);
      if (P.castT > 0 && P.track && target && target.alive) P.castRy = yawTo(P.obj.position, target.obj.position); // keep the shot on a moving target
      // Heavy ranged weapons (crossbow) stay trained on the target the whole time auto-attack is on.
      P.engaged = !!(autoOn && target && target.alive && weapon.hold && flat(target.obj.position).distanceTo(flat(P.obj.position)) <= weapon.reach + 1);
      if (P.engaged) P.castRy = yawTo(P.obj.position, target.obj.position); P.invulnT = Math.max(0, P.invulnT - dt);
      P.energy = Math.min(100, P.energy + 3 * dt);
      P.staminaIdle += dt; if (!P.blocking && P.staminaIdle > 0.8) P.stamina = Math.min(100, P.stamina + 30 * dt);
      if (target && !target.alive) { target = null; autoOn = false; }
      ring.visible = !!target;
      if (target) { ring.position.set(target.obj.position.x, target.obj.position.y + 0.04, target.obj.position.z); ring.scale.setScalar(target.kind === 'wrought' ? 1.6 : 1); ring.userData.u.uTime.value = now; }
      autoT -= dt;
      if (autoOn && target && !P.dead) {
        const d = flat(target.obj.position).distanceTo(flat(P.obj.position)), reach = weapon.reach + (target.kind === 'wrought' ? 0.5 : 0);
        if (d > reach) this.wantMove = target.obj.position.clone();
        else { this.wantMove = null; if (autoT <= 0 && P.lockT <= 0.05 && !aiming) { autoT = weapon.interval; basic(); } }
      } else this.wantMove = null;
      if (P.healT > 0) { P.healT -= dt; P.hp = Math.min(P.max, P.hp + 40 * dt); }
      for (let i = dashes.length - 1; i >= 0; i--) {
        const d = dashes[i]; if (d.delay > 0) { d.delay -= dt; continue; }
        d.t += dt / d.dur; const k = Math.min(1, d.t); const e = 1 - (1 - k) * (1 - k);
        d.obj.position.lerpVectors(d.from, d.to, e); collide(d.obj.position, solids, 0.35);
        if (k >= 1) dashes.splice(i, 1);
      }
      for (let i = smokes.length - 1; i >= 0; i--) { smokes[i].t -= dt; if (smokes[i].t <= 0) smokes.splice(i, 1); }
      for (const e of [...enemies]) updateEnemy(e, dt);
      if (waves && !alive().length) { waveT -= dt; if (waveT <= 0) { waveT = 5; wave(); } }
      updateAim(); updateBars(); vfx.update(dt);
      hud.update(this.state());
    },
  };
}
