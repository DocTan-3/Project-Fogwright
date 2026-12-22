import * as THREE from 'three';
import { buildProps, PARTS } from '../models/props3d.js';
import { groundMaterial } from '../models/terrain3d.js';
export function dress(scene, map, t) { scene.add((t.props ??= buildProps(map, t)).group); }
export function add(scene, it) {
  if (it.prop) { const m = new THREE.Mesh(PARTS[it.prop](it.v ?? 7), groundMaterial(it.rk ?? 0.15, { roughness: it.rough ?? 0.7 })); m.position.set(...it.at); m.rotation.y = it.a ?? 0; m.scale.setScalar(it.s ?? 1); m.castShadow = m.receiveShadow = true; scene.add(m); }
}
