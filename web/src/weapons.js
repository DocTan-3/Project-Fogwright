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
// Centre of a curled fist (where a grip passes through): the mean of the palm, the knuckle and the first two finger joints.
const palmPt = (bones, side) => { const c = new THREE.Vector3(); for (const n of ['hand', 'middle_01', 'middle_02', 'index_02', 'ring_02']) c.add(wp(bones[n + '_' + side])); return c.multiplyScalar(0.2); };
function twoFit(bones, scene, scale, g) {
  const pr = palmPt(bones, 'r'), pl = palmPt(bones, 'l'), axis = pl.clone().sub(pr).normalize();
  const upv = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
  const quat = basis(upv, axis);
  const rear = g.userData.rear.clone().multiplyScalar(g.scale.x).applyQuaternion(quat);
  return { pos: pr.sub(rear), quat };
}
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
  // Two-handed guns follow the authored KayKit clips (hold, aim, shoot, reload): the gun is fitted once, in the aiming
  // pose, with its rear grip in the right palm and its axis toward the left palm, then rides rigidly on the right hand.
  rifle: { make: makeRifle, hand: 'r', two: true, pose: ['KK_Ranged_2H_Aiming', 0.4], fit: twoFit },
  blunderbuss: { make: makeBlunderbuss, hand: 'r', two: true, pose: ['KK_Ranged_2H_Aiming', 0.4], fit: twoFit },
  crossbow: { make: makeCrossbow, hand: 'r', two: true, pose: ['KK_Ranged_2H_Aiming', 0.4], fit: twoFit },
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
    const { pos, quat } = h.fit(bones, scene, scale, g); g.position.copy(pos); g.quaternion.copy(quat);
    (h.bone === 'root' ? scene : bones[h.bone || 'hand_' + h.hand]).attach(g); g.visible = false; out[name] = g; g.userData.base = g.position.clone(); g.userData.baseQ = g.quaternion.clone();
    if (h.two) {
      g.userData.two = true; g.userData.kind = name; scene.attach(g); g.updateMatrixWorld(true);
      // Grip data in gun space, taken from the authored aiming clip: where each fist sits, which way its knuckle line
      // runs along the gun, and which way its fingers point. The stance code later reproduces exactly this wrap.
      const gi = g.matrixWorld.clone().invert(), gq = g.getWorldQuaternion(new THREE.Quaternion()).invert(), grip = {};
      for (const sd of ['r', 'l']) {
        const kn = wp(bones['index_01_' + sd]).sub(wp(bones['pinky_01_' + sd])).normalize().applyQuaternion(gq);
        const fg = wp(bones['middle_01_' + sd]).sub(wp(bones['hand_' + sd])).normalize().applyQuaternion(gq);
        grip[sd] = { p: palmPt(bones, sd).applyMatrix4(gi), axis: kn, fing: fg };
      }
      g.userData.grip = grip; g.userData.S = scale;
      const sc = g.scale.x, keep = [g.position.clone(), g.quaternion.clone()]; g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g); g.userData.butt = new THREE.Vector3(0, (bb.min.y + bb.max.y) / 2 / sc, bb.min.z / sc);
      g.position.copy(keep[0]); g.quaternion.copy(keep[1]);
    }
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
// Close the hand round a grip. Each finger joint bends about the hand's own knuckle line (the hinge a real
// finger has), toward the palm; the thumb picks, from a few candidate hinges, the one that lays it across the
// curled fingers. `a` = overall curl, idx scales the index finger (trigger finger), `thumb` scales the thumb.
const _w = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const gp = (b) => b.getWorldPosition(new THREE.Vector3());
function bendAbout(bone, axis, ang) {
  bone.getWorldQuaternion(_q2); bone.parent.getWorldQuaternion(_q3);
  bone.quaternion.copy(_q3.invert().multiply(_q1.setFromAxisAngle(axis, ang).multiply(_q2))); bone.updateMatrixWorld(true);
}
export function curl(bones, s, a = 1.1, thumb = 0.5, idx = 1) {
  const hand = bones['hand_' + s]; hand.updateWorldMatrix(true, true);
  const side = gp(bones['index_01_' + s]).sub(gp(bones['pinky_01_' + s])).normalize();
  const hp = gp(hand), mid1 = gp(bones['middle_01_' + s]);
  const fdir = mid1.clone().sub(hp).normalize(), palm = hp.clone().lerp(mid1, 0.55), n = new THREE.Vector3().crossVectors(side, fdir).normalize();
  // Which way closes the hand? Try a small bend on the middle finger and see if its tip nears the palm.
  const m1 = bones['middle_01_' + s], m3 = bones['middle_03_' + s] || bones['middle_02_' + s], keep = m1.quaternion.clone(), d0 = gp(m3).distanceTo(palm);
  bendAbout(m1, side, 0.5); const sgn = gp(m3).distanceTo(palm) < d0 ? 1 : -1; m1.quaternion.copy(keep); m1.updateMatrixWorld(true);
  const axis = side.clone().multiplyScalar(sgn);
  const F = { index: [0.7 * idx, 0.95 * idx, 0.6 * idx], middle: [0.72, 1.0, 0.62], ring: [0.78, 1.05, 0.66], pinky: [0.85, 1.1, 0.7] };
  for (const f in F) F[f].forEach((k, j) => { const b = bones[`${f}_0${j + 1}_${s}`]; if (b) bendAbout(b, axis, k * a); });
  // Thumb: try each candidate hinge, keep the one that puts the thumb tip nearest the curled middle finger's middle joint.
  const tb = [1, 2, 3].map((k) => bones[`thumb_0${k}_${s}`]).filter(Boolean);
  if (tb.length === 3 && thumb > 0) {
    const target = gp(bones['middle_02_' + s]), saved = tb.map((b) => b.quaternion.clone());
    const cands = []; for (const v of [side, n, new THREE.Vector3().crossVectors(side, n).normalize()]) for (const sg of [1, -1]) cands.push(v.clone().multiplyScalar(sg));
    let best = null, bd = 1e9;
    for (const c of cands) {
      tb.forEach((b, j) => bendAbout(b, c, thumb * [0.5, 0.8, 0.7][j]));
      const d = gp(tb[2]).distanceTo(target); if (d < bd) { bd = d; best = c; }
      tb.forEach((b, j) => { b.quaternion.copy(saved[j]); b.updateMatrixWorld(true); });
    }
    tb.forEach((b, j) => bendAbout(b, best, thumb * [0.5, 0.8, 0.7][j]));
  }
  hand.updateMatrixWorld(true);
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
  curl(bones, 'l', 0.6, 0.6); curl(bones, 'r', 1.35, 0.8, 0.3);
  // The ball: in the fingers from the pouch, falls into the muzzle at ~0.52.
  ball.visible = t > 0.24 && t < 0.56;
  if (ball.visible) {
    const f = fist(bones, 'l'); const tip = f.mid.clone().lerp(f.palm, 0.2).addScaledVector(up, -0.03);
    const drop = smooth((t - 0.5) / 0.06);
    ball.position.copy(tip).lerp(muzzle, drop);
  }
}

// Pistol held and fired one-handed: the right fist wraps the grip with the trigger finger by the guard;
// the left hand rests easy at the belt (it only comes up for the reload).
export function holdPistolAim(pistol, bones, scene) {
  fw.set(0, 0, 1).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  rt.crossVectors(fw, up).normalize();
  curl(bones, 'r', 1.35, 0.8, 0.3);
  const hip = bones.pelvis.getWorldPosition(new THREE.Vector3()).addScaledVector(rt, -0.2).addScaledVector(fw, 0.1).addScaledVector(up, 0.12);
  pole.copy(bones.upperarm_l.getWorldPosition(new THREE.Vector3())).addScaledVector(rt, -0.35).addScaledVector(up, -0.5).addScaledVector(fw, -0.1);
  twoBoneIK(bones.upperarm_l, bones.lowerarm_l, bones.hand_l, hip, pole);
  alignHand(bones.hand_l, bones.index_01_l, bones.pinky_01_l, bones.middle_01_l, fw, up.clone().multiplyScalar(-0.5).addScaledVector(fw, 0.3));
  curl(bones, 'l', 0.55, 0.4);
}

// Reload props that ride on the authored reload clip: the crossbow windlass turns, a gun's ramrod is drawn and rammed.
export function reloadProps(g, r) {
  const u = g.userData, k = r > 0 ? Math.sin(Math.min(1, r) * Math.PI) : 0, ram = r > 0.5 ? Math.sin((r - 0.5) * 4 * Math.PI) * 0.5 + 0.5 : 0;
  if (u.wind) u.wind.rotation.x = Math.min(1, r) * Math.PI * 6;
  if (u.ramrod) { u.ramrod.position.set(0, 0.04 * k, 0.16 * k - 0.04 * ram * k); u.ramrod.rotation.x = -0.1 * k; }
}

// ---- Long guns and the crossbow: carry stance, shouldered aim, recoil and reload, all driven from the body --------------
// The gun is placed relative to the chest (carry: low across the body, muzzle up; aim: butt in the shoulder pocket, barrel
// level). Both arms then reach for the gun with two-bone IK and each hand takes the fist wrap recorded from the clip.
const STANCE = {
  // off: butt anchor from the chest (right, up, forward) in metres; pitch up / yaw left in radians.
  rifle: { carry: { off: [0.16, -0.52, 0.12], pitch: 1.0, yaw: 0.28 }, aim: { off: [0.13, 0.17, 0.17], pitch: 0.0, yaw: 0.05 }, reload: { off: [0.12, -0.5, 0.1], pitch: 1.2, yaw: 0.1 }, cheek: 0.25 },
  blunderbuss: { carry: { off: [0.16, -0.5, 0.12], pitch: 0.95, yaw: 0.3 }, aim: { off: [0.14, 0.17, 0.17], pitch: 0.0, yaw: 0.05 }, reload: { off: [0.12, -0.5, 0.1], pitch: 1.2, yaw: 0.1 }, cheek: 0.2 },
  crossbow: { carry: { off: [0.15, -0.45, 0.1], pitch: 0.55, yaw: 0.2 }, aim: { off: [0.13, 0.17, 0.17], pitch: 0.0, yaw: 0.05 }, reload: { off: [0.1, -0.45, 0.1], pitch: 0.7, yaw: 0.0 }, cheek: 0.2 },
};
const _r = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _f = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _pl = new THREE.Vector3();
function stanceAt(g, st, rootQ, chest, S) {
  const o = st.off; _f.set(0, 0, 1).applyQuaternion(rootQ); _r.crossVectors(_f, _u).normalize();
  const q = new THREE.Quaternion().setFromEuler(_e.set(-st.pitch, st.yaw, 0)); q.premultiply(rootQ);
  const butt = chest.clone().addScaledVector(_r, o[0] * S).addScaledVector(_u, o[1] * S).addScaledVector(_f, o[2] * S);
  return { q, butt };
}
// st: { aim 0..1, reload 0..1 (progress, 0 = none), kick 0..1 }
export function stanceTwoHand(g, bones, scene, st) {
  const u = g.userData, cfg = STANCE[u.kind]; if (!cfg || !u.grip) return;
  scene.updateMatrixWorld(true);
  const rootQ = scene.getWorldQuaternion(new THREE.Quaternion()), chest = wp(bones.spine_03), S = u.S || 1;
  const reloading = st.reload > 0;
  const a = stanceAt(g, cfg.carry, rootQ, chest, S), b = stanceAt(g, reloading ? cfg.reload : cfg.aim, rootQ, chest, S);
  const k = reloading ? 1 : st.aim, ease = k * k * (3 - 2 * k);
  const q = a.q.clone().slerp(b.q, ease), butt = a.butt.clone().lerp(b.butt, ease);
  if (st.kick > 0) { q.multiply(_qa.setFromEuler(_e.set(-0.14 * st.kick, 0, 0))); }
  const gw = _p.copy(u.butt).multiplyScalar(g.scale.x).applyQuaternion(q);
  const pos = butt.clone().sub(gw); if (st.kick > 0) pos.addScaledVector(_f.set(0, 0, -0.1 * st.kick * S).applyQuaternion(q), 1);
  // into the scene's local space
  const inv = scene.matrixWorld.clone().invert(); g.position.copy(pos.applyMatrix4(inv));
  g.quaternion.copy(rootQ.clone().invert().multiply(q)); g.updateMatrixWorld(true);
  const up = _u, fwd = _f.set(0, 0, 1).applyQuaternion(q), rt = _r.crossVectors(fwd, up).normalize();
  for (const sd of ['r', 'l']) {
    const gr = u.grip[sd], tgt = g.localToWorld(gr.p.clone());
    const sh = wp(bones['upperarm_' + sd]), sg = sd === 'r' ? 1 : -1;
    const pole = sh.clone().addScaledVector(rt, sg * 0.4).addScaledVector(up, -0.35).addScaledVector(fwd, -0.15);
    const gq2 = g.getWorldQuaternion(new THREE.Quaternion()), ax = gr.axis.clone().applyQuaternion(gq2), fg = gr.fing.clone().applyQuaternion(gq2);
    const H = (n) => bones[n + '_' + sd];
    twoBoneIK(H('upperarm'), H('lowerarm'), H('hand'), tgt, pole);
    alignHand(H('hand'), H('index_01'), H('pinky_01'), H('middle_01'), ax, fg);
    palmTo(bones, sd, tgt, pole);
    alignHand(H('hand'), H('index_01'), H('pinky_01'), H('middle_01'), ax, fg);
  }
  if (cfg.cheek && ease > 0.05) { const hd = bones.Head, wq = hd.getWorldQuaternion(new THREE.Quaternion()), pq = hd.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    hd.quaternion.copy(pq.multiply(new THREE.Quaternion().setFromAxisAngle(fwd, cfg.cheek * ease).multiply(wq))); hd.updateMatrixWorld(true); }
}
