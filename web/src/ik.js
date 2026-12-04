// Small IK helpers: two-bone arm IK and hand alignment, applied after the animation mixer.
// Used where a weapon must sit in both hands (crossbow carried at the hip, Jayce style).
import * as THREE from 'three';

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const A = v(), B = v(), C = v(), D = v(), E = v(), P = v(), Q1 = q(), Q2 = q(), Q3 = q();

// Rotate `bone` (in world space) so that the world point `from` would land on `to`.
function aim(bone, from, to) {
  bone.getWorldPosition(P);
  const f = D.copy(from).sub(P).normalize(), t = E.copy(to).sub(P).normalize();
  Q1.setFromUnitVectors(f, t);
  bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(Q3);
  bone.quaternion.copy(Q3.invert().multiply(Q1.multiply(Q2)));
  bone.updateMatrixWorld(true);
}

// Shoulder (upper) - elbow (lower) - wrist (hand) reach for `target`; the elbow bends toward `pole`.
export function twoBoneIK(upper, lower, hand, target, pole) {
  upper.updateWorldMatrix(true, true);
  const a = upper.getWorldPosition(A), b = lower.getWorldPosition(B), c = hand.getWorldPosition(C);
  const la = a.distanceTo(b), lb = b.distanceTo(c);
  const toT = v().copy(target).sub(a), d = THREE.MathUtils.clamp(toT.length(), 0.05, la + lb - 1e-3); toT.normalize();
  const side = v().copy(pole).sub(a); side.addScaledVector(toT, -side.dot(toT)).normalize();
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
  const elbow = v().copy(a).addScaledVector(toT, x).addScaledVector(side, h);
  aim(upper, b, elbow);
  aim(lower, hand.getWorldPosition(C), target);
}

// Turn the hand so the fist's knuckle line (index->pinky) follows `axis` and the fingers point along `fingers`.
export function alignHand(hand, idx, pinky, mid, axis, fingers) {
  hand.updateWorldMatrix(true, true);
  const cur = v().copy(idx.getWorldPosition(A)).sub(pinky.getWorldPosition(B)).normalize();
  const r1 = q().setFromUnitVectors(cur, v().copy(axis).normalize());
  const hw = hand.getWorldQuaternion(q()), pw = hand.parent.getWorldQuaternion(q());
  hand.quaternion.copy(pw.clone().invert().multiply(r1.clone().multiply(hw))); hand.updateMatrixWorld(true);
  const ax = v().copy(axis).normalize(), hp = hand.getWorldPosition(C);
  const f = v().copy(mid.getWorldPosition(A)).sub(hp); f.addScaledVector(ax, -f.dot(ax)).normalize();
  const w = v().copy(fingers); w.addScaledVector(ax, -w.dot(ax)).normalize();
  const ang = Math.atan2(v().crossVectors(f, w).dot(ax), f.dot(w));
  const r2 = q().setFromAxisAngle(ax, ang), hw2 = hand.getWorldQuaternion(q());
  hand.quaternion.copy(pw.invert().multiply(r2.multiply(hw2))); hand.updateMatrixWorld(true);
}
