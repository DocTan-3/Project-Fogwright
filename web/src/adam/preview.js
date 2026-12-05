// Adam, the undying soldier: all implants on one NPC. Open web/adam.html.
// Console: fw.shot('front'|'back'|'left'|'right'|'three'|'head'|'torso'|..., {ortho:true}); fw.adam(false) strips the implants.
import * as THREE from 'three';
import { loadCharacterAssets, buildRigged, LOOKS } from '../rigged.js';
import { groundDetail } from '../textures.js';
import { makeArmoured } from '../armour/armour.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x4d524f);
scene.background = FOG;
scene.add(new THREE.HemisphereLight(0x9aa6ae, 0x4a4036, 2.8));
const sun = new THREE.DirectionalLight(0xffd6a0, 3.0);
sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 20 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x9ab0c0, 1.4); rim.position.set(3, 3, -4); scene.add(rim);
const fill = new THREE.DirectionalLight(0xc8c0b0, 1.1); fill.position.set(2, 2, 5); scene.add(fill);
const back = new THREE.DirectionalLight(0xb8b0a0, 1.3); back.position.set(-3, 2.5, -4); scene.add(back);
const side = new THREE.DirectionalLight(0xb0b0a8, 1.0); side.position.set(5, 2, 0); scene.add(side);
const gt = groundDetail(5); gt.repeat.set(6, 6);
const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshLambertMaterial({ color: 0x6a6456, map: gt }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const A = await loadCharacterAssets();
// An old soldier: weathered grey skin, shaved head, no beard (the iron face covers the jaw), a big frame.
const LOOK = { ...LOOKS.hero, skin: '#b59a86', hair: null, beard: false, weapon: 'none', weapons: undefined, height: 1.0, coat: '#3a3632', trim: '#2a2622', trousers: '#2e2a26', boots: '#1e1a16', pauldron: false };
const c = buildRigged(LOOK);
scene.add(c);
const arm = makeArmoured(c, A);
c.scale.setScalar(1.1); // a big man; scaled after the armour analysis, which assumes the standard size
const mixer = new THREE.AnimationMixer(c.children[0]);
function setClip(name, t = 0.3) {
  const clip = A.clips[name]; arm.posture.forClip(name);
  const a = mixer.clipAction(clip); a.reset().play(); a.time = t * clip.duration; a.paused = true;
  mixer.update(0); arm.applyStance();
}
// Pose for the render: arms hang straight down at the sides (the colossus arms are too big for the idle clip's bent elbows).
const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
function aimBone(bone, child, dir) { // rotate `bone` so the line bone->child points along world `dir`
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_a); child.getWorldPosition(_b); _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, dir.clone().normalize());
  const pq = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pq);
  const w = new THREE.Quaternion(); bone.getWorldQuaternion(w); w.premultiply(_q);
  bone.quaternion.copy(pq.invert().multiply(w)); bone.updateWorldMatrix(true, true);
}
function hang(out = 0.22, fwd = 0.04) {
  const b = c.userData.bones;
  for (const [s, sd] of [['l', 1], ['r', -1]]) {
    aimBone(b['upperarm_' + s], b['lowerarm_' + s], new THREE.Vector3(sd * Math.sin(out), -Math.cos(out), 0));
    aimBone(b['lowerarm_' + s], b['hand_' + s], new THREE.Vector3(sd * Math.sin(out * 0.7), -Math.cos(out * 0.7), fwd));
  }
  c.updateMatrixWorld(true);
}
setClip('Idle_Loop'); hang();

const persp = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 60);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
let cam = persp;
const VIEWS = { front: [0, 0], back: [Math.PI, 0], left: [Math.PI / 2, 0], right: [-Math.PI / 2, 0], three: [0.6, 0.1] };
const CLOSE = { head: [1.82, 0.7], torso: [1.35, 1.0], legs: [0.6, 1.2], arm: [1.2, 1.0] };
window.fw = {
  THREE, scene, A, arm, c, mixer, ready: true,
  adam(on = true) { arm.setAdam(on); },
  clip: (n, t) => { setClip(n, t); hang(); },
  hang, rawClip: setClip,
  // view: key of VIEWS; zoom: key of CLOSE (centre height, half-height in metres) or [cy, half]; ortho: flat projection for checking anatomy.
  shot(view = 'front', { ortho: o = false, zoom = null, yaw = null } = {}) {
    const [ya, pi] = VIEWS[view] || VIEWS.front;
    const [cy, half] = Array.isArray(zoom) ? zoom : CLOSE[zoom] || [1.05, 1.25];
    const yw = yaw ?? ya, asp = innerWidth / innerHeight, d = 12;
    c.updateMatrixWorld(true);
    const x = c.position.x;
    if (o) {
      cam = ortho; Object.assign(ortho, { left: -half * asp, right: half * asp, top: half, bottom: -half }); ortho.updateProjectionMatrix();
      ortho.position.set(x + Math.sin(yw) * d, cy + Math.sin(pi) * d, Math.cos(yw) * d); ortho.lookAt(x, cy, 0);
    } else {
      cam = persp; persp.fov = 30; persp.aspect = asp; persp.updateProjectionMatrix();
      const dist = half / Math.tan(persp.fov * Math.PI / 360) * 1.02;
      persp.position.set(x + Math.sin(yw) * Math.cos(pi) * dist, cy + Math.sin(pi) * dist, Math.cos(yw) * Math.cos(pi) * dist); persp.lookAt(x, cy, 0);
    }
    renderer.render(scene, cam);
  },
};
fw.adam(true); fw.clip('Idle_Loop');
fw.shot('front');
