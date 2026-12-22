// The operation map as real 3D ground. The simulation's own fine grid drives every shape, so what you see is
// exactly what blocks walking and shots:
//   map.fineLvl  height level per fine cell (4 per tile)  -> plateaus LEVEL_H metres apart
//   map.fine     0 open, 1 rock, 2+ cliff band            -> cliff faces, outcrops and the border ridge
//   map.ramps    oriented ramps                           -> smooth slopes between levels
// buildTerrain(map) -> { group, heightAt(x, z), normalAt(x, z), raycast(o, d, max), LEVEL_H }   (z here = sim y)
import * as THREE from 'three';
import { FS } from '../../src/map.js';
import { fbm2, noise2 } from './util3d.js';

export const LEVEL_H = 2.6;
const C = (h) => new THREE.Color(h);
// the approved Dustlands palette (client/terrain.js TOP / FACE), a little lighter because 3D light darkens it
const TOP = ['#6a4f3d', '#866a52', '#a58566', '#c2a37c'].map(C);
const ROCKC = C('#6b5c50'), ROCKHI = C('#94806c'), RAMPC = C('#a88a68'), PEBBLE = C('#4a3a30'), LICHEN = C('#66683c');

export function buildTerrain(map) {
  const W = map.w * FS, H = map.h * FS, N = W * H, fine = map.fine, lvl = map.fineLvl, sd = 77;
  const h = new Float32Array(N), rockD = new Float32Array(N);
  const chamfer = (d) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i]; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - W] + 1); if (x) v = Math.min(v, d[i - W - 1] + 1.414); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 1.414); } d[i] = v; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i]; if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + 1.414); if (x) v = Math.min(v, d[i + W - 1] + 1.414); } d[i] = v; }
    return d;
  };
  // 1. plateaus: each level edge rises over ~3 cells, always inside the solid cliff band
  for (let l = 1; l <= 3; l++) {
    const d = new Float32Array(N); let any = false;
    for (let i = 0; i < N; i++) { if (lvl[i] < l) d[i] = 0; else { d[i] = 1e6; any = true; } }
    if (!any) continue;
    chamfer(d);
    for (let i = 0; i < N; i++) if (d[i] > 0) { const x = i % W, y = (i - x) / W, t = Math.min(1, d[i] / (2.4 + noise2(x / 5, y / 5, sd) * 1.2)); h[i] += LEVEL_H * (0.12 * t + 0.88 * Math.min(1, t * 1.25) ** 0.8); }
  }
  // 2. ramps: a straight slope along each ramp's own direction, feathered into the cliff on both sides
  const rampW = new Float32Array(N), rampH = new Float32Array(N), HALF = 2.7;
  for (const q of map.ramps ?? []) {
    const [dx, dy] = q.down;
    const at = (a) => { const x = Math.floor((q.x + dx * a) * FS), y = Math.floor((q.y + dy * a) * FS); return x < 0 || y < 0 || x >= W || y >= H ? null : lvl[y * W + x]; };
    const hi = at(-HALF) ?? q.lvl, lo = at(HALF) ?? q.lvl - 1;
    if (hi <= lo) continue;
    for (let cy = Math.max(0, Math.floor((q.y - 5) * FS)); cy < Math.min(H, (q.y + 5) * FS); cy++) for (let cx = Math.max(0, Math.floor((q.x - 5) * FS)); cx < Math.min(W, (q.x + 5) * FS); cx++) {
      const ex = (cx + 0.5) / FS - q.x, ey = (cy + 0.5) / FS - q.y, a = ex * dx + ey * dy, b = Math.abs(-ex * dy + ey * dx), i = cy * W + cx;
      if (Math.abs(a) > HALF + 0.6) continue;
      const w = Math.min(1, Math.max(0, (2.35 - b) / 0.75)) * Math.min(1, Math.max(0, (HALF + 0.6 - Math.abs(a)) / 0.6));
      if (w <= rampW[i]) continue;
      const t = Math.min(1, Math.max(0, (a + HALF) / (2 * HALF)));
      rampW[i] = w; rampH[i] = LEVEL_H * (hi + (lo - hi) * (t * 0.7 + 0.3 * t * t * (3 - 2 * t)));
    }
  }
  for (let i = 0; i < N; i++) if (rampW[i] > 0) h[i] += (rampH[i] - h[i]) * rampW[i];
  // open cells the sim lets you cross at a level change, but that no ramp record covers, are softened a little
  // 3. rock: outcrops and the border ridge rise out of the ground by their distance from open ground
  const spot = new Uint8Array(N); // solid props (mounds, spires) stand on flat ground: no rock under them
  for (const p of map.props ?? []) if (p.solid) { const [x0, y0, sw, sh] = p.solid; for (let y = Math.floor((y0 - 0.5) * FS); y < (y0 + sh + 0.5) * FS; y++) for (let x = Math.floor((x0 - 0.5) * FS); x < (x0 + sw + 0.5) * FS; x++) if (x >= 0 && y >= 0 && x < W && y < H) spot[y * W + x] = 1; }
  for (let i = 0; i < N; i++) rockD[i] = fine[i] === 1 && !spot[i] ? 1e6 : 0;
  chamfer(rockD);
  const inner = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (rockD[i] <= 0) continue;
    const x = i % W, y = (i - x) / W, edge = Math.min(x, y, W - 1 - x, H - 1 - y), rim = Math.max(0, 1 - edge / 7);
    const d = rockD[i], n = fbm2(x / 9, y / 9, sd + 3), ridge = 1 - Math.abs(fbm2(x / 6, y / 6, sd + 9) * 2 - 1);
    inner[i] = Math.min(1, d / 2);
    // terraces: rock breaks in steps, not in smooth domes
    let up = Math.min(d, 2.2) * 0.62 + Math.max(0, d - 2.2) * 0.42 * (0.6 + n * 0.9); up = Math.min(up, 2.6 + n * 1.2); up *= 0.7 + ridge * 0.35;
    const st = 0.7, f = up / st, k = Math.floor(f); up = st * (k + Math.min(1, (f - k) * 2.4));
    h[i] += up * (1 - rim * 0.6) + rim * (2.2 + n * 1.6);
  }
  // 4. ground relief you can feel but that never matters to the rules
  for (let i = 0; i < N; i++) { const x = i % W, y = (i - x) / W; h[i] += (fbm2(x / 34, y / 34, sd + 21) - 0.5) * 0.7 + (noise2(x / 5, y / 5, sd + 5) - 0.5) * 0.07; }
  // 5. trails worn into the ground (map.props 'trail'): a shallow groove
  const worn = new Float32Array(N);
  for (const p of map.props ?? []) if (p.k === 'trail') for (let s = 0; s + 1 < p.pts.length; s++) {
    const [ax, ay] = p.pts[s], [bx, by] = p.pts[s + 1];
    for (let cy = Math.floor((Math.min(ay, by) - 1) * FS); cy < (Math.max(ay, by) + 1) * FS; cy++) for (let cx = Math.floor((Math.min(ax, bx) - 1) * FS); cx < (Math.max(ax, bx) + 1) * FS; cx++) {
      if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
      const px = (cx + 0.5) / FS, py = (cy + 0.5) / FS, ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((px - ax) * ux + (py - ay) * uy) / (ux * ux + uy * uy))), dd = Math.hypot(px - ax - ux * t, py - ay - uy * t);
      worn[cy * W + cx] = Math.max(worn[cy * W + cx], Math.max(0, 1 - dd / 0.65));
    }
  }
  for (const p of map.props ?? []) if (p.k === 'pit') { const R = 1.15 * p.s; for (let cy = Math.floor((p.y - R - 1) * FS); cy < (p.y + R + 1) * FS; cy++) for (let cx = Math.floor((p.x - R - 1) * FS); cx < (p.x + R + 1) * FS; cx++) { if (cx < 0 || cy < 0 || cx >= W || cy >= H || fine[cy * W + cx]) continue; const d = Math.hypot((cx + 0.5) / FS - p.x, (cy + 0.5) / FS - p.y) / R; if (d < 1) { h[cy * W + cx] -= (1 - d) * 0.55; worn[cy * W + cx] = Math.max(worn[cy * W + cx], (1 - d) * 1.2); } else if (d < 1.35) h[cy * W + cx] += (1 - Math.abs(d - 1.12) / 0.23) * 0.09 * (d > 0.89 ? 1 : 0); } }
  for (let i = 0; i < N; i++) h[i] -= Math.min(1, worn[i]) * 0.1;

  // ---- sampling -----------------------------------------------------------------------------------------------
  const heightAt = (x, z) => {
    const fx = Math.min(W - 1.001, Math.max(0, x * FS - 0.5)), fy = Math.min(H - 1.001, Math.max(0, z * FS - 0.5)), ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, i = iy * W + ix;
    return (h[i] * (1 - tx) + h[i + 1] * tx) * (1 - ty) + (h[i + W] * (1 - tx) + h[i + W + 1] * tx) * ty;
  };
  const normalAt = (x, z, out = new THREE.Vector3()) => { const e = 0.35; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); };
  // march a ray over the height field; returns the hit distance or null
  const raycast = (o, d, max = 80) => {
    let prev = 0; const step = 0.2;
    if (o.y < heightAt(o.x, o.z)) return 0;
    for (let t = step; t <= max; t += step + t * 0.004) {
      if (o.y + d.y * t < heightAt(o.x + d.x * t, o.z + d.z * t)) { let a = prev, b = t; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return b; }
      prev = t;
    }
    return null;
  };

  // ---- mesh, in chunks so off-screen ground is culled -----------------------------------------------------------
  const group = new THREE.Group(); group.name = 'terrain';
  const mat = groundMaterial();
  const col = new THREE.Color(), nrm = new THREE.Vector3();
  const CH = 48;
  const hv = (x, y) => h[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  for (let cy = 0; cy < H - 1; cy += CH) for (let cx = 0; cx < W - 1; cx += CH) {
    const nx = Math.min(CH, W - 1 - cx) + 1, ny = Math.min(CH, H - 1 - cy) + 1, pos = new Float32Array(nx * ny * 3), nor = new Float32Array(nx * ny * 3), cl = new Float32Array(nx * ny * 3), rk = new Float32Array(nx * ny), idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const gx = cx + i, gy = cy + j, k = gy * W + gx, o = j * nx + i;
      pos[o * 3] = (gx + 0.5) / FS; pos[o * 3 + 1] = h[k]; pos[o * 3 + 2] = (gy + 0.5) / FS;
      nrm.set(hv(gx - 1, gy) - hv(gx + 1, gy), 2 / FS, hv(gx, gy - 1) - hv(gx, gy + 1)).normalize();
      nor[o * 3] = nrm.x; nor[o * 3 + 1] = nrm.y; nor[o * 3 + 2] = nrm.z;
      const L = Math.min(3, Math.max(0, h[k] / LEVEL_H)), l0 = Math.min(2, Math.floor(L));
      col.copy(TOP[l0]).lerp(TOP[l0 + 1], Math.min(1, L - l0));
      const patch = fbm2(gx / 26, gy / 26, 5);
      col.multiplyScalar(0.8 + patch * 0.42);
      const lich = Math.max(0, noise2(gx / 15, gy / 15, 31) - 0.62) * 1.6 * Math.max(0, nrm.y - 0.8) * 5; col.lerp(LICHEN, Math.min(0.42, lich));
      if (rampW[k] > 0.3) col.lerp(RAMPC, 0.45 * rampW[k]);
      const steep = Math.min(1, Math.max(0, (0.86 - nrm.y) / 0.25)), rr = Math.max(steep, inner[k]);
      if (rr > 0) col.lerp(nrm.y > 0.8 ? ROCKHI : ROCKC, rr * 0.8);
      if (worn[k]) col.lerp(PEBBLE, Math.min(0.7, worn[k] * 0.6));
      // ambient occlusion: ground at the foot of something high is darker
      let occ = 0; for (const [ax, ay] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) occ += Math.max(0, Math.min(2.5, hv(gx + ax, gy + ay) - h[k] - 0.15));
      col.multiplyScalar(1 - Math.min(0.5, occ * 0.045));
      cl[o * 3] = col.r; cl[o * 3 + 1] = col.g; cl[o * 3 + 2] = col.b; rk[o] = rr;
      if (i < nx - 1 && j < ny - 1) { const a = o, b = o + 1, c = o + nx, d = c + 1; if (Math.abs(h[k] - h[k + W + 1]) < Math.abs(h[k + 1] - h[k + W])) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('rockiness', new THREE.BufferAttribute(rk, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; group.add(m);
  }
  group.add(outerRidge(map, hv, mat));
  return { group, heightAt, normalAt, raycast, LEVEL_H, isRockAt: (x, z) => rockD[Math.min(H - 1, Math.max(0, Math.floor(z * FS))) * W + Math.min(W - 1, Math.max(0, Math.floor(x * FS)))] };
}

// Land outside the playable map: the border rock carries on into broken ridges, so the edge is a valley wall.
function outerRidge(map, hv, mat) {
  const S = 1, M = 46, nx = map.w + 2 * M + 1, ny = map.h + 2 * M + 1, pos = [], col = [], rk = [], idx = [], id = new Int32Array(nx * ny).fill(-1), c = new THREE.Color();
  const inside = (x, z) => x > 0.5 && z > 0.5 && x < map.w - 0.5 && z < map.h - 0.5;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let x = (i - M) * S, z = (j - M) * S; if (inside(x, z) && inside(x - 1, z) && inside(x + 1, z) && inside(x, z - 1) && inside(x, z + 1) && x > 1.6 && z > 1.6 && x < map.w - 1.6 && z < map.h - 1.6) continue;
    const ex = Math.min(map.w - 0.3, Math.max(0.3, x)), ez = Math.min(map.h - 0.3, Math.max(0.3, z)), d = Math.hypot(x - ex, z - ez), b = hv(Math.floor(ex * FS), Math.floor(ez * FS));
    const n = fbm2(x / 9, z / 9, 91), r1 = 1 - Math.abs(fbm2(x / 13, z / 13, 93) * 2 - 1), k = Math.min(1, d / 26);
    let y = inside(x, z) ? b - 1.4 : b * (1 - Math.min(1, d / 14)) + Math.min(1, d / 14) * 4 + k * (3 + r1 * r1 * 17) + (n - 0.5) * Math.min(6, d * 0.9);
    const f = y / 1.3, q = Math.floor(f); y = 1.3 * (q + Math.min(1, (f - q) * 1.7)); if (d < 1.2) y = b - (inside(x, z) ? 1.4 : 0.05);
    id[j * nx + i] = pos.length / 3; pos.push(x, y, z); c.copy(ROCKC).lerp(ROCKHI, n * 0.9); col.push(c.r, c.g, c.b); rk.push(1);
  }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = id[j * nx + i], b = id[j * nx + i + 1], e = id[(j + 1) * nx + i], f = id[(j + 1) * nx + i + 1]; if (a < 0 || b < 0 || e < 0 || f < 0) continue; idx.push(a, e, b, b, e, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('rockiness', new THREE.Float32BufferAttribute(rk, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

// Vertex colours plus procedural detail in the shader: grain and small stones on flat ground, bent strata on
// cliffs and rock. No texture files.
const GLSL_NOISE = `
float h31(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float bumpH(vec3 p, float r){ return mix(vn3(p*6.)*.6 + vn3(p*15.)*.3, vn3(vec3(p.x*.6, p.y*5.2 + vn3(p*.9)*1.6, p.z*.6))*.5 + vn3(vec3(p.x*1.7, p.y*15. + vn3(p*.9)*4.6, p.z*1.7))*.2 + vn3(p*5.)*.3 + vn3(p*13.)*.16 + vn3(p*31.)*.055, r); }
float grain(vec3 p, float r){ float n = vn3(p*2.3)*.5 + vn3(p*7.)*.3 + vn3(p*21.)*.2;
  float s = vn3(vec3(p.x*.6, p.y*5.2 + vn3(p*.9)*1.6, p.z*.6)); float cr = smoothstep(.0,.07,abs(vn3(p*vec3(1.1,.45,1.1)+vn3(p*3.)*.35+4.)-.5));
  float s2 = vn3(vec3(p.x*1.7, p.y*15. + vn3(p*.9)*4.6, p.z*1.7));
  float peb = PEBK * smoothstep(.72,.86,vn3(p*9.+11.)); return mix(n*.85 + peb*.28 + .06, s*.3 + s2*.22 + n*.42 + vn3(p*34.)*.14 - (1.-cr)*.16, r); }`;
export function groundMaterial(rocky = false, opts = {}) { // rocky: false = read the per-vertex mask, a number = that much rock everywhere
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, ...opts });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${rocky !== false ? '' : 'attribute float rockiness;'}\nvarying vec3 vWp; varying float vRk;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wpp = vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wpp = instanceMatrix*wpp;\n#endif\n vWp = (modelMatrix*wpp).xyz; vRk = ${rocky !== false ? Number(rocky).toFixed(2) : 'rockiness'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying float vRk;\n#define PEBK ${rocky === false ? '1.' : '0.'}\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float gfar = smoothstep(55.,18.,length(vViewPosition)); float gr0 = grain(vWp, vRk);\n diffuseColor.rgb *= mix(1., .66 + gr0*.72, mix(.45,1.,gfar));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n if (gfar > .01) { float e_ = .025, b0 = bumpH(vWp, vRk); vec3 g_ = (vec3(bumpH(vWp+vec3(e_,0.,0.), vRk), bumpH(vWp+vec3(0.,e_,0.), vRk), bumpH(vWp+vec3(0.,0.,e_), vRk)) - b0) / e_; g_ = (viewMatrix*vec4(g_,0.)).xyz; normal = normalize(normal - mix(.05,.11,vRk)*gfar*(g_ - dot(g_,normal)*normal)); }`);
  };
  m.customProgramCacheKey = () => `ground${rocky}`;
  return m;
}
