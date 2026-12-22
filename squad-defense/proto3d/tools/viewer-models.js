import * as THREE from 'three';
import { buildProps, PARTS } from '../models/props3d.js';
import { groundMaterial } from '../models/terrain3d.js';
export function dress(scene, map, t) { scene.add((t.props ??= buildProps(map, t)).group); }
import { createBug } from '../models/bugs3d.js';
import { createSoldier } from '../models/soldier3d.js';
import { createRifle } from '../models/rifle3d.js';
export function add(scene, it, T) {
  if (it.rifle) { const r = createRifle().root; r.position.set(...it.at); r.rotation.set(it.rx ?? 0, it.a ?? 0, 0); r.scale.setScalar(it.s ?? 1); scene.add(r); }
  if (it.soldier) { const o = createSoldier({ slots: ['medical', 'antiarmor', 'defense', null], trim: it.trim }); for (let i = 0; i < 90; i++) o.update(1 / 60, it.pose ?? {}); if (it.phase != null) { o.debug.phase = it.phase; o.update(0.0001, it.pose ?? {}); } o.root.position.set(...it.at); if (T) o.root.position.y = T.t.heightAt(it.at[0], it.at[2]); o.root.rotation.y = it.a ?? 0; scene.add(o.root); console.log('over', o.debug.over); }
  if (it.bug) { const o = createBug(it.bug); if (it.dead) o.die(1, 0); for (let i = 0; i < 90; i++) o.update(1 / 60, it.pose ?? {}); o.root.position.set(...it.at); if (T) o.root.position.y = T.t.heightAt(it.at[0], it.at[2]); o.root.rotation.y = it.a ?? 0; scene.add(o.root); }
  if (it.prop) { const m = new THREE.Mesh(PARTS[it.prop](it.v ?? 7), groundMaterial(it.rk ?? 0.15, { roughness: it.rough ?? 0.7 })); m.position.set(...it.at); m.rotation.y = it.a ?? 0; m.scale.setScalar(it.s ?? 1); m.castShadow = m.receiveShadow = true; scene.add(m); }
}
