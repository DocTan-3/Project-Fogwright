// Farhallow's harbour edge: a timber pier on tarred piles, a moored boat, the reef
// breakwater, and the harbour master's lighthouse (the newest thing in the village).
import * as THREE from 'three';
import { M } from './materials.js';
import { box, place, projUV, jitter, rng, shadowed } from './util.js';
import { upturnedBoat, barrel, creel, rock } from './props.js';

export function pier(len = 14) {
  const g = new THREE.Group(), r = rng(61);
  const deckY = 0.55, w = 2.2;
  for (let z = 0; z < len; z += 0.42) {   // deck planks, a few missing or sprung
    if (r() < 0.05 && z > 2) continue;
    const p = box(w + (r() - 0.5) * 0.2, 0.07, 0.38, M.wood, { uv: 1.2 });
    p.position.set((r() - 0.5) * 0.08, deckY + (r() - 0.5) * 0.02, z); p.rotation.z = (r() - 0.5) * 0.03; g.add(p);
  }
  for (const s of [-1, 1]) g.add(place(box(0.14, 0.18, len, M.woodDark, { uv: 1.5 }), s * (w / 2 - 0.1), deckY - 0.12, len / 2));
  for (let z = 0.3; z < len; z += 2.2) for (const s of [-1, 1]) {
    const pile = new THREE.Mesh(projUV(new THREE.CylinderGeometry(0.13, 0.15, 3.2, 7), 1), M.tarV);
    pile.position.set(s * (w / 2 - 0.05), deckY - 1.3, z); pile.rotation.z = (r() - 0.5) * 0.06; g.add(pile);
    if (z > 4 && (z | 0) % 2 === 0) { // mooring post above the deck
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.7, 6), M.woodDark); post.position.set(s * (w / 2 - 0.05), deckY + 0.35, z); g.add(post);
    }
  }
  // Cross braces.
  for (let z = 0.3; z < len; z += 4.4) { const b = box(w, 0.1, 0.1, M.tarV); b.position.set(0, deckY - 0.9, z); b.rotation.z = 0.5; g.add(b); }
  // Clutter: barrels, creels, a coil of rope, a lantern pole at the end.
  g.add(place(barrel(0.8), 0.6, deckY, len - 1.6)); g.add(place(creel(), -0.5, deckY, len - 2.4)); g.add(place(creel(), -0.6, deckY, 3.2));
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 5, 12), M.rope); coil.rotation.x = Math.PI / 2; coil.position.set(0.55, deckY + 0.07, 5); g.add(coil);
  // Moored rowing boat, right way up.
  const boat = upturnedBoat(3.6); boat.rotation.z = Math.PI; boat.scale.set(0.8, 0.7, 1); boat.position.set(-2.0, 0.1, len - 4); boat.rotation.y = 0.08; g.add(boat);
  const line = box(0.02, 0.02, 1.4, M.rope); line.position.set(-1.3, 0.45, len - 5.2); line.rotation.y = 0.8; g.add(line);
  g.userData.deckY = deckY; g.userData.len = len; g.userData.w = w; g.userData.walkable = true;
  return shadowed(g);
}

export function lighthouse() {
  const g = new THREE.Group();
  const H = 9.5;
  const prof = [[1.8, 0], [1.7, 0.4], [1.45, 1.0], [1.25, H * 0.5], [1.1, H]].map(([x, y]) => new THREE.Vector2(x, y));
  const tower = new THREE.Mesh(projUV(jitter(new THREE.LatheGeometry(prof, 12), 0.05, 3), 2.2), M.stone);
  g.add(tower);
  // Soot and salt streaks: limewashed bands long faded to grey.
  for (const y of [2.5, 5.5]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.33 - y * 0.02, 1.36 - y * 0.02, 0.6, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0x8a8478 }));
    band.position.y = y; g.add(band);
  }
  const door = box(0.9, 1.8, 0.2, M.doorBlue); door.position.set(0, 0.9, 1.65); g.add(door);
  for (const y of [3.6, 6.4]) { const w = box(0.35, 0.6, 0.2, M.windowDark); w.position.set(0, y, 1.25); g.add(w); }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.4, 0.25, 12), M.stoneWarm); gallery.position.y = H + 0.12; g.add(gallery);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const p = box(0.05, 0.7, 0.05, M.iron); p.position.set(Math.cos(a) * 1.45, H + 0.6, Math.sin(a) * 1.45); g.add(p); }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.04, 4, 20), M.iron); rail.rotation.x = Math.PI / 2; rail.position.y = H + 0.95; g.add(rail);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 8), M.glassWarm); lamp.position.y = H + 0.9; g.add(lamp);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const m = box(0.06, 1.3, 0.06, M.iron); m.position.set(Math.cos(a) * 0.77, H + 0.9, Math.sin(a) * 0.77); g.add(m); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.0, 8), M.iron); cap.position.y = H + 2.05; g.add(cap);
  const vane = box(0.04, 0.6, 0.04, M.iron); vane.position.y = H + 2.8; g.add(vane);
  const pl = new THREE.PointLight(0xffb060, 30, 30, 1.4); pl.position.y = H + 0.9; g.add(pl);
  g.userData.lights = [pl];
  g.userData.footprint = [{ x: 0, z: 0, w: 3.6, d: 3.6 }];
  return shadowed(g);
}

// The reef breakwater: a ragged spine of big boulders from the shore out to the lighthouse.
export function breakwater(from, to, seed = 9) {
  const g = new THREE.Group(), r = rng(seed);
  const d = to.clone().sub(from), n = Math.round(d.length() / 0.9);
  for (let i = 0; i <= n; i++) {
    const p = from.clone().addScaledVector(d, i / n);
    for (let k = 0; k < 2; k++) {
      const rk = rock(0.45 + r() * 0.4, seed * 10 + i * 2 + k);
      rk.position.set(p.x + (r() - 0.5) * 1.4, -0.3 + r() * 0.3, p.z + (r() - 0.5) * 1.4);
      rk.scale.y = 0.8; g.add(rk);
    }
  }
  return g;
}
