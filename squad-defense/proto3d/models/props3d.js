// Everything standing on the ground: boulders, termite mounds, resin spires, the big carcass, husks, burrows,
// rubble and ruin walls. Every solid prop covers exactly the tiles the simulation blocks (map.props solid, WALL tiles).
// References: cathedral termite mounds (fluted, buttressed), cicada exuviae (split shells), rhinoceros beetle
// elytra, whale-rib arches, and broken precast concrete with bent rebar.
import * as THREE from 'three';
import { WALL, FS } from '../../src/map.js';
import { at, chamferBox, cyl, displace, fbm2, hash2, loft, merge, mirrorX, noise3, paint, rng, rock, tube } from './util3d.js';
import { groundMaterial } from './terrain3d.js';

const TAU = Math.PI * 2;
const grad = (lo, hi, top) => { const a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(); return (x, y) => c.copy(a).lerp(b, Math.min(1, Math.max(0, y / top))).clone(); };

function mound(seed) { // unit footprint: radius 0.5 at the base, about 1.45 tall; scaled per site
  const r = rng(seed), parts = [], stem = (x, z, R, H, lx, lz, k) => {
    const fl = 7 + Math.floor(r() * 3), ph = r() * 6, rings = [];
    for (let i = 0; i <= 11; i++) { const t = i / 11, rad = R * (1.0 - 0.72 * t ** 0.75) * (1 + 0.05 * Math.sin(t * 17 + ph)); rings.push({ p: [x + lx * t * t, -0.05 + H * t, z + lz * t * t], rx: rad, ry: rad }); }
    const g = loft(rings, 30, (a, t) => 1 + (0.15 * (1 - t * 0.6)) * (Math.abs(Math.cos((a * fl) / 2 + ph + t * 0.8)) * 2 - 1) + (fbm2(a * 3 + ph, t * 6, seed) - 0.5) * 0.16);
    const lo = new THREE.Color('#7c5538'), hi = new THREE.Color('#d0a676');
    parts.push(paint(g, '#fff', (px, py, pz) => { const a = Math.atan2(pz - z, px - x), groove = Math.abs(Math.cos((a * fl) / 2 + ph)); return lo.clone().lerp(hi, Math.min(1, 0.2 + (py / H) * 0.6 + (groove - 0.5) * 0.35)); }));
    if (k) parts.push(paint(at(cyl(R * 0.2, R * 0.12, 0.06, 10), x + lx, H - 0.075, z + lz), '#1c110b'));
  };
  stem(0, 0, 0.42, 1.45, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12, true);
  const n = 4 + Math.floor(r() * 2); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r() * 0.7, d = 0.27 + r() * 0.05; stem(Math.cos(a) * d, Math.sin(a) * d, 0.2 + r() * 0.05, 0.55 + r() * 0.5, -Math.cos(a) * 0.05, -Math.sin(a) * 0.05, r() < 0.6); }
  return merge(parts);
}
function spire(seed) { // a hooked blade of hardened resin on a flared root
  const r = rng(seed), H = 3.1 + r() * 0.6, bend = 0.5 + r() * 0.35, rings = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22, w = 0.46 * (1 - t) ** 0.8 + 0.012 + 0.1 * Math.max(0, 0.12 - t) / 0.12; rings.push({ p: [bend * t * t * 0.9, -0.1 + H * t, Math.sin(t * 3) * 0.08], rx: w * 0.86, ry: w * 0.98 }); }
  const g = loft(rings, 18, (a, t, i) => (i % 3 === 0 ? 1.07 : i % 3 === 1 ? 0.97 : 0.93) + 0.07 * Math.cos(a * 5 + t * 4)), c = grad('#3a1d12', '#a4622c', H * 0.95);
  const parts = [paint(g, '#fff', (x, y, z) => c(x, y))];
  for (let i = 0; i < 6; i++) { const a = r() * TAU, y = 0.05; parts.push(paint(tube([[Math.cos(a) * 0.3, 0.42 + r() * 0.25, Math.sin(a) * 0.3], [Math.cos(a) * 0.46, 0.14, Math.sin(a) * 0.46], [Math.cos(a) * 0.62, -0.06, Math.sin(a) * 0.62]], [0.1, 0.085, 0.03], 7), '#4a2817')); }
  return merge(parts);
}
function carapace() { // a dead giant, 2 x 2 tiles: ribbed wing cases sprung open along the back, neck shield, horned head on the ground
  const parts = [], lo = new THREE.Color('#1d0f0b'), hi = new THREE.Color('#6e3a24'), dust = new THREE.Color('#a08064');
  const shade = (k = 1) => (x, y, z, nx, ny) => lo.clone().lerp(hi, Math.min(1, Math.max(0, y / 1.4)) * (0.65 + 0.35 * noise3(x * 4, y * 4, z * 4))).multiplyScalar(k).lerp(dust, Math.max(0, ny - 0.55) * 0.7 * noise3(x * 2.3, 1, z * 2.3));
  for (const side of [-1, 1]) {
    const rings = []; for (let i = 0; i <= 26; i++) { const t = i / 26, w = Math.sin(Math.PI * (0.13 + t * 0.85)) ** 0.55; rings.push({ p: [side * 0.45 * w, 0.3 + 0.32 * w, -1.05 + 1.95 * t], rx: 0.53 * w + 0.02, ry: 0.8 * w + 0.02 }); }
    const g = loft(rings, 60, (a) => 1 - 0.045 * Math.max(0, Math.cos(a * 12)) ** 3);
    parts.push(paint(at(g, side * 0.03, 0.02, 0, 0, side * 0.07, side * -0.1), '#fff', shade()));
    // the soft body under the shell, banded, showing in the split
    parts.push(paint(tube([[side * 0.62, 0.32, 0.7], [side * 1.0, 0.62, 0.86], [side * 1.18, 0.1, 1.1], [side * 1.2, 0.0, 1.32]], [0.13, 0.1, 0.06, 0.02], 8), '#38190f'));
    parts.push(paint(tube([[side * 0.8, 0.34, 0.0], [side * 1.22, 0.7, 0.04], [side * 1.44, 0.08, -0.06], [side * 1.6, -0.02, -0.16]], [0.13, 0.1, 0.06, 0.02], 8), '#38190f'));
    parts.push(paint(tube([[side * 0.72, 0.34, -0.55], [side * 1.12, 0.64, -0.8], [side * 1.3, 0.06, -1.1], [side * 1.36, -0.02, -1.3]], [0.13, 0.1, 0.055, 0.02], 8), '#38190f'));
  }
  for (let i = 0; i < 8; i++) { const t = i / 7, w = Math.sin(Math.PI * (0.16 + t * 0.78)); parts.push(paint(at(new THREE.SphereGeometry(1, 14, 8).scale(0.26, 0.2, 0.15), 0, 0.42 + 0.62 * w, -0.86 + 1.6 * t), i % 2 ? '#5b4a2a' : '#43361f')); }
  // neck shield: a broad flanged plate with a raised rim, then the head and its two horns
  const sh = loft([[-0.08, 0.86, 0.62], [0.0, 0.98, 0.72], [0.12, 0.96, 0.7], [0.34, 0.8, 0.56], [0.5, 0.62, 0.42], [0.54, 0.4, 0.28]].map(([z, w, h]) => ({ p: [0, 0.34, 0.86 + z], rx: w, ry: h })), 40, (a, t) => 1 + 0.03 * Math.cos(a * 6) * (1 - t));
  parts.push(paint(sh, '#fff', shade(1.12)));
  parts.push(paint(at(loft([[0, 0.3], [0.14, 0.36], [0.3, 0.3], [0.42, 0.14]].map(([z, w]) => ({ p: [0, 0.24 - z * 0.12, 1.34 + z], rx: w, ry: w * 0.72 })), 18), 0, 0, 0), '#fff', shade(1.3)));
  const horn = (pts, rad) => { const top = new THREE.Color('#cdbd97'), bt = new THREE.Color('#2a150e'), z0 = pts[0][2], z1 = pts[pts.length - 1][2]; return paint(tube(pts, rad, 10), '#fff', (x, y, z) => bt.clone().lerp(top, Math.min(1, Math.max(0, (z - z0) / (z1 - z0))) ** 1.4)); };
  parts.push(horn([[0, 0.92, 1.0], [0, 1.16, 1.3], [0, 1.2, 1.62], [0, 1.08, 1.95], [0, 0.9, 2.16]], [0.2, 0.14, 0.1, 0.06, 0.012]));
  parts.push(horn([[0, 0.36, 1.6], [0, 0.42, 1.86], [0, 0.6, 2.06], [0, 0.82, 2.14]], [0.13, 0.1, 0.07, 0.012]));
  return merge(parts);
}
function rib(seed) { // one arched pair of ribs, bone, joined to a vertebra lying in the dirt
  const r = rng(seed), H = 1.75 + r() * 0.3, side = (s) => { const pts = [], rad = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * 2.35; pts.push([s * (0.1 + Math.sin(a) * 1.02), 0.12 + (1 - Math.cos(a)) * 0.5 * H * 1.12, (r() - 0.5) * 0.02 + t * 0.15]); rad.push(0.085 * (1 - t * 0.72) + 0.008); } return tube(pts, rad, 8); };
  const bone = (g) => paint(g, '#fff', (x, y, z) => new THREE.Color('#a08d6b').lerp(new THREE.Color('#e4d8b8'), Math.min(1, 0.25 + y * 0.35 + noise3(x * 6, y * 6, z * 6) * 0.3)));
  return merge([bone(side(1)), bone(side(-1)), bone(at(displace(new THREE.SphereGeometry(0.2, 10, 8), (x, y, z) => (noise3(x * 9 + 5, y * 9 + 5, z * 9 + 5) - 0.5) * 0.08), 0, 0.08, 0)), bone(at(chamferBox(0.07, 0.42, 0.13, 0.02), 0, 0.26, -0.02, 0.35))]);
}
function husk(seed) { // a shed skin, split down the back, legs still gripping the ground
  const parts = [], c = grad('#7a4a18', '#e0a548', 0.24);
  const body = (s) => loft([[-0.3, 0.03, 0.05], [-0.2, 0.09, 0.1], [-0.02, 0.105, 0.13], [0.1, 0.09, 0.12], [0.2, 0.085, 0.1], [0.29, 0.03, 0.06]].map(([z, w, y]) => ({ p: [s * (0.035 + w * 0.34), y, z], rx: w * 0.62, ry: w })), 12, (a, t) => 1 + 0.05 * Math.cos(t * 40));
  for (const s of [-1, 1]) { parts.push(paint(body(s), '#fff', c)); for (let i = 0; i < 3; i++) { const z = 0.16 - i * 0.12, f = 0.12 - i * 0.12; parts.push(paint(tube([[s * 0.07, 0.09, z], [s * 0.2, 0.17, z + f * 0.6], [s * 0.3, 0, z + f * 1.5]], [0.018, 0.014, 0.006], 5), '#9a6424')); } }
  parts.push(paint(at(chamferBox(0.03, 0.02, 0.3, 0.006), 0, 0.17, -0.02), '#21120a'));
  return merge(parts);
}
function burrow(seed) { // a collar of spat-out soil pellets round a dark throat
  const r = rng(seed), parts = [];
  parts.push(paint(loft([[0.52, -0.05], [0.4, 0.05], [0.29, 0.13], [0.2, 0.12]].map(([R, y]) => ({ p: [0, y, 0], rx: R, ry: R })), 20, (a, t) => 1 + (fbm2(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + t * 2, seed) - 0.5) * 0.25), '#7b5a41'));
  parts.push(paint(at(cyl(0.19, 0.15, 0.03, 16), 0, 0.123, 0), '#0e0806'));
  for (let i = 0; i < 30; i++) { const a = r() * TAU, d = 0.2 + r() * 0.3, s = 0.03 + r() * 0.045; parts.push(paint(at(new THREE.IcosahedronGeometry(s, 0), Math.cos(a) * d, 0.15 - Math.max(0, d - 0.2) * 0.42, Math.sin(a) * d, r() * 3, r() * 3), r() < 0.5 ? '#9c7856' : '#6d4f39')); }
  return merge(parts);
}
function bones(seed) { // a horned skull and two long bones
  const r = rng(seed), b = (g) => paint(g, '#fff', (x, y, z) => new THREE.Color('#93815f').lerp(new THREE.Color('#e2d6b6'), Math.min(1, 0.3 + y * 1.6 + noise3(x * 9, y * 9, z * 9) * 0.3))), parts = [];
  parts.push(b(loft([[-0.22, 0.05, 0.1], [-0.12, 0.13, 0.12], [0.02, 0.14, 0.12], [0.16, 0.085, 0.08], [0.32, 0.06, 0.05], [0.37, 0.03, 0.04]].map(([z, w, y]) => ({ p: [0, y, z], rx: w, ry: w * 0.82 })), 14)));
  for (const s of [-1, 1]) { parts.push(b(tube([[s * 0.1, 0.17, -0.08], [s * 0.26, 0.27, -0.12], [s * 0.38, 0.23, 0.02], [s * 0.42, 0.16, 0.14]], [0.04, 0.032, 0.02, 0.005], 7))); parts.push(paint(at(new THREE.SphereGeometry(0.045, 8, 6), s * 0.095, 0.135, 0.07), '#1a100b')); }
  for (let i = 0; i < 2; i++) { const g = merge([b(cyl(0.028, 0.032, 0.55, 8)), b(at(new THREE.SphereGeometry(0.052, 8, 6), 0.02, 0.28, 0)), b(at(new THREE.SphereGeometry(0.052, 8, 6), -0.03, 0.27, 0.02)), b(at(new THREE.SphereGeometry(0.055, 8, 6), 0, -0.28, 0))]); parts.push(at(g, 0.45 + r() * 0.25, 0.045, (r() - 0.5) * 0.9 + i * 0.3, Math.PI / 2, 0, r() * 3)); }
  return merge(parts);
}
function wallBlock(seed) { // one tile of ruined precast wall: plinth, stacked courses, a broken top with bent rebar
  const r = rng(seed), parts = [], conc = (k) => { const c = new THREE.Color('#8b857a').multiplyScalar(k); return (x, y, z) => c.clone().multiplyScalar(0.72 + 0.28 * Math.min(1, y / 0.7) + (noise3(x * 5, y * 3, z * 5, seed) - 0.5) * 0.22); };
  parts.push(paint(at(chamferBox(1.0, 0.62, 0.96, 0.05), 0, -0.02, 0), '#fff', conc(0.82)));
  const n = 3 + Math.floor(r() * 2); let y = 0.29;
  for (let i = 0; i < n; i++) { const hh = 0.38; parts.push(paint(at(chamferBox(0.995, hh - 0.015, 0.74, 0.028), 0, y + hh / 2, 0), '#fff', conc(0.92 + r() * 0.16))); parts.push(paint(at(chamferBox(0.98, 0.03, 0.68, 0.004), 0, y, 0), '#3d382f')); y += hh; }
  // broken crown: chunks of different height
  let x = -0.5; while (x < 0.46) { const w = Math.min(0.5 - x, 0.2 + r() * 0.22), hh = 0.06 + r() * 0.42, g = chamferBox(w, hh + 0.1, 0.66 + r() * 0.06, 0.03); const p = g.attributes.position, sl = (r() - 0.5) * 0.9, sz = (r() - 0.5) * 0.5; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, Math.max(-0.02, p.getY(i) + p.getX(i) * sl + p.getZ(i) * sz)); g.computeVertexNormals(); parts.push(paint(at(g, x + w / 2, y + hh / 2 - 0.05, 0), '#fff', conc(0.98))); x += w; }
  for (let i = 0; i < 3; i++) { const bx = -0.35 + r() * 0.7, bz = (r() - 0.5) * 0.4, b = (r() - 0.5) * 0.5, top = y + 0.24 + r() * 0.2; parts.push(paint(tube([[bx, y - 0.1, bz], [bx, y + 0.18, bz], [bx + b * 0.35, top, bz + b * 0.2], [bx + b * 0.7, top + 0.06, bz + b * 0.4]], [0.009, 0.009, 0.008, 0.008], 5), '#6b3a22')); }
  // drifted dirt and fallen lumps at the foot
  for (let i = 0; i < 4; i++) { const g = rock(seed * 7 + i, 1), s = 0.07 + r() * 0.09; g.scale(s, s * 0.7, s); parts.push(paint(at(g, -0.45 + r() * 0.9, 0.03, (r() < 0.5 ? -1 : 1) * (0.46 + r() * 0.03), 0, r() * 6), '#7d766a')); }
  return merge(parts);
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q2 = new THREE.Quaternion();
function instances(group, geo, mat, list, shadow = true) {
  if (!list.length) return null;
  // split by area so far-off instances are culled
  const cells = new Map(); for (const it of list) { const k = `${Math.floor(it.x / 28)},${Math.floor(it.z / 28)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(it); }
  for (const l of cells.values()) {
    const m = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach((it, i) => { Q.setFromAxisAngle(UP, it.a ?? 0); if (it.tilt) Q.premultiply(Q2.setFromUnitVectors(UP, it.tilt)); m.setMatrixAt(i, M4.compose(V.set(it.x, it.y, it.z), Q, S.set(it.sx ?? it.s, it.sy ?? it.s, it.sz ?? it.sx ?? it.s))); it.mesh = m; it.i = i; });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m);
  }
}

export function buildProps(map, terrain) {
  const group = new THREE.Group(); group.name = 'props';
  const H = terrain.heightAt, stone = groundMaterial(0.8), soil = groundMaterial(0), shell = groundMaterial(0.1, { roughness: 0.55 }), bone = groundMaterial(0.1, { roughness: 0.75 }), conc = groundMaterial(0.02, { roughness: 0.93 });
  const V3 = 3, kinds = {}; const push = (k, v, it) => { const key = `${k}${v % V3}`; (kinds[key] ??= []).push(it); };
  const low = (x, z, r) => Math.min(H(x, z), H(x - r, z), H(x + r, z), H(x, z - r), H(x, z + r));
  for (const p of map.props ?? []) {
    const it = { x: p.x, z: p.y, y: H(p.x, p.y), a: -p.a, s: p.s };
    if (p.k === 'mound') { const w = p.solid[2], s = w === 3 ? 3.05 : w === 2 ? 2.05 : 1.08; Object.assign(it, { y: low(p.x, p.y, w / 2) + 0.04, sx: s, sy: (w === 3 ? 2.9 : w === 2 ? 2.0 : 1.35) }); }
    else if (p.k === 'spire') { it.y = low(p.x, p.y, 0.5); it.sx = Math.min(1.1, p.s); it.sy = 0.85 + (p.v % 10) * 0.035; }
    else if (p.k === 'carapace') { it.a = -p.a + Math.PI / 2; it.s = 1; it.y = low(p.x, p.y, 1); } // its footprint is centred on the 2 x 2 tiles
    else if (['husk', 'burrow', 'rubble', 'bones'].includes(p.k)) it.tilt = terrain.normalAt(p.x, p.y).clone();
    else if (p.k === 'crag') { it.sx = 0.75 * p.s; it.sy = (0.9 + (p.v % 10) * 0.08) * p.s; it.y += 0.1; }
    else if (p.k !== 'rib') continue; // pits and trails are carved into the ground itself
    if (p.k === 'rubble') { for (let i = 0; i < 5; i++) { const a = hash2(p.v, i) * TAU, d = hash2(i, p.v) * 0.8, s = 0.07 + hash2(p.v, i, 3) ** 2 * 0.24, x = p.x + Math.cos(a) * d, z = p.y + Math.sin(a) * d; push('rock', p.v + i, { x, z, y: H(x, z) + s * 0.25, a: a * 3, sx: s, sy: s * 0.75 }); } continue; }
    push(p.k === 'crag' ? 'rock' : p.k, p.v ?? 0, it);
  }
  // boulders on every outcrop, sized to stay inside the blocked cells
  const W = map.w * FS;
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
    const d = terrain.isRockAt(x + 0.5, y + 0.5); if (d < 2) continue;
    const e = Math.min(x, y, map.w - 1 - x, map.h - 1 - y); if (hash2(x, y, 5) > (e < 2 ? 0.35 : 0.75)) continue;
    const s = Math.min(1.5, (d / FS) * 1.05) * (0.8 + hash2(x, y, 6) * 0.35), px = x + 0.5 + (hash2(x, y, 7) - 0.5) * 0.3, pz = y + 0.5 + (hash2(x, y, 8) - 0.5) * 0.3;
    push('rock', Math.floor(hash2(x, y, 9) * 99), { x: px, z: pz, y: Math.min(low(px, pz, s) + s * 0.75, H(px, pz) - s * 0.25), a: hash2(x, y, 10) * TAU, sx: s * 1.12, sy: s * (0.95 + hash2(x, y, 11) * 0.55) });
  }
  // loose stones: thickest at the foot of cliffs
  for (let i = 0; i < 2000; i++) {
    const x = 1 + hash2(i, 1, 40) * (map.w - 2), z = 1 + hash2(i, 2, 40) * (map.h - 2), fx = Math.floor(x * FS), fz = Math.floor(z * FS); if (map.fine[fz * W + fx]) continue;
    let near = 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (map.fine[Math.min(map.h * FS - 1, Math.max(0, fz + b)) * W + Math.min(W - 1, Math.max(0, fx + a))]) near = 1;
    if (!near && hash2(i, 3, 40) > 0.4) continue;
    const s = 0.035 + hash2(i, 4, 40) ** 3 * (near ? 0.2 : 0.09); push('stone', i, { x, z, y: H(x, z) + s * 0.2, a: i, sx: s, sy: s * 0.7 });
  }
  const make = { mound: [mound, soil], spire: [spire, shell], carapace: [carapace, shell], rib: [rib, bone], husk: [husk, shell], burrow: [burrow, soil], bones: [bones, bone], stone: [(s) => paint(rock(s, 0), '#8a725c'), stone], rock: [(s) => { const lo = new THREE.Color('#584638'), hi = new THREE.Color('#957a60'); return paint(rock(s, 2), '#fff', (x, y, z, nx, ny) => lo.clone().lerp(hi, Math.min(1, Math.max(0, ny * 0.55 + 0.4)))); }, stone] };
  for (const [key, list] of Object.entries(kinds)) { const k = key.slice(0, -1), v = Number(key.slice(-1)), [fn, mat] = make[k]; instances(group, fn(v * 31 + 7), mat, list, k !== 'stone'); }
  // ruin walls: one block per tile, turned along the run
  const walls = new Map(), byV = [[], [], [], []], isW = (x, y) => map.tiles[y * map.w + x] === WALL;
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) { if (!isW(x, y)) continue; const along = isW(x - 1, y) || isW(x + 1, y) ? 0 : Math.PI / 2, v = Math.floor(hash2(x, y, 60) * 4), it = { x: x + 0.5, z: y + 0.5, y: low(x + 0.5, y + 0.5, 0.45), a: along + (hash2(x, y, 61) < 0.5 ? Math.PI : 0), s: 1, sy: 0.72 + 0.42 * fbm2(x / 3.1, y / 3.1, 62) + (hash2(x, y, 63) < 0.14 ? -0.28 : 0) }; byV[v].push(it); walls.set(y * map.w + x, it); }
  byV.forEach((l, v) => instances(group, wallBlock(v * 17 + 3), conc, l));
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  return { group, syncWalls(m = map) { for (const [k, it] of walls) if (m.tiles[k] !== WALL) { it.mesh.setMatrixAt(it.i, ZERO); it.mesh.instanceMatrix.needsUpdate = true; walls.delete(k); } } };
}
export const PARTS = { mound, spire, carapace, rib, husk, burrow, bones, wallBlock };
