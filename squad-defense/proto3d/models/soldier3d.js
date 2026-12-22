// Vanguard trooper in Breacher Plate + Bulwark Helm, rebuilt in 3D from the approved Shock Trooper armor sheet:
// charcoal plates, dull red trim, steel dome helm with an amber slit, grey undersuit, knee pads, dark boots, and the
// helmet light ring built into the dome (one lens per support slot, Doc's rule in art/README.md).
// References: combat plate carriers and pauldrons that ride on the shoulder strap, EOD-style overlapping lames and
// collar, and a right-handed shouldered rifle stance (support foot and shoulder forward, butt in the shoulder pocket).
//
// The body is posed in code each frame: hips, chest and head follow the aim; the hands are modelled on the rifle's own
// grip and handguard, and both arms are solved back from the hands to the shoulders, so a hand can never leave the gun.
import * as THREE from 'three';
import { at, chamferBox, crease, cyl, displace, extrude, loft, merge, mirrorX, noise3, paint, poly, shell, tube } from './util3d.js';
import { createRifle, RIFLE_ANCHORS } from './rifle3d.js';

const PI = Math.PI, C = { plate: '#474c53', plateD: '#30353b', plateL: '#5f666e', suit: '#5a5650', suitD: '#403d39', steel: '#8b949c', steelD: '#565e66', boot: '#26211d', sole: '#141210', strap: '#4a4236', glove: '#26292d', amber: '#e8a02a' };
const RING = { medical: '#4fe07a', antiarmor: '#ff4a3a', defense: '#ffd23a', strike: '#b46cff', supply: '#4fb2ff', garrison: '#ff8a1f' };
const L = { ua: 0.29, fa: 0.27, th: 0.44, sh: 0.43 };

// paint with wear: lighter on top faces, scuffed by noise, dusty toward `dustY`
const worn = (g, hex, { k = 1, dust = 0 } = {}) => { const d = new THREE.Color('#5c4636'), c = new THREE.Color(hex), o = new THREE.Color(); return paint(g, hex, (x, y, z, nx, ny) => { const n = noise3(x * 22 + 40, y * 22 + 40, z * 22 + 40), s = n > 0.72 ? 1.22 : 1; o.copy(c).multiplyScalar(k * (0.88 + 0.2 * Math.max(0, ny) + (n - 0.5) * 0.12) * s); if (dust) o.lerp(d, Math.min(0.55, dust * (0.4 + n * 0.8))); return o.clone(); }); };
class Part { constructor() { this.a = []; this.c = []; this.t = []; } armor(g, hex, o) { (hex === 'TRIM' ? this.t : this.a).push(worn(g, hex === 'TRIM' ? '#ffffff' : hex, o)); return this; } cloth(g, hex, o) { this.c.push(worn(g, hex, o)); return this; } done() { return { a: this.a.length ? merge(this.a) : null, c: this.c.length ? merge(this.c) : null, t: this.t.length ? merge(this.t) : null }; } }
const onE = (a, y, rx, rz, cz = 0) => [Math.sin(a) * rx, y, cz + Math.cos(a) * rz];
const rivet = (a, y, rx, rz, r = 0.007) => { const [x, yy, z] = onE(a, y, rx, rz); return at(cyl(r * 0.75, r, 0.008, 8).rotateX(PI / 2), x, yy, z, 0, a, 0); };
const folds = (g, k = 0.008, f = 26) => displace(g, (x, y, z) => (noise3(x * f * 0.5 + 9, y * f + 9, z * f * 0.5 + 9) - 0.5) * k * 2);

let G = null;
function build() {
  if (G) return G;
  // ---- helmet: origin at the neck joint
  const hd = new Part();
  const dome = [[0.12, 0.121, 0.143], [0.16, 0.122, 0.144], [0.2, 0.117, 0.138], [0.235, 0.104, 0.123], [0.265, 0.083, 0.099], [0.287, 0.056, 0.068], [0.3, 0.026, 0.032]];
  hd.armor(crease(loft(dome.map(([y, rx, rz]) => ({ p: [0, y, 0.004], rx, ry: rz })), 32), 0.7), C.steel);
  const stripe = [[0.146, 0.145], ...dome.slice(2).map(([y, , rz]) => [y, rz]), [0.3035, 0]]; const path = [...stripe.map(([y, z]) => [0, y + 0.002, z + 0.006]), ...stripe.slice(1, -1).reverse().map(([y, z]) => [0, y + 0.002, -z + 0.002])];
  hd.armor(crease(loft(path.map((p) => ({ p, rx: 0.021, ry: 0.005 })), 8, null, 5), 0.7), 'TRIM');
  hd.armor(shell([{ y: 0.117, a0: -PI, a1: PI, rx: 0.13, rz: 0.153 }, { y: 0.15, a0: -PI, a1: PI, rx: 0.129, rz: 0.152 }], 0.014, 36), C.steelD); // brow band
  for (const a of [-2.1, -1.35, -0.75, 0.75, 1.35, 2.1]) hd.armor(rivet(a, 0.134, 0.131, 0.154, 0.006), C.steel);
  hd.armor(shell([{ y: 0.0, a0: -1.0, a1: 1.0, rx: 0.098, rz: 0.138 }, { y: 0.045, a0: -1.25, a1: 1.25, rx: 0.118, rz: 0.158 }, { y: 0.084, a0: -1.35, a1: 1.35, rx: 0.123, rz: 0.156 }], 0.02, 22), C.steelD); // jaw guard
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) hd.armor(at(chamferBox(0.004, 0.026, 0.006, 0.001), ...onE(s * (0.2 + i * 0.12), 0.036, 0.117, 0.157), 0, s * (0.2 + i * 0.12), 0), '#101317'); // breather slots
  hd.armor(shell([{ y: 0.02, a0: 1.5, a1: 2 * PI - 1.5, rx: 0.135, rz: 0.158 }, { y: 0.07, a0: 1.35, a1: 2 * PI - 1.35, rx: 0.128, rz: 0.152 }, { y: 0.118, a0: 1.35, a1: 2 * PI - 1.35, rx: 0.126, rz: 0.149 }], 0.014, 26), C.steel); // neck guard
  for (const s of [-1, 1]) hd.armor(at(cyl(0.026, 0.03, 0.02, 18).rotateZ(PI / 2), s * 0.128, 0.088, 0.0), C.steelD).armor(at(cyl(0.014, 0.014, 0.026, 12).rotateZ(PI / 2), s * 0.13, 0.088, 0), C.plateD); // ear cups
  hd.armor(shell([{ y: 0.164, a0: 0.86, a1: 2 * PI - 0.86, rx: 0.126, rz: 0.148 }, { y: 0.2, a0: 0.86, a1: 2 * PI - 0.86, rx: 0.1215, rz: 0.1425 }], 0.012, 34), '#24282c'); // light ring housing
  hd.cloth(shell([{ y: 0.07, a0: -1.2, a1: 1.2, rx: 0.117, rz: 0.144 }, { y: 0.125, a0: -1.2, a1: 1.2, rx: 0.117, rz: 0.144 }], 0.02, 14), '#0c0e10');
  hd.cloth(loft([{ p: [0, -0.07, -0.01], rx: 0.07, ry: 0.075 }, { p: [0, 0, 0], rx: 0.066, ry: 0.07 }, { p: [0, 0.07, 0], rx: 0.075, ry: 0.085 }], 16), C.suitD); // neck
  const visor = shell([{ y: 0.086, a0: -0.92, a1: 0.92, rx: 0.121, rz: 0.1505 }, { y: 0.116, a0: -0.96, a1: 0.96, rx: 0.121, rz: 0.15 }], 0.01, 20);
  const lens = (i, n) => { const a0 = 0.92, sp = (2 * PI - 2 * a0) / n, gap = n > 1 ? 0.035 : 0; return shell([{ y: 0.1715, a0: a0 + sp * i + gap, a1: a0 + sp * (i + 1) - gap, rx: 0.1282, rz: 0.1502 }, { y: 0.193, a0: a0 + sp * i + gap, a1: a0 + sp * (i + 1) - gap, rx: 0.1255, rz: 0.1467 }], 0.007, 10); };
  // ---- chest: origin at the waist
  const ch = new Part();
  ch.cloth(folds(loft([[-0.06, 0.155, 0.108], [0.02, 0.158, 0.11], [0.12, 0.175, 0.12], [0.24, 0.195, 0.13], [0.33, 0.2, 0.125], [0.39, 0.14, 0.1], [0.43, 0.08, 0.08]].map(([y, rx, ry]) => ({ p: [0, y, 0], rx, ry })), 28, null, 2.5), 0.006), C.suit);
  for (const s of [0, 1]) {
    const h = (g, hex, soft) => { const w = s ? mirrorX(g) : g; return soft ? ch.cloth(w, hex) : ch.armor(w, hex); };
    h(shell([{ y: 0.045, a0: 0.012, a1: 0.52, rx: 0.19, rz: 0.158 }, { y: 0.12, a0: 0.01, a1: 0.92, rx: 0.205, rz: 0.178 }, { y: 0.23, a0: 0.01, a1: 1.12, rx: 0.218, rz: 0.19 }, { y: 0.325, a0: 0.01, a1: 1.0, rx: 0.212, rz: 0.176 }, { y: 0.39, a0: 0.012, a1: 0.72, rx: 0.178, rz: 0.146 }], 0.03, 12), C.plate); // breastplate half
    h(shell([{ y: 0.292, a0: 0.014, a1: 1.0, rx: 0.219, rz: 0.1865 }, { y: 0.33, a0: 0.014, a1: 0.96, rx: 0.2165, rz: 0.1795 }], 0.009, 12), 'TRIM');
    h(shell([{ y: 0.06, a0: 2 * PI - 0.46 - PI, a1: PI - 0.012, rx: 0.19, rz: 0.15 }, { y: 0.2, a0: PI - 1.1, a1: PI - 0.012, rx: 0.212, rz: 0.17 }, { y: 0.325, a0: PI - 1.0, a1: PI - 0.012, rx: 0.21, rz: 0.165 }, { y: 0.392, a0: PI - 0.75, a1: PI - 0.012, rx: 0.176, rz: 0.142 }], 0.026, 10), C.plate); // backplate half
    h(shell([{ y: 0.296, a0: PI - 1.0, a1: PI - 0.7, rx: 0.216, rz: 0.173 }, { y: 0.332, a0: PI - 0.98, a1: PI - 0.7, rx: 0.215, rz: 0.17 }], 0.01, 5), 'TRIM');
    for (const [a, y, rx, rz] of [[0.72, 0.262, 0.221, 0.191], [0.34, 0.09, 0.199, 0.173]]) h(rivet(a, y, rx, rz), C.steel);
    for (let i = 0; i < 2; i++) h(shell([{ y: -0.045 + i * 0.045, a0: 0.0, a1: 0.95, rx: 0.174 + i * 0.004, rz: 0.13 + i * 0.012 }, { y: 0.012 + i * 0.045, a0: 0.0, a1: 0.95, rx: 0.176 + i * 0.004, rz: 0.136 + i * 0.012 }], 0.014, 8), C.plateD); // belly lames
    h(shell([{ y: 0.02, a0: 1.2, a1: 1.95, rx: 0.186, rz: 0.13 }, { y: 0.16, a0: 1.25, a1: 1.9, rx: 0.202, rz: 0.142 }], 0.02, 6), C.plateD); // side plate
    h(shell([{ y: 0.37, a0: 0.25, a1: PI - 0.02, rx: 0.12, rz: 0.118 }, { y: 0.432, a0: 0.34, a1: PI - 0.02, rx: 0.132, rz: 0.132 }], 0.018, 12), C.plateD); // collar, open at the throat
    h(loft([[0.11, 0.33, 0.125], [0.118, 0.385, 0.105], [0.122, 0.408, 0.05], [0.122, 0.41, -0.03], [0.118, 0.385, -0.095], [0.11, 0.33, -0.12]].map((p) => ({ p, rx: 0.024, ry: 0.007 })), 10, null, 4), C.strap, true); // shoulder strap
  }
  // back unit: the part the player looks at all game. Power pack, two cells, vents, status pips, regiment chevrons
  const z0 = -0.225; ch.armor(at(chamferBox(0.25, 0.27, 0.1, 0.018), 0, 0.205, z0), C.plateD).armor(at(chamferBox(0.2, 0.2, 0.022, 0.008), 0, 0.225, z0 - 0.052), C.plate).armor(at(chamferBox(0.27, 0.05, 0.085, 0.012), 0, 0.075, z0 + 0.004), C.plateL);
  for (const s of [-1, 1]) { ch.armor(at(cyl(0.033, 0.033, 0.2, 18), s * 0.148, 0.215, z0 + 0.012), C.steelD); for (const y of [0.118, 0.312]) ch.armor(at(cyl(0.037, 0.037, 0.022, 18), s * 0.148, y, z0 + 0.012), C.plateD); ch.armor(at(cyl(0.012, 0.016, 0.03, 10), s * 0.148, 0.335, z0 + 0.012), C.steel); ch.armor(at(cyl(0.0345, 0.0345, 0.02, 18), s * 0.148, 0.255, z0 + 0.012), 'TRIM');
    ch.cloth(tube([[s * 0.148, 0.345, z0 + 0.012], [s * 0.14, 0.385, z0 + 0.05], [s * 0.1, 0.395, z0 + 0.1]], [0.009, 0.009, 0.009], 7), '#1b1d20'); for (const [px, py] of [[0.086, 0.31], [0.086, 0.14]]) ch.armor(at(cyl(0.007, 0.008, 0.008, 8).rotateX(PI / 2), s * px, py, z0 - 0.064), C.steel); }
  for (let i = 0; i < 4; i++) ch.armor(at(chamferBox(0.13, 0.007, 0.006, 0.0015), 0, 0.142 + i * 0.014, z0 - 0.064), '#0f1114');
  const chev = (y, w, t) => { for (const s of [-1, 1]) { const g = extrude(poly([[0.0035, y], [w, y - w * 0.95], [w - t * 0.72, y - w * 0.95 - t * 0.68], [0.0035, y - t * 1.35]]), 0.006, 0.0012); ch.armor(at(s < 0 ? mirrorX(g) : g, 0, 0, z0 - 0.065), C.amber); } };
  chev(0.312, 0.034, 0.02); chev(0.282, 0.056, 0.026);
  // ---- hips: origin between the hip joints' centre line, y = 0 at the belt
  const hp = new Part();
  hp.cloth(folds(loft([[0.04, 0.155, 0.108], [-0.02, 0.165, 0.118], [-0.09, 0.168, 0.12], [-0.15, 0.12, 0.1], [-0.18, 0.06, 0.07]].map(([y, rx, ry]) => ({ p: [0, y, 0], rx, ry })), 26, null, 2.6)), C.suit);
  hp.cloth(shell([{ y: -0.03, a0: -PI, a1: PI, rx: 0.176, rz: 0.129 }, { y: 0.02, a0: -PI, a1: PI, rx: 0.172, rz: 0.125 }], 0.012, 30), C.strap); hp.armor(at(chamferBox(0.062, 0.042, 0.02, 0.006), 0, -0.005, 0.132), C.steelD);
  hp.armor(shell([{ y: -0.16, a0: -0.28, a1: 0.28, rx: 0.13, rz: 0.13 }, { y: -0.05, a0: -0.5, a1: 0.5, rx: 0.17, rz: 0.142 }, { y: -0.032, a0: -0.5, a1: 0.5, rx: 0.172, rz: 0.142 }], 0.014, 8), C.plateD);
  const pouch = (a, w, h, d) => { const [x, , z] = onE(a, 0, 0.176 + d / 2, 0.13 + d / 2); hp.cloth(at(chamferBox(w, h, d, 0.009), x, -0.045, z, 0, a, 0), C.strap); hp.cloth(at(chamferBox(w + 0.005, h * 0.42, d + 0.006, 0.006), x, -0.045 + h * 0.31, z, 0, a, 0), '#5a5042'); const [qx, , qz] = onE(a, 0, 0.176 + d + 0.004, 0.13 + d + 0.004); hp.armor(at(cyl(0.006, 0.006, 0.006, 8).rotateX(PI / 2), qx, -0.028, qz, 0, a, 0), C.steelD); };
  pouch(0.62, 0.062, 0.1, 0.042); pouch(1.05, 0.062, 0.1, 0.042); pouch(-0.62, 0.062, 0.1, 0.042); pouch(PI - 0.42, 0.085, 0.09, 0.05); pouch(PI + 0.42, 0.085, 0.09, 0.05); pouch(2.0, 0.07, 0.11, 0.045);
  // ---- legs (left; the right is mirrored). Origin at the upper joint, running down -Y, knee side +Z
  const th = new Part();
  th.cloth(folds(loft([[0.03, 0.082, 0.09], [-0.06, 0.09, 0.098], [-0.2, 0.083, 0.09], [-0.34, 0.068, 0.076], [-0.44, 0.06, 0.066], [-0.47, 0.045, 0.05]].map(([y, rx, ry]) => ({ p: [0, y, 0], rx, ry })), 20), 0.007), C.suit);
  th.armor(shell([{ y: -0.29, a0: -0.6, a1: 1.5, rx: 0.086, rz: 0.096 }, { y: -0.2, a0: -0.85, a1: 1.75, rx: 0.098, rz: 0.108 }, { y: -0.07, a0: -0.75, a1: 1.85, rx: 0.106, rz: 0.115 }, { y: -0.02, a0: -0.3, a1: 1.6, rx: 0.103, rz: 0.11 }], 0.016, 14), C.plate);
  for (const y of [-0.13, -0.245]) th.cloth(shell([{ y: y - 0.013, a0: 1.5, a1: 2 * PI - 0.6, rx: y < -0.2 ? 0.083 : 0.093, rz: y < -0.2 ? 0.09 : 0.1 }, { y: y + 0.013, a0: 1.5, a1: 2 * PI - 0.6, rx: y < -0.2 ? 0.085 : 0.095, rz: y < -0.2 ? 0.092 : 0.102 }], 0.006, 14), C.strap);
  const sh = new Part();
  sh.cloth(folds(loft([[0.02, 0.058, 0.062], [-0.08, 0.066, 0.076], [-0.2, 0.06, 0.07], [-0.32, 0.05, 0.056], [-0.42, 0.048, 0.054]].map(([y, rx, ry]) => ({ p: [0, y, -0.008], rx, ry })), 18), 0.006), C.suitD);
  sh.armor(shell([{ y: -0.075, a0: -0.95, a1: 0.95, rx: 0.07, rz: 0.078, cz: 0.004 }, { y: -0.02, a0: -1.2, a1: 1.2, rx: 0.078, rz: 0.092, cz: 0.004 }, { y: 0.04, a0: -1.1, a1: 1.1, rx: 0.076, rz: 0.088, cz: 0.004 }, { y: 0.075, a0: -0.7, a1: 0.7, rx: 0.066, rz: 0.068, cz: 0.004 }], 0.018, 12), C.plateD, { dust: 0.25 }); // knee cop
  sh.armor(at(chamferBox(0.055, 0.06, 0.012, 0.005), 0, 0.005, 0.099), C.plateL, { dust: 0.3 });
  sh.armor(shell([{ y: -0.34, a0: -0.95, a1: 0.95, rx: 0.062, rz: 0.066 }, { y: -0.24, a0: -1.2, a1: 1.2, rx: 0.071, rz: 0.077 }, { y: -0.1, a0: -1.25, a1: 1.25, rx: 0.078, rz: 0.085 }, { y: -0.085, a0: -1.1, a1: 1.1, rx: 0.078, rz: 0.084 }], 0.015, 14), C.plate, { dust: 0.2 }); // greave
  sh.armor(shell([{ y: -0.135, a0: -1.2, a1: 1.2, rx: 0.0805, rz: 0.0875 }, { y: -0.112, a0: -1.22, a1: 1.22, rx: 0.0815, rz: 0.0885 }], 0.006, 12), 'TRIM');
  sh.cloth(loft([[-0.27, 0.056, 0.063], [-0.33, 0.06, 0.068], [-0.43, 0.056, 0.066], [-0.47, 0.055, 0.07]].map(([y, rx, ry]) => ({ p: [0, y, -0.006], rx, ry })), 18), C.boot, { dust: 0.35 }); for (const y of [-0.3, -0.36]) sh.cloth(shell([{ y: y - 0.01, a0: -PI, a1: PI, rx: 0.066, rz: 0.075, cz: -0.006 }, { y: y + 0.01, a0: -PI, a1: PI, rx: 0.066, rz: 0.075, cz: -0.006 }], 0.007, 18), C.strap, { dust: 0.2 });
  const ft = new Part(); // origin at the ankle, sole at -0.1
  ft.cloth(crease(loft([[-0.1, 0.042, 0.05, -0.045], [-0.075, 0.052, 0.068, -0.022], [-0.01, 0.054, 0.07, -0.02], [0.06, 0.053, 0.05, -0.038], [0.13, 0.056, 0.036, -0.05], [0.18, 0.046, 0.028, -0.058], [0.2, 0.024, 0.018, -0.062]].map(([z, rx, ry, y]) => ({ p: [0, y, z], rx, ry })), 18, null, 2.6), 0.9), C.boot, { dust: 0.4 });
  { const s = new THREE.Shape(); s.moveTo(-0.045, -0.1); s.quadraticCurveTo(-0.05, -0.115, 0, -0.115); s.quadraticCurveTo(0.05, -0.115, 0.047, -0.09); s.lineTo(0.05, 0.02); s.quadraticCurveTo(0.068, 0.12, 0.052, 0.175); s.quadraticCurveTo(0.03, 0.215, 0, 0.215); s.quadraticCurveTo(-0.035, 0.215, -0.052, 0.17); s.quadraticCurveTo(-0.06, 0.1, -0.046, 0.02); s.closePath(); ft.cloth(at(extrude(s, 0.028, 0.004).rotateX(PI / 2), 0, -0.086, 0), C.sole, { dust: 0.5 }); }
  for (let i = 0; i < 6; i++) ft.cloth(at(chamferBox(0.1, 0.01, 0.016, 0.003), 0, -0.1, -0.09 + i * 0.05), C.sole, { dust: 0.6 });
  ft.armor(shell([{ y: 0.0, a0: -1.25, a1: 1.25, rx: 0.056, rz: 0.055 }, { y: 0.075, a0: -1.2, a1: 1.2, rx: 0.053, rz: 0.03 }], 0.01, 12).rotateX(PI / 2).translate(0, -0.072, 0.115), C.plateD, { dust: 0.35 }); // toe plate, wrapped over the boot
  // ---- arms (left). Origin at the upper joint, running down -Y, elbow side +Z
  const ua = new Part();
  ua.cloth(folds(loft([[0.05, 0.045, 0.045], [0.02, 0.07, 0.07], [-0.08, 0.066, 0.068], [-0.2, 0.055, 0.057], [-0.29, 0.05, 0.053], [-0.315, 0.036, 0.04]].map(([y, rx, ry]) => ({ p: [0, y, 0], rx, ry })), 18), 0.006), C.suit);
  const fa = new Part();
  fa.cloth(folds(loft([[0.03, 0.036, 0.04], [0, 0.05, 0.053], [-0.08, 0.052, 0.054], [-0.2, 0.04, 0.042], [-0.275, 0.035, 0.036]].map(([y, rx, ry]) => ({ p: [0, y, 0], rx, ry })), 18), 0.005), C.suitD);
  fa.armor(shell([{ y: -0.245, a0: -2.0, a1: 2.0, rx: 0.046, rz: 0.048 }, { y: -0.2, a0: -2.1, a1: 2.1, rx: 0.052, rz: 0.055 }, { y: -0.075, a0: -2.0, a1: 2.0, rx: 0.064, rz: 0.068 }, { y: -0.055, a0: -1.6, a1: 1.6, rx: 0.064, rz: 0.068 }], 0.013, 18), C.plate);
  fa.armor(shell([{ y: -0.108, a0: -1.95, a1: 1.95, rx: 0.0638, rz: 0.0678 }, { y: -0.088, a0: -1.98, a1: 1.98, rx: 0.0655, rz: 0.0697 }], 0.006, 16), 'TRIM');
  fa.armor(shell([{ y: -0.045, a0: -1.0, a1: 1.0, rx: 0.056, rz: 0.066 }, { y: 0.0, a0: -1.15, a1: 1.15, rx: 0.06, rz: 0.074 }, { y: 0.045, a0: -0.9, a1: 0.9, rx: 0.053, rz: 0.06 }], 0.014, 10), C.plateD); // elbow cop
  // pauldron (left): stacked slabs flaring off the shoulder, red lower edge
  const pd = new Part(), H = PI / 2;
  pd.armor(shell([{ y: -0.1, a0: H - 1.3, a1: H + 1.3, rx: 0.132, rz: 0.128 }, { y: -0.03, a0: H - 1.32, a1: H + 1.32, rx: 0.122, rz: 0.12 }, { y: 0.045, a0: H - 1.35, a1: H + 1.35, rx: 0.106, rz: 0.108 }, { y: 0.088, a0: H - 1.4, a1: H + 1.4, rx: 0.072, rz: 0.085 }, { y: 0.1, a0: H - 1.45, a1: H + 1.45, rx: 0.026, rz: 0.05 }], 0.02, 16), C.plate);
  pd.armor(shell([{ y: -0.126, a0: H - 1.3, a1: H + 1.3, rx: 0.14, rz: 0.136 }, { y: -0.086, a0: H - 1.3, a1: H + 1.3, rx: 0.1335, rz: 0.13 }], 0.012, 14), 'TRIM');
  pd.armor(shell([{ y: -0.172, a0: H - 1.15, a1: H + 1.15, rx: 0.12, rz: 0.112 }, { y: -0.11, a0: H - 1.2, a1: H + 1.2, rx: 0.122, rz: 0.118 }], 0.014, 12), C.plateD);
  pd.armor(shell([{ y: 0.0, a0: H - 0.62, a1: H + 0.62, rx: 0.123, rz: 0.121 }, { y: 0.05, a0: H - 0.62, a1: H + 0.62, rx: 0.111, rz: 0.113 }], 0.01, 8), C.plateL);
  for (const a of [H - 1.0, H + 1.0]) pd.armor(rivet(a, -0.02, 0.122, 0.12), C.steel);
  // ---- gloved hands, modelled in the rifle's own space
  const rh = new Part(), f = (pts, r, hex = C.glove) => tube(pts, pts.map((_, i) => (i === pts.length - 1 ? r * 0.72 : r)), 9);
  rh.cloth(crease(loft([{ p: [-0.032, -0.02, -0.098], rx: 0.026, ry: 0.032 }, { p: [-0.03, -0.012, -0.066], rx: 0.024, ry: 0.043 }, { p: [-0.03, -0.012, -0.03], rx: 0.019, ry: 0.047 }, { p: [-0.032, -0.014, 0.012], rx: 0.014, ry: 0.042 }, { p: [-0.031, -0.014, 0.03], rx: 0.009, ry: 0.036 }], 14), 1), C.glove); // palm along the right side
  rh.cloth(at(new THREE.SphereGeometry(1, 14, 10).scale(0.027, 0.034, 0.022), -0.008, 0.004, -0.052), C.glove); // web of the thumb over the backstrap
  for (let i = 0; i < 3; i++) { const y = 0.002 - i * 0.0225, z = 0.036 + y * 0.42; rh.cloth(f([[-0.034, y, z - 0.03], [-0.031, y - 0.001, z + 0.002], [-0.012, y - 0.002, z + 0.014], [0.012, y - 0.003, z + 0.013], [0.028, y - 0.004, z - 0.006], [0.028, y - 0.004, z - 0.026]], 0.0112), C.glove); rh.armor(at(chamferBox(0.008, 0.017, 0.02, 0.003), -0.0425, y, z - 0.022), C.plateD); }
  rh.cloth(f([[-0.034, 0.024, -0.004], [-0.034, 0.024, 0.03], [-0.026, 0.02, 0.054], [-0.01, 0.017, 0.0665], [0.005, 0.017, 0.067]], 0.0098), C.glove); // trigger finger, on the blade
  rh.cloth(f([[-0.004, 0.018, -0.052], [0.022, 0.026, -0.036], [0.031, 0.022, -0.008], [0.03, 0.014, 0.014]], 0.0118), C.glove); // thumb
  const lh = new Part(), fz = 0.29;
  lh.cloth(crease(loft([{ p: [0.044, 0.016, 0.212], rx: 0.031, ry: 0.026 }, { p: [0.028, 0.026, 0.242], rx: 0.04, ry: 0.02 }, { p: [0.012, 0.036, 0.275], rx: 0.044, ry: 0.016 }, { p: [0.004, 0.04, 0.32], rx: 0.04, ry: 0.013 }, { p: [0.0, 0.041, 0.34], rx: 0.032, ry: 0.009 }], 14), 1), C.glove);
  for (let i = 0; i < 4; i++) { const z = fz - 0.034 + i * 0.0245; lh.cloth(f([[-0.016, 0.037, z], [-0.034, 0.047, z + 0.002], [-0.0395, 0.07, z + 0.003], [-0.0385, 0.094, z + 0.003], [-0.035, 0.112, z + 0.002]], 0.0112), C.glove); lh.armor(at(chamferBox(0.02, 0.008, 0.018, 0.003), -0.018, 0.026, z), C.plateD); }
  lh.cloth(f([[0.03, 0.034, 0.25], [0.04, 0.054, 0.272], [0.0385, 0.082, 0.3], [0.0365, 0.096, 0.322]], 0.0125), C.glove);
  const cuff = new Part(); cuff.cloth(at(new THREE.SphereGeometry(0.037, 16, 12), 0, 0, 0), C.glove).cloth(shell([{ y: -0.004, a0: -PI, a1: PI, rx: 0.041, rz: 0.043 }, { y: 0.034, a0: -PI, a1: PI, rx: 0.045, rz: 0.047 }], 0.01, 18), C.glove);
  const mir = (q) => ({ a: q.a && mirrorX(q.a), c: q.c && mirrorX(q.c), t: q.t && mirrorX(q.t) });
  const D = (p) => p.done(); const thl = D(th), shl = D(sh), ftl = D(ft), ual = D(ua), fal = D(fa), pdl = D(pd);
  return (G = { head: D(hd), visor: merge([paint(visor, '#ffffff')]), lens, chest: D(ch), hips: D(hp), thL: thl, thR: mir(thl), shL: shl, shR: mir(shl), ftL: ftl, ftR: mir(ftl), uaL: ual, uaR: mir(ual), faL: fal, faR: mir(fal), pdL: pdl, pdR: mir(pdl), rh: D(rh), lh: D(lh), cuff: D(cuff) });
}

const M = {};
function mats() {
  if (M.cloth) return M;
  M.cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  M.armor = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  M.visor = new THREE.MeshStandardMaterial({ color: '#7a4a10', emissive: '#ff9410', emissiveIntensity: 0.95, roughness: 0.25 });
  M.dark = new THREE.MeshStandardMaterial({ color: '#12171b', roughness: 0.2, metalness: 0.2 }); M.lens = {}; M.trim = {};
  return M;
}
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), UPY = new THREE.Vector3(0, 1, 0);
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), m1 = new THREE.Matrix4();
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const span = (u, a, b) => smooth((u - a) / (b - a));
function aim(mesh, a, b, front) { // stand a limb segment between two joints, its +Z toward `front`
  v3.subVectors(a, b).normalize(); v4.copy(front).addScaledVector(v3, -front.dot(v3)).normalize(); v5.crossVectors(v3, v4); m1.makeBasis(v5, v3, v4); mesh.quaternion.setFromRotationMatrix(m1); mesh.position.copy(a);
}
function solve(a, t, l1, l2, pole, out) { // two-bone reach; pulls t back when it is too far. Returns the leftover distance
  v1.subVectors(t, a); let d = v1.length(), over = 0; const max = l1 + l2 - 0.004; if (d > max) { over = d - max; t.copy(a).addScaledVector(v1, max / d); d = max; } v1.normalize();
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); out.copy(a).addScaledVector(v1, k).addScaledVector(v2, h); return over;
}

export function createSoldier({ trim = '#b23a2c', slots = [null, null, null, null] } = {}) {
  const g = build(), mt = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const tm = (mt.trim[trim] ??= new THREE.MeshStandardMaterial({ color: trim, vertexColors: true, roughness: 0.6, metalness: 0.15 }));
  const piece = (name, parent = body) => { const o = new THREE.Group(), q = g[name]; for (const [k, mat] of [['a', mt.armor], ['c', mt.cloth], ['t', tm]]) if (q[k]) { const m = new THREE.Mesh(q[k], mat); m.castShadow = m.receiveShadow = true; o.add(m); } parent.add(o); return o; };
  const hips = piece('hips'), chest = piece('chest'), head = piece('head'), P = { hips, chest, head }; for (const n of ['thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'uaL', 'uaR', 'faL', 'faR', 'pdL', 'pdR']) P[n] = piece(n);
  head.add(new THREE.Mesh(g.visor, mt.visor));
  slots.slice(0, 5).forEach((r, i, l) => { const c = r && (RING[r] ?? r); const mat = c ? (mt.lens[c] ??= new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.35), emissive: c, emissiveIntensity: 0.85, roughness: 0.3 })) : mt.dark; head.add(new THREE.Mesh((g[`lens${i}/${l.length}`] ??= g.lens(i, l.length)), mat)); });
  const rifle = createRifle(), gun = rifle.root; body.add(gun); const rh = piece('rh', gun), lh = piece('lh', gun), cR = piece('cuff'), cL = piece('cuff');
  const wR0 = V().set(-0.032, -0.02, -0.105), wL0 = V().set(0.047, 0.014, 0.205);
  const s = { phase: Math.random() * 6, move: 0, run: 0, aim: 0, dead: 0, kick: 0, vx: 0, vz: 0, t: Math.random() * 9, yaw: 0, over: 0 };
  const sL = V(), sR = V(), hL = V(), hR = V(), fL = V(), fR = V(), wL = V(), wR = V(), el = V(), pole = V(), qc = Qn(), qe = new THREE.Euler(), q2 = Qn(), tmp = V();
  const foot = (out, leg, ph, sp, dx, dz, w) => { // one foot's ankle target in root space; w = walk blend
    const S = 0.72 + 0.23 * sp, a = 0.275 * S, p = ((ph / (2 * PI) + (leg > 0 ? 0 : 0.5)) % 1 + 1) % 1; let k, lift = 0, pitch = 0;
    if (p < 0.55) { k = 1 - (2 * p) / 0.55; pitch = p < 0.1 ? -0.25 * (1 - p / 0.1) : p > 0.4 ? (p - 0.4) * 3.4 : 0; lift = p > 0.4 ? (p - 0.4) * 0.35 : 0; } else { const u = (p - 0.55) / 0.45; k = -1 + 2 * smooth(u); lift = Math.sin(PI * u) * (0.07 + 0.045 * sp) + 0.052 * (1 - u); pitch = 0.75 * (1 - u) * (1 - u) - 0.25 * u * u; }
    const restZ = leg > 0 ? 0.13 : -0.15, restX = leg * 0.125;
    out.set(restX * (1 - w) + (leg * 0.085 + dx * a * k) * w, 0.1 + lift * w, restZ * (1 - w) + dz * a * k * w); out.pitch = pitch * w * (dz >= -0.2 ? 1 : -0.5);
  };
  root.userData.soldier = s;
  function update(dt, pose = {}) {
    const { vx = 0, vz = 0, pitch = 0, aiming = false, running = false, reload = null, dead = false } = pose, e = (r) => 1 - Math.exp(-r * dt);
    s.t += dt; s.vx += (vx - s.vx) * e(12); s.vz += (vz - s.vz) * e(12); const sp = Math.hypot(s.vx, s.vz), w = Math.min(1, sp / 1.1);
    s.run += ((running && sp > 1 && reload == null ? 1 : 0) - s.run) * e(8); s.aim += ((aiming ? 1 : 0) - s.aim) * e(11); s.kick *= Math.exp(-15 * dt); s.dead = dead ? Math.min(1, s.dead + dt / 0.75) : 0;
    s.phase += (dt * sp * 2 * PI) / (0.72 + 0.23 * sp);
    const R = s.run, bob = Math.cos(s.phase * 2) * 0.018 * w * (1 + 0.6 * R), br = Math.sin(s.t * 1.7) * 0.004 * (1 - w), dx = sp > 0.05 ? s.vx / sp : 0, dz = sp > 0.05 ? s.vz / sp : 1;
    // hips and chest: blade the body to the rifle, lean into a run
    const twist = -0.62 * (1 - R) - 0.1 * R, hy = 0.955 - 0.02 * s.aim - 0.045 * w - 0.02 * R + bob, hipYaw = -0.28 * (1 - w) + (dz < -0.2 ? -dx : dx) * 0.55 * w + Math.sin(s.phase) * 0.12 * w;
    hips.position.set(Math.cos(s.phase) * 0.012 * w, hy + 0.06, 0.0); hips.rotation.set(0.04 + 0.1 * R, hipYaw, Math.sin(s.phase) * 0.03 * w, 'YXZ');
    const pt = Math.max(-0.9, Math.min(0.9, pitch)) * (1 - R);
    chest.rotation.set(0.1 + 0.05 * s.aim + 0.2 * R + 0.05 * w - pt * 0.45, twist + Math.sin(s.phase) * -0.05 * w, 0, 'YXZ'); chest.position.set(hips.position.x, hy + 0.105 + br, 0.012);
    qc.copy(chest.quaternion);
    head.position.set(0, 0.43, 0.012).applyQuaternion(qc).add(chest.position); head.rotation.set(0.05 + 0.1 * s.aim + 0.08 * R - pt * 0.72, -0.05 * (1 - R), -0.13 * s.aim, 'YXZ'); if (s.aim > 0.01) head.position.x -= 0.035 * s.aim, head.position.z += 0.02 * s.aim;
    // rifle: butt in the right shoulder pocket; lowered across the body on a sprint; canted for a reload
    const rl = reload == null ? 0 : span(reload, 0, 0.12) * (1 - span(reload, 0.88, 1)), sway = Math.sin(s.phase) * 0.012 * w;
    tmp.set(-0.105, 0.302 + 0.045 * s.aim, 0.36).applyAxisAngle(v1.set(1, 0, 0), -pt * 0.95); // swings about the shoulder line
    gun.position.set(tmp.x * (1 - R) + -0.13 * R + sway, chest.position.y + 0.03 + tmp.y * (1 - R) + 0.12 * R + bob * 0.4 - rl * 0.02, chest.position.z + tmp.z * (1 - R) + 0.27 * R - s.kick * 0.03);
    gun.rotation.set(-pt * (1 - R) + 0.42 * R - s.kick * 0.035 - rl * 0.3, 0.95 * R + rl * 0.12, rl * 0.4 + 0.15 * R, 'YXZ');
    // support hand: on the handguard, or working the magazine
    let ox = 0, oy = 0, oz = 0; rifle.mag.visible = true; rifle.mag.position.set(0, 0, 0); rifle.mag.rotation.set(0, 0, 0);
    if (reload != null) {
      const u = reload, toMag = span(u, 0.06, 0.18), pull = span(u, 0.2, 0.32), stow = span(u, 0.3, 0.42), back = span(u, 0.46, 0.62), seat = span(u, 0.62, 0.7), chg = span(u, 0.74, 0.82), rest = span(u, 0.87, 0.97), out = pull * (1 - seat), belt = stow * (1 - back);
      ox = 0.0 + belt * 0.2 + chg * 0.02; oy = -0.075 * toMag - 0.12 * out - 0.2 * belt + chg * 0.2; oz = -0.135 * toMag - belt * 0.17 - chg * 0.1; const k = 1 - rest; ox *= k; oy *= k; oz *= k;
      const held = u > 0.2 && u < 0.7; if (held) { rifle.mag.position.set(belt * 0.2, -0.12 * out - 0.2 * belt, -belt * 0.17); rifle.mag.visible = !(u > 0.4 && u < 0.48); }
    }
    lh.position.set(ox, oy, oz); gun.updateMatrix();
    wR.copy(wR0).applyMatrix4(gun.matrix); wL.copy(wL0).add(lh.position).applyMatrix4(gun.matrix);
    // shoulders roll toward the rifle
    sL.set(0.2, 0.335, 0.03 + 0.03 * (1 - R)).applyQuaternion(qc).add(chest.position); sR.set(-0.2, 0.335, 0.0).applyQuaternion(qc).add(chest.position);
    s.over = Math.max(solveArm('L', sL, wL, pole.set(0.55, -0.85, -0.1)), solveArm('R', sR, wR, pole.set(-0.62, -0.75, -0.25)));
    // legs
    foot(fL, 1, s.phase, sp, dx, dz, w); foot(fR, -1, s.phase, sp, dx, dz, w);
    hL.set(0.095, -0.1, 0).applyQuaternion(hips.quaternion).add(hips.position); hR.set(-0.095, -0.1, 0).applyQuaternion(hips.quaternion).add(hips.position);
    solveLeg('L', hL, fL, 0.16 + hipYaw * 0.4); solveLeg('R', hR, fR, -0.42 * (1 - w) - 0.1 * w + hipYaw * 0.4);
    // going down: knees give, the body falls back and to the side
    if (s.dead) { const k = s.dead * s.dead * (3 - 2 * s.dead); body.rotation.set(-1.5 * k, 0.3 * k, 0.12 * k); body.position.set(0, 0.17 * k, -0.25 * k); } else { body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); }
  }
  function solveArm(sd, a, t, pl) { const over = solve(a, t, L.ua, L.fa, pl, el), up = P[`ua${sd}`], lo = P[`fa${sd}`]; aim(up, a, el, pl); aim(lo, el, t, pl); const c = sd === 'L' ? cL : cR; c.position.copy(t); c.quaternion.copy(lo.quaternion); const p = P[`pd${sd}`]; p.position.copy(a); tmp.set(sd === 'L' ? 0.012 : -0.012, 0.012, 0).applyQuaternion(qc); p.position.add(tmp); q2.copy(qc); p.quaternion.copy(q2); v1.subVectors(el, a).normalize().applyQuaternion(qe2(qc)); const lift = Math.max(0, v1.z) * 0.95; p.quaternion.multiply(q3.setFromEuler(qe.set(-lift, 0, (sd === 'L' ? 1 : -1) * 0.2))); return over; }
  const q3 = Qn(), q4 = Qn(), qe2 = (q) => q4.copy(q).invert();
  function solveLeg(sd, a, t, yaw) { pole.set(Math.sin(yaw) + (sd === 'L' ? 0.12 : -0.12), 0, 1); solve(a, t, L.th, L.sh, pole, el); aim(P[`th${sd}`], a, el, pole); aim(P[`sh${sd}`], el, t, pole); const f = P[`ft${sd}`]; f.position.copy(t); f.rotation.set(t.pitch || 0, yaw, 0, 'YXZ'); }
  update(0.016, {});
  return { root, muzzle: rifle.muzzle, eject: rifle.eject, update, fire() { s.kick = 1; }, reset() { s.dead = 0; s.kick = 0; }, debug: s };
}
