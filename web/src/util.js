// Small shared helpers: seeded random, UV projection, geometry jitter.
import * as THREE from 'three';

// Mulberry32: tiny seeded RNG so every build of the scene looks the same.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const R = rng(7);
export const rr = (a, b) => a + (b - a) * R();
export const pick = (arr) => arr[Math.floor(R() * arr.length)];

// Box-project UVs in the geometry's local space so textures keep a real-world
// scale (one texture repeat = `size` metres) on any shape, however stretched.
export function projUV(geo, size = 2, ox = 0, oy = 0) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / size + ox; uv[i * 2 + 1] = v / size + oy;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// Nudge vertices so code-built shapes lose their ruler-straight look.
// Vertices that share a position move together, so no cracks open.
export function jitter(geo, amt = 0.03, seed = 3) {
  const r = rng(seed);
  const p = geo.attributes.position;
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [(r() - .5) * amt, (r() - .5) * amt, (r() - .5) * amt]);
    const d = map.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// Box with real-world UVs, optionally jittered. Returns a Mesh.
export function box(w, h, d, mat, { uv = 2, jit = 0, seg = 1, seed = 1 } = {}) {
  let g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  if (jit) g = jitter(g, jit, seed);
  g = projUV(g, uv, R(), R());
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function place(obj, x, y, z, ry = 0) {
  obj.position.set(x, y, z); obj.rotation.y = ry; return obj;
}

export function shadowed(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}
