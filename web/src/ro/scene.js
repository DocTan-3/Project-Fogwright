// Ragnarok-style mock-up: the real 3D Farhallow village, fixed angled camera, billboarded 2D character sprites.
import * as THREE from 'three';
import { buildTerrain, heightAt, useFull } from '../terrain.js';
import { buildFarhallow } from '../world.js';
import { grass, sea, groundFog, smoke } from '../effects.js';
import { makeActors, makeFx } from './actors.js';

const params = new URLSearchParams(location.search);
const W = Number(params.get('w')) || innerWidth, H = Number(params.get('h')) || innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.5;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x4d5354);
scene.background = FOG; 
const hemi = new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.4); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd6a0, 3.0); sun.position.set(-18, 22, 12); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 90 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);

useFull(true); window.__fwQuality = 'desktop';
scene.add(buildTerrain('desktop'));
const world = buildFarhallow(scene);
scene.add(sea());
scene.add(grass(9000, world.solids.map((s) => ({ x: s.x, z: s.z, w: s.w + 0.6, d: s.d + 0.6 }))));
scene.add(groundFog(26));
world.smokes.forEach((p, i) => scene.add(smoke(p, { dark: i === world.smokes.length - 1 })));

// RO-style camera: fixed yaw 0 (looking north), fixed pitch, narrow lens so the world reads almost flat. `span` = visible metres across.
export const CAMP = { pitch: THREE.MathUtils.degToRad(42), fov: 14 };
const cam = new THREE.PerspectiveCamera(CAMP.fov, W / H, 1, 400);
const focus = new THREE.Vector3(); let span = 25;
function look(x, z, sp = span) {
  span = sp; focus.set(x, heightAt(x, z) + 0.9, z);
  const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(CAMP.fov / 2)) * (W / H));
  const dist = (span / 2) / Math.tan(hf);
  cam.position.set(focus.x, focus.y + Math.sin(CAMP.pitch) * dist, focus.z + Math.cos(CAMP.pitch) * dist); cam.lookAt(focus); cam.updateMatrixWorld(true);
  scene.fog = new THREE.Fog(FOG, dist * 1.12, dist * 2.8);
  cam.far = dist * 4; cam.updateProjectionMatrix();
}
const actors = await makeActors(scene, world, THREE);
const an = world.anchors;
// ---- the cast (world metres, z south). face = radians, 0 = toward the camera. ----
const toward = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const P = { light: [-2.6, 4.4], gA: [-0.3, 3.4], gunarm: [6.2, 3.6], gD: [13.4, 1.6], heavy: [-5.6, 7.4], gB: [-2.0, 9.4] };
actors.add({ key: 'greyed', name: 'Greyed', hp: 0.62, at: P.gA, face: toward(P.gA, P.light), attack: { period: 2.6, phase: 1.1, dur: 0.7 }, flashAt: { period: 2.6, phase: 0.45 }, seed: 1 });
actors.add({ key: 'greyed', name: 'Greyed', hp: 0.9, at: P.gD, face: toward(P.gD, P.gunarm), seed: 2, flashAt: { period: 5.2, phase: 1.77 }, wobble: 0.15 });
actors.add({ key: 'greyed', name: 'Greyed', hp: 1.0, path: [[-4, -14], [-1.5, -6.5]], speed: 0.7, phase: 1 });
actors.add({ key: 'greyed', hp: 0.4, at: P.gB, face: toward(P.gB, P.heavy), seed: 3, wobble: 0.1, attack: { period: 3.1, phase: 0.2, dur: 0.7 } });
actors.add({ key: 'light', name: 'Aldric', at: P.light, face: toward(P.light, P.gA), attack: { period: 2.6, phase: 0.0, dur: 0.7 }, seed: 0 });
actors.add({ key: 'gunarm', name: 'Rook', at: P.gunarm, face: toward(P.gunarm, P.gD), seed: 1, attack: { period: 5.2, phase: 1.2, dur: 0.9 } });
actors.add({ key: 'heavy', name: 'Brann', at: P.heavy, face: toward(P.heavy, P.gB), seed: 0 });
actors.add({ key: 'medium', name: 'Ysolde', path: [[-8, 2.2], [-16.5, 7.8]], speed: 1.5 });
actors.add({ key: 'smith', name: 'Dunn', path: [[an.dunn.x - 2, an.dunn.z], [an.dunn.x - 8, an.dunn.z + 1.5]], speed: 1.2, phase: 1 });
actors.add({ key: 'fisher', path: [[8, 8], [14.5, 14.5], [19.5, 22]], speed: 1.3, phase: 3 });
actors.add({ key: 'keeper', name: 'Maren', at: [an.maren.x, an.maren.z], face: 0.5, seed: 0 });
const fx = makeFx(scene, actors, THREE);
fx.events.slash.push({ who: 'Aldric' });
fx.events.cannon.push({ who: 'Rook', target: 'Greyed#2', phase: 0.0, period: 5.2, tele: 1.3, fly: 0.35 });
fx.events.ring.push({ who: 'Brann', phase: 1.5, period: 3.6 });
let T = 0;
const living = []; scene.traverse((o) => { if (o.userData && o.userData.update) living.push(o); });
function setTime(t) {
  T = t; actors.update(t); fx.update(t);
  for (const o of living) { if (o.isGroup && o.children.length && o.children[0].isSprite && o.children[0].userData.age !== undefined) o.children.forEach((c, i) => { c.userData.age = (i / o.children.length + t * 0.12) % 1; }); o.userData.update(t, 0); }
}
function render() { renderer.render(scene, cam); }
// 2D grade for screenshots: soot vignette and a little film grain, so it matches the painted look.
function shot() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(renderer.domElement, 0, 0);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.98); g.addColorStop(0, 'rgba(14,10,8,0)'); g.addColorStop(1, 'rgba(14,10,8,0.55)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c.toDataURL('image/png');
}
window.ro = { THREE, scene, cam, renderer, world, look, render, setTime, shot, heightAt, actors, fx, ready: true };
look(0, 1, 25); setTime(2.2); render();
