// Body analysis for modular armour.
// Splits the shared Quaternius body into regions (head, neck, torso, hips, upper arm, forearm,
// hand, thigh, calf, foot) from the bone each vertex mostly follows, and works out for each
// vertex where it sits along its limb (0 at the joint, 1 at the next joint) so slots can cut
// at the same place on every body. Also welds the mesh by position so shells offset along one
// shared normal and never crack at UV seams.
import * as THREE from 'three';

export const RG = { HEAD: 0, NECK: 1, TORSO: 2, HIPS: 3, UPPERARM: 4, FOREARM: 5, HAND: 6, THIGH: 7, CALF: 8, FOOT: 9 };
export const HC = { NONE: 0, SKULL: 1, FACE: 2, NECK: 3, TORSO: 4, UPPERARM: 5, FORE_UP: 6, FORE_LO: 7, HAND: 8, FINGERS: 9, HIPS: 10, THIGH: 11, CALF_UP: 12, CALF_LO: 13, FOOT: 14 };
const cache = new WeakMap();

// Bone index -> region (UE-style skeleton shared by every UBC body).
function regionOfBone(b) {
  if (b === 6) return RG.HEAD;
  if (b === 5) return RG.NECK;
  if (b === 8 || b === 32) return RG.UPPERARM;
  if (b === 9 || b === 33) return RG.FOREARM;
  if ((b >= 10 && b <= 30) || (b >= 34 && b <= 54)) return RG.HAND;
  if (b === 55 || b === 60) return RG.THIGH;
  if (b === 56 || b === 61) return RG.CALF;
  if (b >= 57 && b <= 64 && b !== 60 && b !== 61) return RG.FOOT;
  return RG.TORSO; // root, pelvis, spine, clavicles
}

export function analyseBody(mesh) {
  const g = mesh.geometry;
  if (cache.has(g)) return cache.get(g);
  const pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const n = pos.count;
  const P = (i) => new THREE.Vector3().fromBufferAttribute(pos, i);

  // Bones in the mesh's bind space.
  const bindInv = mesh.bindMatrixInverse;
  const bonePos = mesh.skeleton.boneInverses.map((bi) => new THREE.Vector3().applyMatrix4(new THREE.Matrix4().copy(bi).invert()).applyMatrix4(bindInv));
  // Metres per bind unit: from the world scale of the whole rig.
  mesh.updateWorldMatrix(true, false);
  const unit = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld).x;

  // Weld by position.
  const weld = new Int32Array(n), key = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  const wn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const w = weld[i]; wn[w * 3] += nor.getX(i); wn[w * 3 + 1] += nor.getY(i); wn[w * 3 + 2] += nor.getZ(i); }
  const normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = weld[i]; const v = new THREE.Vector3(wn[w * 3], wn[w * 3 + 1], wn[w * 3 + 2]).normalize();
    normal[i * 3] = v.x; normal[i * 3 + 1] = v.y; normal[i * 3 + 2] = v.z;
  }

  // Dominant bone and region.
  const bone = new Uint8Array(n), region = new Uint8Array(n), side = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    let best = -1, b = 0;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; b = si.getComponent(i, k); } }
    bone[i] = b; region[i] = regionOfBone(b);
  }
  const bb = new THREE.Box3().setFromBufferAttribute(pos);
  const H = bb.max.y - bb.min.y;
  const pelvis = bonePos[1], spine3 = bonePos[4], neck = bonePos[5], head = bonePos[6];
  const beltY = bb.min.y + H * 0.555;
  // Hips: pelvis-weighted vertices below the belt line belong with the legs.
  for (let i = 0; i < n; i++) if (region[i] === RG.TORSO && pos.getY(i) < beltY) region[i] = RG.HIPS;

  // Limb segments: (from bone, to bone) per side.
  const seg = { [RG.UPPERARM]: [[8, 9], [32, 33]], [RG.FOREARM]: [[9, 10], [33, 34]], [RG.THIGH]: [[55, 56], [60, 61]], [RG.CALF]: [[56, 57], [61, 62]], [RG.HAND]: [[10, 15], [34, 39]], [RG.FOOT]: [[57, 58], [62, 63]] };
  const t = new Float32Array(n), u = new Float32Array(n), v = new Float32Array(n), len = new Float32Array(n);
  // Where each segment starts along its whole limb, so pattern lines run on across the joints:
  // arms measure from the shoulder outward, legs measure height-like (hip height minus the
  // distance down the leg) so they also meet the torso's plain height without a jump.
  const segLen = (a, b) => bonePos[a].distanceTo(bonePos[b]) * unit;
  const chainStart = {
    [RG.UPPERARM]: [0, 0], [RG.FOREARM]: [segLen(8, 9), segLen(32, 33)], [RG.HAND]: [segLen(8, 9) + segLen(9, 10), segLen(32, 33) + segLen(33, 34)],
    [RG.THIGH]: [0, 0], [RG.CALF]: [segLen(55, 56), segLen(60, 61)], [RG.FOOT]: [segLen(55, 56) + segLen(56, 57), segLen(60, 61) + segLen(61, 62)],
  };
  const legs = new Set([RG.THIGH, RG.CALF, RG.FOOT]);
  const tmp = new THREE.Vector3(), ax = new THREE.Vector3(), ref = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = P(i), r = region[i];
    side[i] = p.x >= 0 ? 1 : -1;
    if (seg[r]) {
      // Pick the side by the bone actually followed (mirror-safe).
      const right = (bone[i] >= 31 && bone[i] <= 54) || (bone[i] >= 60);
      const [a, b] = right ? seg[r][1] : seg[r][0];
      const A = bonePos[a], Bp = bonePos[b];
      ax.subVectors(Bp, A); const len_ = ax.length(); ax.normalize();
      tmp.subVectors(p, A);
      const along = tmp.dot(ax);
      t[i] = along / len_;
      // Angle around the limb, measured from the world-forward direction projected off the axis.
      ref.set(0, 0, 1).addScaledVector(ax, -ax.z).normalize();
      q.copy(tmp).addScaledVector(ax, -along);
      const ang = Math.atan2(q.clone().cross(ref).dot(ax), q.dot(ref));
      const d = chainStart[r][right ? 1 : 0] + along * unit;
      u[i] = ang * 0.05; v[i] = legs.has(r) ? bonePos[right ? 60 : 55].y * unit - d : d;
      len[i] = len_ * unit;
    } else if (r === RG.HEAD || r === RG.NECK) {
      t[i] = (p.y - neck.y) / (H * 0.14);
      u[i] = Math.atan2(p.x - head.x, p.z - head.z) * 0.1; v[i] = p.y * unit;
    } else {
      t[i] = (p.y - pelvis.y) / (spine3.y - pelvis.y);
      u[i] = Math.atan2(p.x, p.z - pelvis.z) * 0.15; v[i] = p.y * unit;
    }
  }
  // Head layout for face cut-outs.
  const hb = new THREE.Box3();
  for (let i = 0; i < n; i++) if (region[i] === RG.HEAD) hb.expandByPoint(P(i));
  // Hide codes: the finer cut that a slot can hide (one bit each in the body shader).
  const hc = hb.getCenter(new THREE.Vector3()), hs = hb.getSize(new THREE.Vector3());
  const browY = hb.min.y + hs.y * 0.7;
  const code = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = P(i), r = region[i];
    let c = 0;
    if (r === RG.HEAD) c = (p.z > hc.z + hs.z * 0.08 && p.y < browY && Math.abs(p.x - hc.x) < hs.x * 0.42) ? HC.FACE : HC.SKULL;
    else if (r === RG.NECK) c = HC.NECK;
    else if (r === RG.TORSO) c = HC.TORSO;
    else if (r === RG.HIPS) c = HC.HIPS;
    else if (r === RG.UPPERARM) c = HC.UPPERARM;
    else if (r === RG.FOREARM) c = t[i] < 0.5 ? HC.FORE_UP : HC.FORE_LO;
    else if (r === RG.HAND) c = (bone[i] === 10 || bone[i] === 34) ? HC.HAND : HC.FINGERS;
    else if (r === RG.THIGH) c = HC.THIGH;
    else if (r === RG.CALF) c = t[i] < 0.5 ? HC.CALF_UP : HC.CALF_LO;
    else if (r === RG.FOOT) c = HC.FOOT;
    code[i] = c;
  }
  g.setAttribute('aHideCode', new THREE.BufferAttribute(Float32Array.from(code), 1));
  // Right side (rig -X): a cyber arm hides the right arm only.
  g.setAttribute('aHideR', new THREE.BufferAttribute(Float32Array.from(side, (x) => (x < 0 ? 1 : 0)), 1));
  g.setAttribute('aHideL', new THREE.BufferAttribute(Float32Array.from(side, (x) => (x > 0 ? 1 : 0)), 1));
  // Positions in metres (bind pose) for distance tests.
  const m = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { m[i * 3] = pos.getX(i) * unit; m[i * 3 + 1] = pos.getY(i) * unit; m[i * 3 + 2] = pos.getZ(i) * unit; }
  const jm = bonePos.map((b) => b.clone().multiplyScalar(unit));
  // Round cuts around the neck joint: every torso vertex lies outside collarR (a chest piece can
  // cut its collar there), every neck vertex inside neckR (a hood or aventail can end there).
  // Distance from the neck joint with height above it counted at a fifth, so the whole neck
  // column stays "inside" and the cut runs round the base of the neck like a collar.
  const cd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = pos.getX(i) - neck.x, dy = pos.getY(i) - neck.y, dz = pos.getZ(i) - neck.z;
    cd[i] = Math.hypot(dx, dy > 0 ? dy * 0.2 : dy, dz) * unit;
  }
  let collarR = 1e9, neckR = 0;
  for (let i = 0; i < n; i++) {
    const d = cd[i];
    if (region[i] === RG.TORSO) collarR = Math.min(collarR, d);
    if (region[i] === RG.NECK) neckR = Math.max(neckR, d);
  }
  const info = { cd, len, collarR, neckR, chinY: hb.min.y * unit, code, m, jm, faceZ: (hc.z + hs.z * 0.08) * unit, browY: browY * unit, headC: hc.clone().multiplyScalar(unit), headS: hs.clone().multiplyScalar(unit), n, weld, normal, bone, region, side, t, u, v, unit, H, beltY, bonePos, headBox: hb, box: bb, pos };
  cache.set(g, info);
  return info;
}
