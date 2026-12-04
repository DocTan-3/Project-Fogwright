// Armour shells: each piece is cut from the body mesh itself (the triangles of the regions it
// covers), pushed out along the welded normals and skinned to the same skeleton with the same
// weights. So a piece bends exactly like the body under it, and the body region it covers is
// hidden (it is REPLACED, not layered over). Pieces that overlap at a seam (glove cuff over a
// sleeve, boot top over a trouser leg, coat skirt over the hips) are stacked in a fixed order,
// and each outer piece is kept at least GAP further out than whatever is under it.
import * as THREE from 'three';
import { analyseBody } from './body.js';
import { armourMaterial } from './paint.js';

export const LAYER = ['legs', 'boots', 'chest', 'gloves', 'helmet', 'belt'];
const GAP = 0.005;

// Drop the parts of an inner shell that an outer shell covers completely: nothing there can be
// seen, and an inner layer that does not exist cannot poke through when the joints fold.
export function cullCovered(inner, outers, B) {
  const deep = new Uint8Array(B.n);
  for (const o of outers) { const r = o.userData.ring; const cv = o.userData.wcov; for (let w = 0; w < B.n; w++) if (cv[w] && r[w] === 3) deep[w] = 1; }
  const src = inner.userData.src, idx = inner.geometry.index.array, keep = [];
  for (let f = 0; f < idx.length; f += 3) {
    const a = B.weld[src[idx[f]]], b = B.weld[src[idx[f + 1]]], c = B.weld[src[idx[f + 2]]];
    if (!(deep[a] && deep[b] && deep[c])) keep.push(idx[f], idx[f + 1], idx[f + 2]);
  }
  inner.geometry.setIndex(keep);
}

// Body shader patch: discard fragments of hidden regions (one bit per hide code).
export function patchBody(bodyMesh) {
  const m = bodyMesh.material;
  if (m.userData.hide) return m.userData.hide;
  const prev = m.onBeforeCompile;
  const uHide = { value: 0 };
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uHide = uHide;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHideCode; uniform int uHide; varying float vHidden;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHidden = float((uHide >> int(aHideCode + 0.5)) & 1);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHidden;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHidden > 0.5) discard;');
  };
  m.customProgramCacheKey = () => 'armour-body';
  m.needsUpdate = true;
  m.userData.hide = uHide;
  return uHide;
}

// Build one shell. piece: { covers(i,B), offset(i,B), kind(i,B), rim, colors, flat }
// outer: per-welded-vertex outermost offset so far (updated in place).
export function buildShell(bodyMesh, piece, outer) {
  const B = analyseBody(bodyMesh);
  const g = bodyMesh.geometry, idx = g.index.array, n = B.n;
  const cov = new Uint8Array(n);
  for (let i = 0; i < n; i++) cov[i] = piece.covers(i, B) ? 1 : 0;
  const tris = [];
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2];
    if (cov[a] || cov[b] || cov[c]) tris.push(a, b, c);
  }
  // Edge rings (by welded id): 0 = boundary vertices outside the cover, 1 = next ring in, 2 = inside.
  const used = new Map();
  for (const v of tris) used.set(v, 1);
  const ring = new Uint8Array(n).fill(3);
  const wcov = new Uint8Array(n); for (let i = 0; i < n; i++) if (cov[i]) wcov[B.weld[i]] = 1;
  for (const v of used.keys()) if (!wcov[B.weld[v]]) ring[B.weld[v]] = 0;
  for (let pass = 1; pass <= 2; pass++) {
    for (let f = 0; f < tris.length; f += 3) {
      const w = [B.weld[tris[f]], B.weld[tris[f + 1]], B.weld[tris[f + 2]]];
      const lo = Math.min(ring[w[0]], ring[w[1]], ring[w[2]]);
      if (lo === pass - 1) for (const x of w) if (ring[x] > pass) ring[x] = pass;
    }
  }
  // Offsets: own shape, then pushed past whatever is already under this spot.
  const pos = g.attributes.position;
  const verts = [...used.keys()], remap = new Map();
  verts.forEach((v, k) => remap.set(v, k));
  const off = new Float32Array(n);
  for (const v of verts) {
    const w = B.weld[v];
    let o = piece.offset(v, B);
    if (piece.rim && ring[w] <= 1) o += piece.rim * (ring[w] === 0 ? 1 : 0.6);
    off[w] = Math.max(off[w], o);
  }
  const own = new Float32Array(n);
  for (const v of verts) {
    const w = B.weld[v];
    own[w] = off[w];
    if (outer[w] > 0) off[w] = Math.max(off[w], outer[w] + GAP);
  }
  // Positions per welded vertex (bind units), then smoothing for pieces that should not show
  // the anatomy under them (a breastplate is one hammered shell, not a muscle suit).
  const wv = [...new Set(verts.map((v) => B.weld[v]))];
  const X = new Map();
  for (const w of wv) X.set(w, [0, 1, 2].map((a) => pos.getComponent(w, a) + B.normal[w * 3 + a] * off[w] / B.unit));
  const iters = piece.smooth || 0;
  if (iters) {
    const nb = new Map(wv.map((w) => [w, new Set()]));
    for (let f = 0; f < tris.length; f += 3) {
      const a = B.weld[tris[f]], b = B.weld[tris[f + 1]], c = B.weld[tris[f + 2]];
      nb.get(a).add(b).add(c); nb.get(b).add(a).add(c); nb.get(c).add(a).add(b);
    }
    const weight = (w) => (piece.smoothAt ? piece.smoothAt(w, B) : 1);
    const wt = new Map(wv.map((w) => [w, ring[w] === 0 ? 0 : weight(w)]));
    // Relax like a membrane held off the skin: smooth, then push anything that sank below
    // most of its own thickness back out, every pass. Hollows fill, peaks stay as contact.
    const floor = (w, p) => {
      let d = 0;
      for (let a = 0; a < 3; a++) d += (p[a] - pos.getComponent(w, a)) * B.normal[w * 3 + a];
      const min = Math.max(own[w] * 0.92, outer[w] > 0 ? outer[w] + GAP : 0) / B.unit;
      if (d < min) for (let a = 0; a < 3; a++) p[a] += B.normal[w * 3 + a] * (min - d);
      return Math.max(d, min);
    };
    for (let it = 0; it < iters; it++) {
      const next = new Map();
      for (const w of wv) {
        const k = wt.get(w); if (!k) { next.set(w, X.get(w)); continue; }
        const avg = [0, 0, 0]; let c = 0;
        for (const o of nb.get(w)) { const q = X.get(o); avg[0] += q[0]; avg[1] += q[1]; avg[2] += q[2]; c++; }
        const p = X.get(w).map((x, a) => x + (avg[a] / c - x) * 0.6 * k);
        floor(w, p); next.set(w, p);
      }
      for (const [w, p] of next) X.set(w, p);
    }
    for (const w of wv) off[w] = Math.max(off[w], floor(w, X.get(w)) * B.unit);
  }
  for (const v of verts) { const w = B.weld[v]; outer[w] = Math.max(outer[w], off[w]); }

  const cnt = verts.length;
  const P = new Float32Array(cnt * 3), N = new Float32Array(cnt * 3), SI = new Uint16Array(cnt * 4), SW = new Float32Array(cnt * 4);
  const PAT = new Float32Array(cnt * 2), KIND = new Float32Array(cnt), EDGE = new Float32Array(cnt), HGT = new Float32Array(cnt);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  verts.forEach((v, k) => {
    const w = B.weld[v], x = X.get(w);
    for (let a = 0; a < 3; a++) { P[k * 3 + a] = x[a]; N[k * 3 + a] = B.normal[v * 3 + a]; }
    for (let a = 0; a < 4; a++) { SI[k * 4 + a] = si.getComponent(v, a); SW[k * 4 + a] = sw.getComponent(v, a); }
    PAT[k * 2] = B.u[v]; PAT[k * 2 + 1] = B.v[v];
    KIND[k] = piece.kind(v, B);
    EDGE[k] = Math.min(ring[w], 2) / 2;
    HGT[k] = (pos.getY(v) - B.box.min.y) / B.H;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  geo.setAttribute('aPat', new THREE.BufferAttribute(PAT, 2));
  geo.setAttribute('aKind', new THREE.BufferAttribute(KIND, 1));
  geo.setAttribute('aEdge', new THREE.BufferAttribute(EDGE, 1));
  geo.setAttribute('aHgt', new THREE.BufferAttribute(HGT, 1));
  geo.setIndex(tris.map((v) => remap.get(v)));
  // Normals of the shell's own shape, shared across welded copies (no seams).
  const acc = new Map();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let f = 0; f < tris.length; f += 3) {
    const [a, b, c] = [tris[f], tris[f + 1], tris[f + 2]].map((v) => X.get(B.weld[v]));
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); fn.crossVectors(e1, e2);
    for (const v of [tris[f], tris[f + 1], tris[f + 2]]) { const w = B.weld[v]; const n = acc.get(w) || [0, 0, 0]; n[0] += fn.x; n[1] += fn.y; n[2] += fn.z; acc.set(w, n); }
  }
  verts.forEach((v, k) => { const n = acc.get(B.weld[v]); const l = Math.hypot(...n) || 1; N[k * 3] = n[0] / l; N[k * 3 + 1] = n[1] / l; N[k * 3 + 2] = n[2] / l; });
  return finish(geo);

  function finish(gg) {
    const mesh = new THREE.SkinnedMesh(gg, armourMaterial(piece, B));
    mesh.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.name = piece.id;
    mesh.userData.src = Int32Array.from(verts); mesh.userData.piece = piece; mesh.userData.ring = ring; mesh.userData.wcov = wcov;
    return mesh;
  }
}
