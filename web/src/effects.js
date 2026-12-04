// Non-voxel effects: grass, sea, drifting ground fog, chimney smoke.
import * as THREE from 'three';
import { puff } from './textures.js';
import { heightAt, pathDist, shoreDist, SIZE } from './terrain.js';
import { rng } from './util.js';

// Grass: instanced clumps of three crossed blades, swaying in the wind in the vertex shader.
export function grass(count, avoid = []) {
  const blade = new THREE.BufferGeometry();
  const v = [], col = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, cx = Math.cos(a) * 0.06, cz = Math.sin(a) * 0.06;
    v.push(-cx, 0, -cz, cx, 0, cz, 0, 0.32, 0);
    col.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 1);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  blade.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0x5f6440, vertexColors: true, side: THREE.DoubleSide });
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float sway = sin(uTime*1.7 + wp.x*0.6 + wp.z*0.4) * 0.5 + 0.5;
      transformed.x += position.y * (0.10 + 0.12*sway);
      transformed.z += position.y * (0.08 + 0.10*sway);`);
  };
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const r = rng(12), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const tint = new THREE.Color();
  let n = 0, tries = 0;
  while (n < count && tries++ < count * 8) {
    const x = (r() - 0.5) * SIZE * 0.9, z = (r() - 0.5) * SIZE * 0.9;
    if (pathDist(x, z) < 1.6 + r() || shoreDist(x, z) > -2.5) continue;
    if (avoid.some((a) => Math.abs(x - a.x) < a.w / 2 && Math.abs(z - a.z) < a.d / 2)) continue;
    p.set(x, heightAt(x, z), z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
    const sc = 0.7 + r() * 0.9; s.set(sc, sc * (0.7 + r() * 0.6), sc);
    m.compose(p, q, s); mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, tint.setHSL(0.17 + r() * 0.06, 0.2 + r() * 0.12, 0.38 + r() * 0.14));
    n++;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.userData.update = (t) => (uTime.value = t);
  return mesh;
}

// The bay: dark slate water with painted ripples scrolling in from the sea.
export function sea() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#2a3534'; g.fillRect(0, 0, 256, 256);
  const r = rng(4);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(${150 + r() * 60},${170 + r() * 50},${165 + r() * 40},${0.05 + r() * 0.12})`;
    g.lineWidth = 1 + r() * 2;
    const x = r() * 256, y = r() * 256, L = 8 + r() * 30;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y - 2, x + L, y); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.92 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 2, SIZE * 2), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = -0.55; m.receiveShadow = true;
  m.userData.update = (time) => { t.offset.set(time * 0.004, -time * 0.008); m.position.y = -0.55 + Math.sin(time * 0.6) * 0.04; };
  return m;
}

// Low banks of sea mist drifting inland: big soft sprites hugging the ground.
export function groundFog(count = 26, area = 50) {
  const g = new THREE.Group(), r = rng(31);
  const mat = new THREE.SpriteMaterial({ map: puff(), color: 0x9aa09c, transparent: true, opacity: 0.22, depthWrite: false, fog: true });
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(mat);
    const x = (r() - 0.5) * area, z = (r() - 0.5) * area;
    s.position.set(x, heightAt(x, z) + 0.6 + r() * 1.2, z);
    const sc = 7 + r() * 9; s.scale.set(sc, sc * 0.35, 1);
    s.userData.v = 0.2 + r() * 0.3;
    g.add(s);
  }
  g.userData.update = (t, dt) => {
    for (const s of g.children) {
      s.position.x -= s.userData.v * dt; s.position.z -= s.userData.v * dt * 0.5; // sea mist rolls in from the south-east
      if (s.position.x < -area / 2) { s.position.x += area; s.position.z = (r() - 0.5) * area; }
      if (s.position.z < -area / 2) s.position.z += area;
    }
  };
  return g;
}

// Chimney smoke: a short loop of puffs that rise, swell and drift downwind (south-east).
export function smoke(origin, { n = 14, dark = false } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: puff(), color: dark ? 0x3a3632 : 0x7a7670, transparent: true, depthWrite: false });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat.clone()); s.userData.age = i / n; g.add(s); parts.push(s);
  }
  g.position.copy(origin);
  g.userData.update = (t, dt) => {
    for (const s of parts) {
      s.userData.age += dt * 0.12;
      if (s.userData.age > 1) s.userData.age -= 1;
      const a = s.userData.age;
      s.position.set(a * a * 3.5 + Math.sin(t + a * 6) * 0.1, a * 4.5, a * a * 2.2);
      const sc = 0.5 + a * 2.6; s.scale.set(sc, sc, 1);
      s.material.opacity = Math.sin(a * Math.PI) * 0.45;
    }
  };
  return g;
}
