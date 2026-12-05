// Posture layer: runs after the animation each frame and straightens the stance without new clips.
//  - hips levelled (pelvis tilt taken back toward the rest pose, thighs counter-rotated so the
//    legs stay where the clip put them)
//  - spine straightened toward the rest pose's line from pelvis to neck, plus an optional
//    forward lean (heavy armour)
//  - head keeps the clip's gaze
//  - idle only: knees partly straightened, the body raised so the feet stay on the ground
// The clip itself stays the same, so attacks keep their twist and side lean.
import * as THREE from 'three';

// How much of the posture each clip gets: full for standing and moving, less for attacks (their
// lean is part of the blow), none for rolls and falls (they need the curl).
export function postureFor(clipName) {
  if (/Roll|Death|Knockback|Dash|Zombie/.test(clipName)) return { amount: 0, legs: 0 };
  if (/Idle/.test(clipName)) return { amount: 1, legs: 0.5 };
  if (/Walk|Jog|Sprint/.test(clipName)) return { amount: 1, legs: 0 };
  return { amount: 0.7, legs: 0 };
}

export function makePosture(char, bones) {
  const P = { on: true, amount: 1, legs: 0, lean: 0 }; // upright is the player default (Doc Tan 2026-12-05)
  const rest = new Map();
  for (const b of Object.values(bones)) rest.set(b, b.quaternion.clone());

  // Frame helpers: lateral (rig +X) and forward (rig +Z) axes in world space.
  const cq = new THREE.Quaternion(), L = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), pq = new THREE.Quaternion(), rq = new THREE.Quaternion(), ax = new THREE.Vector3();
  const frame = () => { char.getWorldQuaternion(cq); L.set(1, 0, 0).applyQuaternion(cq); F.set(0, 0, 1).applyQuaternion(cq); };
  // Forward lean (radians) of the line from bone p to bone q, in the body's side view.
  const lean = (p, q) => { p.getWorldPosition(a); q.getWorldPosition(b); b.sub(a); return Math.atan2(b.dot(F), b.dot(U)); };
  const upd = () => char.updateMatrixWorld(true);

  // Bones we change are restored when a paused clip did not rewrite them (no build-up).
  const saved = new Map();
  const touch = (bn) => { if (!saved.has(bn)) saved.set(bn, { q: bn.quaternion.clone(), p: bn.position.clone() }); };
  function rotWorld(bn, axis, angle) {
    if (!angle) return;
    touch(bn);
    bn.parent.getWorldQuaternion(pq);
    ax.copy(axis).applyQuaternion(pq.invert());
    bn.quaternion.premultiply(rq.setFromAxisAngle(ax, angle));
  }
  function setWorldQ(bn, q) { touch(bn); bn.parent.getWorldQuaternion(pq); bn.quaternion.copy(pq.invert().multiply(q)); }

  // Rest-pose reference angles (the rig is in its rest pose when this runs).
  upd(); frame();
  const REST = { hips: lean(bones.pelvis, bones.spine_01), spine: lean(bones.spine_01, bones.neck_01) };

  let last = null;
  function undo() {
    if (!last) return;
    for (const [bn, s] of last) if (bn.quaternion.equals(s.postQ) && bn.position.equals(s.postP)) { bn.quaternion.copy(s.q); bn.position.copy(s.p); }
    last = null;
  }
  function apply() {
    undo();
    if (!P.on || !P.amount) return;
    saved.clear();
    const k = P.amount;
    upd(); frame();
    const headQ = bones.Head.getWorldQuaternion(new THREE.Quaternion());
    const footQ = [bones.foot_l, bones.foot_r].map((f) => f.getWorldQuaternion(new THREE.Quaternion()));
    const footY = () => Math.min(...[bones.foot_l, bones.foot_r, bones.ball_l, bones.ball_r].map((f) => f.getWorldPosition(a).y));
    const y0 = footY();

    // Hips: level the pelvis, legs keep their world angle.
    const dh = (lean(bones.pelvis, bones.spine_01) - REST.hips) * k;
    const thighQ = [bones.thigh_l, bones.thigh_r].map((t) => t.getWorldQuaternion(new THREE.Quaternion()));
    rotWorld(bones.pelvis, L, -dh); upd();
    setWorldQ(bones.thigh_l, thighQ[0]); setWorldQ(bones.thigh_r, thighQ[1]); upd();

    // Spine: straighten in three equal steps (spine_01..03), toward rest plus the lean.
    const ds = (lean(bones.spine_01, bones.neck_01) - REST.spine - P.lean) * k;
    for (const s of [bones.spine_01, bones.spine_02, bones.spine_03]) { rotWorld(s, L, -ds / 3); upd(); }
    // Head keeps the clip's gaze.
    setWorldQ(bones.Head, headQ); upd();

    // Idle: straighten the knees part way, feet stay flat, body rises so the feet stay planted.
    if (P.legs) {
      for (const bn of [bones.thigh_l, bones.thigh_r, bones.calf_l, bones.calf_r]) { touch(bn); bn.quaternion.slerp(rest.get(bn), P.legs * k); }
      upd();
      setWorldQ(bones.foot_l, footQ[0]); setWorldQ(bones.foot_r, footQ[1]); upd();
    }
    const dy = y0 - footY();
    if (Math.abs(dy) > 1e-5) {
      touch(bones.pelvis);
      bones.pelvis.getWorldPosition(a); a.y += dy;
      bones.pelvis.position.copy(bones.pelvis.parent.worldToLocal(a)); upd();
    }
    last = new Map([...saved].map(([bn, s]) => [bn, { ...s, postQ: bn.quaternion.clone(), postP: bn.position.clone() }]));
  }
  P.apply = apply;
  P.forClip = (name) => Object.assign(P, postureFor(name));
  return P;
}
