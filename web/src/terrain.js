// Ground for the village corner: worn mud paths, muted coastal turf, shingle down to the sea.
// Vertex colours paint the regions; a neutral painted detail texture gives brush texture.
import * as THREE from 'three';
import { groundDetail } from './textures.js';
import { rng } from './util.js';
import * as PLAN from './plan.js';
let full = false;
export const useFull = (on) => { full = on; };
export const isFull = () => full;

const SIZE_C = 70;
export let SIZE = 70;
export const syncSize = () => { SIZE = full ? PLAN.SIZE : SIZE_C; };
const r = rng(99);
const bumps = Array.from({ length: 24 }, () => [r() * SIZE_C - SIZE_C / 2, r() * SIZE_C - SIZE_C / 2, 3 + r() * 6, (r() - 0.5) * 0.5]);

// Shore runs from south-west to south-east, sea beyond it (to the south and east).
const cShoreDist = (x, z) => (z + x * 0.35) - 15;          // > 0 is seaward
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Path network: segments the feet of the village have worn bare.
export const PATHS = [
  [[-3, -30], [-2, -12], [-1.2, -2.6]],          // north road down to the inn door
  [[-1.2, -2.6], [-1, 3], [3, 7], [8, 11.5]],     // square to the smokehouse and shore
  [[-1, 3], [-7, 4], [-12, 4.5], [-20, 7]],        // west lane past the cottage
  [[3, 7], [10, 7.4], [20, 6]],                    // east lane
];
function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
}
function cPathDist(x, z) {
  let d = 1e9;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i], p[i + 1]));
  return d;
}

function cHeightAt(x, z) {
  let h = 0;
  for (const [bx, bz, rad, amp] of bumps) h += amp * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (rad * rad));
  h *= 1 - sstep(10, 0, Math.hypot(x, z + 2) - 4) * 0.8;          // flatter in the village core
  h += Math.max(0, -z - 14) * 0.08;                                // rise to the north
  h -= sstep(-2, 6, shoreDist(x, z)) * 1.6;                        // fall to the sea
  return h;
}

export const shoreDist = (x, z) => (full ? PLAN.shoreDist(x, z) : cShoreDist(x, z));
export const pathDist = (x, z) => (full ? PLAN.pathDist(x, z) : cPathDist(x, z));
export const heightAt = (x, z) => (full ? PLAN.heightAt(x, z) : cHeightAt(x, z));
export function buildTerrain(quality) {
  syncSize();
  const seg = quality === 'phone' ? 80 : 140;
  const geo = full ? new THREE.PlaneGeometry(PLAN.SIZE, PLAN.SIZE * 0.9, quality === 'phone' ? 160 : 270, quality === 'phone' ? 144 : 243) : new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  geo.rotateX(-Math.PI / 2); if (full) geo.translate(PLAN.CENTER[0], 0, PLAN.CENTER[1]);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const turf = new THREE.Color(0x4c5236), turfDry = new THREE.Color(0x5e5a3e), heath = new THREE.Color(0x4e4448);
  const mud = new THREE.Color(full ? 0x6a5740 : 0x3f3428), mudWet = new THREE.Color(full ? 0x4c3e2e : 0x2c241c), shingle = new THREE.Color(0x6a655c), wetSand = new THREE.Color(0x3a3832);
  const c = new THREE.Color();
  const n = rng(5);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const noise = Math.sin(x * 0.7 + z * 0.3) * 0.5 + Math.sin(x * 0.23 - z * 0.61) * 0.5;
    c.copy(turf).lerp(turfDry, 0.5 + noise * 0.5);
    if (!full ? z < -14 : z < -46) c.lerp(heath, sstep(full ? -46 : -14, full ? -54 : -22, z) * 0.7);
    const pd = pathDist(x, z) + noise * 0.5 + (n() - 0.5) * 0.4;
    c.lerp(mud, 1 - sstep(1.1, 2.4, pd));
    c.lerp(mudWet, (1 - sstep(0.2, 1.0, pd)) * 0.5);
    const sd = shoreDist(x, z);
    c.lerp(shingle, sstep(-3, 0, sd));
    c.lerp(wetSand, sstep(1, 3, sd));
    if (full) PLAN.paint(x, z, c, noise);
    c.multiplyScalar(0.92 + (n() - 0.5) * 0.12);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const tex = groundDetail(5); tex.repeat.set(full ? PLAN.SIZE / 4 : SIZE / 4, full ? PLAN.SIZE * 0.9 / 4 : SIZE / 4);
  const mat = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}

// Soft dark contact shadow under buildings: the painted-AO look Albion-style art leans on.
let aoTex;
export function contactShadow(w, d, strength = 0.55) {
  if (!aoTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 20, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    aoTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: strength, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}
