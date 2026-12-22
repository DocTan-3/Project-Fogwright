// The bugs in 3D, rebuilt from the approved bug anatomy sheet (impact/bug-anatomy-all-five.png): same body plan, same
// colours, same joints. Each bug is one skinned mesh (one draw call) made of rigid parts, with its legs solved each frame
// so planted feet stay planted.
// References: tiger beetles and ants (Skitterling: narrow waist, sickle jaws), praying mantis (Warrior: long raised
// prothorax, folded raptorial forelegs, walking legs only on the block behind it), bombardier beetle and honeypot ant
// (Spitter: stretched sac showing between the plates), rhinoceros beetle (Ravager: pronotum shield, ribbed wing cases
// split down the back, head horns; front legs on the prothorax, the other two pairs behind it).
import * as THREE from 'three';
import { createGait, wrap } from './gait.js';
import { at, chamferBox, crease, loft, merge, mirrorX, noise3, paint, shell, tube } from './util3d.js';

export const BUG_TYPES = ['skitter', 'warrior', 'spitter', 'ravager'];
export const BUG_SIZE = { skitter: { h: 0.55, r: 0.45 }, warrior: { h: 1.45, r: 0.7 }, spitter: { h: 1.15, r: 0.65 }, ravager: { h: 1.75, r: 1.15 } };
const PI = Math.PI, C = { shell: '#6b3620', hi: '#a8683f', dark: '#26100a', mid: '#4c2414', tan: '#a88c62', steel: '#4b4f58', bone: '#e9ddb9', sac: '#5fd018', eye: '#a8f01c', rear: '#b96650', meat: '#8a6a30' };
const col = (h) => new THREE.Color(h);

// chitin: dark in the creases, warm on top, fine speckle
const chitin = (g, hex = C.shell, k = 1) => { const c = col(hex), hi = col(C.hi), d = col(C.dark), o = new THREE.Color(); return paint(g, hex, (x, y, z, nx, ny) => { const n = noise3(x * 13 + 30, y * 13 + 30, z * 13 + 30); o.copy(d).lerp(c, Math.min(1, 0.55 + ny * 0.45 + (n - 0.5) * 0.3)); if (hex === C.shell) o.lerp(hi, Math.max(0, ny - 0.35) * 0.55 * (0.6 + n * 0.6)); return o.multiplyScalar(k * (n > 0.78 ? 0.8 : 1)).clone(); }); };
const flat = (g, hex, k = 1) => { const c = col(hex); return paint(g, hex, (x, y, z, nx, ny) => k * (0.8 + 0.22 * ny + (noise3(x * 16 + 20, y * 16 + 20, z * 16 + 20) - 0.5) * 0.16)); };
const tip = (g, a, b, from, to, axis = 1) => { const p = col(a), q = col(b); return paint(g, a, (x, y, z) => { const v = [x, y, z][axis], t = Math.min(1, Math.max(0, (v - from) / (to - from))); return p.clone().lerp(q, t * t * (3 - 2 * t)); }); };
const glowing = (g, hex, k = 1) => { const q = flat(g.index ? g.toNonIndexed() : g, hex); q.userData.glow = k; return q; };
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, d = 12) => at(new THREE.SphereGeometry(r, d, Math.round(d * 0.7)).scale(sx, sy, sz), x, y, z);

// overlapping back plates: each segment starts tucked under the one before it and flares at its rear lip
function segments(z0, z1, n, prof, { gap = 0, under = C.mid, top = C.shell } = {}) {
  const out = []; for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1 - gap)) / n, r = (f) => { const z = a + (b - a) * f, t = (z - z0) / (z1 - z0); return { z, ...prof(Math.min(1, Math.max(0, t))) }; };
    const rg = [[0, 0.8], [0.02, 0.93], [0.3, 0.985], [0.6, 1.03], [0.86, 1.085], [0.98, 1.1], [1.04, 1.08], [1.05, 0.9]].map(([f, k]) => { const q = r(f); return { p: [0, q.y, q.z], rx: q.w * k, ry: q.h * k }; });
    const g = paint2(crease(loft(rg, 30), 0.75), top, under), c = g.attributes.color, p = g.attributes.position; for (let v = 0; v < c.count; v++) { const f = (p.getZ(v) - a) / (b - a), k = f < 0.3 ? 0.42 + 1.6 * f : f > 0.93 ? 0.55 : f > 0.8 ? 1.28 : 0.92; c.setXYZ(v, c.getX(v) * k, c.getY(v) * k, c.getZ(v) * k); } out.push(g); } return out;
}
const paint2 = (g, top, under) => { const t = chitin(g, top), c = t.attributes.color, n = t.attributes.normal, u = col(under), o = new THREE.Color(); for (let i = 0; i < c.count; i++) { const k = Math.min(1, Math.max(0, -n.getY(i) * 1.4 - 0.05)); if (k > 0) { o.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(u, k * 0.7); c.setXYZ(i, o.r, o.g, o.b); } } return t; };

// a leg pair of segments. Origin at the upper joint, running down -Y; +Z is the outside of the bend
function femur(l, r, spines = 2) { const g = [chitin(loft([[0.03 * l, r * 0.7], [0, r * 0.95], [-l * 0.22, r * 1.12], [-l * 0.6, r * 0.86], [-l * 0.92, r * 0.62], [-l, r * 0.66], [-l * 1.05, r * 0.4]].map(([y, w]) => ({ p: [0, y, 0], rx: w * 0.82, ry: w })), 12), C.shell)]; g.push(flat(ball(r * 0.68, 0, -l, 0), C.dark), chitin(ball(r * 1.28, 0, -r * 0.1, 0, 0.95, 1.1, 1.05, 14), C.mid), flat(new THREE.TorusGeometry(r * 0.98, r * 0.2, 7, 16).rotateX(PI / 2).translate(0, -r * 1.05, 0), C.dark)); for (let i = 0; i < spines; i++) { const y = -l * (0.45 + i * 0.22); g.push(tip(tube([[0, y, r * 0.75], [0, y - r * 0.3, r * 1.25], [0, y - r * 0.9, r * 1.55]], [r * 0.24, r * 0.13, 0.002], 6), C.mid, C.bone, r * 0.9, r * 1.6, 2)); } return merge(g); }
function tibia(l, r, spurs = 2) { const g = [], main = loft([[r * 0.4, r * 0.4], [0, r * 0.72], [-l * 0.12, r * 0.66], [-l * 0.5, r * 0.46], [-l * 0.78, r * 0.33], [-l * 0.93, r * 0.17], [-l, 0.004]].map(([y, w], i) => ({ p: [0, y, -Math.sin(Math.min(1, -y / l) * PI) * r * 0.35], rx: w * 0.8, ry: w })), 11); g.push(paint(main, C.mid, (x, y, z, nx, ny) => { const t = -y / l, band = t > 0.3 && t < 0.7 && Math.abs(((t * 9) % 1) - 0.5) < 0.12 ? 0.6 : 1; return col(C.mid).lerp(col(C.hi), 0.25 + 0.2 * nx).lerp(col(C.bone), Math.min(1, Math.max(0, (t - 0.72) / 0.16))).multiplyScalar(band); })); for (let i = 0; i < spurs; i++) { const y = -l * (0.42 + i * 0.2); g.push(tip(tube([[0, y, r * 0.2], [0, y - r * 0.5, r * 0.75], [0, y - r * 1.1, r * 0.95]], [r * 0.16, r * 0.09, 0.002], 5), C.dark, C.bone, r * 0.3, r, 2)); } return merge(g); }
const eyes = (list, r) => list.flatMap(([x, y, z, k = 1]) => [-1, 1].map((s) => glowing(ball(r * k, s * x, y, z, 1, 1, 1, 9), C.eye, 1)));
const fang = (pts, rad, dark = C.dark) => { const z = pts.map((p) => p[2]); return tip(tube(pts, rad, 8), dark, C.bone, Math.min(...z) + (Math.max(...z) - Math.min(...z)) * 0.15, Math.max(...z), 2); };

const DEF = {};
DEF.skitter = () => {
  const abd = [...segments(-0.02, -0.4, 5, (t) => ({ w: 0.135 * Math.sin(PI * (0.2 + t * 0.7)) ** 0.7, h: 0.115 * Math.sin(PI * (0.2 + t * 0.7)) ** 0.7, y: 0.02 + 0.03 * Math.sin(t * PI) })),
    flat(ball(0.055, 0, 0.0, -0.4, 1, 0.85, 0.7), C.rear)], body = [chitin(ball(0.045, 0, 0.0, 0.0)), chitin(crease(loft([[-0.02, 0.05], [0.02, 0.1], [0.09, 0.112], [0.16, 0.08], [0.2, 0.05]].map(([z, w]) => ({ p: [0, 0.01, z], rx: w, ry: w * 0.86 })), 18), 0.8)),
    chitin(shell([{ y: 0.05, a0: -1.2, a1: 1.2, rx: 0.1, rz: 0.1 }, { y: 0.0, a0: -1.35, a1: 1.35, rx: 0.115, rz: 0.115 }], 0.012, 12).rotateX(-PI / 2 - 0.25).translate(0, 0.0, 0.1), C.hi)];
  const head = [chitin(crease(loft([[-0.05, 0.045], [-0.01, 0.085], [0.06, 0.09], [0.12, 0.07], [0.15, 0.04]].map(([z, w]) => ({ p: [0, 0, z], rx: w * 1.05, ry: w * 0.78 })), 18), 0.8)), ...eyes([[0.062, 0.038, 0.075], [0.07, 0.02, 0.105, 0.75], [0.045, 0.055, 0.045, 0.7]], 0.021)];
  for (const s of [-1, 1]) head.push(tip(tube([[s * 0.035, 0.05, 0.11], [s * 0.075, 0.13, 0.17], [s * 0.12, 0.15, 0.26], [s * 0.16, 0.12, 0.34]], [0.01, 0.007, 0.005, 0.002], 6), C.dark, C.mid, 0, 0.16));
  const jaw = merge([fang([[0, 0, 0], [0.045, -0.005, 0.05], [0.05, -0.012, 0.11], [0.022, -0.018, 0.16], [-0.012, -0.02, 0.18]], [0.026, 0.026, 0.02, 0.012, 0.002])]);
  return { parts: { body: merge2(body), abd: merge2(abd), head: merge2(head), jawL: jaw, jawR: mirrorX(jaw) }, waist: [0, 0, 0], h: 0.3, head: [0, 0.03, 0.19], jaw: [0.045, -0.022, 0.12], S: 0.85, lift: 0.09,
    legs: [[0.07, -0.01, 0.13, 0.4, 0.36], [0.085, -0.01, 0.07, 0.5, 0.03], [0.07, -0.01, 0.0, 0.42, -0.36]].map(([x, y, z, fx, fz]) => ({ hip: [x, y, z], foot: [fx, fz], l1: 0.27, l2: 0.42, r: 0.034 })) };
};
DEF.warrior = () => {
  const abd = [...segments(-0.16, -0.95, 6, (t) => ({ w: 0.25 * Math.sin(PI * (0.17 + t * 0.72)) ** 0.75, h: 0.21 * Math.sin(PI * (0.17 + t * 0.72)) ** 0.75, y: -0.03 - 0.1 * t })), flat(ball(0.1, 0, -0.14, -0.95, 1, 0.85, 0.7), C.rear)].map((g) => g.translate(0, 0.01, 0.14)), body = [
    chitin(ball(0.085, 0, -0.01, -0.14)), chitin(crease(loft([[-0.17, 0.09], [-0.1, 0.17], [0.03, 0.19], [0.13, 0.15], [0.2, 0.1]].map(([z, w]) => ({ p: [0, 0.02 + Math.max(0, z) * 0.35, z], rx: w, ry: w * 0.92 })), 20), 0.8)), // meso + metathorax: both walking pairs start here
    chitin(crease(loft([[0.1, 0.03, 0.1], [0.2, 0.13, 0.115], [0.32, 0.27, 0.105], [0.42, 0.4, 0.115], [0.49, 0.49, 0.1], [0.53, 0.53, 0.06]].map(([z, y, w]) => ({ p: [0, y, z], rx: w, ry: w * 0.92 })), 18), 0.8))]; // raised prothorax
  // rank 1 front armour: a tan saddle over the prothorax, laid on its slope
  body.push(flat(crease(loft([[0.15, 0.1, 0.09], [0.17, 0.135, 0.128], [0.3, 0.285, 0.128], [0.44, 0.45, 0.135], [0.48, 0.5, 0.1]].map(([z, y, w]) => ({ p: [0, y + 0.03, z - 0.028], rx: w, ry: w * 0.9 })), 18, (a) => (Math.sin(a) > -0.05 ? 1 : 0.86)), 0.7), C.tan));
  for (let i = 0; i < 3; i++) body.push(tip(tube([[0, 0.255 + i * 0.12, 0.185 + i * 0.095], [0, 0.325 + i * 0.12, 0.135 + i * 0.095], [0, 0.36 + i * 0.12, 0.08 + i * 0.095]], [0.03, 0.017, 0.002], 7), C.tan, C.bone, 0.27 + i * 0.12, 0.36 + i * 0.12));
  const head = [chitin(crease(loft([[-0.07, 0.07, 0.02], [-0.02, 0.115, 0.03], [0.06, 0.13, 0.02], [0.14, 0.1, -0.01], [0.2, 0.06, -0.045], [0.23, 0.03, -0.06]].map(([z, w, y]) => ({ p: [0, y, z], rx: w * 1.12, ry: w * 0.85 })), 20), 0.8)), flat(crease(loft([[-0.09, 0.075, 0.05], [-0.06, 0.115, 0.055], [0.04, 0.125, 0.05], [0.11, 0.09, 0.04], [0.125, 0.06, 0.03]].map(([z, w, y]) => ({ p: [0, y, z], rx: w * 0.95, ry: w * 0.78 })), 18), 0.7), C.tan), ...eyes([[0.12, 0.035, 0.1], [0.105, 0.0, 0.145, 0.85], [0.088, 0.068, 0.12, 0.6]], 0.03)];
  const jaw = merge([fang([[0, 0, 0], [0.05, -0.01, 0.06], [0.055, -0.03, 0.14], [0.02, -0.05, 0.2], [-0.02, -0.06, 0.225]], [0.032, 0.032, 0.025, 0.014, 0.002])]);
  // raptorial arm: coxa + thick spined upper arm, then a long bone scythe with a cutting edge
  const armU = [femur(0.5, 0.075, 0)]; for (let i = 0; i < 4; i++) armU.push(tip(tube([[0, -0.16 - i * 0.075, -0.06], [0, -0.18 - i * 0.075, -0.1], [0, -0.21 - i * 0.075, -0.13]], [0.016, 0.01, 0.002], 6), C.dark, C.bone, 0.06, 0.13, 2)); // spines on the gripping side
  const bl = []; for (let i = 0; i <= 14; i++) { const t = i / 14; bl.push({ p: [0, -0.72 * t, -0.2 * Math.sin(t * PI * 0.62) * t * 1.2 + 0.03 * Math.sin(t * PI)], rx: 0.03 * (1 - t) ** 0.6 + 0.002, ry: (0.062 + 0.03 * Math.sin(t * PI)) * (1 - t) ** 0.55 + 0.002 }); }
  const blade = [paint(crease(loft(bl, 10, (a) => (Math.sin(a) < -0.6 || Math.sin(a) > 0.6 ? 1 : 0.75), 1.4), 0.6), C.bone, (x, y, z) => col(C.mid).lerp(col(C.bone), Math.min(1, Math.max(0, (-y - 0.06) / 0.2))).multiplyScalar(0.82 + 0.25 * noise3(x * 20, y * 6, z * 20))), flat(ball(0.056, 0, 0, 0), C.dark), chitin(loft([[0.035, 0.03], [0.0, 0.058], [-0.07, 0.052], [-0.13, 0.036]].map(([y, w]) => ({ p: [0, y, 0], rx: w * 0.9, ry: w * 1.25 })), 12), C.mid)];
  return { parts: { body: merge2(body), abd: merge2(abd), head: merge2(head), jawL: jaw, jawR: mirrorX(jaw), armL: merge(armU), armR: merge(armU), bladeL: merge(blade), bladeR: merge(blade) }, waist: [0, -0.01, -0.14], h: 0.72, head: [0, 0.58, 0.55], jaw: [0.06, -0.055, 0.17], S: 1.5, lift: 0.18, arms: { hip: [0.1, 0.45, 0.47], l1: 0.5, l2: 0.7 },
    legs: [[0.14, 0.02, 0.06, 0.72, 0.5], [0.14, 0.0, -0.08, 0.74, -0.62]].map(([x, y, z, fx, fz]) => ({ hip: [x, y, z], foot: [fx, fz], l1: 0.58, l2: 0.92, r: 0.075 })) };
};
DEF.spitter = () => {
  const sp = (t) => ({ w: 0.36 * Math.sin(PI * (0.14 + t * 0.74)) ** 0.72, h: 0.33 * Math.sin(PI * (0.14 + t * 0.74)) ** 0.72, y: 0.1 + 0.07 * Math.sin(t * PI) });
  const sac = [glowing(loft(Array.from({ length: 11 }, (_, i) => { const q = sp(i / 10); return { p: [0, q.y, -0.12 - 0.76 * (i / 10)], rx: q.w * 0.955, ry: q.h * 0.955 }; }), 24, (a, t) => 1 + 0.02 * Math.sin(a * 7 + t * 20)), C.sac, 0.75)];
  const plates = segments(-0.1, -0.88, 5, sp, { gap: 0.42 }); plates.push(flat(ball(0.12, 0, 0.09, -0.86, 1, 0.8, 0.6), C.rear));
  const body = [chitin(crease(loft([[-0.14, 0.1], [-0.06, 0.18], [0.08, 0.2], [0.2, 0.15], [0.27, 0.1]].map(([z, w]) => ({ p: [0, 0.03, z], rx: w, ry: w * 0.85 })), 20), 0.8)), chitin(crease(loft([[-0.05, 0.12], [-0.03, 0.165], [0.12, 0.175], [0.2, 0.12], [0.21, 0.09]].map(([z, w]) => ({ p: [0, 0.07, z], rx: w, ry: w * 0.8 })), 20), 0.7), C.hi)];
  const head = [chitin(crease(loft([[-0.08, 0.08, 0], [0, 0.125, 0.01], [0.1, 0.12, 0], [0.17, 0.085, 0.0], [0.2, 0.07, 0.0]].map(([z, w, y]) => ({ p: [0, y, z], rx: w, ry: w * 0.85 })), 20), 0.8)), ...eyes([[0.092, 0.055, 0.1], [0.105, 0.025, 0.13, 0.75]], 0.026)];
  // nozzle: ringed muscular tube with a flared lip and glowing throat
  for (let i = 0; i < 5; i++) { const z = 0.16 + i * 0.055, w = 0.078 - i * 0.008; head.push(flat(loft([[0, w * 0.88], [0.012, w * 1.05], [0.042, w * 1.03], [0.058, w * 0.84]].map(([d, r]) => ({ p: [0, 0.004 * i, z + d], rx: r, ry: r })), 16), i % 2 ? '#8d4a30' : '#a65c3a')); }
  head.push(flat(new THREE.TorusGeometry(0.047, 0.016, 8, 18).translate(0, 0.02, 0.45), '#c07a4c'), glowing(ball(0.043, 0, 0.02, 0.447, 1, 1, 0.6), C.sac, 1.3));
  for (const s of [-1, 1]) head.push(tip(tube([[s * 0.07, -0.05, 0.13], [s * 0.1, -0.085, 0.2], [s * 0.07, -0.1, 0.27], [s * 0.03, -0.1, 0.3]], [0.022, 0.018, 0.011, 0.002], 7), C.dark, C.bone, 0.16, 0.3, 2)); // feeding palps
  return { parts: { body: merge2([...body]), sac: merge2([...sac, ...plates]), head: merge2(head) }, h: 0.55, head: [0, 0.07, 0.28], S: 0.95, lift: 0.12,
    legs: [[0.13, -0.03, 0.17, 0.56, 0.5], [0.15, -0.04, 0.06, 0.68, 0.06], [0.13, -0.04, -0.05, 0.6, -0.42]].map(([x, y, z, fx, fz]) => ({ hip: [x, y, z], foot: [fx, fz], l1: 0.42, l2: 0.64, r: 0.058 })) };
};
DEF.ravager = () => {
  const body = [];
  // soft belly, then two ribbed wing cases meeting at a black split
  body.push(flat(loft([[0.3, 0.42, -0.08], [0.0, 0.62, -0.12], [-0.6, 0.66, -0.12], [-1.15, 0.45, -0.1], [-1.4, 0.2, -0.05]].map(([z, w, y]) => ({ p: [0, y, z], rx: w, ry: w * 0.52 })), 24), C.meat, 0.6));
  const el = (s) => { const n = 26, seg = 56, pos = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, z = 0.28 - 1.62 * t, f = Math.sin(PI * (0.2 + t * 0.77)) ** 0.5, w = 0.8 * f, h = 0.74 * f; for (let j = 0; j <= seg; j++) { const a = (j / seg) * 1.68, rib = 1 + 0.055 * Math.abs(Math.sin(a * 7.5)) ** 0.55 - (j === 0 ? 0.05 : 0) - (i === n ? 0.06 : 0); pos.push(s * (0.014 + Math.sin(a) * w * rib), -0.06 + Math.cos(a) * h * rib, z); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; if (s > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return paint(g, C.shell, (x, y, z, nx, ny) => { const a = Math.atan2(Math.abs(x) / 0.8, (y + 0.06) / 0.74), gr = Math.abs(Math.sin(a * 7.5)), n2 = noise3(x * 9 + 20, y * 9 + 20, z * 9 + 20); return col(C.dark).lerp(col(C.shell), 0.1 + 0.9 * gr ** 0.8).lerp(col(C.hi), Math.max(0, ny - 0.3) * 0.5 * n2 * 1.4).multiplyScalar(n2 > 0.74 ? 0.72 : 1); }); };
  body.push(el(1), el(-1)); { const sp = []; for (let i = 0; i <= 14; i++) { const t = i / 14, f = Math.sin(PI * (0.2 + t * 0.77)) ** 0.5; sp.push([0, -0.075 + 0.74 * f, 0.26 - 1.58 * t]); } body.push(flat(tube(sp, sp.map(() => 0.03), 6), '#0c0504')); }
  body.push(...segments(-1.18, -1.52, 3, (t) => ({ w: 0.42 * (1 - t * 0.55), h: 0.3 * (1 - t * 0.5), y: -0.08 })), flat(ball(0.2, 0, -0.1, -1.5, 1.1, 0.85, 0.5), C.rear));
  // pronotum shield: rolled rear rim, a groove, a raised centre with two bosses, and a rolled front lip round the neck
  const pr = [[0.2, 0.6, 0.5, 0], [0.21, 0.74, 0.62, 0], [0.25, 0.8, 0.68, 0], [0.3, 0.79, 0.67, 0], [0.325, 0.735, 0.615, 0], [0.36, 0.745, 0.62, 0], [0.48, 0.71, 0.59, -0.015], [0.6, 0.61, 0.51, -0.035], [0.68, 0.52, 0.43, -0.055], [0.7, 0.485, 0.4, -0.06], [0.73, 0.515, 0.43, -0.06], [0.77, 0.5, 0.415, -0.065], [0.785, 0.42, 0.34, -0.07]];
  { const g = chitin(crease(loft(pr.map(([z, w, h, y]) => ({ p: [0, y, z], rx: w, ry: h })), 44, (a, t) => (Math.sin(a) < -0.25 ? 0.84 : 1 + (t > 0.35 && t < 0.75 ? 0.07 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.42) / 0.16) ** 2)) * (Math.sin(a) > 0 ? 1 : 0) : 0))), 0.6)), c = g.attributes.color, p = g.attributes.position; for (let i = 0; i < c.count; i++) { const z = p.getZ(i), k = z < 0.31 ? 1.18 : Math.abs(z - 0.33) < 0.012 || Math.abs(z - 0.7) < 0.012 ? 0.4 : z > 0.72 ? 1.2 : 0.95; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } body.push(g); }
  body.push(flat(loft([[0.24, 0.02, 0.66], [0.2, 0.13, 0.655], [0.1, 0.1, 0.665], [0.0, 0.05, 0.68], [-0.07, 0.006, 0.69]].map(([z, w, y]) => ({ p: [0, y, z], rx: w, ry: 0.035 })), 12), C.mid)); // scutellum wedge at the head of the split
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) body.push(tip(at(new THREE.ConeGeometry(0.045, 0.16, 8), s * (0.72 - i * 0.14), 0.24 + i * 0.13, 0.26, 0.1, 0, s * -(1.15 - i * 0.28)), C.mid, C.bone, 0.24 + i * 0.13, 0.32 + i * 0.13)); // rim knobs
  // rank 1 side armour: overlapping tan skirt plates that follow the rim of the shield and wing cases, each lapping the next
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z0 = 0.62 - i * 0.31, z1 = z0 - 0.36, W = (z) => (z > 0.24 ? 0.8 - Math.max(0, z - 0.4) * 0.75 : 0.83 * Math.max(0.08, Math.sin(PI * (0.2 + ((0.28 - z) / 1.62) * 0.77))) ** 0.5), n = 6, rows = [[0.2, 0.93, 0], [0.13, 1.015, 0.012], [-0.04, 1.05, 0.02], [-0.2, 1.02, 0.015], [-0.26, 0.96, 0]], pos = [], idx = [];
    for (const inr of [0, 1]) for (let a = 0; a < rows.length; a++) for (let b = 0; b <= n; b++) { const f = b / n, z = z0 + (z1 - z0) * f, e = Math.min(1, Math.min(f, 1 - f) * 5), [y, k, o] = rows[a]; pos.push(s * (W(z) * k + o + 0.035 * (1 - f) - inr * 0.045 + (inr ? 0 : 0.02 * e)), y * (a === 4 || a === 3 ? 0.82 + 0.18 * e : 1) - 0.04, z); }
    const N = n + 1, R = rows.length, q = (a, b, c, d) => (s < 0 ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d)); for (let a = 0; a < R - 1; a++) for (let b = 0; b < n; b++) { const v = a * N + b; q(v, v + 1, v + N, v + N + 1); const w = R * N + v; q(w + 1, w, w + N + 1, w + N); }
    for (let b = 0; b < n; b++) { q(R * N + b, R * N + b + 1, b, b + 1); const v = (R - 1) * N + b; q(v, v + 1, R * N + v, R * N + v + 1); } for (let a = 0; a < R - 1; a++) { const v = a * N; q(R * N + v, v, R * N + v + N, v + N); q(v + n, R * N + v + n, v + N + n, R * N + v + N + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const h = crease(g.toNonIndexed(), 0.6); body.push(paint(h, C.tan, (x, y, z, nx, ny) => { const n2 = noise3(x * 11 + 20, y * 11 + 20, z * 11 + 20), ed = Math.min(z0 - z, z - z1, y + 0.29, 0.17 - y) < 0.025 ? 1.18 : 0.92; return (0.72 + 0.25 * ny + (n2 - 0.5) * 0.35) * ed; }));
  }
  const head = [chitin(crease(loft([[-0.14, 0.2], [-0.02, 0.33], [0.14, 0.35], [0.28, 0.27], [0.36, 0.17]].map(([z, w]) => ({ p: [0, 0, z], rx: w * 1.06, ry: w * 0.76 })), 26), 0.75))];
  // rank 2 front armour: tan brow plate under a steel outer band
  const brow = (r, th, a, z, hex, y0, y1) => flat(shell([{ y: y0, a0: -a, a1: a, rx: r, rz: r * 0.86 }, { y: (y0 + y1) / 2, a0: -a * 1.04, a1: a * 1.04, rx: r * 1.02, rz: r * 0.88 }, { y: y1, a0: -a * 0.94, a1: a * 0.94, rx: r * 0.92, rz: r * 0.78 }], th, 16).translate(0, 0, z), hex);
  head.push(brow(0.4, 0.05, 1.15, 0.05, C.tan, 0.04, 0.24), brow(0.425, 0.045, 1.05, 0.05, C.steel, 0.1, 0.19)); for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) head.push(flat(ball(0.022, Math.sin(a) * 0.43, 0.145, 0.05 + Math.cos(a) * 0.37, 1, 1, 1, 8), '#7c828c'));
  head.push(...eyes([[0.2, 0.0, 0.335], [0.255, -0.015, 0.285, 0.85]], 0.036));
  const horn = (pts, rad) => paint(tube(pts, rad, 12), C.bone, (x, y, z) => { const p0 = pts[0], p1 = pts[pts.length - 1], t = Math.min(1, Math.max(0, ((y - p0[1]) * (p1[1] - p0[1]) + (z - p0[2]) * (p1[2] - p0[2])) / ((p1[1] - p0[1]) ** 2 + (p1[2] - p0[2]) ** 2))); return col('#4b2c1c').lerp(col(C.bone), Math.min(1, t * 2.2)).multiplyScalar(0.82 + 0.28 * noise3(x * 5, t * 26, z * 5)); });
  for (const s of [-1, 1]) head.push(horn([[s * 0.24, 0.04, 0.24], [s * 0.4, 0.1, 0.42], [s * 0.45, 0.24, 0.62], [s * 0.37, 0.42, 0.8], [s * 0.26, 0.54, 0.88]], [0.095, 0.085, 0.066, 0.04, 0.004])); // paired horns
  head.push(horn([[0, -0.08, 0.28], [0, -0.09, 0.48], [0, 0.0, 0.7], [0, 0.17, 0.86]], [0.13, 0.115, 0.075, 0.006])); // plow horn, low in the middle
  const jaw = merge([fang([[0, 0, 0], [0.07, -0.02, 0.07], [0.07, -0.05, 0.16], [0.01, -0.07, 0.23]], [0.05, 0.05, 0.034, 0.004])]);
  return { parts: { body: merge2(body), head: merge2(head), jawL: jaw, jawR: mirrorX(jaw) }, h: 0.92, head: [0, -0.08, 0.82], jaw: [0.09, -0.2, 0.2], S: 1.25, lift: 0.16,
    legs: [[0.42, -0.24, 0.5, 1.02, 0.86], [0.5, -0.26, -0.1, 1.24, -0.12], [0.44, -0.26, -0.55, 1.1, -1.1]].map(([x, y, z, fx, fz]) => ({ hip: [x, y, z], foot: [fx, fz], l1: 0.6, l2: 0.88, r: 0.135 })) };
};
// merge that keeps a per-vertex glow amount
function merge2(list) { const parts = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.userData = g.userData; return q; }), glow = new Float32Array(parts.reduce((n, g) => n + g.attributes.position.count, 0)); let o = 0; for (const g of parts) { glow.fill(g.userData.glow ?? 0, o, o + g.attributes.position.count); o += g.attributes.position.count; } const m = merge(parts); m.userData.glow = glow; return m; }

const cache = {};
function make(type) { // one skinned geometry per type: every part is bound rigidly to its own bone
  if (cache[type]) return cache[type];
  const d = DEF[type](), names = Object.keys(d.parts), geos = names.map((n) => d.parts[n]);
  d.legs.forEach((l, i) => { const f = femur(l.l1, l.r), t = tibia(l.l2, l.r); for (const s of ['L', 'R']) { names.push(`f${i}${s}`, `t${i}${s}`); geos.push(f, t); } });
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), gl = new Float32Array(n); let o = 0;
  geos.forEach((g, i) => { const c = g.attributes.position.count; for (let k = 0; k < c; k++) { si[(o + k) * 4] = i; sw[(o + k) * 4] = 1; } if (g.userData.glow?.length) gl.set(g.userData.glow, o); o += c; });
  const geo = merge(geos.map((g) => g.clone())); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return (cache[type] = { ...d, names, geo });
}
function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.08 }), u = { flash: { value: 0 }, life: { value: 1 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { s.uniforms.flash = u.flash; s.uniforms.life = u.life; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow; vO = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec3 vO; uniform float flash, life;\nvec3 bh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }\nvec3 bn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z); }').replace('#include <roughnessmap_fragment>', 'vec3 bA = bn(vO*46.+9.), bB = bn(vO*15.+3.); float roughnessFactor = roughness * (.75 + .6*bB.x);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + ((bA-.5)*.2 + (bB-.5)*.22) * (1.-vGlow));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlow * .75 * life + vec3(1.,.42,.18) * flash * .16; diffuseColor.rgb *= mix(.62, 1., life) * (1. - .5*vGlow);'); };
  m.customProgramCacheKey = () => 'bug'; return m;
}

const V = () => new THREE.Vector3(), a_ = V(), b_ = V(), x_ = V(), y_ = V(), z_ = V(), el = V(), pole = V(), hipv = V(), footv = V(), m4 = new THREE.Matrix4(), I = new THREE.Matrix4();
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
function aim(o, a, b, front) { y_.subVectors(a, b).normalize(); z_.copy(front).addScaledVector(y_, -front.dot(y_)).normalize(); x_.crossVectors(y_, z_); m4.makeBasis(x_, y_, z_); o.quaternion.setFromRotationMatrix(m4); o.position.copy(a); }
function solve(a, t, l1, l2, pl, out) { a_.subVectors(t, a); let d = a_.length(); const mx = l1 + l2 - 0.003, mn = Math.abs(l1 - l2) + 0.02; if (d > mx) { t.copy(a).addScaledVector(a_, mx / d); d = mx; } a_.normalize(); d = Math.max(mn, d); const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); b_.copy(pl).addScaledVector(a_, -pl.dot(a_)).normalize(); out.copy(a).addScaledVector(a_, k).addScaledVector(b_, h); }

export function createBug(type) {
  const D = make(type), root = new THREE.Group(), flip = new THREE.Group(); root.add(flip);
  const bones = D.names.map(() => new THREE.Bone()), B = {}; D.names.forEach((n, i) => { B[n] = bones[i]; flip.add(bones[i]); });
  const mat = material(), mesh = new THREE.SkinnedMesh(D.geo, mat); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); mesh.bind(new THREE.Skeleton(bones, bones.map(() => I.clone())), I);
  const sz = BUG_SIZE[type]; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, sz.h * 0.5, 0), sz.r * 2.2 + 0.4);
  const s = { t: Math.random() * 9, d: 0, fl: 0, vx: 0, vz: 0, yaw: null, turn: 0, wi: 0, st: 0, side: 1, sx: 0, sz: 0, ax: 0, ay: 0, vy: 0, vw: 0 }, q = new THREE.Quaternion(), qa = new THREE.Quaternion(), ea = new THREE.Euler(), u = mat.userData.u;
  // legs work in two groups of three (or crossed pairs), one always carrying the body
  const L = []; D.legs.forEach((l, i) => { for (const [k, sd] of [['L', 1], ['R', -1]]) L.push({ l, i, k, sd }); });
  const gait = createGait(L.map((o) => (((o.i + (o.sd > 0 ? 0 : 1)) % 2) * 0.5 + (D.legs.length > 2 ? o.i * 0.035 : 0)) % 1)); gait.phase = Math.random();
  const heavy = type === 'ravager', ROLL = { skitter: 2.8, warrior: 1.45, spitter: 2.6, ravager: 0.3 }[type], REST = { skitter: 0.13, warrior: 0.21, spitter: 0.43, ravager: 0.53 }[type], DIE = heavy ? 1.5 : 1.05;
  const bug = { root, type, mesh, gait, dead: false,
    hit() { s.fl = 1; }, die(dx = 0, dz = 1) { bug.dead = true; s.side = Math.random() < 0.5 ? 1 : -1; const c = Math.cos(root.rotation.y), n = Math.sin(root.rotation.y), lx = dx * c - dz * n; if (Math.abs(lx) > 0.2) s.side = Math.sign(lx); },
    reset() { bug.dead = false; s.d = s.fl = s.wi = s.st = s.vx = s.vz = 0; s.yaw = null; u.life.value = 1; gait.reset(); },
    // vx, vz: velocity in the bug's own space (or just speed, straight ahead). slopeX, slopeZ: rise of the ground per metre
    update(dt, { speed = 0, vx = 0, vz = speed, attack = 0, slopeX = 0, slopeZ = 0 } = {}) {
      const dead = bug.dead, e = (r) => 1 - Math.exp(-r * dt), ry = root.rotation.y, dyaw = s.yaw == null ? 0 : wrap(ry - s.yaw); s.yaw = ry;
      s.t += dt; s.fl *= Math.exp(-14 * dt); u.flash.value = s.fl > 0.02 ? s.fl : 0; if (dead) { s.d = Math.min(1, s.d + dt / DIE); vx = vz = attack = 0; }
      s.vx += (vx - s.vx) * e(14); s.vz += (vz - s.vz) * e(14); s.sx += (slopeX - s.sx) * e(9); s.sz += (slopeZ - s.sz) * e(9); s.turn += ((dt > 0 ? dyaw / dt : 0) - s.turn) * e(8);
      const sp = Math.hypot(s.vx, s.vz), w = smooth(sp / 0.5), duty = 0.6 - 0.08 * smooth(sp / 3);
      if (!dead) gait.update(dt, { vx: s.vx, vz: s.vz, gx: vx, gz: vz, yawRate: dt > 0 ? dyaw / dt : 0, stride: D.S, duty, idleReach: D.S * 0.12, idleYaw: 9, idleStep: heavy ? 0.34 : 0.17, limit: D.S * 0.42, support: true }, (n, f) => { f.rx = L[n].sd * L[n].l.foot[0]; f.rz = L[n].l.foot[1]; });
      // attack: 0 to 0.4 draws back, then the blow lands fast and recovers slowly
      const wT = attack > 0 ? smooth(attack / 0.38) * (attack < 0.42 ? 1 : 0) : 0, x = (attack - 0.4) / 0.6, sT = x > 0 ? (x < 0.2 ? 1 : 1 - smooth((x - 0.35) / 0.65)) : 0;
      s.wi += (wT - s.wi) * e(attack >= 0.42 ? 34 : 22); s.st += (sT - s.st) * e(sT > s.st ? (heavy ? 22 : 38) : 16); const wind = s.wi, strike = s.st;
      const cyc = 2 * PI * gait.phase, mv = gait.moving && !dead ? w : 0, alive = 1 - smooth(s.d * 6), br = Math.sin(s.t * 2.3) * 0.01 * D.h * alive, bob = -Math.cos(2 * (cyc - PI * duty)) * (heavy ? 0.022 : 0.014) * D.h * mv;
      let lung = 0, pit = 0, up = 0; if (type === 'skitter') { lung = strike * 0.24 - wind * 0.1; pit = wind * -0.22 + strike * 0.16; up = strike * 0.05 - wind * 0.04; } else if (type === 'warrior') { lung = strike * 0.2 - wind * 0.13; pit = wind * -0.17 + strike * 0.2; } else if (type === 'spitter') { pit = wind * -0.24 + strike * 0.12; lung = wind * -0.06 - strike * 0.05; } else { pit = wind * 0.12 - strike * 0.14; lung = strike * 0.3 - wind * 0.12; up = wind * -0.05; }
      pit -= s.fl * 0.045 * alive;
      // death: legs give out, the body drops, tips over with its own weight and rocks to rest; then the legs curl
      const td = s.d * DIE, drop = smooth(td / 0.22), tip2 = Math.min(1, Math.max(0, (td - 0.08) / (heavy ? 0.75 : 0.42))), over = tip2 * tip2, settle = Math.max(0, td - (heavy ? 0.83 : 0.5)), rock = settle > 0 ? Math.sin(settle * 13) * Math.exp(-settle * 6) * (heavy ? 0.05 : 0.2) : 0, curl = smooth((td - (heavy ? 0.1 : 0.22)) / (heavy ? 1.1 : 0.75));
      const b = B.body, H = D.h * (1 - (heavy ? 0.42 : 0.45 * (1 - over) + 0.3 * over) * drop) + br + bob + up * D.h - Math.min(0.12, Math.hypot(s.sx, s.sz) * 0.12) * D.h;
      const tr = Math.max(-0.12, Math.min(0.12, s.turn * sp * 0.02));
      b.position.set(Math.sin(cyc) * 0.012 * D.h * mv, H, lung); b.rotation.set(pit - Math.atan(s.sz) * 0.85 * alive, Math.sin(cyc) * 0.05 * mv, Math.sin(cyc) * 0.02 * mv + Math.atan(s.sx) * 0.85 * alive - tr, 'YXZ'); q.setFromEuler(b.rotation);
      const on = (o, x, y, z) => { o.position.set(x, y, z).applyQuaternion(q).add(b.position); o.quaternion.copy(q); };
      if (B.sac) { on(B.sac, 0, 0, 0); const k = 1 + Math.sin(s.t * 3.1) * 0.012 * alive + wind * 0.08 - strike * 0.12 - drop * 0.2; B.sac.scale.set(k, k, 1 + (1 - k) * 0.4); B.sac.rotateX(Math.sin(2 * cyc) * 0.015 * mv + wind * 0.06); }
      // the abdomen follows the body on a loose waist: it swings out in turns and dips with each step
      if (B.abd) { const ty = -s.turn * 0.07 - Math.sin(cyc) * 0.09 * mv, tx = Math.sin(2 * cyc + 0.8) * 0.03 * mv + Math.sin(s.t * 2.3 - 0.6) * 0.02 * alive - wind * 0.28 + strike * 0.2 - pit * 0.5 + 0.35 * curl * (type === 'skitter' ? -1 : 0.4); s.vy += ((ty - s.ay) * 160 - s.vy * 15) * Math.min(dt, 0.033); s.ay += s.vy * Math.min(dt, 0.033); s.vw += ((tx - s.ax) * 160 - s.vw * 15) * Math.min(dt, 0.033); s.ax += s.vw * Math.min(dt, 0.033); on(B.abd, ...D.waist); B.abd.quaternion.multiply(qa.setFromEuler(ea.set(s.ax, Math.max(-0.5, Math.min(0.5, s.ay)), 0))); }
      const look = Math.max(-0.3, Math.min(0.3, s.turn * 0.12)) * alive; on(B.head, ...D.head); B.head.rotateX((heavy ? wind * 0.45 - strike * 0.6 : type === 'warrior' ? 0.18 + wind * 0.25 - strike * 0.1 : -wind * 0.25 + strike * 0.2) + 0.35 * drop - pit * 0.35 + (heavy ? Math.sin(2 * cyc + 1) * 0.03 * mv : 0)); B.head.rotateY(look + (Math.sin(s.t * 1.3) + Math.sin(s.t * 0.47 + 2)) * 0.07 * (1 - mv) * alive);
      if (B.jawL) for (const [n, sd] of [['jawL', 1], ['jawR', -1]]) { B[n].position.set(sd * D.jaw[0], D.jaw[1], D.jaw[2]).applyQuaternion(B.head.quaternion).add(B.head.position); B[n].quaternion.copy(B.head.quaternion); B[n].rotateY(sd * (0.12 + 0.05 * Math.sin(s.t * 5) * alive + wind * 0.6 - strike * 0.28 + 0.25 * curl)); }
      if (D.arms) for (const [k, sd] of [['L', 1], ['R', -1]]) { // scythes: carried folded, raised together, then stabbed down and forward
        hipv.set(sd * D.arms.hip[0], D.arms.hip[1], D.arms.hip[2]).applyQuaternion(q).add(b.position); const sw = Math.sin(cyc + (sd > 0 ? 0 : PI)) * 0.05 * mv;
        const ex = sd * (0.32 - 0.1 * strike), ey = 0.3 + 0.024 * Math.sin(s.t * 1.9 + sd) * alive + wind * 0.18 - strike * 0.34 - curl * 0.5, ez = 0.3 - wind * 0.2 + strike * 0.16 + sw; el.set(ex, ey, ez).normalize().multiplyScalar(D.arms.l1).add(hipv);
        footv.set(sd * (-0.03 - 0.03 * strike), -0.6 + wind * 1.25 - strike * 0.1, 0.42 + strike * 0.42 - wind * 0.1 - curl * 0.5 + sw * 0.6).normalize().multiplyScalar(D.arms.l2).add(el); aim(B[`arm${k}`], hipv, el, pole.set(0, 0.4, -0.6)); aim(B[`blade${k}`], el, footv, pole.set(0, 0.55, 0.9)); }
      L.forEach(({ l, i, k, sd }, n) => {
        const f = gait.feet[n], lf = f.swing ? Math.sin(PI * Math.pow(f.u, 0.75)) * D.lift * (gait.moving ? 1 : 0.6) : 0;
        hipv.set(sd * l.hip[0], l.hip[1], l.hip[2]).applyQuaternion(q).add(b.position); footv.set(f.x, lf + s.sx * f.x + s.sz * f.z, f.z);
        if (i === 0 && type === 'skitter') { footv.y += strike * 0.09; footv.z += strike * 0.06; }
        if (td > 0) { const c = Math.min(1, curl * (1.15 - 0.12 * ((n * 7) % 3))), tw = Math.sin(s.t * 31 + n * 2.1) * Math.max(0, 1 - s.d * 1.25) * drop * D.h; footv.x += sd * D.h * 0.25 * drop * (1 - c); footv.lerp(x_.set(sd * l.foot[0] * 0.42, H - l.l2 * 0.35 - 0.02, l.foot[1] * 0.35 + hipv.z * 0.4), c); footv.y += tw * 0.07; footv.z += tw * 0.05; }
        pole.set(sd * 0.75, 1, l.foot[1] * 0.35); solve(hipv, footv, l.l1, l.l2, pole, el); aim(B[`f${i}${k}`], hipv, el, pole); aim(B[`t${i}${k}`], el, footv, pole);
      });
      if (s.d > 0) { const roll = (ROLL * over + rock) * s.side, rest = heavy ? H : REST; flip.rotation.z = -roll; flip.position.set(-H * Math.sin(roll), H + (rest - H) * over + (heavy ? 0 : Math.sin(PI * tip2) * 0.1 * D.h) - H * Math.cos(roll), 0); u.life.value = 1 - 0.95 * smooth(td / 0.8); } else { flip.rotation.z = 0; flip.position.set(0, 0, 0); }
    } };
  bug.update(0.016, {}); return bug;
}
