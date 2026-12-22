// Vanguard trooper in Breacher Plate + Bulwark Helm, rebuilt in 3D from the approved Shock Trooper armor sheet:
// charcoal plates, dull red trim, steel dome helm with an amber slit, grey undersuit, knee pads, dark boots, and the
// helmet light ring built into the dome (one lens per support slot, Doc's rule in art/README.md).
// References: combat plate carriers and pauldrons that ride on the shoulder strap, EOD-style overlapping lames and
// collar, and a right-handed shouldered rifle stance (support foot and shoulder forward, butt in the shoulder pocket).
//
// The body is posed in code each frame: hips, chest and head follow the aim; the hands are modelled on the rifle's own
// grip and handguard, and both arms are solved back from the hands to the shoulders, so a hand can never leave the gun.
// Motion references: human running gait (stance about a third of the cycle, both feet off the ground in between, about
// 170 steps a minute at a jog, trail heel folding up behind), the low-ready carry, and turning by stepping.
import * as THREE from 'three';
import { at, chamferBox, crease, cyl, displace, extrude, loft, merge, mirrorX, noise3, paint, poly, shell, tube } from './util3d.js';
import { createGait, wrap } from './gait.js';
import { createMelee, orient, swingAt, swingState } from './melee3d.js';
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
const dirZ = (a) => Math.cos(a), smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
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
  const s = { t: Math.random() * 9, vx: 0, vz: 0, ax: 0, az: 0, run: 0, aim: 0, hold: 0, dead: 0, kick: 0, hip: 0, back: false, yaw: null, over: 0, ready: 0, turn: 0, stp: 0, mid: 0, held: null, draw: 0 };
  const gait = createGait([0, 0.5]); gait.phase = Math.random();
  const sL = V(), sR = V(), hL = V(), hR = V(), fL = V(), fR = V(), wL = V(), wR = V(), el = V(), pole = V(), qc = Qn(), qe = new THREE.Euler(), q2 = Qn(), qb = Qn(), tmp = V(), hipAt = V();
  root.userData.soldier = s; let blade = null; const sw = swingState(); // melee weapon in hand, built the first time one is drawn
  function apart(i, p) { // a landing foot stays on its own side of the hips
    const leg = i ? -1 : 1, c = Math.cos(s.hip), n = Math.sin(s.hip), side = (p.x * c - p.z * n) * leg, miss = -0.02 + 0.1 * (s.shuffle ?? 0) - side; if (miss > 0) { p.x += c * miss * leg; p.z -= n * miss * leg; }
  }
  function ankle(out, f, leg, run, mv, back, gx, gz) { // height and pitch of one foot from where it is in its step
    let y = 0, pitch = 0; const toe = (back ? 0.12 : 0.55 + 0.4 * run);
    const off = (q) => Math.pow(Math.max(0, (q - 0.5) / 0.5), 1.6) * toe; // the heel peels off the ground before the toe leaves
    const land = back ? 0.32 : -0.24 + 0.16 * run;
    if (f.swing) {
      const u = f.u, p0 = f.idle ? 0 : off(f.q0 ?? 0), fold = f.idle ? 0 : back ? 0.15 : 0.25 + 0.75 * run, bump = Math.sin(PI * Math.pow(u, 0.62));
      y = (f.idle ? 0.055 : back ? 0.11 : 0.06 + 0.2 * run) * bump; pitch = p0 * (1 - smooth(u / 0.35)) + fold * Math.pow(Math.sin(PI * Math.min(1, u * 1.15)), 1.4) + (f.idle ? 0 : land * smooth((u - 0.62) / 0.38));
    } else if (mv) pitch = off(f.q) + land * (1 - smooth(f.q / 0.16));
    y += 0.17 * Math.max(0, Math.sin(pitch)) * (f.swing ? 1 - smooth(f.u / 0.5) : 1) + 0.05 * Math.max(0, -Math.sin(pitch));
    out.set(f.x, 0.1 + y + gx * f.x + gz * f.z, f.z); out.pitch = pitch; out.yaw = f.yaw;
  }
  function update(dt, pose = {}) {
    const { vx = 0, vz = 0, pitch = 0, aiming = false, running = false, reload = null, dead = false, slopeX = 0, slopeZ = 0, melee = null, swing = null, rifle: owned = true } = pose, e = (r) => 1 - Math.exp(-r * dt);
    const ry = root.rotation.y, dyaw = s.yaw == null ? 0 : wrap(ry - s.yaw); s.yaw = ry;
    s.swing = swing ?? 0; s.t += dt; const ovx = s.vx, ovz = s.vz; s.vx += (vx - s.vx) * e(16); s.vz += (vz - s.vz) * e(16);
    if (dt > 0) { s.ax += (Math.max(-12, Math.min(12, (s.vx - ovx) / dt)) - s.ax) * e(7); s.az += (Math.max(-12, Math.min(12, (s.vz - ovz) / dt)) - s.az) * e(7); }
    const sp = Math.hypot(s.vx, s.vz), w = smooth(sp / 1.1), g2r = smooth((sp - 1.5) / 1.3);
    s.hold = aiming ? 0.9 : Math.max(0, s.hold - dt); const up = aiming || s.hold > 0; // the rifle stays up for a moment after the last shot
    s.run += ((running && sp > 1 && reload == null && !dead ? 1 : 0) - s.run) * e(8); s.aim += ((aiming ? 1 : 0) - s.aim) * e(11); s.kick *= Math.exp(-15 * dt); s.ready += ((up || reload != null ? 0 : 0.45 + 0.55 * w) - s.ready) * e(up ? 18 : 5);
    s.dead = dead ? s.dead + dt : 0;
    if (melee && blade?.kind !== melee) { if (blade) body.remove(blade.root, blade.trail, blade.left); blade = createMelee(melee); body.add(blade.root, blade.trail, blade.left); }
    if (s.held !== melee) { s.held = melee; s.draw = dt > 0 && !dead ? 1 : 0; } s.draw = Math.max(0, s.draw - dt / 0.28); // a change of weapon: the new one comes over the right shoulder
    const mel = melee ? 1 : 0; if (blade) blade.root.visible = blade.left.visible = !!mel; if (mel) swingAt(melee, swing ?? 0, sw); rh.visible = lh.visible = !mel; gun.visible = owned; // no rifle on the back of someone who left it behind
    // legs run where the body is going: hips turn toward the movement, or straight away from it when backing up
    const ang = Math.atan2(s.vx, s.vz); if (sp > 0.4) s.back = Math.abs(ang) > (s.back ? 1.65 : 1.95);
    const go = s.back ? wrap(ang + PI) : ang, hipTo = -0.28 * (1 - w) + go * 0.78 * w;
    // hips cannot snap round: they swing at a human rate, through the front, and lag a little behind a turn of the shoulders
    s.hip = Math.max(-1.3, Math.min(1.3, s.hip - dyaw * 0.6)); const need = hipTo - s.hip, most = 7.5 * dt; s.hip += Math.max(-most, Math.min(most, need * e(gait.moving ? 12 : 7)));
    // while they swing round, take short quick shuffling steps instead of full strides
    const shuffle = gait.moving ? smooth((Math.abs(need) - 0.3) / 0.6) : 0; s.shuffle = (s.shuffle ?? 0) + (shuffle - (s.shuffle ?? 0)) * e(shuffle > (s.shuffle ?? 0) ? 40 : 9); const calm = 1 - s.shuffle;
    const S = 0.65 + 0.5 * sp, duty = 0.62 - 0.24 * g2r - 0.045 * Math.max(0, sp - 3.2), ch = Math.cos(s.hip), sh = Math.sin(s.hip);
    gait.update(dt, { vx: s.vx, vz: s.vz, gx: vx, gz: vz, yawRate: dt > 0 ? dyaw / dt : 0, stride: S * (s.back ? 0.8 : 1) * (1 - 0.42 * s.shuffle), duty: duty + 0.1 * s.shuffle * g2r, lead: 0.5 - 0.09 * g2r, limit: 0.62, idleYaw: 0.42, place: apart }, (i, f) => {
      const leg = i ? -1 : 1, wx = leg * (0.085 - 0.03 * g2r); f.rx = leg * 0.125 * (1 - w) + wx * ch * w; f.rz = ((leg > 0 ? 0.13 : -0.15) + mel * sw.lunge * (leg > 0 ? 1 : -0.35)) * (1 - w) - wx * sh * w; f.ryaw = (leg > 0 ? 0.1 : -0.5) * (1 - w) + (s.hip * 1.1 + leg * 0.06) * w;
    });
    for (const f of gait.feet) { const d = wrap(f.yaw - s.hip); if (Math.abs(d) > 0.75) f.yaw = s.hip + Math.sign(d) * 0.75; } // a boot pivots on its ball before the knee twists
    const cyc = 2 * PI * gait.phase, R = s.run, mid = (s.mid += (Math.cos(2 * (cyc - PI * duty)) - s.mid) * e(26)), bob = (gait.moving ? w : 0) * mid * (0.016 * (1 - g2r) - (0.03 + 0.008 * R) * g2r), br = Math.sin(s.t * 1.7) * 0.004 * (1 - w), swayS = gait.moving ? w : 0; s.bob = (s.bob ?? 0) + (bob - (s.bob ?? 0)) * e(30);
    const lnZ = Math.max(-0.16, Math.min(0.16, s.az * 0.016)), lnX = Math.max(-0.12, Math.min(0.12, s.ax * 0.012));
    // hips and chest: blade the body to the rifle, lean into a run, counter-turn the shoulders against the legs
    const step = (s.stp += (Math.sin(cyc - PI * duty + PI / 2) - s.stp) * e(26)), twist = mel ? sw.yaw : -0.62 * (1 - R) - 0.1 * R, spread = Math.min(0.1, Math.abs(gait.feet[0].z - gait.feet[1].z) * 0.09), hy = 0.95 - 0.02 * s.aim - 0.05 * w - spread * (1 - g2r) - 0.02 * R + s.bob - 0.1 * Math.min(0.6, Math.hypot(slopeX, slopeZ)) - mel * sw.drop;
    const cx = (gait.feet[0].x + gait.feet[1].x) * 0.25 * (1 - w);
    hips.position.set(cx - step * 0.014 * swayS, hy + 0.06, 0.01 * w); hips.rotation.set(0.04 + 0.1 * R + 0.05 * g2r, s.hip - step * 0.13 * swayS * (s.back ? -1 : 1), step * 0.035 * swayS, 'YXZ');
    const pt = Math.max(-0.9, Math.min(0.9, pitch)) * (1 - R), rd = s.ready * (1 - R);
    chest.rotation.set(0.1 + 0.05 * s.aim + 0.16 * R + 0.07 * g2r * (s.back ? -0.4 : Math.cos(ang)) - pt * 0.45 * (1 - mel) + lnZ + mel * sw.lean, twist + step * 0.07 * swayS, -lnX - 0.05 * g2r * Math.sin(ang), 'YXZ'); chest.position.set(hips.position.x, hy + 0.105 + br, 0.012 + 0.03 * g2r * dirZ(ang));
    // going down: knees buckle, then the weight pulls the body over backwards and it settles
    const t = s.dead, buck = smooth(t / 0.4), f = Math.min(1, Math.max(0, (t - 0.24) / 0.52)), fall = f * f, set = Math.max(0, Math.min(1, (t - 0.76) / 0.32)), slack = smooth(t / 0.55);
    if (t > 0) { hips.position.y = 0.95 + 0.06 - 0.4 * buck * (1 - fall) - 0.55 * fall; chest.position.y = hips.position.y + 0.045; chest.rotation.x += 0.5 * buck * (1 - fall) - 0.12 * fall; chest.rotation.z += 0.1 * slack; hips.rotation.x += -0.35 * buck * (1 - fall); }
    qc.copy(chest.quaternion.setFromEuler(chest.rotation));
    head.position.set(0, 0.43, 0.012).applyQuaternion(qc).add(chest.position); head.rotation.set(0.05 + 0.1 * s.aim + 0.08 * R - pt * 0.72 + 0.55 * buck * (1 - fall) - 0.12 * fall, -0.05 * (1 - R) + 0.55 * fall, -0.13 * s.aim, 'YXZ'); if (s.aim > 0.01) head.position.x -= 0.035 * s.aim, head.position.z += 0.02 * s.aim;
    // rifle: butt in the right shoulder pocket, muzzle down at the ready; across the body on a sprint; canted for a reload
    const rl = reload == null ? 0 : span(reload, 0, 0.12) * (1 - span(reload, 0.88, 1)), sway = step * 0.012 * swayS, gp = pt * (1 - R) - rd * 0.42 - (1 - s.aim) * mid * 0.012 * swayS, X = Math.max(R, slack);
    tmp.set(-0.105, 0.302 + 0.045 * s.aim, 0.36).applyAxisAngle(v1.set(1, 0, 0), -gp * 0.95); // swings about the shoulder line
    gun.position.set(tmp.x * (1 - X) + -0.13 * X + sway, chest.position.y + 0.03 + tmp.y * (1 - X) + 0.12 * X - s.bob * 0.35 - rl * 0.02, chest.position.z + tmp.z * (1 - X) + (0.27 - 0.05 * slack) * X - s.kick * 0.03);
    gun.rotation.set(-gp * (1 - X) + (0.42 - 0.34 * fall) * X - s.kick * 0.035 - rl * 0.3, (0.95 + 0.4 * fall) * X + rl * 0.12 - step * 0.05 * R, rl * 0.4 + 0.15 * X, 'YXZ');
    if (!mel && s.draw > 0) { const k = smooth(s.draw); gun.position.lerp(tmp.set(-0.24, chest.position.y + 0.34, 0.14), k); gun.quaternion.slerp(q2.setFromEuler(qe.set(-1.25, 0.25, 0, 'YXZ')), k); }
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
    if (mel) meleeArms();
    // legs
    hL.set(0.095, -0.1, 0).applyQuaternion(hips.quaternion).add(hips.position); hR.set(-0.095, -0.1, 0).applyQuaternion(hips.quaternion).add(hips.position);
    const [a, b] = gait.feet; ankle(fL, a, 1, g2r * calm, gait.moving, s.back, slopeX, slopeZ); ankle(fR, b, -1, g2r * calm, gait.moving, s.back, slopeX, slopeZ);
    if (t > 0) { // boots stay on the ground while the body goes over; then the heels take over, toes falling outward
      fL.set(fL.x + (0.17 - fL.x) * fall, 0.1 - 0.03 * fall, fL.z + (0.36 - fL.z) * fall); fR.set(fR.x + (-0.2 - fR.x) * fall, 0.1 - 0.0 * fall, fR.z + (0.06 - fR.z) * fall);
      const rock = Math.sin(PI * set) * 0.07 * (1 - set); body.rotation.set(-1.4 * fall + rock, 0, 0.1 * fall); qb.setFromEuler(body.rotation);
      hipAt.copy(hips.position); hipAt.y -= 0.06; tmp.copy(hipAt).applyQuaternion(qb); body.position.set(hipAt.x - tmp.x, 0.95 - 0.4 * buck * (1 - fall) - 0.76 * fall - tmp.y, -0.06 * buck - 0.42 * fall - tmp.z);
      qb.invert(); fL.sub(body.position).applyQuaternion(qb); fR.sub(body.position).applyQuaternion(qb);
    } else { body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); }
    solveLeg('L', hL, fL, fL.yaw, s.hip); solveLeg('R', hR, fR, fR.yaw, s.hip);
    if (t > 0) { P.ftL.quaternion.copy(qb).multiply(q2.setFromEuler(qe.set(-1.15 * fall, fL.yaw + 0.5 * fall, 0, 'YXZ'))); P.ftR.quaternion.copy(qb).multiply(q2.setFromEuler(qe.set(-0.1 * fall, fR.yaw - 0.3 * fall, 0, 'YXZ'))); }
  }
  // melee: the weapon follows its swing path and both arms are solved back from the hands, as with the rifle
  function meleeArms() {
    const two = blade.kind === 'hammer'; sw.p.x += chest.position.x; sw.p.y += s.bob; const k = smooth(s.draw); if (k > 0) { sw.p.lerp(tmp.set(-0.3, 1.5, 0.12), k); sw.d.lerp(v1.set(-0.15, 0.75, -0.65), k).normalize(); }
    const limp = smooth(s.dead / 0.6); if (limp > 0) { sw.p.lerp(tmp.set(-0.5, chest.position.y + 0.12, -0.02), limp); sw.d.lerp(v1.set(-0.75, 0.6, -0.02), limp).normalize(); sw.e.lerp(v1.set(-0.6, -0.75, 0), limp); } // the arms fall open and the weapon lies flat
    orient(blade.root, sw); blade.root.updateMatrix(); blade.sweep(s.swing);
    blade.right.position.z = two ? Math.max(0.1, sw.off) * (1 - 0.6 * limp) : 0; wR.copy(blade.wrist); wR.z += blade.right.position.z; wR.applyMatrix4(blade.root.matrix);
    if (two) { blade.left.position.copy(sw.p); blade.left.quaternion.copy(blade.root.quaternion); if (limp > 0) blade.left.position.lerp(tmp.set(0.52, chest.position.y + 0.16, -0.02), limp); wL.copy(blade.wrist).applyQuaternion(blade.left.quaternion).add(blade.left.position); } else { // off hand: a closed fist held in front, thrown back as the cut goes through
      tmp.set(0.2 + 0.1 * sw.off, 1.05 + 0.04 * sw.off + s.bob, 0.3 - 0.34 * sw.off); tmp.lerp(v1.set(0.52, chest.position.y + 0.16, -0.02), limp); blade.left.position.copy(tmp); blade.left.quaternion.setFromEuler(qe.set(-1.2, 0.35, 0.3)); wL.copy(blade.wrist).applyQuaternion(blade.left.quaternion).add(tmp);
    }
    s.over = Math.max(solveArm('L', sL, wL, pole.set(0.6, -0.8, -0.2)), solveArm('R', sR, wR, pole.set(-0.75, -0.6, -0.35)));
    // the rifle rides on the back, muzzle down, beside the pack
    tmp.set(0.235, 0.17, -0.2).applyQuaternion(qc); gun.position.copy(chest.position).add(tmp); gun.quaternion.copy(qc).multiply(q2.setFromEuler(qe.set(PI / 2 + 0.04, 0.1, PI / 2, 'XYZ')));
    if (k > 0) { gun.position.lerp(tmp.set(0.36, chest.position.y + 0.1, 0.25), k); gun.quaternion.slerp(q2.setFromEuler(qe.set(0.9, 0.5, 0.3, 'YXZ')), k); } // passed round the left side
  }
  function solveArm(sd, a, t, pl) { const over = solve(a, t, L.ua, L.fa, pl, el), up = P[`ua${sd}`], lo = P[`fa${sd}`]; aim(up, a, el, pl); aim(lo, el, t, pl); const c = sd === 'L' ? cL : cR; c.position.copy(t); c.quaternion.copy(lo.quaternion); const p = P[`pd${sd}`]; p.position.copy(a); tmp.set(sd === 'L' ? 0.012 : -0.012, 0.012, 0).applyQuaternion(qc); p.position.add(tmp); q2.copy(qc); p.quaternion.copy(q2); v1.subVectors(el, a).normalize().applyQuaternion(qe2(qc)); const lift = Math.max(0, v1.z) * 0.95; p.quaternion.multiply(q3.setFromEuler(qe.set(-lift, 0, (sd === 'L' ? 1 : -1) * 0.2))); return over; }
  const q3 = Qn(), q4 = Qn(), qe2 = (q) => q4.copy(q).invert();
  function solveLeg(sd, a, t, yaw, hip) { const kn = hip + wrap(yaw - hip) * 0.5; pole.set(Math.sin(kn) + (sd === 'L' ? 0.1 : -0.1) * Math.cos(kn), 0, Math.cos(kn) - (sd === 'L' ? 0.1 : -0.1) * Math.sin(kn)); solve(a, t, L.th, L.sh, pole, el); aim(P[`th${sd}`], a, el, pole); aim(P[`sh${sd}`], el, t, pole); const f = P[`ft${sd}`]; f.position.copy(t); f.rotation.set(t.pitch || 0, yaw, 0, 'YXZ'); }
  update(0.016, {});
  return { root, muzzle: rifle.muzzle, eject: rifle.eject, update, fire() { s.kick = 1; }, reset() { s.dead = 0; s.kick = 0; gait.reset(); }, gait, debug: s };
}
