// Shared bits for hand-built weapon models: materials, lofted blade/barrel shapes, wrapped grips, rivets.
import * as THREE from 'three';
import { steel, greyWood, cloth } from '../textures.js';

let M = null;
export function mats() {
  if (M) return M;
  const lam = (o) => new THREE.MeshLambertMaterial(o);
  M = {
    steel: lam({ map: steel(40), color: 0xe6e9ec }),
    darkSteel: lam({ map: steel(44), color: 0x8c9095 }),
    iron: lam({ map: steel(41), color: 0xa4a09c }),       // fittings: darker, rustier
    blackIron: lam({ map: steel(42), color: 0x625c56 }),
    brass: lam({ map: steel(43), color: 0x8a6a38 }),
    wood: lam({ map: greyWood(51), color: 0xb8946a }),
    darkWood: lam({ map: greyWood(52), color: 0x80603f }),
    leather: lam({ map: cloth(24), color: 0x4a3426 }),
    leatherDark: lam({ map: cloth(25), color: 0x2c211a }),
    cord: lam({ color: 0x7a6c54 }),
    feather: lam({ color: 0xb8ac98, side: THREE.DoubleSide }),
    string: new THREE.LineBasicMaterial({ color: 0xd8cfb8 }),
  };
  return M;
}
export const shadow = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); return g; };

// Loft rings of points (each ring: array of [x, y] in the cross-section plane) along an axis.
// stations: [{ s: position along the axis, ring: [[x,y]...] }]; rings need the same point count.
// axis: 'y' (default) or 'z'. Closed with caps at both ends. Flat shaded.
export function loft(stations, mat, axis = 'y', uvScale = 1) {
  const pos = [], uv = [], idx = [], n = stations[0].ring.length;
  stations.forEach((st, i) => st.ring.forEach(([a, b], k) => {
    if (axis === 'y') pos.push(a, st.s, b); else pos.push(a, b, st.s);
    uv.push(k / n * uvScale, st.s * uvScale * 2);
  }));
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < n; k++) {
    const a = i * n + k, b = i * n + (k + 1) % n, c = a + n, d = b + n;
    if (axis === 'y') idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const cap = (i, flip) => { const c0 = pos.length / 3, ring = stations[i].ring;
    let cx = 0, cy = 0; ring.forEach(([a, b]) => { cx += a / n; cy += b / n; });
    if (axis === 'y') pos.push(cx, stations[i].s, cy); else pos.push(cx, cy, stations[i].s); uv.push(0.5, 0.5);
    for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n; const f = flip !== (axis === 'z'); idx.push(c0, f ? a : b, f ? b : a); } };
  cap(0, true); cap(stations.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return new THREE.Mesh(flat, mat);
}
// Regular polygon ring (rx by ry, n sides).
export const ngon = (rx, ry = rx, n = 8, rot = 0) => Array.from({ length: n }, (_, k) => { const a = rot + (k / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * ry]; });

// Faceted lathe (profile: [[radius, y]...], bottom to top) as a mesh.
export function lathe(profile, mat, seg = 8) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  return new THREE.Mesh(f, mat);
}
// Cylinder from point a to point b.
export function rod(a, b, r, mat, seg = 6, r2 = r) {
  const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, d.length(), seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
// Small rivet heads at the given points.
export function rivets(pts, mat, r = 0.006) { const g = new THREE.Group(); for (const p of pts) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 5, 3), mat); m.position.set(...p); g.add(m); } return g; }
// Cord or leather binding: n tight turns around a vertical stretch of grip.
export function binding(y0, y1, r, mat, turns = 6, tube = 0.0035) {
  const g = new THREE.Group();
  for (let i = 0; i < turns; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 4, 10), mat); t.rotation.x = Math.PI / 2; t.position.y = y0 + (y1 - y0) * (i / (turns - 1)); g.add(t); }
  return g;
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Sweep a cross-section along a curve lying in the YZ plane. width = size along X, thick = size
// in the curve's normal direction; both are functions of u in 0..1. Flat shaded, ends capped.
export function sweep(curve, width, thick, mat, seg = 20, sect = [[-1, 0], [-0.6, 0.8], [0.6, 0.8], [1, 0], [0.6, -0.8], [-0.6, -0.8]]) {
  const stations = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = curve.getPoint(u), tg = curve.getTangent(u);
    const nrm = V(0, -tg.z, tg.y).normalize(); // perpendicular to the tangent, in the YZ plane
    const w = width(u), t = thick(u);
    stations.push(sect.map(([a, b]) => V(a * w, 0, 0).addScaledVector(nrm, b * t).add(p)));
  }
  const pos = [], idx = [], n = sect.length;
  stations.forEach((r) => r.forEach((q) => pos.push(q.x, q.y, q.z)));
  for (let i = 0; i < seg; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  for (const [i, flip] of [[0, true], [seg, false]]) { const c0 = pos.length / 3, cc = V(0, 0, 0); stations[i].forEach((q) => cc.add(q)); cc.multiplyScalar(1 / n); pos.push(cc.x, cc.y, cc.z);
    for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n; idx.push(c0, flip ? a : b, flip ? b : a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(f.attributes.position.count * 2).map((_, i) => ((i * 0.37) % 1)), 2));
  f.computeVertexNormals();
  return new THREE.Mesh(f, mat);
}
