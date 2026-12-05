// Doodads, last: every prop comes from the plan's building types (benches by doors, woodpiles, barrels, carts, gardens) or from
// Farhallow's own list (net racks on the beach, fish rack, scarecrow...). Each one is checked: off the roads and door paths, out of the
// sea, clear of buildings and of each other; big ones add collision.
import * as THREE from 'three';
import * as P from './props.js';
import * as B from './buildings.js';
import { M } from './materials.js';
import { box, place } from './util.js';
import { heightAt, pathDist, shoreDist } from './terrain.js';
import * as PL from './plan.js';
import BT from './building_types.js';

const rect = (s, x, z, pad = 0) => { const c = Math.cos(s.ry), sn = Math.sin(s.ry), dx = x - s.x, dz = z - s.z; return Math.abs(dx * c - dz * sn) < s.w / 2 + pad && Math.abs(dx * sn + dz * c) < s.d / 2 + pad; };

function make(kind, w, d, seed) {
  const L = Math.max(w, d);
  switch (kind) {
    case 'bench': return { o: P.bench(Math.max(1.2, L)), solid: false };
    case 'barrel': return { o: P.barrel(0.9, seed % 3 === 0), solid: [0.7, 0.7] };
    case 'woodpile': return { o: P.woodpile(Math.max(1.2, L)), solid: [Math.max(1.2, L), 0.8] };
    case 'cart': return { o: P.cart(), solid: [w, d] };
    case 'lamp': { const g = new THREE.Group(); g.add(place(box(0.12, 2.3, 0.12, M.woodDark), 0, 1.15, 0)); const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), M.glassWarm); l.position.y = 2.4; g.add(l); return { o: g, solid: [0.3, 0.3] }; }
    case 'trough': { const g = new THREE.Group(); g.add(place(box(w, 0.45, Math.min(d, 0.7), M.wood, { uv: 1.2 }), 0, 0.22, 0)); return { o: g, solid: [w, Math.min(d, 0.7)] }; }
    case 'sacks': { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(place(box(0.5, 0.3, 0.38, M.patchCloth, { uv: 1, jit: 0.04 }), (i % 2) * 0.5 - 0.25, 0.15 + (i > 1 ? 0.3 : 0), (i % 2) * 0.1)); return { o: g, solid: [0.9, 0.6] }; }
    case 'hen coop': { const g = new THREE.Group(); g.add(place(box(1.2, 0.8, 0.9, M.tarV, { uv: 1.2 }), 0, 0.6, 0)); for (const s of [-0.5, 0.5]) g.add(place(box(0.1, 0.3, 0.1, M.woodDark), s, 0.15, 0)); return { o: g, solid: [1.2, 0.9] }; }
    case 'well': { const g = new THREE.Group(); g.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.8, 10), M.stone), 0, 0.4, 0)); g.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10), M.windowDark), 0, 0.78, 0)); return { o: g, solid: [1.6, 1.6] }; }
    case 'flower bed': { const g = new THREE.Group(); g.add(place(box(w, 0.2, d, M.stoneDark, { uv: 1 }), 0, 0.1, 0)); for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), new THREE.MeshLambertMaterial({ color: [0x8a4a5a, 0x9a8a4a, 0x6a5a8a][i % 3] })); f.position.set(((i % 3) - 1) * w * 0.3, 0.3, (Math.floor(i / 3) - 1) * d * 0.3); g.add(f); } return { o: g, solid: false }; }
    case 'fruit tree': return { o: P.oak(3.2, seed), solid: [0.6, 0.6] };
    case 'manure heap': { const g = new THREE.Group(); g.add(place(box(w, 0.5, d, M.tarV, { uv: 1, jit: 0.15, seg: 3 }), 0, 0.2, 0)); return { o: g, solid: false }; }
    case 'candles': { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5), M.glassWarm); c.position.set((i - 1) * 0.14, 0.1, 0); g.add(c); } return { o: g, solid: false }; }
    default: return null;   // sign, forge, boat hull, bell frame and washing line are part of their buildings
  }
}

export function dress(scene, byName, solids, anchors) {
  const placed = []; let count = 0, skipped = 0, seed = 5;
  const ok = (x, z, w, d) => {
    const why = (r) => { (window.__fwWhy ||= []).push(r + ' ' + x.toFixed(0) + ',' + z.toFixed(0)); return false; };
    if (pathDist(x, z) < 0.4) return why('road'); if (shoreDist(x, z) > -1.2) return why('sea');
    for (const s of solids) if (rect(s, x, z, -0.05)) return why('solid');
    for (const p of placed) if (Math.hypot(p[0] - x, p[1] - z) < (p[2] + Math.max(w, d)) / 2) return why('near');
    return true;
  };
  const put = (kind, x, z, ry, w, d, y) => {
    const m = make(kind, w, d, ++seed); if (!m) return;
    if (!ok(x, z, w, d)) { skipped++; return; }
    m.o.position.set(x, y ?? heightAt(x, z), z); m.o.rotation.y = ry; scene.add(m.o); placed.push([x, z, Math.max(w, d)]); count++;
    if (m.solid) solids.push({ x, z, w: m.solid[0], d: m.solid[1], ry });
  };
  for (const b of Object.values(byName)) {
    const t = BT[b.type]; if (!t) continue;
    const c = Math.cos(b.ry), s = Math.sin(b.ry), W2 = t.w / 2, D2 = t.d / 2;
    const toWorld = (u, v) => { const lx = W2 - u, lz = D2 - v; return [b.x + lx * c + lz * s, b.z - lx * s + lz * c]; };
    for (const [x, y, w, d, kind] of t.doodads) { const [wx, wz] = toWorld(x + w / 2, y + d / 2); put(kind, wx, wz, b.ry + Math.PI, w, d); }
    if (t.plot) for (const [x, y, w, d, kind] of t.plot_doodads) { const [wx, wz] = toWorld(t.plot[0] + x + w / 2, t.d + y + d / 2); put(kind, wx, wz, b.ry + Math.PI, w, d); }
  }
  // Farhallow's own
  const at = (px, py) => PL.W(px, py);
  const own = [['bench', 66.5, 47.2, 0, 1.8, 0.5], ['bench', 61.6, 53.5, 3.0, 1.8, 0.5], ['trough', 90.2, 56.0, 0.4, 1.6, 0.6],
    ['barrel', 77.2, 80.2, 0, 0.8, 0.8], ['barrel', 78.0, 80.9, 1, 0.8, 0.8], ['sacks', 82.5, 77.0, 0.3, 0.9, 0.6]];
  for (const [k, px, py, ry, w, d] of own) { const [x, z] = at(px, py); put(k, x, z, ry, w, d); }
  // net racks on the beach by the fishers, a fish rack by the smokehouse, a scarecrow and haystacks in the infield
  const racks = [[56.5, 90.5, 0.5], [62.0, 84.0, 0.6], [69.0, 81.5, 0.5]];
  for (const [px, py, ry] of racks) { const [x, z] = at(px, py); if (shoreDist(x, z) < -0.5 && shoreDist(x, z) > -5) { const r = P.netRack(3.2); r.position.set(x, heightAt(x, z), z); r.rotation.y = ry; scene.add(r); solids.push({ x, z, w: 3.4, d: 0.5, ry }); count++; } else skipped++; }
  { const [x, z] = at(96.5, 64.5), r = P.fishRack(); r.position.set(x, heightAt(x, z), z); r.rotation.y = 0.5; scene.add(r); solids.push({ x, z, w: 2.6, d: 0.6, ry: 0.5 }); count++; }
  { const [x, z] = at(23, 42), g = new THREE.Group(); g.add(place(box(0.1, 1.9, 0.1, M.woodDark), 0, 0.95, 0), place(box(1.3, 0.1, 0.1, M.woodDark), 0, 1.5, 0), place(box(0.5, 0.7, 0.3, M.patchCloth, { jit: 0.05 }), 0, 1.15, 0)); g.position.set(x, heightAt(x, z), z); scene.add(g); count++;
    for (const [hx, hz] of [[30, 36], [33, 34]]) { const [x2, z2] = at(hx, hz), h = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.9, 8), new THREE.MeshLambertMaterial({ color: 0x8a7a4a })); h.position.set(x2, heightAt(x2, z2) + 0.95, z2); scene.add(h); solids.push({ x: x2, z: z2, w: 1.6, d: 1.6, ry: 0 }); count++; } }
  // on the pier: lobster pots, barrels, crates at the end for the trader's ship
  { const [px, pz] = PL.PIER.a; for (const [dz, sx, kind] of [[3, -0.8, 'pot'], [5.5, 0.8, 'barrel'], [9, -0.8, 'pot'], [13, 0.8, 'barrel'], [PL.PIER.len - 1.2, -0.7, 'crate'], [PL.PIER.len - 1.2, 0.5, 'crate'], [PL.PIER.len - 2.2, 0.6, 'crate']]) {
    const o = kind === 'pot' ? P.creel(dz) : kind === 'barrel' ? P.barrel(0.9) : P.crate(0.7, dz); o.position.set(px + sx, 0.58, pz + dz); scene.add(o); count++; } }
  return { count, skipped };
}
