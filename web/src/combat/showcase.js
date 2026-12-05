// Fight-dummy showcase (?dummy): plays every move one at a time against a training dummy,
// using the real controls (target + Space, aim + confirm, D block, F dodge).
// Panel at the top: Prev / Replay / Next (keys P, Enter, N), and Play all.
import * as THREE from 'three';
import { heightAt } from '../terrain.js';

const DUMMY = [-1.5, 10];
const toDummy = [DUMMY[0], DUMMY[1]];

// at: [time in s, (ctx) => action]. Dummy attack hit times = delay + wind (strike 0.9, heavy 1.35, charge 1.1).
export const STEPS = [
  { key: 'Space', title: 'Sword: basic attack', desc: 'Click the target, press Space: walks into range and swings a 3-hit chain. The third hit is strongest; every hit builds energy.',
    start: [-1.5, 6], dur: 6, at: [[0.3, (c) => { c.target(); c.space(); }], [5.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space', title: 'Bow: basic attack', weapon: 'bow', desc: 'Ash bow: draws, looses an arrow that flies to the target. Range 11 m, a shot every 1.5 s.',
    start: [-9, 7.5], dur: 6, at: [[0.3, (c) => { c.target(); c.space(); }], [5.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space', title: 'Crossbow: basic attack', weapon: 'crossbow', desc: 'Heavy crossbow: one hard-hitting bolt, then a slow reload. Range 13 m, a shot every 2.4 s.',
    start: [-8.5, 13], dur: 6.5, at: [[0.3, (c) => { c.target(); c.space(); }], [6.1, (c) => c.combat.stopAuto()]] },
  { key: 'Space + move', title: 'Bow: shooting on the move', weapon: 'bow', desc: 'Auto-attack stays on while you right-click to run: the legs keep running, the upper body turns to draw and loose.',
    start: [-6, 5], dur: 7, at: [[0.2, (c) => { c.target(); c.space(); }], [0.3, (c) => c.go(2, 5)], [2.6, (c) => c.go(-5, 3.5)], [5, (c) => c.go(1, 4)], [6.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space + move', title: 'Crossbow: shooting on the move', weapon: 'crossbow', desc: 'Same with the crossbow: fire, keep running, crank the reload on the run.',
    start: [-9, 13], dur: 7, at: [[0.2, (c) => { c.target(); c.space(); }], [0.3, (c) => c.go(-6, 15)], [2.6, (c) => c.go(-10, 11)], [4.8, (c) => c.go(-7, 14.5)], [6.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space', title: 'Pistol: basic attack', weapon: 'pistol', desc: 'Flintlock pistol: one ball. Aims, fires a heavy shot, then a 4 s ramrod reload. Range 9 m.',
    start: [-4, 15], dummy: [-1.5, 22.6], dur: 7, at: [[0.3, (c) => { c.target(); c.space(); }], [6.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space', title: 'Rifle: basic attack', weapon: 'rifle', desc: 'Flintlock rifle: shouldered, long range and a hard hit, then the ramrod goes down the barrel. Range 16 m, a shot every 3.2 s.',
    start: [-5, 13], dummy: [-1.3, 24.4], dur: 7, at: [[0.3, (c) => { c.target(); c.space(); }], [6.6, (c) => c.combat.stopAuto()]] },
  { key: 'Space', title: 'Blunderbuss: basic attack', weapon: 'blunderbuss', desc: 'Blunderbuss: short range, a cone of shot that hits everything in front and knocks it back. Range 6.5 m, a shot every 2.6 s.',
    start: [-3.5, 15.5], dummy: [-1.8, 20.7], dur: 6, at: [[0.3, (c) => { c.target(); c.space(); }], [5.6, (c) => c.combat.stopAuto()]] },
  { key: 'Q', title: 'Cleave', desc: 'Press Q to show the cone, left-click to swing. Wide arc in front, knocks back.',
    start: [-1.5, 8], dur: 2.6, at: [[0.3, (c) => c.aim('q')], [1.1, (c) => c.confirm()]] },
  { key: 'W', title: 'Lunge', desc: 'Press W to show the line, left-click to dash through it, cutting everything on the way.',
    start: [-1.5, 4.5], dur: 2.6, at: [[0.3, (c) => c.aim('w')], [1.1, (c) => c.confirm()]] },
  { key: 'E', title: 'Hurled Lantern', desc: 'Skill shot: press E, aim, left-click. The lantern bursts into fire on the first enemy it meets.',
    start: [-1.5, 3], dur: 3.2, at: [[0.3, (c) => c.aim('e')], [1.1, (c) => c.confirm()]] },
  { key: 'R', title: 'Ironbreaker', desc: 'Press R, left-click: two ground slams around you. The second one stuns.',
    start: [-1.5, 8], dur: 3.4, at: [[0.3, (c) => c.aim('r')], [0.9, (c) => c.confirm()]] },
  { key: '1', title: 'Smoke Flask', desc: 'Press 1, aim the circle, left-click. Enemies in the smoke lose track of you and slow down.',
    start: [-1.5, 4], dur: 3.6, at: [[0.3, (c) => c.aim('1')], [1.1, (c) => c.confirm()]] },
  { key: '2', title: 'Tonic', desc: 'Press 2: drink at once, heals over a few seconds. No aiming.',
    start: [-1.5, 6.5], dur: 3.6, at: [[0.05, (c) => c.combat.setHp(0.45)], [0.6, (c) => c.aim('2')]] },
  { key: 'Move + E', title: 'Attack on the run', desc: 'Right-click to run, then cast: the legs keep running while the arms throw, like Albion.',
    start: [-6.5, 5.5], dur: 3.2, at: [[0.1, (c) => c.go(3.5, 5.5)], [0.5, (c) => c.aim('e')], [0.9, (c) => c.confirm()]] },
  { key: 'D (hold)', title: 'Block', desc: 'Hold D toward the cursor: a red strike only does 35% damage. Costs stamina.', fight: true,
    start: [-1.5, 8], dur: 3, at: [[0.05, (c) => c.dummy('claw', 0.5)], [0.6, (c) => c.combat.blockDown()], [1.9, (c) => c.combat.blockUp()]] },
  { key: 'D (timed)', title: 'Parry', desc: 'Tap D just before the red strike lands: almost no damage and the attacker is stunned.', fight: true,
    start: [-1.5, 8], dur: 3.4, at: [[0.05, (c) => c.dummy('claw', 0.5)], [1.4, (c) => c.combat.blockDown()], [1.75, (c) => c.combat.blockUp()]] },
  { key: 'D', title: 'Heavy blows can\'t be blocked', desc: 'Orange means a heavy blow: blocking fails and you get knocked down. Dodge it instead.', fight: true,
    start: [-1.5, 7.8], dur: 4, at: [[0.05, (c) => c.dummy('slam', 0.5)], [0.7, (c) => c.combat.blockDown()], [2.2, (c) => c.combat.blockUp()]] },
  { key: 'F', title: 'Dodge a heavy blow', desc: 'Press F to roll toward the cursor, out of the orange circle. You are untouchable mid-roll.', fight: true,
    start: [-1.5, 7.8], dur: 3.4, at: [[0.05, (c) => c.dummy('slam', 0.5)], [1.4, (c) => { c.cursor(4, 7.8); c.combat.dodge(); }]] },
  { key: 'F', title: 'Dodge a charge', desc: 'Purple is a charge down a line: roll sideways out of it.', fight: true,
    start: [-1.5, 5], dur: 3.2, at: [[0.05, (c) => c.dummy('charge', 0.5)], [1.2, (c) => { c.cursor(4, 5); c.combat.dodge(); }]] },
];

export function makeShowcase({ combat, player, setGoal, place, jump, zoom }) {
  let i = 0, t = 0, fired = 0, dummy = null, all = false, close = false;
  const panel = document.createElement('div'); panel.id = 'showcase';
  panel.innerHTML = `<div class="sc-top"><button data-a="prev">◀</button><div class="sc-t"><span class="n"></span> <kbd></kbd> <b></b></div><button data-a="next">▶</button></div>
    <div class="sc-d"></div><div class="sc-b"><button data-a="replay">↻ Replay</button><label><input type="checkbox"> Play all</label><span class="sc-h">P / Enter / N</span></div>`;
  document.body.appendChild(panel);
  const $ = (s) => panel.querySelector(s);
  const pos = (x, z) => new THREE.Vector3(x, heightAt(x, z), z);
  const ctx = {
    combat,
    target() { combat.setTarget(dummy); },
    space() { combat.autoAttack(); },
    cursor(x, z) { combat.setCursor(pos(x, z)); },
    aim(k) { combat.setCursor(dummy.obj.position.clone()); combat.aimStart(k); },
    confirm() { combat.confirm(); },
    go(x, z) { setGoal(pos(x, z)); },
    dummy(type, delay) { combat.dummyAttack(dummy, type, delay); },
  };
  function show(n) {
    i = (n + STEPS.length) % STEPS.length; t = 0; fired = 0;
    const s = STEPS[i];
    combat.clearEnemies(); combat.reset(); setGoal(null); combat.setWeapon(s.weapon || 'sword');
    const D = s.dummy || DUMMY; dummy = combat.spawnDummy(D[0], D[1]);
    place(s.start[0], s.start[1], Math.atan2(D[0] - s.start[0], D[1] - s.start[1]));
    combat.setCursor(dummy.obj.position.clone());
    const sep = Math.hypot(s.start[0] - D[0], s.start[1] - D[1]) + (s.key.startsWith('Move') ? 6 : 0);
    zoom(Math.min(21, Math.max(12, 9 + sep * 1.3)));
    jump(player.position.clone().lerp(dummy.obj.position, 0.45));
    if (s.fight || i === 0) combat.setTarget(dummy);
    $('.n').textContent = `${i + 1} / ${STEPS.length}`; $('kbd').textContent = s.key; $('b').textContent = s.title; $('.sc-d').textContent = s.desc;
    panel.classList.toggle('fight', !!s.fight);
  }
  panel.addEventListener('click', (e) => { const a = e.target.dataset.a; if (a === 'prev') show(i - 1); if (a === 'next') show(i + 1); if (a === 'replay') show(i); });
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  $('input').addEventListener('change', (e) => { all = e.target.checked; });
  addEventListener('keydown', (e) => {
    if (e.key === 'n' || e.key === 'N') show(i + 1);
    else if (e.key === 'p' || e.key === 'P') show(i - 1);
    else if (e.key === 'Enter') show(i);
  });
  show(0);
  return {
    show,
    get index() { return i; },
    // Camera frames the player and the dummy together.
    closeup(v) { close = v; },
    focus() { return close ? player.position.clone().add(new THREE.Vector3(0, 0.9, 0)) : dummy ? player.position.clone().lerp(dummy.obj.position, 0.45) : player.position; },
    update(dt) {
      const s = STEPS[i]; t += dt;
      while (fired < s.at.length && t >= s.at[fired][0]) s.at[fired++][1](ctx);
      if (t > s.dur + 1.2) show(all ? i + 1 : i); // loop this move, or go on to the next
    },
  };
}
