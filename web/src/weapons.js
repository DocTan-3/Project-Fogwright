// Weapon models and how a character holds them. Built in code (low poly, painted textures).
// Each weapon type knows its grip: which hand, and the pose it is fitted in, so it sits
// in the fist across the knuckles. One family at a time: sword, bow, crossbow so far.
import * as THREE from 'three';
import { rust, greyWood, cloth } from './textures.js';

let M = null;
function mats() {
  if (M) return M;
  M = {
    iron: new THREE.MeshLambertMaterial({ map: rust(26), color: 0xa09890 }),
    wood: new THREE.MeshLambertMaterial({ map: greyWood(51), color: 0x8a6a48 }),
    darkWood: new THREE.MeshLambertMaterial({ map: greyWood(52), color: 0x5a4430 }),
    leather: new THREE.MeshLambertMaterial({ map: cloth(24), color: 0x3b2b20 }),
    feather: new THREE.MeshLambertMaterial({ color: 0xb8ac98, side: THREE.DoubleSide }),
    string: new THREE.LineBasicMaterial({ color: 0xd8cfb8 }),
  };
  return M;
}
const shadow = (g) => { g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g; };

// Arrow along +Z, nock at the origin.
export function makeArrow(len = 0.72) {
  const m = mats(), g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, len, 5), m.wood); shaft.rotation.x = Math.PI / 2; shaft.position.z = len / 2; g.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 4), m.iron); head.rotation.x = Math.PI / 2; head.position.z = len + 0.03; g.add(head);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.11), m.feather); f.position.set(0, 0, 0.08); f.rotation.set(Math.PI / 2, 0, (i * Math.PI * 2) / 3);
    f.translateX(0.016); g.add(f);
  }
  return g;
}

// Bow: limbs along Y, grip at the origin, the string behind (-Z), shooting toward +Z.
function makeBow() {
  const m = mats(), g = new THREE.Group(), half = 0.66, back = 0.13;
  const pts = []; for (let i = 0; i <= 16; i++) { const y = -half + (2 * half * i) / 16, k = y / half; pts.push(new THREE.Vector3(0, y, -back * k * k + 0.02 * (1 - k * k))); }
  const limb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.017, 5), m.darkWood); g.add(limb);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 6), m.leather); grip.position.z = 0.02; g.add(grip);
  for (const s of [-1, 1]) { const nock = new THREE.Mesh(new THREE.SphereGeometry(0.016, 5, 4), m.iron); nock.position.set(0, s * half, -back); g.add(nock); }
  const sg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, half, -back), new THREE.Vector3(0, 0, -back), new THREE.Vector3(0, -half, -back)]);
  const string = new THREE.Line(sg, m.string); g.add(string);
  const arrow = makeArrow(); arrow.visible = false; g.add(arrow);
  g.userData = { string, arrow, rest: new THREE.Vector3(0, 0, -back) };
  return shadow(g);
}

// Crossbow: stock along +Z (grip at the origin), prod across X at the front.
function makeCrossbow() {
  const m = mats(), g = new THREE.Group();
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 1.15), m.wood); stock.position.set(0, -0.01, 0.12); g.add(stock);
  for (const z of [-0.25, 0.25, 0.55]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.03), m.iron); band.position.set(0, -0.01, z); g.add(band); }
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.18), m.wood); butt.position.set(0, -0.05, -0.48); g.add(butt);
  const pts = []; for (let i = 0; i <= 10; i++) { const x = -0.34 + (0.68 * i) / 10, k = x / 0.34; pts.push(new THREE.Vector3(x, 0.035, 0.66 - 0.07 * k * k)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.016, 5), m.iron));
  const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 4, 10), m.iron); stirrup.position.set(0, 0.035, 0.72); g.add(stirrup);
  const sg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.34, 0.035, 0.59), new THREE.Vector3(0, 0.035, 0.3), new THREE.Vector3(0.34, 0.035, 0.59)]);
  g.add(new THREE.Line(sg, m.string));
  const bolt = makeArrow(0.36); bolt.scale.set(1.6, 1.6, 1); bolt.position.set(0, 0.05, 0.3); g.add(bolt);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.09, 0.02), m.iron); lever.position.set(0, -0.08, -0.02); lever.rotation.x = 0.4; g.add(lever);
  g.userData = { bolt };
  return shadow(g);
}

function makeSword() {
  const m = mats(), g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.8, 0.012), m.iron); blade.position.y = 0.53; g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.039, 0.1, 4), m.iron); tip.position.y = 0.98; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.3; g.add(tip);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.04), m.iron); guard.position.y = 0.12; g.add(guard);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.2, 6), m.leather); grip.position.y = 0.01; g.add(grip);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m.iron); pom.position.y = -0.11; g.add(pom);
  return shadow(g);
}

// How each weapon is held. pose: [clip, time] the fit is made in; fit(): world transform.
const wp = (b) => b.getWorldPosition(new THREE.Vector3());
const fist = (bones, side) => {
  const hand = wp(bones['hand_' + side]), mid = wp(bones['middle_01_' + side]);
  return { hand, mid, palm: hand.clone().lerp(mid, 0.75).add(wp(bones['thumb_01_' + side]).sub(hand).multiplyScalar(0.25)),
    axis: wp(bones['index_01_' + side]).sub(wp(bones['pinky_01_' + side])).normalize() };
};
const basis = (y, z) => { // quaternion whose +Y ~ y and +Z = z
  z = z.clone().normalize(); y = y.clone().addScaledVector(z, -y.dot(z)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
export const HOLDS = {
  sword: { make: makeSword, hand: 'r', pose: null, fit(bones) {
    const f = fist(bones, 'r'); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.axis);
    const fingers = f.mid.clone().sub(f.hand).normalize(), edge = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(f.axis, -Math.atan2(edge.clone().cross(fingers).dot(f.axis), edge.dot(fingers))));
    return { pos: f.palm, quat: q };
  } },
  bow: { make: makeBow, hand: 'l', size: 1.15, pose: ['KK_Ranged_Bow_Aiming_Idle', 0.5], fit(bones) {
    const f = fist(bones, 'l'), shoot = f.palm.clone().sub(wp(bones.hand_r)).setY(0);
    return { pos: f.palm, quat: basis(f.axis, shoot) };
  } },
  crossbow: { make: makeCrossbow, hand: 'r', pose: ['KK_Ranged_2H_Aiming', 0.5], fit(bones, scene) {
    const r = fist(bones, 'r'), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0);
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1);
    return { pos: r.palm.clone().add(new THREE.Vector3(0, 0.03, 0)), quat: basis(new THREE.Vector3(0, 1, 0), fwd) };
  } },
};

// Fit every listed weapon to the hand (posing the skeleton for each), then hide all but one.
export function mountWeapons(scene, bones, clips, list, scale) {
  const mixer = new THREE.AnimationMixer(scene), out = {};
  for (const name of list) {
    const h = HOLDS[name]; if (!h) continue;
    mixer.stopAllAction();
    if (h.pose && clips[h.pose[0]]) { const a = mixer.clipAction(clips[h.pose[0]]); a.play(); mixer.setTime(h.pose[1]); }
    else { for (const b of Object.values(bones)) if (b.userData.rest) b.quaternion.copy(b.userData.rest); }
    scene.updateMatrixWorld(true);
    const g = h.make(); g.scale.setScalar(scale * (h.size || 1));
    const { pos, quat } = h.fit(bones, scene); g.position.copy(pos); g.quaternion.copy(quat);
    bones['hand_' + h.hand].attach(g); g.visible = false; out[name] = g;
  }
  mixer.stopAllAction(); mixer.uncacheRoot(scene);
  for (const b of Object.values(bones)) if (b.userData.rest) { b.quaternion.copy(b.userData.rest); b.position.copy(b.userData.restPos); }
  scene.updateMatrixWorld(true);
  return out;
}

// Per-frame: the bow string follows the drawing hand and the nocked arrow points down the shot.
const tmp = new THREE.Vector3();
export function updateBow(bow, handR, drawing, dt = 0) {
  const u = bow.userData, pos = u.string.geometry.attributes.position;
  let nock = u.rest;
  if (drawing) { bow.worldToLocal(tmp.copy(handR.getWorldPosition(tmp))); if (tmp.z < u.rest.z) nock = tmp.set(0, 0, tmp.z); u.twang = 0.18; }
  else if (u.twang > 0) { // released: the string snaps forward past rest and quivers out
    u.twang -= dt; const k = Math.max(0, u.twang / 0.18);
    nock = tmp.set(0, 0, u.rest.z + Math.sin((1 - k) * 40) * 0.07 * k);
  }
  pos.setXYZ(1, nock.x, nock.y, nock.z); pos.needsUpdate = true;
  u.arrow.visible = drawing; if (drawing) { u.arrow.position.copy(nock); u.arrow.scale.setScalar(1 / bow.scale.x * bow.scale.x); }
}
