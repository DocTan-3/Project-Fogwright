// Weapon models and how a character holds them. Built in code (low poly, painted textures).
// Each weapon type knows its grip: which hand, and the pose it is fitted in, so it sits
// in the fist across the knuckles. One family at a time: sword, bow, crossbow so far.
import * as THREE from 'three';
import { rust, greyWood, cloth } from './textures.js';
import { twoBoneIK, alignHand } from './ik.js';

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
  // Pistol grip for the right hand, a fore-grip under the front for the left (Jayce-style carry).
  const pg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.05), m.darkWood); pg.position.set(0, -0.1, -0.1); pg.rotation.x = -0.25; g.add(pg);
  const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), m.leather); fg.rotation.x = Math.PI / 2; fg.position.set(0, -0.06, 0.3); g.add(fg);
  g.userData = { muzzle: new THREE.Vector3(0, 0.05, 0.75), bolt, rear: new THREE.Vector3(0, -0.1, -0.1), front: new THREE.Vector3(0, -0.07, 0.3), crank: new THREE.Vector3(0.05, 0.03, 0.7), base: null };
  return shadow(g);
}

// Flintlock pistol: grip down from the origin (in the fist), barrel along +Z.
function makePistol() {
  const m = mats(), g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.05), m.darkWood); grip.position.set(0, -0.04, -0.02); grip.rotation.x = 0.35; g.add(grip);
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), m.iron); butt.position.set(0, -0.1, -0.05); g.add(butt);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.3), m.darkWood); stock.position.set(0, 0.035, 0.11); g.add(stock);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.34, 8), m.iron); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.06, 0.16); g.add(barrel);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.07), m.iron); lock.position.set(0.027, 0.035, 0.02); g.add(lock);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.045, 0.012), m.iron); hammer.position.set(0.027, 0.07, 0.0); hammer.rotation.x = -0.5; g.add(hammer);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 4, 8, Math.PI), m.iron); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, 0.005, 0.03); g.add(guard);
  g.userData = { muzzle: new THREE.Vector3(0, 0.06, 0.34) };
  return shadow(g);
}
// Long gun along +Z from the butt (origin) to the muzzle; bell = blunderbuss flare.
function makeLongGun({ len = 1.25, barrelLen = 0.95, bell = false, foreAt = 0.55 } = {}) {
  const m = mats(), g = new THREE.Group();
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.16), m.darkWood); butt.position.set(0, -0.025, 0.2); butt.rotation.x = -0.12; g.add(butt);
  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.16), m.darkWood); wrist.position.set(0, 0.0, 0.34); g.add(wrist);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len - 0.42), m.wood); fore.position.set(0, 0.01, 0.42 + (len - 0.42) / 2 - 0.08); g.add(fore);
  const z0 = len - barrelLen;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(bell ? 0.024 : 0.015, 0.02, barrelLen, 8), m.iron); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.04, z0 + barrelLen / 2); g.add(barrel);
  if (bell) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.026, 0.12, 10, 1, true), m.iron); b.rotation.x = Math.PI / 2; b.position.set(0, 0.04, len + 0.05); g.add(b); }
  for (const z of [z0 + 0.15, len - 0.1]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.02), m.iron); band.position.set(0, 0.02, z); g.add(band); }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.09), m.iron); lock.position.set(0.028, 0.03, 0.44); g.add(lock);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.05, 0.012), m.iron); hammer.position.set(0.028, 0.065, 0.42); hammer.rotation.x = -0.5; g.add(hammer);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, barrelLen * 0.9, 4), m.iron); rod.rotation.x = Math.PI / 2; rod.position.set(0, -0.02, z0 + barrelLen * 0.5); g.add(rod);
  g.userData = { muzzle: new THREE.Vector3(0, 0.04, len + (bell ? 0.11 : 0)), rear: new THREE.Vector3(0, -0.03, 0.36), front: new THREE.Vector3(0, -0.02, 0.36 + (len - 0.42) * foreAt), crank: new THREE.Vector3(0.03, 0.06, len - 0.05), base: null };
  return shadow(g);
}
const makeRifle = () => makeLongGun({ len: 1.35, barrelLen: 1.0, foreAt: 0.3 });
const makeBlunderbuss = () => makeLongGun({ len: 0.95, barrelLen: 0.55, bell: true });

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
  pistol: { make: makePistol, hand: 'r', pose: ['Pistol_Aim_Neutral', 0.3], fit(bones) {
    const f = fist(bones, 'r'); return { pos: f.palm, quat: basis(f.axis, f.mid.clone().sub(f.hand)) };
  } },
  // Rifle shouldered: butt at the right shoulder, barrel along the facing; hands pinned by IK.
  rifle: { make: makeRifle, hand: 'r', bone: 'root', live: true, pose: ['KK_Ranged_2H_Hold', 0], fit(bones, scene, scale) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(fwd, up);
    // Butt plate (gun z 0.12) pressed into the front of the right shoulder, cheek over the stock.
    const pos = wp(bones.upperarm_r).addScaledVector(right, 0.05 * scale).addScaledVector(fwd, (0.07 - 0.12) * scale).addScaledVector(up, -0.03 * scale);
    return { pos, quat: basis(up, fwd) };
  } },
  // Blunderbuss: braced at the hip like the crossbow.
  blunderbuss: { make: makeBlunderbuss, hand: 'r', bone: 'root', live: true, pose: ['KK_Ranged_2H_Hold', 0], fit(bones, scene, scale) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(fwd, up);
    const pos = wp(bones.pelvis).addScaledVector(right, 0.16 * scale / 0.95).addScaledVector(fwd, -0.24 * scale / 0.95).addScaledVector(up, 0.26 * scale / 0.95); // grips land where the crossbow's do; the butt tucks under the arm
    return { pos, quat: basis(up, fwd.clone().addScaledVector(up, 0.08)) };
  } },
  // Carried at the right hip like Jayce's cannon, pointing where the character faces; the
  // hands are pinned to its grips by IK each frame (see holdCrossbow).
  crossbow: { make: makeCrossbow, hand: 'r', bone: 'root', pose: ['KK_Ranged_2H_Hold', 0], fit(bones, scene, scale) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0);
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1); fwd.normalize();
    const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(fwd, up);
    const pos = wp(bones.pelvis).addScaledVector(right, 0.16 * scale / 0.95).addScaledVector(fwd, 0.12 * scale / 0.95).addScaledVector(up, 0.26 * scale / 0.95);
    return { pos, quat: basis(up, fwd.clone().addScaledVector(up, 0.08)) };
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
    const { pos, quat } = h.fit(bones, scene, scale); g.position.copy(pos); g.quaternion.copy(quat);
    (h.bone === 'root' ? scene : bones[h.bone || 'hand_' + h.hand]).attach(g); g.visible = false; out[name] = g; g.userData.base = g.position.clone(); g.userData.baseQ = g.quaternion.clone();
    if (h.live) g.userData.live = () => h.fit(bones, scene, scale);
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

// Per-frame for the crossbow: recoil kick, then both hands to the grips (right hand travels
// to the crank and back while reloading).
const w1 = new THREE.Vector3(), w2 = new THREE.Vector3(), pole = new THREE.Vector3(), fw = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
export function holdTwoHand(xb, bones, scene, state) {
  const u = xb.userData;
  if (u.live) { // re-fit to the body every frame (shoulder / hip move with the clip and the hip twist)
    scene.updateMatrixWorld(true);
    const { pos, quat } = u.live(), sq = scene.getWorldQuaternion(new THREE.Quaternion()).invert();
    u.base.copy(scene.worldToLocal(pos)); u.baseQ.copy(sq.multiply(quat));
  }
  xb.position.copy(u.base); xb.quaternion.copy(u.baseQ); // reset, then kick along the stock
  if (state.kick > 0) { xb.translateZ(-0.12 * state.kick); xb.rotateX(-0.15 * state.kick); }
  xb.updateMatrixWorld(true);
  fw.set(0, 0, 1).transformDirection(xb.matrixWorld); rt.crossVectors(fw, up).normalize();
  const sh = (s) => bones['upperarm_' + s].getWorldPosition(new THREE.Vector3());
  // Right hand: rear grip, or the crank during a reload.
  const k = state.reload > 0 ? Math.sin(Math.min(1, state.reload) * Math.PI) : 0;
  xb.localToWorld(w1.copy(u.rear).lerp(u.crank, k));
  pole.copy(sh('r')).addScaledVector(rt, 0.35).addScaledVector(fw, -0.3).addScaledVector(up, -0.4);
  twoBoneIK(bones.upperarm_r, bones.lowerarm_r, bones.hand_r, w1, pole);
  if (u.live) { alignHand(bones.hand_r, bones.index_01_r, bones.pinky_01_r, bones.middle_01_r, up.clone().addScaledVector(fw, 0.3), rt.clone().negate()); palmTo(bones, 'r', w1, pole); }
  // Blend the hand smoothly between holding the grip and turning the crank.
  alignHand(bones.hand_r, bones.index_01_r, bones.pinky_01_r, bones.middle_01_r, up.clone().addScaledVector(fw, 0.3), rt.clone().negate());
  if (k > 0) {
    const grip = bones.hand_r.quaternion.clone();
    alignHand(bones.hand_r, bones.index_01_r, bones.pinky_01_r, bones.middle_01_r, rt.clone().negate(), up);
    bones.hand_r.quaternion.copy(grip.slerp(bones.hand_r.quaternion, k)); bones.hand_r.updateMatrixWorld(true);
  }
  // Left hand: under the fore-grip, palm up, fingers wrapping over the far side.
  xb.localToWorld(w2.copy(u.front));
  pole.copy(sh('l')).addScaledVector(rt, -0.3).addScaledVector(up, -0.5);
  twoBoneIK(bones.upperarm_l, bones.lowerarm_l, bones.hand_l, w2, pole);
  alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, fw, rt);
  if (u.live) { palmTo(bones, 'l', w2, pole); alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, fw, rt); curl(bones, 'l'); curl(bones, 'r', k > 0 ? 1.1 * (1 - k) + 0.6 * k : 1.1); }
}
// Close the fingers round a grip (amount in radians per joint). Sign mirrors per side.
const zAx = new THREE.Vector3(0, 0, 1), cq = new THREE.Quaternion();
export function curl(bones, s, a = 1.1, thumb = 0.5) {
  const sg = (s === 'l' ? 1 : -1) * (globalThis.CURLSIGN || 1);
  for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of [1, 2, 3]) {
    const b = bones[`${f}_0${k}_${s}`]; if (!b) continue;
    b.quaternion.multiply(cq.setFromAxisAngle(zAx, sg * a * (k === 1 ? 0.8 : 1)));
  }
  for (const k of [2, 3]) { const b = bones[`thumb_0${k}_${s}`]; if (b) b.quaternion.multiply(cq.setFromAxisAngle(zAx, sg * thumb)); }
  bones['hand_' + s].updateMatrixWorld(true);
}
// Re-solve so the palm (not the wrist) lands on the grip point.
function palmTo(bones, s, target, pl) {
  const f = fist(bones, s), off = f.palm.sub(f.hand);
  const t = target.clone().sub(off);
  const q = bones['hand_' + s].quaternion.clone();
  twoBoneIK(bones['upperarm_' + s], bones['lowerarm_' + s], bones['hand_' + s], t, pl);
  bones['hand_' + s].quaternion.copy(q); bones['hand_' + s].updateMatrixWorld(true);
}

// Flintlock pistol reload (no magazine): muzzle up in front of the chest, the left hand takes
// a ball from the belt pouch, drops it down the barrel and presses it home with a thumb.
let ball = null;
const smooth = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export function holdPistolReload(pistol, bones, scene, t) {
  if (!ball) { ball = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), mats().iron); ball.castShadow = true; }
  if (ball.parent !== scene.parent) scene.parent.add(ball);
  if (!(t > 0 && t < 1)) { ball.visible = false; return; }
  const ease = Math.min(1, t / 0.12, (1 - t) / 0.12);              // raise and lower
  fw.set(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  rt.crossVectors(fw, up).normalize();
  const chest = bones.spine_03.getWorldPosition(new THREE.Vector3());
  const handR = bones.hand_r.getWorldPosition(new THREE.Vector3());
  const hold = chest.clone().addScaledVector(fw, 0.4).addScaledVector(rt, 0.04).addScaledVector(up, -0.4);
  w1.copy(handR).lerp(hold, ease);
  pole.copy(bones.upperarm_r.getWorldPosition(new THREE.Vector3())).addScaledVector(rt, 0.4).addScaledVector(up, -0.4);
  twoBoneIK(bones.upperarm_r, bones.lowerarm_r, bones.hand_r, w1, pole);
  if (ease > 0.5) alignHand(bones.hand_r, bones.index_01_r, bones.pinky_01_r, bones.middle_01_r, rt.clone().negate(), up.clone().addScaledVector(fw, 0.75)); // barrel up, leaning away
  pistol.updateMatrixWorld(true);
  const muzzle = pistol.localToWorld(pistol.userData.muzzle.clone());
  // Left hand: pouch at the left hip -> over the muzzle -> drop the ball -> thumb it down.
  const handL = bones.hand_l.getWorldPosition(new THREE.Vector3());
  const pouch = bones.pelvis.getWorldPosition(new THREE.Vector3()).addScaledVector(rt, -0.2).addScaledVector(fw, 0.12).addScaledVector(up, 0.02);
  const over = muzzle.clone().addScaledVector(up, 0.04).addScaledVector(fw, 0.01);
  const press = muzzle.clone().addScaledVector(up, 0.03);
  const toPouch = smooth((t - 0.1) / 0.15), toMuzzle = smooth((t - 0.3) / 0.18), thumb = t > 0.62 && t < 0.8 ? Math.sin((t - 0.62) / 0.18 * Math.PI) : 0, back = smooth((t - 0.8) / 0.12);
  w2.copy(handL).lerp(pouch, toPouch).lerp(over, toMuzzle).lerp(press, thumb).lerp(handL, back);
  pole.copy(bones.upperarm_l.getWorldPosition(new THREE.Vector3())).addScaledVector(rt, -0.4).addScaledVector(up, -0.4);
  twoBoneIK(bones.upperarm_l, bones.lowerarm_l, bones.hand_l, w2, pole);
  const fd = up.clone().multiplyScalar(-0.75).addScaledVector(fw, -0.35);  // palm down, fingertips toward the muzzle
  alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, rt, fd);
  const atMuzzle = toMuzzle * (1 - back);
  if (atMuzzle > 0) { palmTo(bones, 'l', w2.clone().lerp(w2.clone().addScaledVector(fw, -0.02), atMuzzle), pole); alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, rt, fd); }
  curl(bones, 'l', 0.6, 0.6);
  // The ball: in the fingers from the pouch, falls into the muzzle at ~0.52.
  ball.visible = t > 0.24 && t < 0.56;
  if (ball.visible) {
    const f = fist(bones, 'l'); const tip = f.mid.clone().lerp(f.palm, 0.2).addScaledVector(up, -0.03);
    const drop = smooth((t - 0.5) / 0.06);
    ball.position.copy(tip).lerp(muzzle, drop);
  }
}
