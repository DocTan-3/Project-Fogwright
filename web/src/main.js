// Fogwright three.js test scene: a grim painted corner of Farhallow.
import * as THREE from 'three';
import { buildTerrain, heightAt } from './terrain.js';
import { buildVillage, collide, walkY } from './village.js';
import { grass, sea, groundFog, smoke } from './effects.js';
import { loadCharacterAssets, buildRigged, LOOKS } from './rigged.js';
import { makeCamera } from './camera.js';
import { makeControls, SKILL_KEYS } from './controls.js';
import { buildHud, flashSkill } from './hud.js';

const params = new URLSearchParams(location.search);
const quality = params.get('q') === 'phone' ? 'phone' : 'desktop';
const Q = quality === 'phone'
  ? { pr: 1, shadow: 1024, grass: 2500, fog: 14 }
  : { pr: Math.min(devicePixelRatio, 2), shadow: 2048, grass: 9000, fog: 26 };

const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'phone', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Q.pr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x5d625f);
scene.background = FOG;
scene.fog = new THREE.FogExp2(FOG, 0.016);

// Light: low, cold late-afternoon sun through sea haze; deep shadow, warm lamps.
const hemi = new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd6a0, 3.6);
sun.position.set(-18, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 80 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const ground = buildTerrain(quality);
scene.add(ground);
const { solids, smokes } = buildVillage(scene);
const water = sea(); scene.add(water);
const grassMesh = grass(Q.grass, solids.map((s) => ({ x: s.x, z: s.z, w: s.w + 0.6, d: s.d + 0.6 }))); scene.add(grassMesh);
const mist = groundFog(Q.fog); scene.add(mist);
const smokeFx = smokes.map((p, i) => { const s = smoke(p, { dark: i === smokes.length - 1 }); scene.add(s); return s; });

// The player: one customised character on the shared rig, plus a few villagers in other looks.
await loadCharacterAssets();
const player = buildRigged(LOOKS.hero);
const villagers = [
  ['fisher', 9.6, 9.4, 2.6], ['keeper', 1.2, -2.2, 0.2], ['smith', -9.6, 3.8, 0.9],
].map(([look, x, z, ry]) => { const v = buildRigged(LOOKS[look]); v.position.set(x, heightAt(x, z), z); v.rotation.y = ry; scene.add(v); return v; });
player.position.set(-0.8, heightAt(-0.8, 0.6), 0.6);
scene.add(player);

const camRig = makeCamera();
camRig.zoom = Number(params.get('zoom')) || 30;
camRig.jump(player.position);

let goal = null, focus = null;
const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.33, 20), new THREE.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0.8, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);

buildHud(SKILL_KEYS);
makeControls({
  dom: renderer.domElement, camRig, ground,
  onMove: (p, click) => { focus = null; goal = p.clone(); if (click) { marker.position.copy(p).y += 0.05; marker.visible = true; marker.userData.t = 0; } },
  onSkill: (k) => { flashSkill(k); const clip = SKILL_CLIPS[k]; if (clip) { goal = null; player.userData.play(clip); } },
});

addEventListener('resize', () => {
  camRig.cam.aspect = innerWidth / innerHeight; camRig.cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const SPEED = 3.6;
const SKILL_CLIPS = { q: 'Sword_Regular_A', w: 'Sword_Regular_B', e: 'Sword_Regular_C', r: 'Sword_Heavy_Combo', 1: 'Sword_Block', 2: 'Sword_Dash', 3: 'Spell_Simple_Shoot', 4: 'Consume' };
const clock = new THREE.Timer();
let time = 0;
function frame() {
  clock.update(); const dt = Math.min(clock.getDelta(), 0.05); time += dt;
  let speed = 0;
  if (goal) {
    const d = new THREE.Vector3(goal.x - player.position.x, 0, goal.z - player.position.z);
    const len = d.length();
    if (len < 0.12) goal = null;
    else {
      d.normalize(); const step = Math.min(len, SPEED * dt);
      player.position.x += d.x * step; player.position.z += d.z * step;
      const want = Math.atan2(d.x, d.z);
      let diff = want - player.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.rotation.y += diff * Math.min(1, dt * 12);
      speed = SPEED;
    }
  }
  collide(player.position, solids);
  player.position.y = walkY(player.position);
  player.userData.animate(dt, speed);
  for (const v of villagers) v.userData.animate(dt, 0);
  if (marker.visible) { marker.userData.t += dt; marker.material.opacity = Math.max(0, 0.8 - marker.userData.t); if (marker.userData.t > 0.8) marker.visible = false; }

  // Keep the shadow box centred on the player so detail stays sharp.
  sun.target.position.set(player.position.x, 0, player.position.z);
  sun.position.set(player.position.x - 18, 22, player.position.z + 12);

  grassMesh.userData.update(time);
  water.userData.update(time);
  mist.userData.update(time, dt);
  for (const s of smokeFx) s.userData.update(time, dt);
  camRig.follow(focus || player.position, dt);
  renderer.render(scene, camRig.cam);
  requestAnimationFrame(frame);
}
frame();

// Hooks for screenshots and quick checks from the console.
window.fw = {
  setZoom(z) { camRig.zoom = z; camRig.snap(); },
  moveTo(x, z) { player.position.set(x, heightAt(x, z), z); camRig.jump(player.position); },
  face(a) { player.rotation.y = a; },
  // Evening: the sun sinks, the Fog thickens, lamps carry the scene.
  setMood(m) {
    const eve = m === 'evening';
    sun.intensity = eve ? 0.9 : 3.6; sun.color.set(eve ? 0xd08050 : 0xffd6a0);
    hemi.intensity = eve ? 1.3 : 2.1;
    const fc = new THREE.Color(eve ? 0x34383a : 0x5d625f);
    scene.background = fc; scene.fog.color = fc; scene.fog.density = eve ? 0.024 : 0.016;
  },
  lineup() {
    const all = [player, ...villagers];
    all.forEach((c, i) => { const x = -0.6 + i * 1.05, z = 5.2; c.position.set(x, heightAt(x, z), z); c.rotation.y = -0.38; });
    goal = null; focus = new THREE.Vector3(1, heightAt(1, 5.2) - 0.2, 5.2); camRig.zoom = 6; camRig.jump(focus);
  },
  play(n) { player.userData.play(n); },
  info() { return renderer.info.render; },
};
