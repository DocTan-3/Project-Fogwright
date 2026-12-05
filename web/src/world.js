// The full Farhallow, laid out from the plan (plan.js): buildings from the kit, palisade and north gate, pier, sea wall, breakwater,
// lighthouse, the well and waystone. Doodads come last (dress.js). Returns the same shape as buildVillage.
import * as THREE from 'three';
import * as P from './props.js';
import * as H from './harbour.js';
import { M } from './materials.js';
import { box, place } from './util.js';
import { heightAt, contactShadow } from './terrain.js';
import { house } from './housing.js';
import { setPier } from './village.js';
import * as PL from './plan.js';

export function buildFarhallow(scene) {
  const solids = [], smokes = [], lights = [], buildings = [];
  let seed = 1;
  for (const [type, px, py, a, w, d, name] of PL.BUILDINGS) {
    const [x, z] = PL.W(px, py), ry = -a + Math.PI;
    const g = house(type, w, d, ++seed); g.name = name;
    const c = Math.cos(ry), s = Math.sin(ry);
    let hs = [heightAt(x, z)]; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) hs.push(heightAt(x + (u * w / 2) * c + (v * d / 2) * s, z - (u * w / 2) * s + (v * d / 2) * c));
    const y = hs.reduce((q, t) => q + t, 0) / hs.length;
    g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const plinth = place(box(w + 0.3, 1.6, d + 0.3, M.stoneDark, { uv: 1.5 }), 0, -0.8, 0); g.add(plinth);
    for (const f of g.userData.footprint) solids.push({ x: x + f.x * c + f.z * s, z: z - f.x * s + f.z * c, w: f.w, d: f.d, ry });
    for (const sp of g.userData.smoke || []) smokes.push(sp.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(g.position));
    const ao = contactShadow(w * 1.5 + 3, d * 1.5 + 3); ao.position.set(x, y + 0.03, z); ao.rotation.z = ry; scene.add(ao);
    if (w >= 5) buildings.push(g);
  }
  // the well and the waystone in the square
  const well = P.wellAndWaystone(); well.position.set(0, heightAt(0, 0), 0); well.rotation.y = 0.3; scene.add(well);
  solids.push({ x: 0, z: 0, w: 2.4, d: 2.4, ry: 0 });
  // palisade: posts along each run, a gap for the north gate, gate posts with torches
  const post = box(0.34, 3.4, 0.3, M.woodDark, { uv: 1, jit: 0.03, seg: 2 }); post.geometry.translate(0, 1.7, 0);
  const posts = []; const rr = (i) => ((Math.sin(i * 91.7) + 1) * 0.5);
  for (const run of PL.PALISADE) for (let i = 0; i < run.length - 1; i++) {
    const [x0, z0] = run[i], [x1, z1] = run[i + 1], L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    for (let t = 0; t <= L; t += 0.42) posts.push([x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L, -ang, 0.85 + rr(posts.length) * 0.3]);
    solids.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: L + 0.3, d: 0.6, ry: -ang });
  }
  const pm = new THREE.InstancedMesh(post.geometry, post.material, posts.length); pm.castShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  posts.forEach(([x, z, ry, h], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry); m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.2, z), q, sc.set(1, h, 1)); pm.setMatrixAt(i, m4); });
  scene.add(pm);
  for (const sx of [-1, 1]) { const gx = PL.GATE.c[0] + sx * 3.6, gz = PL.GATE.c[1], t = place(box(0.6, 5.2, 0.6, M.woodDark, { uv: 1, jit: 0.03, seg: 2 }), gx, heightAt(gx, gz) + 2.6, gz); t.castShadow = true; scene.add(t);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), M.glassWarm); fl.position.set(gx, heightAt(gx, gz) + 5.4, gz); scene.add(fl); }
  scene.add(place(box(7.8, 0.5, 0.7, M.woodDark, { uv: 1 }), PL.GATE.c[0], heightAt(...PL.GATE.c) + 5.0, PL.GATE.c[1]));
  // harbour
  const [px, pz] = PL.PIER.a, pr = { x: px, z: pz, ry: 0, w: 2.2, len: PL.PIER.len }; setPier(pr);
  const pier = H.pier(PL.PIER.len); pier.position.set(px, 0, pz); scene.add(pier);
  for (const run of [PL.SEAWALL, PL.BREAKWATER]) for (let i = 0; i < run.length - 1; i++) scene.add(H.breakwater(new THREE.Vector3(run[i][0], 0, run[i][1]), new THREE.Vector3(run[i + 1][0], 0, run[i + 1][1])));
  const lh = H.lighthouse(); lh.position.set(PL.LIGHTHOUSE[0], -0.1, PL.LIGHTHOUSE[1]); scene.add(lh); lights.push(...(lh.userData.lights || []));
  solids.push({ x: PL.LIGHTHOUSE[0], z: PL.LIGHTHOUSE[1], w: 3.6, d: 3.6, ry: 0 });
  return { solids, smokes, lights, buildings };
}
