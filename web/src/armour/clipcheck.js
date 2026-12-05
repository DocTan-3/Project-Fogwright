// Automatic clipping check: poses the character through idle, run, sword swings, block and
// dodge, skins every visible triangle on the CPU, and finds triangle pairs that cross:
//  - rigid: a rigid part (buckle, pouch, nasal bar) cutting into anything else
//  - body: visible skin (face, neck, hands) poking through a piece
//  - layer: two pieces crossing where one should sit over the other
//  - limbs: a piece on one limb cutting into another limb or the torso where the bare body
//    does not touch in that pose; 'touch' when the bare body already touches there
//  - fold: layers crossing inside a joint crease that the bare body also folds into
// Joint folds (inside of elbow, knee, armpit) between neighbouring regions are ignored.
import * as THREE from 'three';
import { RG } from './body.js';

export const POSES = { Idle: 'Sword_Idle', Run: 'Jog_Fwd_Loop', Swing: 'Sword_Regular_A', Swing2: 'Sword_Regular_B', Heavy: 'Sword_Heavy_Combo', Block: 'Sword_Block', Dodge: 'Roll' };
const ADJ = new Set();
for (const [a, b] of [[RG.HEAD, RG.NECK], [RG.NECK, RG.TORSO], [RG.TORSO, RG.UPPERARM], [RG.UPPERARM, RG.FOREARM], [RG.FOREARM, RG.HAND], [RG.TORSO, RG.HIPS], [RG.HIPS, RG.THIGH], [RG.THIGH, RG.CALF], [RG.CALF, RG.FOOT], [RG.NECK, RG.UPPERARM]]) { ADJ.add(a * 16 + b); ADJ.add(b * 16 + a); }
const RN = ['head', 'neck', 'torso', 'hips', 'upper arm', 'forearm', 'hand', 'thigh', 'calf', 'foot'];
const sideName = (s) => (s > 0 ? 'L' : 'R');

function adjacent(r1, s1, r2, s2) {
  if (r1 === r2) return s1 === s2 || r1 === RG.TORSO || r1 === RG.HIPS || r1 === RG.HEAD || r1 === RG.NECK;
  const central = (r) => r === RG.TORSO || r === RG.HIPS || r === RG.HEAD || r === RG.NECK;
  if (!ADJ.has(r1 * 16 + r2)) return false;
  return central(r1) || central(r2) || s1 === s2;
}

// ---- geometry --------------------------------------------------------------------------------
const _v = new THREE.Vector3();
function collect(e, withArmour) {
  const arm = e.arm, B = arm.B, body = arm.body;
  const meshes = [];
  const mask = withArmour ? arm.state && bodyMask(arm) : 0;
  const maskR = withArmour ? arm.body.material.userData.hide.r.value : 0;
  // Body: triangles that stay visible.
  {
    const idx = body.geometry.index.array, tris = [];
    for (let f = 0; f < idx.length; f += 3) {
      let vis = 0; for (let k = 0; k < 3; k++) { const v = idx[f + k], c = B.code[v]; if (!((mask >> c) & 1) && !(B.side[v] < 0 && ((maskR >> c) & 1))) vis++; }
      if (vis >= 2) tris.push(idx[f], idx[f + 1], idx[f + 2]);
    }
    meshes.push({ kind: 'body', name: 'skin', mesh: body, tris, src: null });
  }
  if (withArmour) {
    for (const s of arm.shells) meshes.push({ kind: 'shell', name: s.name, mesh: s, tris: Array.from(s.geometry.index.array), src: s.userData.src });
    for (const r of arm.rigid) r.traverse((o) => { if (o.isMesh) meshes.push({ kind: 'rigid', name: o.userData.rigid || r.userData.rigid || 'part', mesh: o, tris: o.geometry.index ? Array.from(o.geometry.index.array) : [...Array(o.geometry.attributes.position.count).keys()], src: null }); });
  }
  return meshes;
}
function bodyMask(arm) { return arm.body.material.userData.hide.value; }

function skin(m) {
  const g = m.mesh.geometry, n = g.attributes.position.count, out = new Float32Array(n * 3);
  m.mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < n; i++) {
    if (m.mesh.isSkinnedMesh) m.mesh.getVertexPosition(i, _v); else _v.fromBufferAttribute(g.attributes.position, i);
    _v.applyMatrix4(m.mesh.matrixWorld);
    out[i * 3] = _v.x; out[i * 3 + 1] = _v.y; out[i * 3 + 2] = _v.z;
  }
  return out;
}

// Segment p0-p1 against triangle a,b,c (Moller-Trumbore).
function segTri(P, p, q, a, b, c) {
  const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2];
  const fx = P[c] - P[a], fy = P[c + 1] - P[a + 1], fz = P[c + 2] - P[a + 2];
  const dx = p[3] - p[0], dy = p[4] - p[1], dz = p[5] - p[2];
  const hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx;
  const det = ex * hx + ey * hy + ez * hz;
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det, sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2];
  const u = (sx * hx + sy * hy + sz * hz) * inv; if (u < 0 || u > 1) return false;
  const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex;
  const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return false;
  const t = (fx * qx + fy * qy + fz * qz) * inv;
  return t > 1e-4 && t < 1 - 1e-4;
}
const seg = new Float64Array(6);
function triTri(P, A, Q, Bt) {
  for (let k = 0; k < 3; k++) {
    const i = A[k], j = A[(k + 1) % 3];
    seg[0] = P[i]; seg[1] = P[i + 1]; seg[2] = P[i + 2]; seg[3] = P[j]; seg[4] = P[j + 1]; seg[5] = P[j + 2];
    if (segTri(Q, seg, null, Bt[0], Bt[1], Bt[2])) return true;
  }
  for (let k = 0; k < 3; k++) {
    const i = Bt[k], j = Bt[(k + 1) % 3];
    seg[0] = Q[i]; seg[1] = Q[i + 1]; seg[2] = Q[i + 2]; seg[3] = Q[j]; seg[4] = Q[j + 1]; seg[5] = Q[j + 2];
    if (segTri(P, seg, null, A[0], A[1], A[2])) return true;
  }
  return false;
}

// One pose: list of crossing pairs, bucketed by category and label.
function scan(e, meshes, bareFolds = false) {
  const B = e.arm.B;
  const CELL = 0.035, grid = new Map();
  const T = []; // flat triangle records
  meshes.forEach((m, mi) => {
    const P = skin(m); m.P = P;
    for (let f = 0; f < m.tris.length; f += 3) {
      const a = m.tris[f], b = m.tris[f + 1], c = m.tris[f + 2];
      const sv = m.src ? m.src[a] : m.kind === 'body' ? a : -1;
      const region = sv >= 0 ? B.region[sv] : -1, side = sv >= 0 ? B.side[sv] : 0;
      const w = sv >= 0 ? [B.weld[m.src ? m.src[a] : a], B.weld[m.src ? m.src[b] : b], B.weld[m.src ? m.src[c] : c]] : null;
      const id = T.length;
      T.push({ mi, t: [a * 3, b * 3, c * 3], region, side, w });
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
      for (const v of [a, b, c]) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z); }
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++)
          for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) {
            const key = (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
            let L = grid.get(key); if (!L) grid.set(key, (L = [])); L.push(id);
          }
    }
  });
  const seen = new Set(), hits = [];
  for (const L of grid.values()) {
    for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
      const A = T[L[x]], C = T[L[y]];
      const ma = meshes[A.mi], mc = meshes[C.mi];
      let cat;
      if (ma.kind === 'rigid' || mc.kind === 'rigid') { if (A.mi === C.mi || (ma.kind === 'rigid' && mc.kind === 'rigid' && ma.name === mc.name)) continue; cat = 'rigid'; }
      else {
        const adj = adjacent(A.region, A.side, C.region, C.side);
        // Triangles that share a body vertex are neighbours, never a clip.
        if (A.w && C.w && (A.w.includes(C.w[0]) || A.w.includes(C.w[1]) || A.w.includes(C.w[2]))) continue;
        if (A.mi === C.mi) { if (adj && !(ma.kind === 'body' && bareFolds)) continue; cat = adj ? 'fold' : 'limbs'; }
        else if (ma.kind === 'body' || mc.kind === 'body') { if (adj && (ma.kind === 'body' ? A : C).region !== RG.HEAD && (ma.kind === 'body' ? A : C).region !== RG.NECK && (ma.kind === 'body' ? A : C).region !== RG.HAND) continue; cat = 'body'; }
        else cat = adj ? 'layer' : 'limbs';
      }
      const k = L[x] < L[y] ? L[x] * 4194304 + L[y] : L[y] * 4194304 + L[x];
      if (seen.has(k)) continue; seen.add(k);
      if (!triTri(ma.P, A.t, mc.P, C.t)) continue;
      const lab = (r, s, m) => (m.kind === 'rigid' ? m.name : (m.kind === 'body' ? 'skin ' : m.name + ' ') + (r >= 0 ? RN[r] + (r === RG.TORSO || r === RG.HIPS || r === RG.HEAD || r === RG.NECK ? '' : ' ' + sideName(s)) : ''));
      const l1 = lab(A.region, A.side, ma), l2 = lab(C.region, C.side, mc);
      const P = ma.P, i = A.t[0];
      hits.push({ cat, label: l1 < l2 ? l1 + ' x ' + l2 : l2 + ' x ' + l1, regions: [A.region, A.side, C.region, C.side], at: [P[i], P[i + 1], P[i + 2]] });
    }
  }
  return hits;
}

// Region-pair counts for the bare body (baseline for the 'limbs' category).
function regionKey(h) { const [r1, s1, r2, s2] = h.regions; const a = r1 * 4 + s1 + 1, b = r2 * 4 + s2 + 1; return a < b ? a + ':' + b : b + ':' + a; }

export function clipCheck(e, { poses = POSES, steps = 8, log = true } = {}) {
  const arm = e.arm;
  const mixer = e.mixer, A = window.fw.A;
  const results = [];
  const armourMeshes = collect(e, true);
  const bareMeshes = collect(e, false);
  for (const [pk, clipName] of Object.entries(poses)) {
    const clip = A.clips[clipName]; if (!clip) continue;
    for (let s = 0; s < steps; s++) {
      mixer.stopAllAction();
      const act = mixer.clipAction(clip); act.reset().play(); act.time = (s / steps) * clip.duration; act.paused = true; mixer.update(0);
      e.c.updateMatrixWorld(true);
      const base = new Map();
      // Bare body in the plain animation; armour with its bulk stance.
      for (const h of scan(e, bareMeshes, true)) if (h.cat === 'limbs' || h.cat === 'fold') base.set(regionKey(h), (base.get(regionKey(h)) || 0) + 1);
      arm.applyStance(); e.c.updateMatrixWorld(true);
      const hits = scan(e, armourMeshes);
      const limb = new Map();
      for (const h of hits) if (h.cat === 'limbs') limb.set(regionKey(h), (limb.get(regionKey(h)) || 0) + 1);
      // Limbs that already touch on the bare body (a hand resting on the thigh, the chin on the
      // chest in a roll) are 'touch': the armour's thickness makes the contact sink in. Limbs that
      // do not touch bare but do in armour are real clips ('limbs').
      const kept = hits.map((h) => {
        // A joint that folds into itself on the bare body (back of the knee, front of the hip,
        // inside of the elbow) folds the layers over it too: 'fold', hidden inside the crease.
        if (h.cat === 'layer') return (base.get(regionKey(h)) || 0) > 0 ? { ...h, cat: 'fold' } : h;
        if (h.cat !== 'limbs') return h;
        return (base.get(regionKey(h)) || 0) > 0 ? { ...h, cat: 'touch' } : h;
      });
      results.push({ pose: pk, clip: clipName, t: s / steps, hits: kept });
    }
  }
  // Restore the preview's looping clip.
  mixer.stopAllAction(); if (e.action) { e.action = mixer.clipAction(e.action.getClip()); e.action.reset().play(); }
  // Summary: worst count per label.
  const worst = new Map();
  for (const r of results) {
    const per = new Map();
    for (const h of r.hits) per.set(h.cat + '|' + h.label, (per.get(h.cat + '|' + h.label) || 0) + 1);
    for (const [k, n] of per) { const w = worst.get(k); if (!w || n > w.n) worst.set(k, { n, pose: r.pose, t: r.t, at: r.hits.find((h) => h.cat + '|' + h.label === k).at }); }
  }
  const list = [...worst].map(([k, w]) => ({ cat: k.split('|')[0], label: k.split('|')[1], ...w })).sort((a, b) => b.n - a.n);
  const text = `${Object.values(arm.state).filter((x) => x && x !== true).length ? JSON.stringify(arm.state) : 'no armour'}\n` + (list.length ? list.map((w) => `${w.cat.padEnd(5)} ${String(w.n).padStart(3)}  ${w.label}  (${w.pose} ${Math.round(w.t * 100)}%)`).join('\n') : 'no clipping found');
  if (log) console.log(text);
  return { list, text, total: results.reduce((s, r) => s + r.hits.length, 0) };
}
