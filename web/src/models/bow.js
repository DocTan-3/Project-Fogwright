// Ash bow and its arrow. Bow: limbs along Y, grip at the origin, string behind (-Z), shooting toward +Z.
import * as THREE from 'three';
import { mats, shadow, loft, lathe, rod, rivets, binding, sweep, V } from './parts.js';

// Arrow along +Z, nock at the origin: ash shaft, forged broadhead, three grey vanes, bound nock end.
export function makeArrow(len = 0.72) {
  const m = mats(), g = new THREE.Group();
  g.add(rod(V(0, 0, 0.02), V(0, 0, len), 0.0065, m.wood, 5));
  const head = loft([{ s: len - 0.005, ring: [[-0.005, 0], [0, 0.0025], [0.005, 0], [0, -0.0025]] }, { s: len + 0.012, ring: [[-0.016, 0], [0, 0.0035], [0.016, 0], [0, -0.0035]] },
    { s: len + 0.055, ring: [[-0.003, 0], [0, 0.002], [0.003, 0], [0, -0.002]] }], m.steel, 'z', 1);
  g.add(head);
  const sock = rod(V(0, 0, len - 0.03), V(0, 0, len + 0.004), 0.0085, m.iron, 5); g.add(sock);
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.014, 0.0); sh.lineTo(0.014, 0.1); sh.lineTo(0, 0.125); sh.lineTo(0, 0);
  const vg = new THREE.ShapeGeometry(sh);
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(vg, m.feather); // shape X radial, shape Y along the shaft (+Z)
    vane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)));
    const hold = new THREE.Group(); hold.add(vane); vane.position.set(0.005, 0, 0.0); hold.rotation.z = (i * Math.PI * 2) / 3; hold.position.z = 0.012; g.add(hold);
  }
  const nock = rod(V(0, 0, -0.012), V(0, 0, 0.03), 0.0085, m.darkWood, 5); g.add(nock);
  return g;
}

export function makeBow() {
  const m = mats(), g = new THREE.Group(), half = 0.68, back = 0.14;
  // Limb centre line in YZ: gentle D, tips swept back toward the archer (recurve).
  const pts = []; for (let i = 0; i <= 24; i++) { const y = -half + (2 * half * i) / 24, k = y / half;
    pts.push(V(0, y, -back * k * k + 0.025 * (1 - k * k) - 0.05 * Math.pow(Math.abs(k), 6))); }
  const curve = new THREE.CatmullRomCurve3(pts);
  // Thicker, deeper riser at the middle tapering to slim tips; belly side a touch flatter.
  g.add(sweep(curve, (u) => 0.016 + 0.012 * Math.exp(-Math.pow((u - 0.5) * 7, 2)) - 0.006 * Math.abs(u - 0.5) * 2, (u) => 0.013 + 0.016 * Math.exp(-Math.pow((u - 0.5) * 7, 2)) - 0.004 * Math.abs(u - 0.5) * 2, m.wood, 36));
  // Grip: leather wrap over the riser, cord turns, arrow shelf.
  const gl = lathe([[0.001, -0.075], [0.027, -0.07], [0.03, -0.03], [0.028, 0.03], [0.03, 0.07], [0.001, 0.075]], m.leather, 7); gl.position.z = 0.02; g.add(gl);
  const wrap = binding(-0.065, 0.065, 0.031, m.cord, 6, 0.002); wrap.position.z = 0.02; g.add(wrap);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.045), m.leatherDark); shelf.position.set(0.012, 0.085, 0.045); g.add(shelf);
  for (const s of [-1, 1]) {
    const y = s * half, z = -back + 0.0;
    const cap = lathe([[0.001, 0.0], [0.012, 0.003], [0.011, 0.03], [0.004, 0.05], [0.001, 0.05]], m.iron, 5);
    cap.position.set(0, y - s * 0.03, z + 0.0); cap.rotation.x = s > 0 ? 0 : Math.PI; cap.rotation.x += s > 0 ? 0.1 : -0.1; cap.position.y = y - (s > 0 ? 0.035 : -0.035);
    cap.scale.set(1.2, 1, 1.2); g.add(cap);
    // limb bindings at the riser and bone/horn overlay near tip
    const lb = binding(s * 0.12, s * 0.15, 0.0, m.cord, 1); lb.visible = false;
  }
  // String (a line; the nock point at index 1 is moved by updateBow) and a bound nocking point.
  const sg = new THREE.BufferGeometry().setFromPoints([V(0, half, -back), V(0, 0, -back), V(0, -half, -back)]);
  const string = new THREE.Line(sg, m.string); g.add(string);
  const arrow = makeArrow(); arrow.visible = false; g.add(arrow);
  // Arcane-ready (Doc Tan 2026-12-05: the bow leans arcane, runes and elemental damage come later). Empty anchors, no look yet:
  // rune sockets on the riser and both limbs, an effects anchor at the arrow shelf and one at each tip for trails and glows.
  const anchor = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); g.add(o); return o; };
  const runes = [anchor('rune_riser', 0, 0, 0.03), anchor('rune_upper', 0, 0.28, 0.01), anchor('rune_lower', 0, -0.28, 0.01)];
  const fx = { shelf: anchor('fx_shelf', 0, 0.05, 0.05), tipUpper: anchor('fx_tip_upper', 0, 0.55, 0), tipLower: anchor('fx_tip_lower', 0, -0.55, 0) };
  g.userData = { string, arrow, rest: V(0, 0, -back), runes, fx };
  return shadow(g);
}
