// Pooled effects: tracers, muzzle flash, brass, dust, sparks, bug blood, acid globs. Nothing is allocated per shot.
import * as THREE from 'three';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler();
const Z = new THREE.Vector3(0, 0, 1), C = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const rnd = (a) => (Math.random() - 0.5) * 2 * a;

function particleSystem(n, additive) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n), vel = new Float32Array(n * 3);
  const life = new Float32Array(n), max = new Float32Array(n), grav = new Float32Array(n), grow = new Float32Array(n), base = new Float32Array(n), alpha = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  const attr = (a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); return b; };
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('tint', attr(col, 4)); g.setAttribute('size', attr(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { px: { value: 600 } },
    vertexShader: 'attribute vec4 tint; attribute float size; uniform float px; varying vec4 vT; void main(){ vT = tint; vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = size*px/max(.3,-mv.z); }',
    fragmentShader: 'varying vec4 vT; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = vT.a*smoothstep(1.,.35,d); if (a < .01) discard; gl_FragColor = vec4(vT.rgb, a);\n#include <colorspace_fragment>\n}',
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false;
  let next = 0;
  return {
    points, mat,
    emit(x, y, z, vx, vy, vz, color, s, ttl, gravity = 0, growth = 0, a = 1) {
      const i = next; next = (next + 1) % n;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      C.set(color); col[i * 4] = C.r; col[i * 4 + 1] = C.g; col[i * 4 + 2] = C.b; col[i * 4 + 3] = a;
      base[i] = s; size[i] = s; life[i] = ttl; max[i] = ttl; grav[i] = gravity; grow[i] = growth; alpha[i] = a;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) { size[i] = 0; continue; }
        life[i] -= dt;
        const j = i * 3, drag = Math.exp(-2.2 * dt);
        vel[j] *= drag; vel[j + 2] *= drag; vel[j + 1] = vel[j + 1] * drag - grav[i] * dt;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const k = Math.max(0, life[i] / max[i]);
        size[i] = life[i] > 0 ? base[i] * (1 + grow[i] * (1 - k)) : 0; col[i * 4 + 3] = alpha[i] * Math.min(1, k * 1.8);
      }
      g.attributes.position.needsUpdate = g.attributes.tint.needsUpdate = g.attributes.size.needsUpdate = true;
    },
    clear() { life.fill(0); size.fill(0); g.attributes.size.needsUpdate = true; },
  };
}

export function createFx(scene, heightAt) {
  const group = new THREE.Group(); group.name = 'fx'; scene.add(group);
  const dust = particleSystem(500, false), glow = particleSystem(300, true);
  group.add(dust.points, glow.points);
  let density = 1;

  // tracers: a short bright streak whose head is placed by the game every frame
  const TR = 96;
  const trGeo = new THREE.BoxGeometry(1, 1, 1);
  const tracers = new THREE.InstancedMesh(trGeo, new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), TR);
  tracers.frustumCulled = false; tracers.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(tracers);
  let trN = 0;

  const BR = 64;
  const brass = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.018, 0.055), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.7, roughness: 0.35 }), BR);
  brass.frustumCulled = false; group.add(brass);
  const br = Array.from({ length: BR }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0 }));
  let brN = 0;
  for (let i = 0; i < BR; i++) brass.setMatrixAt(i, ZERO);

  // muzzle flashes: crossed quads with a soft star, plus one light that is always in the scene
  const star = () => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,.85)'); gr.addColorStop(1, 'rgba(255,130,20,0)');
    g.fillStyle = gr; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 13 : 31; g[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const flashMat = new THREE.SpriteMaterial({ map: star(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const flashes = Array.from({ length: 8 }, () => { const s = new THREE.Sprite(flashMat); s.visible = false; group.add(s); return { s, t: 0 }; });
  let flN = 0;
  const light = new THREE.PointLight('#ffb45a', 0, 9, 1.8); group.add(light);
  let lightT = 0;

  // acid globs
  const globGeo = new THREE.IcosahedronGeometry(0.13, 1), globMat = new THREE.MeshBasicMaterial({ color: '#b6ff3a' });
  const globs = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(globGeo, globMat); m.visible = false; group.add(m); return m; });

  const api = {
    group,
    setDensity(d) { density = d; },
    setViewport(h, fov) { dust.mat.uniforms.px.value = glow.mat.uniforms.px.value = h / (2 * Math.tan((fov * Math.PI) / 360)); },
    beginTracers() { trN = 0; },
    // a streak from (ax..) to (bx..): tail and head
    tracer(ax, ay, az, bx, by, bz) {
      if (trN >= TR) return;
      V.set(bx - ax, by - ay, bz - az);
      const len = V.length();
      if (len < 0.05) return;
      Q.setFromUnitVectors(Z, V.divideScalar(len));
      S.set(0.014, 0.014, len); V.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      tracers.setMatrixAt(trN++, M.compose(V, Q, S));
    },
    endTracers() { for (let i = trN; i < TR; i++) tracers.setMatrixAt(i, ZERO); tracers.instanceMatrix.needsUpdate = true; },
    muzzle(p, dx, dz, mine) {
      const f = flashes[flN]; flN = (flN + 1) % flashes.length;
      f.t = 0.045; f.s.visible = true; f.s.position.set(p.x + dx * 0.08, p.y, p.z + dz * 0.08);
      const k = 0.24 + Math.random() * 0.14; f.s.scale.set(k, k, 1);
      if (mine) { light.position.set(p.x + dx * 0.25, p.y + 0.1, p.z + dz * 0.25); light.intensity = 9; lightT = 0.06; }
      dust.emit(p.x + dx * 0.15, p.y, p.z + dz * 0.15, dx * 0.8 + rnd(0.2), 0.3, dz * 0.8 + rnd(0.2), '#8c8078', 0.09, 0.35, -0.2, 2.5, 0.25);
    },
    brass(p, rx, rz) {
      const b = br[brN]; brN = (brN + 1) % BR;
      b.t = 1.6; b.x = p.x; b.y = p.y; b.z = p.z; const v = 1.4 + Math.random();
      b.vx = rx * v + rnd(0.3); b.vz = rz * v + rnd(0.3); b.vy = 1.6 + Math.random(); b.r = Math.random() * 6; b.s = 6 + Math.random() * 14;
    },
    dust(x, y, z, n = 4, color = '#a8876a') {
      for (let i = 0; i < n * density; i++) dust.emit(x + rnd(0.1), y + 0.05, z + rnd(0.1), rnd(0.8), 0.6 + Math.random() * 1.1, rnd(0.8), color, 0.16 + Math.random() * 0.14, 0.45 + Math.random() * 0.35, 1.8, 2, 0.75);
    },
    spark(x, y, z, nx = 0, nz = 0) {
      for (let i = 0; i < 6 * density; i++) glow.emit(x, y, z, nx * 2 + rnd(2), Math.random() * 2.4, nz * 2 + rnd(2), '#ffc56a', 0.04 + Math.random() * 0.03, 0.14 + Math.random() * 0.16, 9);
      api.dust(x, y - 0.1, z, 2, '#8a7565');
    },
    blood(x, y, z, dx, dz, big = false) {
      const n = (big ? 22 : 7) * density;
      for (let i = 0; i < n; i++) dust.emit(x + rnd(0.12), y + rnd(0.12), z + rnd(0.12), dx * (1 + Math.random() * 2) + rnd(1), rnd(1.2) + 0.8, dz * (1 + Math.random() * 2) + rnd(1), i % 3 ? '#17240f' : '#3c5418', (big ? 0.2 : 0.11) + Math.random() * 0.08, 0.3 + Math.random() * 0.4, 6, 0.8, 0.95);
    },
    acidSplash(x, y, z) { for (let i = 0; i < 9 * density; i++) glow.emit(x, y, z, rnd(1.6), Math.random() * 2, rnd(1.6), '#6faa1c', 0.1 + Math.random() * 0.08, 0.3 + Math.random() * 0.2, 7); },
    glob(i, x, y, z) {
      if (i >= globs.length) return;
      const m = globs[i]; m.visible = true; m.position.set(x, y, z); m.scale.setScalar(0.9 + Math.random() * 0.25);
      if (Math.random() < 0.5) glow.emit(x, y, z, rnd(0.2), rnd(0.2), rnd(0.2), '#5d8a18', 0.14, 0.2, 1);
    },
    endGlobs(n) { for (let i = n; i < globs.length; i++) globs[i].visible = false; },
    update(dt) {
      dust.update(dt); glow.update(dt);
      for (const f of flashes) if (f.t > 0 && (f.t -= dt) <= 0) f.s.visible = false;
      if (lightT > 0 && (lightT -= dt) <= 0) light.intensity = 0;
      for (let i = 0; i < BR; i++) {
        const b = br[i];
        if (b.t <= 0) continue;
        b.t -= dt; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.s * dt;
        const floor = heightAt(b.x, b.z) + 0.012;
        if (b.y < floor) { b.y = floor; b.vy = Math.abs(b.vy) * 0.3; b.vx *= 0.5; b.vz *= 0.5; b.s *= 0.4; }
        M.compose(V.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.r * 0.3, b.r, 0)), S.setScalar(1));
        brass.setMatrixAt(i, b.t > 0 ? M : ZERO);
      }
      brass.instanceMatrix.needsUpdate = true;
    },
    clear() { dust.clear(); glow.clear(); for (const b of br) b.t = 0; for (let i = 0; i < BR; i++) brass.setMatrixAt(i, ZERO); brass.instanceMatrix.needsUpdate = true; for (const f of flashes) { f.t = 0; f.s.visible = false; } light.intensity = 0; api.beginTracers(); api.endTracers(); api.endGlobs(0); },
  };
  api.endTracers();
  return api;
}
