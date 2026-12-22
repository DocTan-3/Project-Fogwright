// Shared helpers for the 3D models: seeded noise, geometry building blocks and merging with baked vertex colours.
// Model convention everywhere: 1 unit = 1 tile = 1 metre, y is up, a model faces +Z, its origin is on the ground.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function hash2(ix, iy, sd = 0) { let h = (sd ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function noise2(x, y, sd = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, sd), b = hash2(ix + 1, iy, sd), c = hash2(ix, iy + 1, sd), d = hash2(ix + 1, iy + 1, sd);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
export const fbm2 = (x, y, sd = 0) => noise2(x, y, sd) * 0.55 + noise2(x * 2.1, y * 2.1, sd + 7) * 0.3 + noise2(x * 4.3, y * 4.3, sd + 13) * 0.15;
export function noise3(x, y, z, sd = 0) { const k = Math.floor(z), f = z - k, s = f * f * (3 - 2 * f); return noise2(x, y, sd + k * 101) * (1 - s) + noise2(x, y, sd + (k + 1) * 101) * s; }

// A colour as linear rgb, optionally shaded per vertex by fn(x, y, z, nx, ny, nz) -> multiplier.
export function paint(geo, color, fn = null) {
  const g = geo.index ? geo : geo, p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(color), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = fn ? fn(p.getX(i), p.getY(i), p.getZ(i), n?.getX(i), n?.getY(i), n?.getZ(i)) : 1;
    if (typeof k === 'number') { out[i * 3] = c.r * k; out[i * 3 + 1] = c.g * k; out[i * 3 + 2] = c.b * k; } else { out[i * 3] = k.r; out[i * 3 + 1] = k.g; out[i * 3 + 2] = k.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}
// Merge painted parts into one geometry (one draw call). Everything is brought to position+normal+color, non-indexed.
export function merge(parts) {
  const list = parts.filter(Boolean).map((g) => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k);
    if (!q.attributes.color) paint(q, '#ffffff');
    return q;
  });
  return mergeGeometries(list, false);
}
export const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)); m.setPosition(x, y, z); return geo.applyMatrix4(m); };
export const mirrorX = (geo) => { // a mirrored copy (left/right pairs), with the winding fixed
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()), p = g.attributes.position;
  for (const k of ['position', 'normal']) { const a = g.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], s = a.itemSize, t = new Array(s); for (let i = 0; i < p.count; i += 3) for (let j = 0; j < s; j++) { const u = a.array[(i + 1) * s + j]; a.array[(i + 1) * s + j] = a.array[(i + 2) * s + j]; a.array[(i + 2) * s + j] = u; } }
  return g;
};

// A box with real chamfered edges (the edge catches light, so plates read as plates). w,h,d full sizes.
export function chamferBox(w, h, d, c = 0.01) {
  c = Math.min(c, w / 2.01, h / 2.01, d / 2.01);
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c); s.lineTo(x - c, y); s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c); s.closePath();
  return extrude(s, d, c);
}
// Extrude a 2D shape (x,y) by total depth d along z, centred, with a chamfered rim.
export function extrude(shape, d, c = 0.01, curve = 6) {
  c = Math.min(c, d / 2.01);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * c, bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1, curveSegments: curve });
  g.translate(0, 0, -(d - 2 * c) / 2);
  return g;
}
export function poly(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
export const cyl = (r1, r2, len, seg = 12, open = false) => new THREE.CylinderGeometry(r1, r2, len, seg, 1, open);
export const zcyl = (r1, r2, len, seg = 12) => cyl(r1, r2, len, seg).rotateX(Math.PI / 2); // r1 at +z

// A smooth body made of rings along a spine: rings = [{ p:[x,y,z], rx, ry, tilt? }], closed at both ends.
// The cross section is a superellipse; `ex` < 2 gives a boxier shape, fn(angle, t) scales the radius.
export function loft(rings, seg = 14, fn = null, ex = 2) {
  const pos = [], idx = [], R = rings.length;
  const pts = rings.map((r) => new THREE.Vector3(...r.p));
  for (let i = 0; i < R; i++) {
    const t = new THREE.Vector3().subVectors(pts[Math.min(R - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    const side = new THREE.Vector3(1, 0, 0); side.addScaledVector(t, -side.dot(t)).normalize();
    if (rings[i].side) side.set(...rings[i].side).normalize();
    const up = new THREE.Vector3().crossVectors(t, side).normalize();
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), k = fn ? fn(a, i / (R - 1), i) : 1;
      const cx = Math.sign(ca) * Math.abs(ca) ** (2 / ex), cy = Math.sign(sa) * Math.abs(sa) ** (2 / ex);
      const v = pts[i].clone().addScaledVector(side, cx * rings[i].rx * k).addScaledVector(up, cy * rings[i].ry * k);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  const s0 = pos.length / 3; pos.push(...pts[0].toArray()); const s1 = s0 + 1; pos.push(...pts[R - 1].toArray());
  for (let j = 0; j < seg; j++) { idx.push(s0, (j + 1) % seg, j); idx.push(s1, (R - 1) * seg + j, (R - 1) * seg + (j + 1) % seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// A tapered tube through points: radii one per point.
export function tube(points, radii, seg = 8) {
  const up = new THREE.Vector3(...points[0]), end = new THREE.Vector3(...points[points.length - 1]);
  const dir = end.sub(up).normalize(), side = Math.abs(dir.x) > 0.8 ? [0, 0, 1] : [1, 0, 0];
  return loft(points.map((p, i) => { const s = new THREE.Vector3(...side); const a = new THREE.Vector3(...points[Math.max(0, i - 1)]), b = new THREE.Vector3(...points[Math.min(points.length - 1, i + 1)]); const t = b.sub(a).normalize(); s.addScaledVector(t, -s.dot(t)); return { p, rx: radii[i], ry: radii[i], side: s.toArray() }; }), seg);
}
export function displace(geo, fn) { const p = geo.attributes.position, n = geo.attributes.normal; for (let i = 0; i < p.count; i++) { const d = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d); } geo.computeVertexNormals(); return geo; }
export function rock(seed, detail = 2) { // a cut, faceted boulder of about radius 1
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')); g.computeVertexNormals();
  const r = rng(seed), planes = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4 + r() * 0.8, up = i < 3 ? 0.9 + r() * 0.5 : (r() - 0.45) * 0.7, v = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize(); return [v, 0.44 + r() * 0.34]; });
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of planes) { const q = v.dot(n); if (q > d) v.addScaledVector(n, d - q); } v.multiplyScalar(1.12 + noise3(v.x * 3 + 9, v.y * 3 + 9, v.z * 3 + 9, seed) * 0.14); p.setXYZ(i, v.x, v.y, v.z); }
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
