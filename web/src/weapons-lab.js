// Weapon lab (web/weapons.html): the hero on a plinth, any weapon, any clip, scrubbed to a time,
// with a close camera. Used to check that each model fits its grip, swing and reload.
// Console: lab.shot('sword', { clip: 'Sword_Regular_A', t: 0.3, yaw: 60, dist: 2, h: 1.2, bone: 'hand_r' })
import * as THREE from 'three';
import { loadCharacterAssets, buildRigged, LOOKS } from './rigged.js';
import { groundDetail } from './textures.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x4d524f);
scene.add(new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.0));
const sun = new THREE.DirectionalLight(0xffd6a0, 3.4); sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 20 }); scene.add(sun);
const rim = new THREE.DirectionalLight(0x9ab0c0, 1.6); rim.position.set(3, 3, -4); scene.add(rim);
const fill = new THREE.DirectionalLight(0xc8c0b0, 0.6); fill.position.set(2, 2, 5); scene.add(fill);
const gt = groundDetail(5); gt.repeat.set(6, 6);
const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshLambertMaterial({ color: 0x6a6456, map: gt }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 60);

const A = await loadCharacterAssets();
const hero = buildRigged({ ...LOOKS.hero, ...(new URLSearchParams(location.search).has('al') ? { armour: 'none' } : {}) });
scene.add(hero);
const ud = hero.userData;

// Scrub: pose the weapon, play the clip, advance in 1/30 s steps to time t, optionally trigger a reload.
const marks = [];
function pose(weapon, o = {}) {
  for (const m of marks.splice(0)) scene.remove(m);
  ud.setWeapon(weapon);
  if (o.armour !== undefined) { ud.armour && ud.armour.setAll(o.armour); }
  if (o.armL !== undefined && ud.armour) ud.armour.setArmL(o.armL || null);
  let t = 0; const step = (dt) => { ud.animate(dt, 0); t += dt; };
  for (let i = 0; i < 30; i++) step(1 / 30); // settle idle
  if (o.clip) ud.play(o.clip, o.speed || 1);
  if (o.draw) ud.drawing = true;
  if (o.reload) { if (weapon === 'pistol') ud.flintReload(o.reload); else ud.reload(o.reload); }
  ud.raise(o.raise || 0, true);
  if (o.kick) ud.kick();
  const n = Math.round((o.t || 0) * 30);
  for (let i = 0; i < n; i++) step(1 / 30);
  if (o.marks) for (const [b, c] of [['upperarm_l', 0xff2020], ['lowerarm_l', 0x20ff20], ['hand_l', 0x2080ff]]) { // joint markers: shoulder red, elbow green, wrist blue
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: c, depthTest: false })); m.renderOrder = 99;
    m.position.copy(ud.bones[b].getWorldPosition(new THREE.Vector3())); scene.add(m); marks.push(m); }
}
const V0 = new THREE.Vector3();
function view(o = {}) {
  const yaw = (o.yaw ?? 40) * Math.PI / 180, dist = o.dist ?? 2.4, h = o.h ?? 1.1;
  const f = new THREE.Vector3();
  if (o.obj) { const w = ud.weaponObj(); w.updateMatrixWorld(true); const c = V0.set(0, 0.03, (o.zc ?? 0.4)); w.localToWorld(c); f.copy(c);
    const side = new THREE.Vector3(1, 0, 0).transformDirection(w.matrixWorld); side.y = 0; side.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (o.yaw ?? 0) * Math.PI / 180);
    cam.position.copy(f).addScaledVector(side, o.dist ?? 1).add(new THREE.Vector3(0, (o.up ?? 0.15) * (o.dist ?? 1), 0)); cam.lookAt(f); cam.fov = o.fov || 30; cam.updateProjectionMatrix(); return; } else if (o.bone) ud.bones[o.bone].getWorldPosition(f); else { ud.bones.pelvis.getWorldPosition(f); f.y = h; }
  if (o.dy) f.y += o.dy;
  const a = hero.rotation.y + yaw;
  cam.position.set(f.x + Math.sin(a) * dist, f.y + (o.up ?? 0.25) * dist * 0.5, f.z + Math.cos(a) * dist); cam.lookAt(f);
  cam.fov = o.fov || 30; cam.updateProjectionMatrix();
}
// Orthographic views (no perspective): 'side' from the hero's right, 'front', 'top'. size = half-height in metres.
const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
function ortho(o = {}) {
  const size = o.size ?? 0.45, a = innerWidth / innerHeight, f = new THREE.Vector3();
  if (o.bone) ud.bones[o.bone].getWorldPosition(f); else if (o.obj) { const w = ud.weaponObj(); w.updateMatrixWorld(true); f.set(0, 0.03, o.zc ?? 0.4); w.localToWorld(f); } else ud.bones.pelvis.getWorldPosition(f);
  if (o.dy) f.y += o.dy; if (o.dz) f.z += o.dz; if (o.dx) f.x += o.dx;
  const ry = hero.rotation.y, dir = { side: [-1, 0, 0], left: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1], top: [0, 1, 0] }[o.view || 'side'];
  const d = new THREE.Vector3(...dir); if (o.view !== 'top') d.applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  ocam.left = -size * a; ocam.right = size * a; ocam.top = size; ocam.bottom = -size; ocam.updateProjectionMatrix();
  ocam.position.copy(f).addScaledVector(d, 6); ocam.up.set(0, 1, 0); if (o.view === 'top') ocam.up.set(0, 0, -1);
  ocam.lookAt(f);
}
window.lab = {
  oshot(weapon, o = {}) { pose(weapon, o); ortho(o); renderer.render(scene, ocam); return renderer.domElement.toDataURL('image/png'); },
  shot(weapon, o = {}) { pose(weapon, o); view(o); renderer.render(scene, cam); return renderer.domElement.toDataURL('image/png'); },
  pose, view, A, hero, scene, THREE,
  render() { renderer.render(scene, cam); },
};
view(); pose('sword'); renderer.render(scene, cam);
