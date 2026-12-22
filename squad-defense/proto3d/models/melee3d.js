// The two approved melee weapons in 3D, and how a trooper swings them.
//   SW30 Saber (art/gun-sheet-7 v6): emitter-slotted spine, glowing cutting edge, swept guard, power-cell pommel. One hand.
//   HM90 Pounder (art/gun-sheet-6): wrapped haft, square powered head with a lit coil, end plate, two back spikes. Two hands.
// References: M1913 cavalry saber (guard and grip), sledgehammer plus pneumatic demolition hammer (long haft, powered head).
// The Pounder follows an overhead sledge swing: hammer round behind the shoulder, top hand slides down to the other one,
// hips and legs drive the drop. The Saber follows a diagonal cut from the high right to the low left with the hips turning
// in, then a slower return to guard.
// Both lie along +Z from the hand; the cutting edge or striking plate faces -Y.
import * as THREE from 'three';
import { at, chamferBox, crease, cyl, loft, merge, mirrorX, noise3, paint, poly, extrude, tube, zcyl } from './util3d.js';

const PI = Math.PI, STEEL = '#8b949c', DARK = '#2d3238', MID = '#5f666e', GLOVE = '#26292d', WRAP = '#4a2f1c', AMBER = '#e8a02a', CYAN = '#5fe3ff';
const worn = (g, hex, k = 1) => paint(g, hex, (x, y, z, nx, ny) => { const n = noise3(x * 40 + 20, y * 40 + 20, z * 40 + 20); return k * (0.82 + 0.2 * ny + (n > 0.7 ? 0.22 : (n - 0.5) * 0.12)); });
const box = (w, h, d, c = 0.004) => chamferBox(w, h, d, c);
let M = null, G = null;
const mats = () => (M ??= { metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), soft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), glow: new THREE.MeshStandardMaterial({ color: '#06303a', emissive: '#12b4e0', emissiveIntensity: 1.0, roughness: 0.4 }) });
const plain = (g) => (g.index ? g.toNonIndexed() : g);

// a gloved fist closed round a bar lying along Z; the wrist leaves on the +Y side
function fist(r) {
  const p = [worn(at(box(0.05, 0.034, 0.088, 0.012), 0, r + 0.021, 0), GLOVE)], R = r + 0.0095;
  for (let i = 0; i < 4; i++) { const z = 0.033 - i * 0.022, pts = []; for (let k = 0; k <= 8; k++) { const a = PI * 0.62 - (k / 8) * PI * 1.42; pts.push([Math.cos(a) * -R, Math.sin(a) * R, z]); } p.push(worn(tube(pts, pts.map((_, k) => 0.0118 - k * 0.0003), 8), GLOVE)); }
  const th = []; for (let k = 0; k <= 6; k++) { const a = PI * 0.4 - (k / 6) * PI * 0.72; th.push([Math.cos(a) * R * 1.05, Math.sin(a) * R * 1.1, 0.038 + 0.012 * Math.sin((k / 6) * PI)]); } p.push(worn(tube(th, th.map(() => 0.0125), 8), GLOVE));
  p.push(worn(at(box(0.046, 0.012, 0.06, 0.004), 0, r + 0.042, 0.004), '#474c53')); // knuckle plate
  return merge(p);
}
function saber() {
  const m = [], s = [], g = [], B = 0.11, L = 0.72; // blade starts at z = B
  s.push(worn(loft([[-0.07, 0.0155], [-0.03, 0.0175], [0.02, 0.016], [0.068, 0.0165]].map(([z, w]) => ({ p: [0, 0, z], rx: w * 0.85, ry: w * 1.15 })), 14), '#1d2024')); for (let i = 0; i < 6; i++) s.push(worn(at(new THREE.TorusGeometry(0.0168, 0.0022, 6, 16), 0, 0, -0.056 + i * 0.022, 0.25), '#3a3f45'));
  m.push(worn(at(cyl(0.024, 0.024, 0.026, 6).rotateX(PI / 2), 0, 0, -0.086), STEEL)); g.push(at(cyl(0.01, 0.01, 0.03, 14).rotateZ(PI / 2), 0, 0, -0.086).scale(1.6, 1, 1)); // hex power cell
  const guard = extrude(poly([[0.07, -0.062], [0.098, -0.05], [0.104, 0], [0.098, 0.05], [0.07, 0.062], [0.082, 0.02], [0.078, 0], [0.082, -0.02]]), 0.03, 0.003); // drawn in (z, y), then stood up
  m.push(worn(guard.rotateY(-PI / 2), STEEL)); for (const x of [-1, 1]) g.push(at(box(0.003, 0.05, 0.006, 0.001), x * 0.0168, 0, 0.09));
  // blade: thick spine, hollow flat, chisel tip; the edge itself is the energy strip
  const sect = (z, top, bot, t) => [[-t, top, z], [t, top, z], [t * 0.95, bot + (top - bot) * 0.42, z], [t * 0.28, bot, z], [-t * 0.28, bot, z], [-t * 0.95, bot + (top - bot) * 0.42, z]];
  const st = [[B, 0.026, -0.018, 0.0062], [B + L * 0.8, 0.023, -0.016, 0.0055], [B + L * 0.985, 0.0, -0.0155, 0.003], [B + L, -0.008, -0.0145, 0.0015]].map((a) => sect(...a)), pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c); for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < 6; k++) { const a = st[i][k], b = st[i][(k + 1) % 6], c = st[i + 1][k], d = st[i + 1][(k + 1) % 6]; tri(a, c, b); tri(b, c, d); } for (let k = 1; k < 5; k++) { tri(st[0][0], st[0][k], st[0][k + 1]); const e = st[st.length - 1]; tri(e[0], e[k + 1], e[k]); }
  const bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bl.computeVertexNormals(); m.push(worn(bl, '#a3acb4'));
  g.push(at(box(0.0052, 0.0075, L * 0.955, 0.0015), 0, -0.019, B + L * 0.49)); for (let i = 0; i < 4; i++) { const z = B + 0.09 + i * 0.13; m.push(worn(at(box(0.0136, 0.0085, 0.075, 0.002), 0, 0.0145, z), DARK)); g.push(at(box(0.0145, 0.003, 0.058, 0.0008), 0, 0.0145, z)); }
  return { m: merge(m), s: merge(s), g: merge(g.map(plain)), base: B + 0.08, tip: B + L, r: 0.0165 };
}
function pounder() {
  const m = [], s = [], g = [], H = 0.92; // head centre
  s.push(worn(zcyl(0.017, 0.017, 0.86, 16).translate(0, 0, 0.32), WRAP)); for (let i = 0; i < 24; i++) s.push(worn(at(new THREE.TorusGeometry(0.0172, 0.0021, 6, 16), 0, 0, -0.08 + i * 0.033, 0.45), '#2c1b10'));
  m.push(worn(at(box(0.05, 0.056, 0.04, 0.008), 0, 0, -0.115), DARK)); // butt cap
  m.push(worn(loft([[0.72, 0.022], [0.74, 0.03], [0.79, 0.034], [0.81, 0.045]].map(([z, w]) => ({ p: [0, 0, z], rx: w, ry: w })), 16), MID), worn(at(box(0.052, 0.03, 0.026, 0.003), 0, 0, 0.785), AMBER)); // socket and lock
  m.push(worn(at(box(0.175, 0.245, 0.215, 0.014), 0, 0, H), MID)); m.push(worn(at(box(0.19, 0.215, 0.034, 0.008), 0, 0, H + 0.125), STEEL)); // powered head, end plate
  m.push(worn(at(box(0.15, 0.03, 0.17, 0.008), 0, -0.134, H), STEEL), worn(at(box(0.11, 0.022, 0.12, 0.006), 0, -0.156, H), '#a3acb4')); // piston plate on the striking side
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.push(worn(at(cyl(0.011, 0.011, 0.03, 10), x * 0.062, -0.118, H + z * 0.07), DARK));
  for (const y of [-1, 1]) m.push(worn(at(loft([[0, 0.022], [0.05, 0.014], [0.1, 0.001]].map(([d, w]) => ({ p: [0, y * d * 0.12, -d], rx: w * 1.3, ry: w })), 8), 0, y * 0.075, H - 0.1), STEEL)); // back spikes
  for (const x of [-1, 1]) { m.push(worn(at(box(0.012, 0.18, 0.1, 0.004), x * 0.086, 0, H - 0.02), DARK)); g.push(at(box(0.008, 0.13, 0.034, 0.003), x * 0.0915, 0, H - 0.02)); for (const y of [-1, 1]) m.push(worn(at(cyl(0.007, 0.007, 0.008, 8).rotateZ(PI / 2), x * 0.09, y * 0.1, H + 0.075), STEEL)); }
  return { m: merge(m), s: merge(s), g: merge(g.map(plain)), base: H - 0.1, tip: H + 0.13, r: 0.0175 };
}

// ---- how they are swung. Keys: time 0..1, hand position (m, body space: +x is the trooper's left), direction of the
// weapon, where the edge faces, then chest turn, chest lean, crouch, front-foot lunge, sliding top hand (Pounder) or off hand.
const K = {
  saber: [
    [0.00, [-0.25, 1.06, 0.33], [0.22, 0.62, 0.75], [0, -0.7, 0.7], -0.35, 0.10, 0.02, 0.00, 0],
    [0.24, [-0.46, 1.50, -0.02], [-0.45, 0.75, -0.5], [0.1, 0.5, 0.9], -0.95, 0.00, 0.01, 0.05, 0],
    [0.36, [-0.32, 1.42, 0.36], [-0.62, 0.42, 0.66], [0.8, -0.35, 0.5], -0.35, 0.14, 0.05, 0.22, 0.6],
    [0.45, [-0.05, 1.20, 0.50], [0.10, -0.02, 1.0], [0.85, -0.6, 0], 0.15, 0.24, 0.08, 0.26, 1],
    [0.56, [0.16, 0.98, 0.36], [0.85, -0.35, 0.40], [0.3, -0.6, -0.8], 0.45, 0.24, 0.08, 0.26, 1],
    [0.70, [0.13, 0.98, 0.34], [0.85, -0.10, 0.45], [0.2, -0.8, -0.5], 0.30, 0.18, 0.05, 0.18, 0.5],
    [1.00, [-0.25, 1.06, 0.33], [0.22, 0.62, 0.75], [0, -0.7, 0.7], -0.35, 0.10, 0.02, 0.00, 0],
  ],
  hammer: [
    [0.00, [0.13, 0.93, 0.27], [-0.52, 0.72, 0.42], [0, -0.4, 0.9], -0.40, 0.08, 0.02, 0.00, 0.42],
    [0.22, [-0.02, 1.18, 0.30], [-0.70, 0.52, -0.35], [0.1, 0.6, 0.8], -0.85, 0.02, 0.05, 0.00, 0.42],
    [0.38, [-0.10, 1.60, 0.20], [-0.22, 0.50, -0.83], [0, 0.85, 0.5], -0.55, -0.16, -0.02, 0.10, 0.28],
    [0.47, [-0.05, 1.72, 0.34], [-0.05, 0.95, 0.10], [0, 0, 1], -0.25, 0.00, 0.00, 0.26, 0.16],
    [0.55, [-0.02, 1.34, 0.54], [0.00, 0.12, 1.0], [0, -1, 0], -0.05, 0.38, 0.09, 0.34, 0.14],
    [0.61, [0.00, 0.93, 0.47], [0.00, -0.42, 0.90], [0, -1, -0.3], 0.02, 0.56, 0.17, 0.34, 0.14],
    [0.74, [0.00, 0.93, 0.45], [0.00, -0.40, 0.90], [0, -1, -0.3], 0.02, 0.52, 0.16, 0.34, 0.16],
    [1.00, [0.13, 0.93, 0.27], [-0.52, 0.72, 0.42], [0, -0.4, 0.9], -0.40, 0.08, 0.02, 0.00, 0.42],
  ],
};
export const SWING = { saber: { seconds: 0.5, hit: 0.45 }, hammer: { seconds: 1.5, hit: 0.61 } }; // full cycle as in config.js `rate`
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export function swingAt(kind, u, out) {
  const k = K[kind], n = k.length; u = Math.min(1, Math.max(0, u)); let i = 0; while (i < n - 2 && u > k[i + 1][0]) i++;
  const t = (u - k[i][0]) / (k[i + 1][0] - k[i][0]), A = k[Math.max(0, i - 1)], B = k[i], C = k[i + 1], D = k[Math.min(n - 1, i + 2)], v = (f) => cr(f(A), f(B), f(C), f(D), t);
  out.p.set(v((q) => q[1][0]), v((q) => q[1][1]), v((q) => q[1][2])); out.d.set(v((q) => q[2][0]), v((q) => q[2][1]), v((q) => q[2][2])).normalize(); out.e.set(v((q) => q[3][0]), v((q) => q[3][1]), v((q) => q[3][2]));
  out.yaw = v((q) => q[4]); out.lean = v((q) => q[5]); out.drop = v((q) => q[6]); out.lunge = v((q) => q[7]); out.off = v((q) => q[8]); return out;
}
export const swingState = () => ({ p: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), yaw: 0, lean: 0, drop: 0, lunge: 0, off: 0 });
const X = new THREE.Vector3(), Y = new THREE.Vector3(), mat = new THREE.Matrix4();
export function orient(o, st) { Y.copy(st.e).negate().addScaledVector(st.d, st.e.dot(st.d)).normalize(); X.crossVectors(Y, st.d); mat.makeBasis(X, Y, st.d); o.quaternion.setFromRotationMatrix(mat); o.position.copy(st.p); }

const N = 14;
export function createMelee(kind) {
  G ??= {}; const g = (G[kind] ??= kind === 'saber' ? saber() : pounder()), f = (G[`f${kind}`] ??= fist(g.r)), m = mats(), root = new THREE.Group();
  for (const [a, b] of [['m', 'metal'], ['s', 'soft'], ['g', 'glow']]) { const q = new THREE.Mesh(g[a], m[b]); q.castShadow = a !== 'g'; q.receiveShadow = a !== 'g'; root.add(q); }
  const right = new THREE.Mesh(f, m.soft), left = new THREE.Mesh((G[`l${kind}`] ??= mirrorX(f)), m.soft); right.castShadow = left.castShadow = true; root.add(right);
  // the sweep behind the edge: the path of the last few hundredths of a second, brightest at the edge
  const tg = new THREE.BufferGeometry(), tp = new Float32Array(N * 6), tc = new Float32Array(N * 6), ix = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setIndex(ix);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); trail.frustumCulled = false; trail.visible = false;
  const st = swingState(), c = new THREE.Color(kind === 'saber' ? CYAN : '#d8c8a8'), span = kind === 'saber' ? 0.2 : 0.09, from = kind === 'saber' ? 0.25 : 0.42, to = kind === 'saber' ? 0.72 : 0.66;
  return { kind, root, right, left, trail, wrist: new THREE.Vector3(0, g.r + 0.05, -0.035),
    sweep(u) { trail.visible = u > from && u < to; if (!trail.visible) return; for (let i = 0; i < N; i++) { const q = Math.max(from, u - (span * i) / (N - 1)); swingAt(kind, q, st); st.p.toArray(tp, i * 6); for (let k = 0; k < 3; k++) { const a = st.p.getComponent(k), d = st.d.getComponent(k); tp[i * 6 + k] = a + d * g.base; tp[i * 6 + 3 + k] = a + d * g.tip; } const b = (1 - i / (N - 1)) ** 1.6 * (kind === 'saber' ? 0.26 : 0.16) * Math.min(1, (to - u) * 12); for (let k = 0; k < 3; k++) { const v = [c.r, c.g, c.b][k]; tc[i * 6 + k] = v * b * 0.12; tc[i * 6 + 3 + k] = v * b; } } tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true; },
  };
}
