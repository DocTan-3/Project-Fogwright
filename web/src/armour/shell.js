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
  const uHide = { value: 0 }, uHideR = { value: 0 }, uHideL = { value: 0 };
  uHide.r = uHideR; // bits hidden on the right side only (a cyber arm)
  uHide.l = uHideL; // ... and on the left side only (a left cyber arm)
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uHide = uHide; sh.uniforms.uHideR = uHideR; sh.uniforms.uHideL = uHideL;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHideCode; attribute float aHideR; attribute float aHideL; uniform int uHide; uniform int uHideR; uniform int uHideL; varying float vHidden;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nint hc = int(aHideCode + 0.5);\nvHidden = float(((uHide >> hc) & 1) | (((uHideR >> hc) & 1) * int(aHideR + 0.5)) | (((uHideL >> hc) & 1) * int(aHideL + 0.5)));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHidden;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHidden > 0.5) discard;');
  };
  m.customProgramCacheKey = () => 'armour-body-rl';
  m.needsUpdate = true;
  m.userData.hide = uHide;
  return uHide;
}

// Build one shell. piece: { covers(i,B), offset(i,B), kind(i,B), rim, colors, flat }
// outer: per-welded-vertex outermost offset so far (updated in place).
export function buildShell(bodyMesh, piece, outer) {
  const B = analyseBody(bodyMesh);
  const g = bodyMesh.geometry, idx = g.index.array, n = B.n;
  // Coverage comes from a smooth field (positive = covered) where the piece has one, so its edges
  // can be cut straight along the zero line instead of following whole triangles.
  const F = new Float32Array(n), cov = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    F[i] = piece.field ? piece.field(i, B) : (piece.covers(i, B) ? 1 : -1);
    cov[i] = F[i] > 0 ? 1 : 0;
  }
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
    // A rolled lip along the cut: by distance to the cut line, so it runs as straight as the cut.
    if (piece.rim) o += piece.rim * Math.min(1, Math.max(0, 1 - F[v] / 0.012));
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
  // Helmets: the skull under them is hidden, so instead of following ears and brow they take a
  // smooth egg round the head (blended back to the body at the chin, the neck and the face opening).
  const egg = new Map(), eggPat = new Map();
  if (piece.slot === 'helmet') {
    const c = B.headBox.getCenter(new THREE.Vector3()), sz = B.headBox.getSize(new THREE.Vector3());
    const ra = sz.x * 0.5 * 0.95, rb = sz.y * 0.5, rc = sz.z * 0.5;
    const st = (x, a, b) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    // Directions come from a heavily smoothed copy of the head, so the ears (which fold back on
    // themselves) melt into the skull first instead of folding the shell.
    const S = new Map(wv.map((w) => [w, [0, 1, 2].map((a) => pos.getComponent(w, a))]));
    const nbr = new Map(wv.map((w) => [w, new Set()]));
    for (let f = 0; f < tris.length; f += 3) {
      const a = B.weld[tris[f]], b = B.weld[tris[f + 1]], cc = B.weld[tris[f + 2]];
      nbr.get(a).add(b).add(cc); nbr.get(b).add(a).add(cc); nbr.get(cc).add(a).add(b);
    }
    for (let it = 0; it < 40; it++) {
      const nx = new Map();
      for (const w of wv) {
        const q = [0, 0, 0]; let k = 0;
        for (const o of nbr.get(w)) { const r = S.get(o); q[0] += r[0]; q[1] += r[1]; q[2] += r[2]; k++; }
        const p = S.get(w); nx.set(w, k ? p.map((x, a) => x + (q[a] / k - x) * 0.7) : p);
      }
      for (const [w, p] of nx) S.set(w, p);
    }
    for (const w of wv) {
      const y = B.m[w * 3 + 1], z = B.m[w * 3 + 2];
      let k = st(y, B.chinY + 0.005, B.chinY + 0.05);
      if (piece.open) k *= 1 - st(z, c.z * B.unit - 0.01, B.faceZ - 0.01) * (1 - st(y, B.browY + 0.01, B.browY + 0.06));
      if (!k) continue;
      const p = S.get(w);
      const d = [p[0] - c.x, p[1] - c.y, p[2] - c.z], len = Math.hypot(...d) || 1, dir = d.map((x) => x / len);
      const r = 1 / Math.hypot(dir[0] / ra, dir[1] / rb, dir[2] / rc);
      const q = dir.map((x, a) => [c.x, c.y, c.z][a] + x * (r + off[w] / B.unit));
      X.set(w, X.get(w).map((x, a) => x + (q[a] - x) * k));
      egg.set(w, k);
    }
    // Iron out pleats (the folded ear still maps a few triangles backwards): relax on the egg,
    // then put each vertex back on the egg surface.
    const onEgg = (p, w) => {
      const d = [p[0] - c.x, p[1] - c.y, p[2] - c.z], len = Math.hypot(...d) || 1, dir = d.map((x) => x / len);
      const r = 1 / Math.hypot(dir[0] / ra, dir[1] / rb, dir[2] / rc) + off[w] / B.unit;
      return dir.map((x, a) => [c.x, c.y, c.z][a] + x * r);
    };
    // Thickness too: a lone thick vertex (an ear tip pushed out by its own offset) would poke out.
    for (let it = 0; it < 12; it++) {
      const no = new Map();
      for (const [w, k] of egg) {
        let q = 0, m = 0;
        for (const o of nbr.get(w)) { q += off[o]; m++; }
        if (m) no.set(w, Math.min(off[w], off[w] + (q / m - off[w]) * 0.7 * k));
      }
      for (const [w, o] of no) off[w] = o;
    }
    for (let it = 0; it < 30; it++) {
      const nx = new Map();
      for (const [w, k] of egg) {
        const q = [0, 0, 0]; let m = 0;
        for (const o of nbr.get(w)) { const r = X.get(o); q[0] += r[0]; q[1] += r[1]; q[2] += r[2]; m++; }
        if (!m) continue;
        // Full helmet: relax on the egg. Fading toward the face opening: relax less, no snap.
        const p = X.get(w).map((x, a) => x + (q[a] / m - x) * 0.5 * k), e = onEgg(p, w);
        nx.set(w, k > 0.999 ? e : p.map((x, a) => x + (e[a] - x) * k));
      }
      for (const [w, p] of nx) X.set(w, p);
    }
    // Paint from where the vertex now sits, so the visor slit and bands stay level.
    for (const [w, k] of egg) {
      const np = X.get(w);
      eggPat.set(w, [Math.atan2(np[0] - c.x, np[2] - c.z) * 0.1, B.v[w] + (np[1] - pos.getComponent(w, 1)) * B.unit * k]);
    }
  }
  const iters = piece.smooth || 0;
  if (iters) {
    const nb = new Map(wv.map((w) => [w, new Set()]));
    for (let f = 0; f < tris.length; f += 3) {
      const a = B.weld[tris[f]], b = B.weld[tris[f + 1]], c = B.weld[tris[f + 2]];
      nb.get(a).add(b).add(c); nb.get(b).add(a).add(c); nb.get(c).add(a).add(b);
    }
    const weight = (w) => (piece.smoothAt ? piece.smoothAt(w, B) : 1);
    const wt = new Map(wv.map((w) => [w, ring[w] === 0 ? 0 : weight(w) * (1 - (egg.get(w) || 0))]));
    // Relax like a membrane held off the skin: smooth, then push anything that sank below
    // most of its own thickness back out, every pass. Hollows fill, peaks stay as contact.
    const floor = (w, p) => {
      let d = 0;
      for (let a = 0; a < 3; a++) d += (p[a] - pos.getComponent(w, a)) * B.normal[w * 3 + a];
      const min = Math.max(own[w] * 0.92, outer[w] > 0 ? outer[w] + GAP : 0) / B.unit - (egg.get(w) || 0) * 1e3;
      if (d < min) for (let a = 0; a < 3; a++) p[a] += B.normal[w * 3 + a] * (min - d);
      return Math.max(d, min);
    };
    for (let it = 0; it < iters; it++) {
      const next = new Map();
      for (const w of wv) {
        const k = wt.get(w); if (!k) { next.set(w, X.get(w)); continue; }
        const avg = [0, 0, 0]; let c = 0;
        for (const o of nb.get(w)) { const q = X.get(o); avg[0] += q[0]; avg[1] += q[1]; avg[2] += q[2]; c++; }
        // Move only along the skin normal: sliding sideways would drag the painted pattern
        // into zigzags. The shell still relaxes, since height differences are what it smooths.
        const x0 = X.get(w); let dn = 0;
        for (let a = 0; a < 3; a++) dn += (avg[a] / c - x0[a]) * B.normal[w * 3 + a];
        const p = x0.map((x, a) => x + B.normal[w * 3 + a] * dn * 0.6 * k);
        floor(w, p); next.set(w, p);
      }
      for (const [w, p] of next) X.set(w, p);
    }
    for (const w of wv) if (!egg.get(w)) off[w] = Math.max(off[w], floor(w, X.get(w)) * B.unit);
  }
  for (const v of verts) { const w = B.weld[v]; outer[w] = Math.max(outer[w], off[w]); }

  // Shell normals from its own shape, shared across welded copies (no seams).
  const acc = new Map();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let f = 0; f < tris.length; f += 3) {
    const [a, b, c] = [tris[f], tris[f + 1], tris[f + 2]].map((v) => X.get(B.weld[v]));
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); fn.crossVectors(e1, e2);
    for (const v of [tris[f], tris[f + 1], tris[f + 2]]) { const w = B.weld[v]; const nn = acc.get(w) || [0, 0, 0]; nn[0] += fn.x; nn[1] += fn.y; nn[2] += fn.z; acc.set(w, nn); }
  }
  // One record per shell vertex; cut vertices are appended as the edges are sliced.
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const V = verts.map((v) => {
    const w = B.weld[v], nn = acc.get(w), l = Math.hypot(...nn) || 1;
    let k = piece.kind(v, B); if (!Array.isArray(k)) k = [1, k, k];
    const skin = new Map();
    // Helmet parts on the egg ride the head bone rigidly (mixed weights would warp a moved shell).
    const ek = egg.get(w) || 0;
    for (let c = 0; c < 4; c++) { const wt = sw.getComponent(v, c) * (1 - ek); if (wt > 0) skin.set(si.getComponent(v, c), (skin.get(si.getComponent(v, c)) || 0) + wt); }
    if (ek) skin.set(6, (skin.get(6) || 0) + ek);
    const pat = eggPat.get(w) || [B.u[v], B.v[v]];
    return { src: v, f: F[v], p: X.get(w), n: [nn[0] / l, nn[1] / l, nn[2] / l], skin, pat, kf: k[0], ka: k[1], kb: k[2], edge: Math.min(1, Math.max(0, F[v] / 0.012)), h: (pos.getY(v) - B.box.min.y) / B.H };
  });
  const lerp = (a, b, t) => a + (b - a) * t;
  const cut = new Map();
  function cutVertex(ia, ib) {
    const key = ia < ib ? ia + ',' + ib : ib + ',' + ia;
    if (cut.has(key)) return cut.get(key);
    const A = V[ia], Bv = V[ib], t = A.f / (A.f - Bv.f), inside = A.f > 0 ? A : Bv;
    const skin = new Map();
    for (const [bn, wt] of A.skin) skin.set(bn, wt * (1 - t));
    for (const [bn, wt] of Bv.skin) skin.set(bn, (skin.get(bn) || 0) + wt * t);
    const nn = [0, 1, 2].map((a) => lerp(A.n[a], Bv.n[a], t)), l = Math.hypot(...nn) || 1;
    V.push({ src: inside.src, f: 0, p: [0, 1, 2].map((a) => lerp(A.p[a], Bv.p[a], t)), n: nn.map((x) => x / l), skin,
      pat: [lerp(A.pat[0], Bv.pat[0], t), lerp(A.pat[1], Bv.pat[1], t)], kf: lerp(A.kf, Bv.kf, t), ka: inside.ka, kb: inside.kb, edge: 0, h: lerp(A.h, Bv.h, t) });
    cut.set(key, V.length - 1);
    return V.length - 1;
  }
  // Slice every triangle against the field's zero line (keep the covered side).
  const out = [];
  for (let f = 0; f < tris.length; f += 3) {
    const ids = [remap.get(tris[f]), remap.get(tris[f + 1]), remap.get(tris[f + 2])];
    const inn = ids.map((i) => V[i].f > 0);
    const nIn = inn.filter(Boolean).length;
    if (nIn === 3) { out.push(...ids); continue; }
    if (nIn === 0) continue;
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const a = ids[k], b = ids[(k + 1) % 3];
      if (inn[k]) poly.push(a);
      if (inn[k] !== inn[(k + 1) % 3]) poly.push(cutVertex(a, b));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
  }
  // Open helmets: drop head triangles that face into the head (eye-socket and mouth linings), which otherwise show as black wedges.
  if (piece.open && B.headC) {
    const hc = B.headC, keep = [];
    for (let k = 0; k < out.length; k += 3) {
      let inward = 0;
      for (let a = 0; a < 3; a++) { const v = V[out[k + a]]; if (v.p[1] > B.chinY + 0.02 && v.p[1] < B.browY + 0.03 && v.p[2] > hc.z && (v.p[0] - hc.x) * v.n[0] + (v.p[1] - hc.y) * v.n[1] + (v.p[2] - hc.z) * v.n[2] < 0) inward++; }
      if (inward < 3) keep.push(out[k], out[k + 1], out[k + 2]);
    }
    out.length = 0; out.push(...keep);
  }
  const cnt = V.length;
  const P = new Float32Array(cnt * 3), N = new Float32Array(cnt * 3), SI = new Uint16Array(cnt * 4), SW = new Float32Array(cnt * 4);
  const PAT = new Float32Array(cnt * 2), KA = new Float32Array(cnt), KB = new Float32Array(cnt), KF = new Float32Array(cnt), EDGE = new Float32Array(cnt), HGT = new Float32Array(cnt);
  V.forEach((r, k) => {
    for (let a = 0; a < 3; a++) { P[k * 3 + a] = r.p[a]; N[k * 3 + a] = r.n[a]; }
    const top = [...r.skin].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((q, x) => q + x[1], 0) || 1;
    top.forEach(([bn, wt], c) => { SI[k * 4 + c] = bn; SW[k * 4 + c] = wt / tot; });
    PAT[k * 2] = r.pat[0]; PAT[k * 2 + 1] = r.pat[1];
    KA[k] = r.ka; KB[k] = r.kb; KF[k] = r.kf; EDGE[k] = r.edge; HGT[k] = r.h;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  geo.setAttribute('aPat', new THREE.BufferAttribute(PAT, 2));
  geo.setAttribute('aKind', new THREE.BufferAttribute(KA, 1));
  geo.setAttribute('aKind2', new THREE.BufferAttribute(KB, 1));
  geo.setAttribute('aKf', new THREE.BufferAttribute(KF, 1));
  geo.setAttribute('aEdge', new THREE.BufferAttribute(EDGE, 1));
  geo.setAttribute('aHgt', new THREE.BufferAttribute(HGT, 1));
  geo.setIndex(out);
  const srcs = Int32Array.from(V.map((r) => r.src));
  return finish(geo);

  function finish(gg) {
    const mesh = new THREE.SkinnedMesh(gg, armourMaterial(piece, B));
    mesh.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.name = piece.id;
    mesh.userData.src = srcs; mesh.userData.piece = piece; mesh.userData.ring = ring; mesh.userData.wcov = wcov;
    return mesh;
  }
}
