// Armour preview: one character on a plinth, a slot-by-slot equip panel, poses, turntable,
// and a lineup of the three sets. Open web/armour.html.
import * as THREE from 'three';
import { loadCharacterAssets, buildRigged, LOOKS } from '../rigged.js';
import { groundDetail } from '../textures.js';
import { makeArmoured } from './armour.js';
import { PIECES, SLOTS, TIERS } from './sets.js';
import { clipCheck, POSES } from './clipcheck.js';

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x4d524f);
scene.background = FOG;
scene.fog = new THREE.Fog(FOG, 9, 22);
scene.add(new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.0));
const sun = new THREE.DirectionalLight(0xffd6a0, 3.4);
sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 20 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x9ab0c0, 1.6); rim.position.set(3, 3, -4); scene.add(rim);
const fill = new THREE.DirectionalLight(0xc8c0b0, 0.6); fill.position.set(2, 2, 5); scene.add(fill);
const gt = groundDetail(5); gt.repeat.set(6, 6);
const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshLambertMaterial({ color: 0x6a6456, map: gt }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 60);
const view = { yaw: 0.35, pitch: 0.12, dist: 4.6, h: 1.0, spin: false };
const focus = new THREE.Vector3();
function placeCam() {
  // Follow the hips sideways (clips move the pelvis), keep the height steady.
  if (main && chars.length === 1) { main.c.userData.bones[view.bone || 'pelvis'].getWorldPosition(focus); if (!view.bone) focus.y = view.h; } else focus.set(0, view.h, 0);
  cam.position.set(focus.x + Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist, focus.y + Math.sin(view.pitch) * view.dist, focus.z + Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist);
  cam.lookAt(focus);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

const A = await loadCharacterAssets();
const looks = {
  m: { ...LOOKS.hero, pauldron: false },
  f: { ...LOOKS.keeper, weapon: 'sword', hair: 'Hair_Buns', coat: '#4a5044', trim: '#7a3a2a' },
};
let sex = params.get('body') === 'f' ? 'f' : 'm';
const chars = [];
function spawn(tierAll, x = 0, ry = 0, s = sex) {
  const c = buildRigged(looks[s]);
  c.position.x = x; c.rotation.y = ry;
  scene.add(c);
  const arm = makeArmoured(c, A);
  if (tierAll !== undefined) arm.setAll(tierAll);
  const mixer = new THREE.AnimationMixer(c.children[0]);
  const entry = { c, arm, mixer, action: null };
  chars.push(entry);
  return entry;
}
function setClip(e, name, t) {
  const clip = A.clips[name]; if (!clip) return;
  if (e.action) e.action.stop();
  e.arm.posture.forClip(name);
  e.action = e.mixer.clipAction(clip); e.action.reset().play();
  if (t !== undefined) { e.action.time = t * clip.duration; e.action.paused = true; }
  e.mixer.update(0); e.arm.applyStance();
}
let main = spawn(null);
let clipName = 'Sword_Idle';
setClip(main, clipName);

// ---- UI ----------------------------------------------------------------------------------
const ui = document.getElementById('ui');
const LABEL = { helmet: 'Helmet', chest: 'Chest', gloves: 'Gloves', legs: 'Legs', boots: 'Boots' };
function button(parent, text, on, active) {
  const b = document.createElement('button'); b.textContent = text; b.onclick = on;
  if (active) b.classList.add('on'); parent.appendChild(b); return b;
}
function drawUI() {
  ui.innerHTML = '';
  const h = document.createElement('h1'); h.textContent = 'Armour'; ui.appendChild(h);
  const sets = document.createElement('div'); sets.className = 'row';
  button(sets, 'None', () => { main.arm.setAll(null); drawUI(); });
  for (const t of TIERS) button(sets, t[0].toUpperCase() + t.slice(1), () => { main.arm.setAll(t); drawUI(); }, SLOTS.every((s) => main.arm.state[s] === t));
  ui.appendChild(sets);
  for (const slot of SLOTS) {
    const r = document.createElement('div'); r.className = 'row slot';
    const l = document.createElement('label'); l.textContent = LABEL[slot]; r.appendChild(l);
    button(r, '-', () => { main.arm.equip(slot, null); drawUI(); }, !main.arm.state[slot]);
    for (const t of TIERS) button(r, t[0].toUpperCase(), () => { main.arm.equip(slot, t); drawUI(); }, main.arm.state[slot] === t).title = PIECES[t][slot].name;
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = main.arm.state[slot] ? PIECES[main.arm.state[slot]][slot].name : 'clothes'; r.appendChild(nm);
    ui.appendChild(r);
  }
  const belt = document.createElement('div'); belt.className = 'row';
  button(belt, main.arm.state.belt ? 'Belt: on' : 'Belt: off', () => { main.arm.setBelt(!main.arm.state.belt); drawUI(); }, main.arm.state.belt);
  button(belt, main.arm.posture.on ? 'Posture: upright' : 'Posture: clip', () => window.fw.posture(!main.arm.posture.on), main.arm.posture.on);
  button(belt, main.arm.state.cyber ? 'Cyber mock: on' : 'Cyber mock: off', () => window.fw.cyber(!main.arm.state.cyber), main.arm.state.cyber);
  button(belt, main.arm.state.arm ? 'Cyber arm: veteran' : 'Cyber arm: off', () => window.fw.arm(main.arm.state.arm ? null : 'veteran'), !!main.arm.state.arm);
  button(belt, sex === 'm' ? 'Body: male' : 'Body: female', () => { sex = sex === 'm' ? 'f' : 'm'; respawn(); });
  ui.appendChild(belt);
  const poses = document.createElement('div'); poses.className = 'row';
  for (const [k, name] of Object.entries(POSES)) button(poses, k, () => { clipName = name; setClip(main, name); drawUI(); }, clipName === name);
  ui.appendChild(poses);
  const vw = document.createElement('div'); vw.className = 'row';
  button(vw, 'Front', () => { view.yaw = 0.35; view.spin = false; });
  button(vw, 'Back', () => { view.yaw = Math.PI + 0.35; view.spin = false; });
  button(vw, 'Turn', () => { view.spin = !view.spin; drawUI(); }, view.spin);
  button(vw, 'Game cam', () => { view.pitch = 0.87; view.dist = 9; view.h = 0.9; view.yaw = -0.38; });
  button(vw, 'Close', () => { view.pitch = 0.12; view.dist = 4.6; view.h = 1.0; });
  ui.appendChild(vw);
  const cc = document.createElement('div'); cc.className = 'row';
  button(cc, 'Clip check', () => { const r = clipCheck(main); out.textContent = r.text; });
  ui.appendChild(cc);
  const out = document.createElement('pre'); out.id = 'out'; ui.appendChild(out);
}
function respawn() {
  const st = { ...main.arm.state }; const pon = main.arm.posture.on;
  scene.remove(main.c); chars.splice(chars.indexOf(main), 1);
  main = spawn(null);
  for (const s of SLOTS) main.arm.state[s] = st[s];
  main.arm.state.belt = st.belt; main.arm.state.cyber = st.cyber; main.arm.state.arm = st.arm; main.arm.posture.on = pon; main.arm.rebuild();
  setClip(main, clipName); drawUI();
}
drawUI();

// Drag to orbit, wheel to zoom.
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => {
  if (!drag) return;
  view.yaw -= (e.clientX - drag.x) * 0.01; view.pitch = THREE.MathUtils.clamp(view.pitch + (e.clientY - drag.y) * 0.005, -0.2, 1.2);
  drag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('wheel', (e) => { view.dist = THREE.MathUtils.clamp(view.dist * (1 + Math.sign(e.deltaY) * 0.1), 1.2, 14); });

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (view.spin) view.yaw += dt * 0.6;
  for (const e of chars) { e.mixer.update(dt); e.arm.applyStance(); }
  placeCam();
  renderer.render(scene, cam);
});

// Console and screenshot hooks.
window.fw = {
  THREE, scene, cam, view, chars, A,
  get main() { return main; },
  setAll: (t) => { main.arm.setAll(t); drawUI(); },
  equip: (s, t) => { main.arm.equip(s, t); drawUI(); },
  belt: (on) => { main.arm.setBelt(on); drawUI(); },
  clip: (name, t) => { clipName = name; for (const e of chars) setClip(e, name, t); },
  // Side by side: clip posture (left) and upright (right), same armour, cyber mock on.
  compare(tier = null, gap = 1.3, cyber = true) {
    for (const e of chars) scene.remove(e.c);
    chars.length = 0;
    [false, true].forEach((up, k) => {
      const e = spawn(tier, (k - 0.5) * gap); e.arm.posture.on = up;
      if (cyber) e.arm.setCyber(true);
      setClip(e, clipName); if (k === 0) main = e;
    });
    document.getElementById('ui').style.display = 'none';
  },
  lineup(tiers = [null, 'light', 'medium', 'heavy'], gap = 1.1) {
    for (const e of chars) scene.remove(e.c);
    chars.length = 0;
    tiers.forEach((t, k) => { const e = spawn(t, (k - (tiers.length - 1) / 2) * gap); setClip(e, clipName); if (k === 0) main = e; });
    document.getElementById('ui').style.display = 'none';
  },
  // Upright posture and the rough cyber mock-up, on every character shown.
  posture(on) { for (const e of chars) { e.arm.posture.on = on; e.arm.posture.forClip(clipName); } drawUI(); },
  arm(style) { for (const e of chars) e.arm.setArm(style); drawUI(); },
  cyber(on) { for (const e of chars) e.arm.setCyber(on); drawUI(); },
  hideUI() { document.getElementById('ui').style.display = 'none'; },
  turn(a) { for (const e of chars) e.c.rotation.y = a; },
  render() { placeCam(); renderer.render(scene, cam); },
  clipCheck: (o) => clipCheck(main, o),
  ready: true,
};
