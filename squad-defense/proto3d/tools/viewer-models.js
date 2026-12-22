import * as THREE from 'three';
import { buildProps, PARTS } from '../models/props3d.js';
import { groundMaterial } from '../models/terrain3d.js';
export function dress(scene, map, t) { scene.add((t.props ??= buildProps(map, t)).group); }
import { createBug } from '../models/bugs3d.js';
import { createSoldier } from '../models/soldier3d.js';
import { createRifle } from '../models/rifle3d.js';
// film strips: the same model simulated for `T` seconds through `seq` = [[seconds, pose, turn rate], ...], so a row of items shows one motion over time
function film(scene, it) {
  const rnd = Math.random; Math.random = () => 0.3; const o = it.film === 'soldier' ? createSoldier({ trim: '#ffb52e' }) : createBug(it.film); Math.random = rnd;
  let left = it.T, yaw = it.a ?? 0; for (const [d, pose, turn = 0] of it.seq) { if (pose.die && left > 0 && o.die) o.die(1, 0); for (let k = 0; k < Math.round(d * 60) && left > 1e-6; k++) { left -= 1 / 60; yaw += turn / 60; o.root.rotation.y = yaw; const p = { ...pose }; if (p.attackT) p.attack = Math.min(0.999, (k + 1) / 60 / p.attackT); if (p.reloadT) p.reload = Math.min(0.999, (k + 1) / 60 / p.reloadT); if (p.swingT) p.swing = Math.min(1, (k + 1) / 60 / p.swingT); o.update(1 / 60, p); } }
  o.root.rotation.y += (it.view ?? 0); o.root.position.set(...it.at); scene.add(o.root);
}
export function add(scene, it, T) {
  if (it.film) film(scene, it);
  if (it.rifle) { const r = createRifle().root; r.position.set(...it.at); r.rotation.set(it.rx ?? 0, it.a ?? 0, 0); r.scale.setScalar(it.s ?? 1); scene.add(r); }
  if (it.soldier) { const o = createSoldier({ slots: ['medical', 'antiarmor', 'defense', null], trim: it.trim }); for (let i = 0; i < 90; i++) o.update(1 / 60, it.pose ?? {}); if (it.phase != null) { o.gait.phase = it.phase; o.update(0.0001, it.pose ?? {}); } o.root.position.set(...it.at); if (T) o.root.position.y = T.t.heightAt(it.at[0], it.at[2]); o.root.rotation.y = it.a ?? 0; scene.add(o.root); console.log('over', o.debug.over); }
  if (it.bug) { const o = createBug(it.bug); if (it.dead) o.die(1, 0); for (let i = 0; i < 90; i++) o.update(1 / 60, it.pose ?? {}); o.root.position.set(...it.at); if (T) o.root.position.y = T.t.heightAt(it.at[0], it.at[2]); o.root.rotation.y = it.a ?? 0; scene.add(o.root); }
  if (it.prop) { const m = new THREE.Mesh(PARTS[it.prop](it.v ?? 7), groundMaterial(it.rk ?? 0.15, { roughness: it.rough ?? 0.7 })); m.position.set(...it.at); m.rotation.y = it.a ?? 0; m.scale.setScalar(it.s ?? 1); m.castShadow = m.receiveShadow = true; scene.add(m); }
}
