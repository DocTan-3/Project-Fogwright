// STAND-IN, replaced by the real models. Same API.
import * as THREE from 'three';
export const BUG_TYPES = ['skitter', 'warrior', 'spitter', 'ravager'];
export const BUG_SIZE = { skitter: { h: 0.55, r: 0.45 }, warrior: { h: 1.25, r: 0.7 }, spitter: { h: 1.1, r: 0.65 }, ravager: { h: 1.7, r: 1.15 } };
export function createBug(type) { const s = BUG_SIZE[type], root = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(s.r), new THREE.MeshStandardMaterial({ color: '#733' })); m.position.y = s.h * 0.6; root.add(m); return { root, type, update() {}, hit() {}, die() {}, dead: false }; }
