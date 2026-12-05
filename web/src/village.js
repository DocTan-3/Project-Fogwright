// The test scene: one corner of Farhallow, laid out by hand.
// North road comes down to the Gull & Lantern; the well and waystone sit in the little square;
// poor fisher cottages and the smokehouse run down to the shingle and the bay (south-east).
import * as THREE from 'three';
import * as B from './buildings.js';
import * as P from './props.js';
import { M } from './materials.js';
import * as H from './harbour.js';
import { heightAt, contactShadow, pathDist, shoreDist } from './terrain.js';

export function buildVillage(scene) {
  const solids = [];   // oriented footprints for simple collision
  const smokes = [];   // chimney smoke origins (world)
  const lights = [];
  const buildings = [];
  const add = (obj, x, z, ry = 0, { y = null, ao = null } = {}) => {
    obj.position.set(x, y ?? heightAt(x, z), z); obj.rotation.y = ry; scene.add(obj);
    for (const f of obj.userData.footprint || []) {
      const c = Math.cos(ry), s = Math.sin(ry);
      solids.push({ x: x + f.x * c + f.z * s, z: z - f.x * s + f.z * c, w: f.w, d: f.d, ry });
    }
    for (const sp of obj.userData.smoke || []) smokes.push(sp.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(obj.position));
    for (const l of obj.userData.lights || []) lights.push(l);
    if (obj.userData.footprint && obj.userData.footprint[0].w > 3) buildings.push(obj);
    if (ao) { const a = contactShadow(ao[0], ao[1]); a.position.set(x, obj.position.y + 0.03, z); a.rotation.z = ry; scene.add(a); }
    return obj;
  };
  const prop = (obj, x, z, ry = 0, solid = null) => {
    add(obj, x, z, ry);
    if (solid) solids.push({ x, z, w: solid[0], d: solid[1], ry });
    return obj;
  };

  // --- buildings ---
  add(B.inn(), 0.6, -6, 0, { ao: [16, 11] });
  add(B.cottage({ seed: 41 }), -11.5, 0.5, 0.32, { ao: [10, 8] });
  add(B.cottage({ seed: 46, door: M.shutterGreen, shutter: M.doorBlue }), 11.5, 1.5, -0.42, { ao: [10, 8] });
  add(B.smokehouse(), 4.5, 12.6, -0.2, { ao: [6, 5] });

  // --- the square ---
  add(P.wellAndWaystone(), -4.2, 2.6, 0.3, { ao: [4, 4] });
  prop(P.bench(1.8), 1.4, -1.9, 0, [1.8, 0.5]);
  prop(P.barrel(1), -2.1, -2.3, 0, [0.7, 0.7]);
  prop(P.barrel(0.9), -2.7, -1.7, 1, [0.6, 0.6]);
  prop(P.barrel(1, true), 3.4, -2.0, 0.4, [1, 0.7]);
  prop(P.crate(0.6, 3), 2.7, -1.5, 0, [0.9, 0.9]);
  prop(P.crate(0.5, 4), 2.6, -1.4, 0).position.y += 0.6;
  prop(P.cart(), 5.8, 3.6, -0.7, [2.2, 1.4]);

  // --- west cottage yard: wattle fence, woodpile, creels ---
  prop(P.wattleFence(6), -13.2, 5.2, 0.32, [6, 0.35]);
  prop(P.wattleFence(3.5), -16.2, 2.4, 0.32 + Math.PI / 2, [3.5, 0.35]);
  prop(P.woodpile(2.2), -15.8, -1.6, 0.32 + Math.PI / 2, [2.2, 0.9]);
  prop(P.creel(), -8.6, 3.4, 0.2, [0.6, 0.6]); prop(P.creel(), -8.1, 4.1, 1.4, [0.6, 0.6]); prop(P.creel(), -8.9, 4.4, 2.2, [0.6, 0.6]);
  prop(P.barrel(0.8), -7.8, 2.0, 0, [0.6, 0.6]);

  // --- shore side: nets, fish rack, upturned boat ---
  prop(P.netRack(3.4), 10.5, 8.4, -0.3, [3.6, 0.4]);
  prop(P.fishRack(), 0.2, 11.2, 0.15, [2.8, 0.8]);
  prop(P.upturnedBoat(4.6), 15.6, 6.0, 0.9, [2, 4.8]);
  prop(P.creel(), 13.4, 8.6, 0.4, [0.6, 0.6]); prop(P.creel(), 14.0, 9.2, 2.0, [0.6, 0.6]);
  prop(P.barrel(0.9), 6.9, 11.0, 0, [0.6, 0.6]); prop(P.barrel(0.9, true), 7.4, 10.2, 1.2);
  prop(P.woodpile(1.6), 2.2, 13.8, -0.2, [1.6, 0.8]);
  for (let i = 0; i < 8; i++) if (i !== 5) prop(P.rock(0.35 + (i % 3) * 0.2, i + 3), -6 + i * 3.1, 15.4 - i * 1.15 + (i % 2), i, [0.9 + (i % 3) * 0.4, 0.9 + (i % 3) * 0.4]);

  // --- north edge: field wall, pines, gorse and heather ---
  prop(P.dryWall(9, 0.95, 5), -10, -12.5, 0.05, [9, 0.7]);
  prop(P.dryWall(7, 0.9, 6), 12, -12, -0.08, [7, 0.7]);
  const pines = [[-14, -16, 8], [-18.5, -10, 7], [-21, -17, 9], [16.5, -16, 7.5], [20, -9, 6.5], [-22, -3, 6]];
  pines.forEach(([x, z, h], i) => prop(P.pine(h, i + 2), x, z, 0, [0.6, 0.6]));
  const shrubs = [[-7, -14], [-4.5, -15.5], [6, -14.5], [8.5, -15], [-17, -6], [18, -4], [-19.5, 9], [-9, 9.2], [17, 12], [-24, 1]];
  shrubs.forEach(([x, z], i) => prop(P.shrub(i % 2 ? 'gorse' : 'heather', 0.9 + (i % 3) * 0.3, i + 5), x, z));
  prop(P.rock(0.9, 11), -15, -9, 0, [1.7, 1.7]); prop(P.rock(1.2, 12), 15, -10.5, 0, [2.3, 2.3]); prop(P.rock(0.7, 13), -19, 5, 0, [1.3, 1.3]);

  // --- harbour: pier, breakwater, lighthouse ---
  add(H.pier(14), 10.2, 10.6, 0.34, { y: 0 });
  scene.add(H.breakwater(new THREE.Vector3(17.5, 0, 9.5), new THREE.Vector3(25, 0, 19.5)));
  const lh = add(H.lighthouse(), 25.5, 20.5, 0, { y: -0.1 });
  for (let i = 0; i < 6; i++) { const rk = P.rock(0.8 + (i % 3) * 0.3, 40 + i); const a = i / 6 * 6.28; rk.position.set(lh.position.x + Math.cos(a) * 2.2, -0.4, lh.position.z + Math.sin(a) * 2.2); scene.add(rk); }

  // --- the woods' edge: a dense treeline that doubles as the scene boundary ---
  const edge = P.treeline([new THREE.Vector3(30, 0, -21), new THREE.Vector3(-25, 0, -21), new THREE.Vector3(-25, 0, 13)]);
  for (const t of [...edge.children]) {
    if (pathDist(t.position.x, t.position.z) < 2.2 || shoreDist(t.position.x, t.position.z) > -1) { edge.remove(t); continue; }
    t.position.y = heightAt(t.position.x, t.position.z) - 0.1;
  }
  scene.add(edge);
  // Invisible walls just inside the trees (the road north is blocked too, for now).
  solids.push({ x: 2.5, z: -20.5, w: 56, d: 1.5, ry: 0 }, { x: -24.5, z: -4, w: 1.5, d: 34, ry: 0 });

  // A street lamp-post at the lane corner (oil, kept by the shrine keeper).
  const post = new THREE.Group();
  const pole = P.wattleFence; void pole;
  const lp = B.lantern({ arm: 0.5, intensity: 5, dist: 8 });
  const postMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.16), M.woodDark); postMesh.position.y = 1.6; postMesh.castShadow = true; post.add(postMesh);
  lp.position.y = 3.0; post.add(lp); lights.push(lp.userData.light);
  add(post, 8.0, 6.0, -Math.PI / 2);
  solids.push({ x: 8, z: 6, w: 0.3, d: 0.3, ry: 0 });

  return { solids, smokes, lights, buildings };
}

// Albion-style see-through: a building between the camera and the player fades out.
export function makeOccluderFade(buildings) {
  const ray = new THREE.Raycaster();
  const state = new Map(); // building -> { mats, k }
  function prepare(b) {
    const mats = [];
    b.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || o.material.transparent) return;
      o.material = o.material.clone(); o.material.transparent = true; mats.push(o.material);
    });
    const st = { mats, k: 1 }; state.set(b, st); return st;
  }
  let frameN = 0, hitSet = new Set();
  return function update(camera, target, dt, force = false) {
    // The ray test against every building is the costly part: redo it every 4th frame only.
    if (force) dt = 1;
    if (force || frameN++ % 4 === 0) {
      const dir = target.clone().sub(camera.position); const dist = dir.length();
      ray.set(camera.position, dir.normalize()); ray.far = dist - 0.6;
      hitSet = new Set();
      for (const b of buildings) if (ray.intersectObject(b, true).length) hitSet.add(b);
    }
    for (const b of buildings) {
      let st = state.get(b);
      const want = hitSet.has(b) ? 0.22 : 1;
      if (!st) { if (want === 1) continue; st = prepare(b); }
      if (Math.abs(st.k - want) < 0.01) continue;
      st.k += (want - st.k) * Math.min(1, dt * 8);
      for (const m of st.mats) { m.opacity = st.k; m.depthWrite = st.k > 0.95; }
      b.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    }
  };
}

// Push a point out of any footprint it walked into (oriented rectangles), and keep it out of the sea
// (the pier deck is walkable).
export const PIER = { x: 10.2, z: 10.6, ry: 0.34, w: 2.0, len: 14 };
export const setPier = (p) => Object.assign(PIER, p);
function onPier(p) {
  const c = Math.cos(PIER.ry), s = Math.sin(PIER.ry), dx = p.x - PIER.x, dz = p.z - PIER.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < PIER.w / 2 && lz > -1 && lz < PIER.len;
}
export function walkY(p) { return onPier(p) ? Math.max(0.6, heightAt(p.x, p.z)) : heightAt(p.x, p.z); }
export function collide(p, solids, radius = 0.3) {
  // The pier has rails: along its length you cannot step off the sides.
  { const c = Math.cos(PIER.ry), s = Math.sin(PIER.ry), dx = p.x - PIER.x, dz = p.z - PIER.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c, half = PIER.w / 2 - 0.12;
    if (lz > 0.4 && lz < PIER.len + 0.3 && Math.abs(lx) < half + 0.5 && Math.abs(lx) > half - 0.25 && p.userData_onPier !== false) {
      const nx = Math.max(-half, Math.min(half, lx)); p.x = PIER.x + nx * c + lz * s; p.z = PIER.z - nx * s + lz * c; }
    if (lz >= PIER.len + 0.3 && lz < PIER.len + 1.0 && Math.abs(lx) < PIER.w / 2) { const nz = PIER.len + 0.3; p.x = PIER.x + lx * c + nz * s; p.z = PIER.z - lx * s + nz * c; } }
  if (!onPier(p)) {
    const sd = shoreDist(p.x, p.z);
    if (sd > 0.8) { const n = Math.hypot(0.35, 1); p.x -= (sd - 0.8) * 0.35 / n / n; p.z -= (sd - 0.8) / n / n; }
  }
  for (const s of solids) {
    const c = Math.cos(s.ry), sn = Math.sin(s.ry);
    const dx = p.x - s.x, dz = p.z - s.z;
    let lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    const hw = s.w / 2 + radius, hd = s.d / 2 + radius;
    if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
      const px = hw - Math.abs(lx), pz = hd - Math.abs(lz);
      if (px < pz) lx = Math.sign(lx) * hw; else lz = Math.sign(lz) * hd;
      p.x = s.x + lx * c + lz * sn; p.z = s.z - lx * sn + lz * c;
    }
  }
}
