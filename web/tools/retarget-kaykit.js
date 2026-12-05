// Retarget KayKit (CC0) clips onto the Quaternius UE-style skeleton. World-space deltas,
// with each target bone's rest first swung so its direction matches the source rest.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const L = new GLTFLoader();
const [src, dst, anims] = await Promise.all(['kk_ranged.glb', 'assets/chars/body_m.glb', 'assets/chars/anims.glb'].map((f) => L.loadAsync(f)));
const MAP = { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', head: 'Head',
  'upperarm.l': 'upperarm_l', 'lowerarm.l': 'lowerarm_l', 'wrist.l': 'hand_l', 'upperarm.r': 'upperarm_r', 'lowerarm.r': 'lowerarm_r', 'wrist.r': 'hand_r',
  'upperleg.l': 'thigh_l', 'lowerleg.l': 'calf_l', 'foot.l': 'foot_l', 'toes.l': 'ball_l', 'upperleg.r': 'thigh_r', 'lowerleg.r': 'calf_r', 'foot.r': 'foot_r', 'toes.r': 'ball_r' };
const CHILD_S = { 'upperarm.l': 'lowerarm.l', 'lowerarm.l': 'wrist.l', 'wrist.l': 'hand.l', 'upperarm.r': 'lowerarm.r', 'lowerarm.r': 'wrist.r', 'wrist.r': 'hand.r',
  'upperleg.l': 'lowerleg.l', 'lowerleg.l': 'foot.l', 'foot.l': 'toes.l', 'upperleg.r': 'lowerleg.r', 'lowerleg.r': 'foot.r', 'foot.r': 'toes.r', spine: 'chest', chest: 'head' };
const CHILD_T = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', hand_l: 'middle_01_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', hand_r: 'middle_01_r',
  thigh_l: 'calf_l', calf_l: 'foot_l', foot_l: 'ball_l', thigh_r: 'calf_r', calf_r: 'foot_r', foot_r: 'ball_r', spine_01: 'spine_03', spine_03: 'Head' };
const san = (n) => THREE.PropertyBinding.sanitizeNodeName(n);
const bonesOf = (root) => { const m = {}; root.traverse((o) => { if (o.isBone || o.type === 'Bone' || o.isObject3D) m[o.name] = o; }); return m; };
const S = bonesOf(src.scene), T = bonesOf(dst.scene);
src.scene.updateMatrixWorld(true); dst.scene.updateMatrixWorld(true);
const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion()), wp = (o) => o.getWorldPosition(new THREE.Vector3());
// Rest data.
const rest = {};
for (let [s, t] of Object.entries(MAP)) {
  const k0 = s;
  s = san(s); const qs0 = wq(S[s]), qt0 = wq(T[t]);
  let R = new THREE.Quaternion();
  if (CHILD_S[k0] && CHILD_T[t]) {
    const ds = wp(S[san(CHILD_S[k0])]).sub(wp(S[s])).normalize(), dt = wp(T[CHILD_T[t]]).sub(wp(T[t])).normalize();
    R.setFromUnitVectors(dt, ds);
  }
  rest[t] = { s, qs0inv: qs0.clone().invert(), base: R.multiply(qt0) };
}
const srcHip0 = wp(S.hips), dstHip0 = wp(T.pelvis), k = dstHip0.y / srcHip0.y;
// Target rest locals (for bones not driven) and order (parents first).
const order = []; dst.scene.traverse((o) => { if (o.isBone) order.push(o); });
const restLocal = new Map(order.map((b) => [b, b.quaternion.clone()]));
const restPos = new Map(order.map((b) => [b, b.position.clone()]));
// Fingers: take a closed grip from Sword_Idle frame 0.
const grip = {}; const sw = anims.animations.find((a) => a.name === 'Punch_Cross');
for (const tr of sw.tracks) { const [n, p] = tr.name.split('.'); if (p === 'quaternion' && /(index|middle|ring|pinky|thumb)_/.test(n)) grip[n] = new THREE.Quaternion().fromArray(tr.values, 0); }
const out = [];
const FPS = 30;
const KEEP = ['Ranged_Bow_Idle', 'Ranged_Bow_Aiming_Idle', 'Ranged_Bow_Draw', 'Ranged_Bow_Release', 'Ranged_2H_Aiming', 'Ranged_2H_Shoot', 'Ranged_2H_Reload'];
for (const clip of src.animations.filter((c) => KEEP.includes(c.name))) {
  const mixer = new THREE.AnimationMixer(src.scene); const a = mixer.clipAction(clip); a.play();
  const n = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const times = new Float32Array(n), qv = {}, pv = new Float32Array(n * 3);
  for (const b of order) qv[b.name] = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration, i / FPS); times[i] = t;
    mixer.setTime(t); src.scene.updateMatrixWorld(true);
    // Reset target to rest, then drive top-down.
    for (const b of order) { b.quaternion.copy(restLocal.get(b)); b.position.copy(restPos.get(b)); if (grip[b.name]) b.quaternion.copy(grip[b.name]); }
    dst.scene.updateMatrixWorld(true);
    // Pelvis translation (world delta, scaled).
    const hip = wp(S.hips).sub(srcHip0).multiplyScalar(k).add(dstHip0);
    const pel = T.pelvis; pel.parent.updateWorldMatrix(true, false);
    pel.position.copy(pel.parent.worldToLocal(hip.clone()));
    for (const b of order) {
      const r = rest[b.name];
      if (r) {
        const want = wq(S[r.s]).multiply(r.qs0inv).multiply(r.base);
        const pw = b.parent ? wq(b.parent) : new THREE.Quaternion();
        b.quaternion.copy(pw.invert().multiply(want));
      }
      b.updateMatrixWorld(true);
      // keep quaternion signs continuous, or interpolation spins the long way round
      if (i > 0) { const a = qv[b.name], o = (i - 1) * 4; if (b.quaternion.x * a[o] + b.quaternion.y * a[o + 1] + b.quaternion.z * a[o + 2] + b.quaternion.w * a[o + 3] < 0) b.quaternion.set(-b.quaternion.x, -b.quaternion.y, -b.quaternion.z, -b.quaternion.w); }
      b.quaternion.toArray(qv[b.name], i * 4);
    }
    pel.position.toArray(pv, i * 3);
  }
  // Constant tracks (fingers, unused bones) keep two keys; values rounded to keep the file small.
  const r4 = (a) => Array.from(a, (v) => Math.round(v * 1e4) / 1e4);
  const tracks = order.map((b) => {
    const v = qv[b.name]; let same = true;
    for (let i = 4; i < v.length && same; i++) if (Math.abs(v[i] - v[i % 4]) > 1e-4) same = false;
    return same ? new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0, clip.duration], r4([...v.slice(0, 4), ...v.slice(0, 4)]))
      : new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', r4(times), r4(v));
  });
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', r4(times), r4(pv)));
  out.push(THREE.AnimationClip.toJSON(new THREE.AnimationClip('KK_' + clip.name, clip.duration, tracks)));
}
window.RESULT = JSON.stringify(out);
