// Modular armour on a rigged character: equip a piece per slot, rebuild the shells, hide what
// they replace (body regions, hair under helmets, face under a closed helm).
import * as THREE from 'three';
import { loadCharacterAssets } from '../rigged.js';
import { analyseBody } from './body.js';
import { patchBody, buildShell, cullCovered, LAYER } from './shell.js';
import { PIECES, BELT, SLOTS } from './sets.js';
import { rigidMat } from './paint.js';
import { makePosture } from './posture.js';
import { addMockCyber } from './cyber.js';
import { addCyberArm } from './cyberarm.js';
import { addLeftArm, mountPoints } from './armL.js';
import { RG, HC } from './body.js';
const ADAM_BITS = [HC.TORSO, HC.HIPS, HC.THIGH, HC.CALF_UP, HC.CALF_LO].reduce((a, c) => a | (1 << c), 0); // body regions Adam's grafts replace
const ARM_BITS = [HC.UPPERARM, HC.FORE_UP, HC.FORE_LO, HC.HAND, HC.FINGERS].reduce((a, c) => a | (1 << c), 0); // body regions a cyber arm replaces
import { addDetails } from './details.js';
import { addAdam } from '../adam/adam.js';

export function makeArmoured(char, assets = null) {
  const bones = char.userData.bones;
  let body = null, eyes = null;
  const skinned = [];
  char.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  body = skinned.find((o) => o.material.userData && o.material.userData.u) || skinned[0];
  eyes = skinned.find((o) => o.name === 'Eyes');
  const B = analyseBody(body);
  const hide = patchBody(body);
  const holder = body.parent;

  // Tell hair, beard and brows apart by the geometry they were cloned from.
  const parts = { hair: [], beard: [], brows: [] };
  let A = assets;
  if (!A) loadCharacterAssets().then((a) => { A = a; rebuild(); });
  function sortParts() {
    if (!A || parts.sorted) return;
    const geoOf = (gltf) => { let g = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh && !g) g = o.geometry; }); return g; };
    const hairGeos = new Set(Object.values(A.hairs).map(geoOf)), beardG = geoOf(A.beard), browG = geoOf(A.brows);
    for (const o of skinned) {
      if (hairGeos.has(o.geometry)) parts.hair.push(o);
      else if (o.geometry === beardG) parts.beard.push(o);
      else if (o.geometry === browG) parts.brows.push(o);
    }
    parts.sorted = true;
  }

  // Gear from the base look that armour replaces: coat tails, scarf, pouches, pauldron.
  // Keep weapons in the hands and the scabbard on the back.
  const baseGear = [];
  for (const [name, b] of Object.entries(bones)) for (const c of b.children) {
    if (c.isBone) continue;
    const keep = name.startsWith('hand_') || (name === 'spine_03' && c.geometry && c.geometry.type === 'BoxGeometry');
    if (!keep) baseGear.push(c);
  }

  const pouchPlace = { angle: 0.38, lift: 0.025, size: [0.075, 0.085, 0.045] };
  const state = { helmet: null, chest: null, gloves: null, legs: null, boots: null, belt: true, cyber: false, arm: null, armL: null, adam: false };
  let built = [];
  const rigid = [];
  let mock = null;

  let rebuild = function () {
    sortParts();
    for (const m of built) { holder.remove(m); m.geometry.dispose(); m.material.dispose(); }
    for (const r of rigid) { r.parent.remove(r); r.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    built = []; rigid.length = 0;
    const outer = new Float32Array(B.n);
    let mask = 0;
    const equipped = SLOTS.filter((s) => state[s]).map((s) => PIECES[state[s]][s]);
    if (state.belt) equipped.push(BELT);
    equipped.sort((a, b) => LAYER.indexOf(a.slot) - LAYER.indexOf(b.slot));
    for (const piece of equipped) {
      const mesh = buildShell(body, piece, outer);
      holder.add(mesh); built.push(mesh);
      for (const c of piece.hides) mask |= 1 << c;
    }
    for (let k = 0; k < built.length; k++) cullCovered(built[k], built.slice(k + 1).filter((o) => o.userData.piece.slot !== 'belt'), B);
    hide.value = mask;
    // A cyber arm replaces the whole right arm: the flesh arm is hidden on that side and any
    // sleeve or glove triangles there go (the arm's shoulder socket covers the cut).
    hide.r.value = state.arm || state.adam ? ARM_BITS : 0;
    // A left cyber arm (a gun arm later) replaces the left arm the same way, independent of the right one.
    hide.l.value = state.armL || state.adam ? ARM_BITS : 0;
    if (state.arm || state.adam) for (const m of built) dropArm(m, -1);
    if (state.armL || state.adam) for (const m of built) dropArm(m, 1);
    // Adam: the grafted torso, iron face, thighs and shins are rigid parts that replace the flesh under them.
    if (state.adam) hide.value |= ADAM_BITS;
    const helm = state.helmet && PIECES[state.helmet].helmet;
    for (const h of parts.hair) h.visible = !(helm && helm.hideHair);
    for (const h of parts.beard) h.visible = !(helm && helm.hideFace);
    for (const h of parts.brows) h.visible = !(helm && helm.hideFace);
    if (eyes) eyes.visible = !(helm && helm.hideFace);
    const dressed = equipped.some((p) => p.slot !== 'belt');
    for (const g of baseGear) g.visible = !dressed && !state.belt && !state.adam;
    // The back arms take the back: the scabbard goes.
    for (const c of bones.spine_03.children) if (!c.isBone && c.geometry && c.geometry.type === 'BoxGeometry') c.visible = !state.cyber;
    if (state.belt) addBeltBits(outer);
    if (helm && helm.nasal) addNasal(outer);
    addDetails({ THREE, B, bones, attach, bu, clearance, outer, state });
    if (state.arm) addCyberArm(state.arm, { THREE, B, body, bones, attach, bu, outer });
    if (state.armL) addLeftArm(state.armL, { THREE, B, body, bones, attach, bu, outer });
    if (state.adam) addAdam({ THREE, B, body, bones, attach, bu, clearance, outer, hide, parts, eyes });
    mock = state.cyber ? addMockCyber({ THREE, B, body, bones, attach, clearance, bu, outer, belt: state.belt }) : null;
    char.updateMatrixWorld(true);
  };

  // Triangles of one arm (side -1 = right, +1 = left) on a clothing piece.
  function dropArm(m, sd) {
    const src = m.userData.src, g = m.geometry, idx = g.index.array, keep = [];
    const gone = (v) => { const b = src[v]; return Math.sign(B.side[b]) === sd && (B.region[b] === RG.UPPERARM || B.region[b] === RG.FOREARM || B.region[b] === RG.HAND); };
    for (let f = 0; f < idx.length; f += 3) if (!gone(idx[f]) && !gone(idx[f + 1]) && !gone(idx[f + 2])) keep.push(idx[f], idx[f + 1], idx[f + 2]);
    g.setIndex(keep);
  }
  // Rigid parts are built in bind pose (the rig is in bind pose when these run at load, but to be
  // safe they are placed from the bind-space body data and then attached to their bone).
  function attach(bone, obj, bindPos) {
    // Bind space -> the bone's own frame at bind time, so the current pose does not matter.
    const bi = body.skeleton.boneInverses[body.skeleton.bones.indexOf(bone)];
    const M = new THREE.Matrix4().multiplyMatrices(bi, body.bindMatrix);
    const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    M.decompose(t, q, s);
    obj.position.copy(bindPos).applyMatrix4(M);
    obj.quaternion.premultiply(q);
    // Sizes are in metres: bind units are 1/unit metres, the bone frame scales by s.
    obj.scale.multiplyScalar(s.x / B.unit);
    bone.add(obj); rigid.push(obj);
    return obj;
  }
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // Bind-space point (metres from analysis) -> bind units.
  const bu = (x, y, z) => v3(x / B.unit, y / B.unit, z / B.unit);
  // How far out the outermost layer reaches in a horizontal direction over a band of heights.
  function clearance(dirX, dirZ, y0, y1, outer, cone = 0.25) {
    const cz = B.jm[1].z; let r = 0;
    for (let i = 0; i < B.n; i++) {
      const py = B.m[i * 3 + 1]; if (py < y0 || py > y1) continue;
      const w = B.weld[i], o = outer[w];
      const x = B.m[i * 3] + B.normal[i * 3] * o, z = B.m[i * 3 + 2] - cz + B.normal[i * 3 + 2] * o;
      const l = Math.hypot(x, z); if (l < 1e-6) continue;
      if (1 - (x * dirX + z * dirZ) / l > cone) continue;
      r = Math.max(r, x * dirX + z * dirZ);
    }
    return r;
  }
  function addBeltBits(outer) {
    const metal = rigidMat(0xa08c62), leather = rigidMat(0x3e2a1c, 'cloth');
    const y = B.beltY * B.unit, cz = B.jm[1].z;
    // Buckle at the front, standing on the belt.
    const rb = clearance(0, 1, y - 0.02, y + 0.03, outer, 0.08);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.006), metal);
    buckle.userData.rigid = 'buckle'; buckle.castShadow = true;
    attach(bones.pelvis, buckle, bu(0, y + 0.02, cz + rb + 0.006));
    // Two pouches (the belt-tool sockets) at the back of the hips, riding high on the belt so
    // the thighs and tassets swing clear under them.
    const P = pouchPlace;
    // With the cyber mock the belt-tool sockets carry their own tools instead of these pouches.
    for (const s of state.cyber ? [] : [-1, 1]) {
      const d = v3(s * Math.sin(P.angle), 0, -Math.cos(P.angle));
      const r = clearance(d.x, d.z, y - P.size[1] + P.lift, y + 0.03, outer);
      const g = new THREE.Group();
      const bag = new THREE.Mesh(new THREE.BoxGeometry(P.size[0], P.size[1], P.size[2]), leather); bag.position.y = -0.02; g.add(bag);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(P.size[0] + 0.005, 0.03, P.size[2] + 0.006), rigidMat(0x2e2016, 'cloth')); flap.position.y = 0.012; g.add(flap);
      g.lookAt(d);
      const c = d.clone().multiplyScalar(r + P.size[2] / 2 + 0.006); c.y = y + P.lift; c.z += cz;
      attach(bones.pelvis, g, bu(c.x, c.y, c.z));
      g.userData.rigid = 'pouch' + (s > 0 ? ' L' : ' R');
      g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.userData.rigid = g.userData.rigid; } });
    }
  }
  function addNasal(outer) {
    const metal = rigidMat(0x8a8884);
    // From the cap's brim down over the nose, standing off the face.
    let best = -1, bz = -1e9;
    for (let i = 0; i < B.n; i++) if (B.code[i] === 2 && Math.abs(B.m[i * 3] - B.headC.x) < 0.01 && B.m[i * 3 + 2] > bz) { bz = B.m[i * 3 + 2]; best = i; }
    const tipY = B.m[best * 3 + 1];
    const top = B.browY + 0.005, len = top - tipY + 0.01;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.018, len, 0.008), metal);
    const p = v3(B.headC.x, (top + tipY) / 2, bz + 0.012);
    attach(bones.Head, bar, bu(p.x, p.y, p.z));
    bar.userData.rigid = 'nasal'; bar.castShadow = true;
  }

  // Bulk stance: armour adds thickness, so arms and legs are spread a touch wider (after the
  // animation each frame) to keep limbs from sinking into each other. More for heavier pieces.
  const BULK = { light: 0.4, medium: 0.7, heavy: 1 };
  const spread = { arm: 0, leg: 0 };
  function setSpread() {
    const b = (s) => (state[s] ? BULK[state[s]] : 0);
    spread.arm = THREE.MathUtils.degToRad(7) * Math.max(b('chest'), b('gloves'));
    spread.leg = THREE.MathUtils.degToRad(3.5) * Math.max(b('legs'), b('chest'));
    if (state.adam) { spread.arm = THREE.MathUtils.degToRad(11); spread.leg = THREE.MathUtils.degToRad(3); }
    // Upright posture: heavy armour leans a little into its weight.
    posture.lean = THREE.MathUtils.degToRad(6) * (state.chest === 'heavy' ? 1 : 0);
  }
  const _pq = new THREE.Quaternion(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function untilt(bone) {
    // If the animation did not rewrite this bone since last frame (paused clip), undo our last tilt.
    const u = bone.userData;
    if (u.postTilt && bone.quaternion.equals(u.postTilt)) bone.quaternion.copy(u.preTilt);
    u.postTilt = null;
  }
  function tilt(bone, angle) {
    const u = bone.userData;
    if (!angle) return;
    u.preTilt = (u.preTilt || new THREE.Quaternion()).copy(bone.quaternion);
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_pq);
    char.getWorldQuaternion(_q);
    _ax.set(0, 0, 1).applyQuaternion(_q).applyQuaternion(_pq.invert());
    bone.quaternion.premultiply(_q.setFromAxisAngle(_ax, angle));
    u.postTilt = (u.postTilt || new THREE.Quaternion()).copy(bone.quaternion);
  }
  const posture = makePosture(char, bones);
  const LIMBS = [bones.upperarm_l, bones.upperarm_r, bones.thigh_l, bones.thigh_r];
  function applyStance() {
    // Undo last frame's changes in reverse order, then posture, then the bulk spread.
    for (const b of LIMBS) untilt(b);
    posture.apply();
    // Left limbs sit on +X of the rig; rolling about forward moves them outward.
    tilt(bones.upperarm_l, spread.arm); tilt(bones.upperarm_r, -spread.arm);
    tilt(bones.thigh_l, spread.leg); tilt(bones.thigh_r, -spread.leg);
    // Adam's wider frame: the shoulders sit further out along the collarbones (his arm and pauldron parts are built for it).
    for (const b of [bones.upperarm_l, bones.upperarm_r]) if (b.userData.restPos) { if (state.adam) b.position.copy(b.userData.restPos).multiplyScalar(1.38); else b.position.copy(b.userData.restPos); }
    if (mock) { char.updateMatrixWorld(true); mock.update(); }
  }
  const rebuild0 = rebuild;
  rebuild = () => { rebuild0(); setSpread(); };

  rebuild();
  return {
    applyStance, posture,
    setCyber(on) { state.cyber = on; rebuild(); },
    setAdam(on) { state.adam = on; if (on) { state.belt = false; for (const s of SLOTS) state[s] = null; state.arm = null; state.armL = null; state.cyber = false; state.boots = 'light'; } rebuild(); },
    setArm(style) { state.arm = style; rebuild(); },
    // Left cyber arm slot (separate from the right arm and from any off-hand item). Styles live in armL.js.
    setArmL(style) { state.armL = style; rebuild(); },
    // Bones and bind points a left (or right) cyber arm hangs off: shoulder, elbow, wrist, palm, forearm axis.
    mountPoints(side = 'l') { return mountPoints(side, { THREE, B, body, bones }); },
    state, B, body, pouchPlace, get shells() { return built; }, get rigid() { return rigid; },
    equip(slot, tier) { state[slot] = tier; rebuild(); },
    setAll(tier) { for (const s of SLOTS) state[s] = tier && tier !== 'none' ? tier : null; rebuild(); },
    setBelt(on) { state.belt = on; rebuild(); },
    rebuild: () => rebuild(),
  };
}
