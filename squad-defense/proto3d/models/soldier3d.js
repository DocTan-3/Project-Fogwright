// STAND-IN, replaced by the real model. Same API.
import * as THREE from 'three';
export function createSoldier() { const root = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.2), new THREE.MeshStandardMaterial({ color: '#667' })); m.position.y = 0.9; root.add(m); const muzzle = new THREE.Object3D(); muzzle.position.set(-0.1, 1.4, 0.9); const eject = new THREE.Object3D(); eject.position.set(-0.15, 1.4, 0.3); root.add(muzzle, eject); return { root, muzzle, eject, update() {}, fire() {} }; }
