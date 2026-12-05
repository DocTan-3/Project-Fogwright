// Woods for Farhallow: a few tree variants drawn as InstancedMeshes (about 20 draw calls for a thousand trees).
// Dense belts along the map edge hide the invisible walls; looser woods fill the land outside the palisade.
import * as THREE from 'three';
import { pine, oak } from './props.js';
import { heightAt, shoreDist, pathDist } from './terrain.js';
import { rng } from './util.js';
import * as PL from './plan.js';

export const BOUNDS = { x0: -64, x1: 76, z0: -56, z1: 60 };
// Edge runs, each walking so that "left of travel" is outward (rows of trees grow outward from the wall line).
const EDGE = [[[76, 2], [76, -56]], [[76, -56], [-64, -56]], [[-64, -56], [-64, 60]], [[-64, 60], [-9, 60]]];
const IN = 1.0;   // the invisible wall stands this far inside the first row

export function boundarySolids() {
  const s = [], { x0, x1, z0, z1 } = BOUNDS;
  s.push({ x: (x0 + x1) / 2, z: z0 + IN, w: x1 - x0 + 4, d: 1, ry: 0 }, { x: (x0 + x1) / 2, z: z1 - IN, w: (-9 - x0) + 4, d: 1, ry: 0 });
  s[1].x = (x0 + -9) / 2;
  s.push({ x: x0 + IN, z: (z0 + z1) / 2, w: 1, d: z1 - z0 + 4, ry: 0 }, { x: x1 - IN, z: (z0 + 2) / 2 - 0, w: 1, d: 2 - z0 + 4, ry: 0 });
  return s;
}

export function buildForest(scene, quality = 'desktop') {
  const r = rng(321), dens = quality === 'phone' ? 0.6 : 1;
  const variants = [];
  for (let i = 0; i < 6; i++) variants.push(pine(7 + (i % 3) * 1.8 + r() * 1.5, 100 + i));
  for (let i = 0; i < 3; i++) variants.push(oak(5 + i * 0.8, 200 + i, i === 2));
  const list = variants.map(() => []);
  const add = (x, z, sc = 1) => { const v = Math.floor(r() * variants.length); list[v].push([x, z, sc * (0.8 + r() * 0.5), r() * 6.28]); };
  // edge belts
  for (const [a, b] of EDGE) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, ox = -dz, oz = dx;
    const rows = quality === 'phone' ? 4 : 6, step = 2.0;
    for (let t = 0; t <= L; t += step) for (let row = 0; row < rows; row++) {
      const along = t + (row % 2) * step / 2 + (r() - 0.5) * 0.8, off = row * 2.4 + r() * 1.2 - 0.3;
      const x = a[0] + dx * along + ox * off, z = a[1] + dz * along + oz * off;
      if (shoreDist(x, z) > -1) continue; add(x, z, 1.1);
    }
  }
  // the woods round the clearing (plan: an ellipse about the village), thinner, skipping roads and fields
  const c = PL.W(62, 50);
  for (let i = 0, n = Math.floor(900 * dens); i < n; i++) {
    const x = BOUNDS.x0 + r() * (BOUNDS.x1 - BOUNDS.x0), z = BOUNDS.z0 + r() * (BOUNDS.z1 - BOUNDS.z0);
    if (((x - c[0]) / 52) ** 2 + ((z - c[1]) / 40) ** 2 < 1) continue;
    if (shoreDist(x, z) > -3.5 || pathDist(x, z) < 2.4) continue;
    if (x > PL.FIELD.x0 - 3 && x < PL.FIELD.x1 + 3 && z > PL.FIELD.z0 - 3 && z < PL.FIELD.z1 + 3) continue;
    add(x, z);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const g = new THREE.Group(); let total = 0;
  variants.forEach((v, vi) => {
    if (!list[vi].length) return;
    v.updateMatrixWorld(true);
    v.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, list[vi].length); im.castShadow = true; im.receiveShadow = false;
      list[vi].forEach(([x, z, s, ry], i) => { q.setFromAxisAngle(up, ry); pos.set(x, heightAt(x, z) - 0.15, z); sc.setScalar(s); m4.compose(pos, q, sc); m4.multiply(o.matrixWorld.clone().multiply(new THREE.Matrix4())); im.setMatrixAt(i, m4); });
      g.add(im);
    });
    total += list[vi].length;
  });
  g.name = 'woods'; scene.add(g);
  return { total };
}
