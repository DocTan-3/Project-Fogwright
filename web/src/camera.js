// Fixed-angle camera: follows the player, zooms in and out, never rotates.
import * as THREE from 'three';

export const CAM = {
  pitch: THREE.MathUtils.degToRad(50),   // looking down
  yaw: THREE.MathUtils.degToRad(-22),    // slight three-quarter view, fixed
  min: 4, max: 55, fov: 30,
};

export function makeCamera() {
  const cam = new THREE.PerspectiveCamera(CAM.fov, innerWidth / innerHeight, 0.3, 160);
  let dist = 20, want = 20;
  const target = new THREE.Vector3();
  const lookOffset = new THREE.Vector3(0, 1.1, 0);
  function place() {
    const t = target.clone().add(lookOffset);
    // At close zoom, flatten the pitch a little so faces are seen, not scalps.
    const zf = THREE.MathUtils.smoothstep(dist, CAM.min, 12);
    const pitch = THREE.MathUtils.lerp(THREE.MathUtils.degToRad(22), CAM.pitch, zf);
    const off = new THREE.Vector3(Math.sin(CAM.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(CAM.yaw) * Math.cos(pitch)).multiplyScalar(dist);
    if (dist < 8) t.y += (8 - dist) * 0.06;
    cam.position.copy(t).add(off);
    cam.lookAt(t);
  }
  return {
    cam,
    get zoom() { return want; },
    set zoom(v) { want = THREE.MathUtils.clamp(v, CAM.min, CAM.max); },
    snap() { dist = want; place(); },
    follow(p, dt) {
      target.lerp(p, 1 - Math.exp(-dt * 8));
      dist += (want - dist) * (1 - Math.exp(-dt * 10));
      place();
    },
    jump(p) { target.copy(p); dist = want; place(); },
  };
}
