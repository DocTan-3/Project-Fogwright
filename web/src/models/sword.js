// The Warden's sword (common tier): a plain, worn arming sword. Grip at the origin, blade along +Y.
// Blade is a lofted lenticular section with a fuller, chipped edges, a drooping crossguard,
// a bound leather grip and a faceted wheel pommel.
import * as THREE from 'three';
import { mats, shadow, loft, lathe, rod, rivets, binding, V } from './parts.js';

export function makeSword() {
  const m = mats(), g = new THREE.Group();
  // Blade: y from the guard (0.125) to the tip (1.0). Width tapers, tip draws to a point.
  const L0 = 0.125, L1 = 1.0, N = 22, st = [];
  const edge = (i) => ((i * 7919) % 13) / 13 - 0.5;                 // deterministic nicks
  for (let i = 0; i <= N; i++) {
    const u = i / N, y = L0 + (L1 - L0) * u;
    const w = (0.030 - 0.010 * u) * (u > 0.88 ? Math.max(0.04, 1 - (u - 0.88) / 0.12 * 0.96) : 1) * (1 + (u > 0.15 && u < 0.85 ? edge(i) * 0.10 : 0));
    const t = 0.0075 * (1 - 0.35 * u) * (u > 0.92 ? Math.max(0.2, 1 - (u - 0.92) / 0.08) : 1);
    const f = u < 0.8 ? 0.35 : 0.35 + (u - 0.8) / 0.2 * 0.65;      // fuller depth fades out near the tip
    const q = (v) => v;
    st.push({ s: y, ring: [
      [-w, 0], [-w * 0.45, t], [-w * 0.17, t], [-w * 0.1, t * f], [w * 0.1, t * f], [w * 0.17, t], [w * 0.45, t],
      [w, 0], [w * 0.45, -t], [w * 0.17, -t], [w * 0.1, -t * f], [-w * 0.1, -t * f], [-w * 0.17, -t], [-w * 0.45, -t],
    ].map(([a, b]) => [q(a), q(b)]) });
  }
  g.add(loft(st, m.steel, 'y', 6));
  // Ricasso block and crossguard: drooping bar with a centre collar.
  const guard = new THREE.Group();
  const bar = (sgn) => { const pts = [V(0.03 * sgn, 0.122, 0), V(0.085 * sgn, 0.12, 0), V(0.13 * sgn, 0.105, 0)];
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.0125, 4), m.iron); t.scale.z = 1.5; return t; };
  guard.add(bar(1), bar(-1));
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.017, 5, 4), m.iron); k.position.set(0.133 * s, 0.103, 0); k.scale.z = 1.2; guard.add(k); }
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.036, 0.034), m.iron); collar.position.y = 0.122; guard.add(collar);
  guard.add(rivets([[0.022, 0.122, 0.018], [-0.022, 0.122, 0.018], [0.022, 0.122, -0.018], [-0.022, 0.122, -0.018]], m.blackIron, 0.004));
  g.add(guard);
  // Grip: leather over a slightly swollen core, bound with cord turns, a thick leather washer under the guard.
  g.add(lathe([[0.001, -0.095], [0.017, -0.09], [0.0195, -0.04], [0.0215, 0.015], [0.019, 0.07], [0.0185, 0.11], [0.001, 0.112]], m.leather, 7));
  g.add(binding(-0.085, 0.1, 0.0215, m.cord, 8, 0.0022));
  // Pommel: a faceted wheel with a peened rivet, edge worn.
  const pom = lathe([[0.001, -0.152], [0.026, -0.148], [0.034, -0.132], [0.034, -0.118], [0.026, -0.1], [0.001, -0.098]], m.iron, 8);
  g.add(pom);
  g.add(rivets([[0, -0.152, 0]], m.blackIron, 0.007));
  g.userData = { tip: V(0, 1.0, 0) };
  return shadow(g);
}

// Empty scabbard worn on the back: tapering leather sleeve, iron locket at the mouth and chape at the tip.
// Centred on the origin, length 0.8 along Y (mouth up).
export function makeScabbard() {
  const m = mats(), g = new THREE.Group(), N = 8, st = [];
  for (let i = 0; i <= N; i++) { const u = i / N, w = 0.036 - 0.014 * u, t = 0.014 - 0.004 * u;
    st.push({ s: 0.4 - 0.8 * u, ring: [[-w, 0], [-w * 0.6, t], [w * 0.6, t], [w, 0], [w * 0.6, -t], [-w * 0.6, -t]] }); }
  g.add(loft(st.reverse(), m.leatherDark, 'y', 3));
  const locket = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.07, 0.036), m.iron); locket.position.y = 0.365; g.add(locket);
  const chape = lathe([[0.001, -0.4], [0.014, -0.39], [0.022, -0.33], [0.026, -0.3], [0.001, -0.3]], m.iron, 4); chape.scale.z = 0.5; g.add(chape);
  for (const y of [0.12, -0.12]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.034), m.blackIron); b.position.y = y; g.add(b); }
  return shadow(g);
}
