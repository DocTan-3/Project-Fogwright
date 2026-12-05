// Left cyber-arm slot. The right arm keeps its own builder (cyberarm.js); this is the matching hook for the
// left arm, kept apart from the shield / off-hand item so a gun arm can sit here with the right hand free for a weapon.
// No real gun arm exists yet (concept art first). `mountPoints` gives every arm builder the same attachment data,
// and the 'socket' style is a plain placeholder that proves the slot works: collar ring, iron tube, fist block.
import { rigidMat } from './paint.js';

// Bones and bind-space points (metres) an arm hangs off. side 'l' or 'r'. axis = unit vector along the forearm, elbow to wrist.
export function mountPoints(side, { THREE, B, body, bones }) {
  const jm = (n) => B.jm[body.skeleton.bones.indexOf(bones[n + '_' + side])].clone();
  const sh = jm('upperarm'), el = jm('lowerarm'), wr = jm('hand'), axis = wr.clone().sub(el).normalize();
  return {
    bones: { clavicle: bones['clavicle_' + side], shoulder: bones['upperarm_' + side], elbow: bones['lowerarm_' + side], wrist: bones['hand_' + side], torso: bones.spine_03 },
    bind: { shoulder: sh, elbow: el, wrist: wr, palm: wr.clone().addScaledVector(axis, 0.05), muzzle: wr.clone().addScaledVector(axis, 0.18) },
    axis,
  };
}

// Registry: style name -> builder(ctx). A gun arm adds its own entry here later.
export const LEFT_ARMS = {
  socket: (ctx) => buildSocketArm(ctx, true),
};

// The shoulder end every left arm shares: collar ring, upper arm, elbow joint. withForearm adds the plain forearm and fist block.
export function buildSocketArm(ctx, withForearm) {
  {
    const { THREE, attach, bu } = ctx, M = mountPoints('l', ctx);
    const iron = rigidMat(0x56534d, 'cloth'), dark = rigidMat(0x403e3a, 'cloth'), brass = rigidMat(0xa88a4e);
    const Y = new THREE.Vector3(0, 1, 0);
    const part = (geo, mat, bone, at, dir) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.rigid = 'cyber arm L'; m.quaternion.setFromUnitVectors(Y, dir.clone().normalize()); attach(bone, m, bu(at.x, at.y, at.z)); return m; };
    const tube = (a, b, r, mat, bone) => { const d = b.clone().sub(a); return part(new THREE.CylinderGeometry(r, r, d.length(), 10), mat, bone, a.clone().add(b).multiplyScalar(0.5), d); };
    const { shoulder, elbow, wrist } = M.bind, up = shoulder.clone().sub(elbow).normalize();
    part(new THREE.TorusGeometry(0.052, 0.012, 6, 16), brass, M.bones.shoulder, shoulder, up);       // bolted collar ring at the shoulder
    tube(shoulder, elbow, 0.036, iron, M.bones.shoulder);                                          // upper arm
    part(new THREE.SphereGeometry(0.04, 10, 8), dark, M.bones.elbow, elbow, up);                     // elbow joint
    if (withForearm) {
      tube(elbow, wrist, 0.034, iron, M.bones.elbow);                                                // forearm
      part(new THREE.BoxGeometry(0.07, 0.09, 0.06), dark, M.bones.wrist, M.bind.palm, M.axis);          // plain fist block
    }
  }
}

import { GUN_ARMS } from './gunarms.js';
Object.assign(LEFT_ARMS, GUN_ARMS);
export function addLeftArm(style, ctx) { const b = LEFT_ARMS[style]; if (b) b(ctx); }
