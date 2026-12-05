// Weapon models and how a character holds them. Built in code (low poly, painted textures).
// Each weapon type knows its grip: which hand, and the pose it is fitted in, so it sits
// in the fist across the knuckles. One family at a time: sword, bow, crossbow so far.
import * as THREE from 'three';
import { rust, greyWood, cloth } from './textures.js';
import { twoBoneIK, alignHand } from './ik.js';
import { makeSword } from './models/sword.js';
import { makePistol, makeRifle, makeBlunderbuss } from './models/guns.js';
import { makeCrossbow } from './models/crossbow.js';
import { makeBow, makeArrow } from './models/bow.js';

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

export { makeArrow };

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
    const pos = wp(bones.upperarm_r).addScaledVector(right, 0.05 * scale).addScaledVector(fwd, (0.07 - 0.12) * scale).addScaledVector(up, 0.02 * scale);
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
  // Reload parts that move with the hands: the windlass turns, the ramrod is drawn out and rammed.
  const rl = state.reload > 0 ? Math.min(1, state.reload) : 0;
  if (u.wind) u.wind.rotation.x = rl * Math.PI * 6;
  if (u.ramrod) { const k = Math.sin(rl * Math.PI), ram = rl > 0.5 ? Math.sin((rl - 0.5) * 2 * Math.PI * 2) * 0.5 + 0.5 : 0; u.ramrod.position.set(0, 0.04 * k, 0.16 * k - 0.04 * ram * k); u.ramrod.rotation.x = -0.1 * k; }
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
  { alignHand(bones.hand_r, bones.index_01_r, bones.pinky_01_r, bones.middle_01_r, up.clone().addScaledVector(fw, 0.3), rt.clone().negate()); palmTo(bones, 'r', w1, pole); }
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
  { palmTo(bones, 'l', w2, pole); alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, fw, rt); }
  { curl(bones, 'l', 1.45, 0.8); curl(bones, 'r', k > 0 ? 1.45 * (1 - k) + 0.7 * k : 1.45, 0.8, k > 0 ? 1 : 0.3); }
  // Rifle: cheek on the stock, head rolled toward it so the eye sits behind the sights.
  if (u.cheek) { const hd = bones.Head, wq = hd.getWorldQuaternion(new THREE.Quaternion()), pq = hd.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    hd.quaternion.copy(pq.multiply(new THREE.Quaternion().setFromAxisAngle(fw, 0.26).multiply(wq))); hd.updateMatrixWorld(true); }
}
// Close the fingers round a grip (amount in radians per joint). Sign mirrors per side.
const zAx = new THREE.Vector3(0, 0, 1), xAx = new THREE.Vector3(1, 0, 0), cq = new THREE.Quaternion();
export function curl(bones, s, a = 1.1, thumb = 0.5, idx = 1) {
  const sg = (s === 'l' ? 1 : -1) * (globalThis.CURLSIGN || 1);
  for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of [1, 2, 3]) {
    const b = bones[`${f}_0${k}_${s}`]; if (!b) continue;
    b.quaternion.multiply(cq.setFromAxisAngle(zAx, sg * a * (k === 1 ? 0.8 : 1) * (f === 'index' ? idx : 1)));
  }
  for (const k of [1, 2, 3]) { const b = bones[`thumb_0${k}_${s}`]; if (b) b.quaternion.multiply(cq.setFromAxisAngle(xAx, sg * (s === 'r' ? (globalThis.TS ?? -1) : 1) * thumb * (k === 1 ? (globalThis.THUMB1 ?? 0.6) : 1))); }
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
