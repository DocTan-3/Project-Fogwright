// Flintlocks: pistol, rifle and blunderbuss. All built from the same parts (walnut stock, octagonal
// iron barrel, lock with cock/frizzen/pan, bands, ramrod, trigger guard) so the family reads as one.
import * as THREE from 'three';
import { mats, shadow, loft, lathe, rod, rivets, ngon, V } from './parts.js';

const ring = (w, top, bot) => [[-w * 0.7, top], [w * 0.7, top], [w, (top + bot) / 2], [w * 0.7, bot], [-w * 0.7, bot], [-w, (top + bot) / 2]];

// Flintlock mechanism on the right side (+X) of the stock: plate, pan, frizzen, cock with flint, screws.
function lockwork(m, x, y, z, s = 1) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04 * s, 0.11 * s), m.iron); plate.position.set(0, 0, 0); g.add(plate);
  const pan = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01 * s, 0.026 * s), m.blackIron); pan.position.set(-0.004, 0.024 * s, 0.045 * s); g.add(pan);
  const frizzen = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05 * s, 0.014 * s), m.darkSteel); frizzen.position.set(0.002, 0.052 * s, 0.056 * s); frizzen.rotation.x = -0.12; g.add(frizzen);
  // cock: a curved gooseneck holding a flint
  const cock = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.004, 0.0, -0.034 * s), V(0.006, 0.03 * s, -0.036 * s), V(0.006, 0.062 * s, -0.012 * s), V(0.006, 0.066 * s, 0.018 * s)]), 8, 0.0055, 4), m.blackIron); g.add(cock);
  const flint = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008 * s, 0.014 * s), m.cord); flint.position.set(0.006, 0.062 * s, 0.024 * s); g.add(flint);
  g.add(rivets([[0.006, 0.0, -0.034 * s], [0.006, -0.014 * s, 0.03 * s]], m.brass, 0.006));
  g.scale.x = x < 0 ? -1 : 1; g.position.set(x, y, z); return g;
}
function trigger(m, z, y, s = 1) {
  const g = new THREE.Group();
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.03 * s, 0.0045, 4, 10, Math.PI), m.iron); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, y, z); g.add(guard);
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.032 * s, 0.008), m.blackIron); t.position.set(0, y - 0.012 * s, z - 0.006); t.rotation.x = 0.3; g.add(t);
  return g;
}
function band(m, z, y, r, w = 0.016) { const b = new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 0.02, r * 2 + 0.02, w), m.iron); b.position.set(0, y, z); return b; }

// Octagonal-to-round iron barrel from z0 to z1 at height y, radii r0 (breech) to r1 (muzzle); bell flares the end.
function barrel(m, y, z0, z1, r0, r1, bell = 0) {
  const st = []; const N = 6;
  for (let i = 0; i <= N; i++) { const u = i / N, r = r0 + (r1 - r0) * u; st.push({ s: z0 + (z1 - z0) * u, ring: ngon(r, r, 8, Math.PI / 8).map(([a, b]) => [a, b + y]) }); }
  const g = new THREE.Group(); g.add(loft(st, m.iron, 'z', 3));
  if (bell) {
    const b = lathe([[r1 + 0.001, 0], [r1 + 0.01, 0.03], [r1 + bell * 0.7, 0.08], [r1 + bell, 0.13], [r1 + bell - 0.008, 0.13], [r1 + 0.002, 0.0]], m.iron, 10);
    b.rotation.x = Math.PI / 2; b.position.set(0, y, z1 - 0.02); g.add(b);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r1 + bell - 0.004, 0.005, 4, 12), m.darkSteel); rim.position.set(0, y, z1 + 0.11); g.add(rim);
  } else {
    const muz = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.004, r1 + 0.004, 0.02, 8), m.blackIron); muz.rotation.x = Math.PI / 2; muz.position.set(0, y, z1 - 0.008); g.add(muz);
  }
  return g;
}
function ramrod(m, y, z0, z1) {
  const g = new THREE.Group();
  g.add(rod(V(0, y, z0), V(0, y, z1), 0.0048, m.wood, 5));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), m.iron); head.position.set(0, y, z1 - 0.002); g.add(head);
  return g;
}

export function makeLongGun({ len = 1.25, barrelLen = 0.95, bell = false, foreAt = 0.55, rifle = false } = {}) {
  const m = mats(), g = new THREE.Group(), by = 0.04, z0 = len - barrelLen;
  // Stock: heel and toe at the butt (z .12), drop to the slim wrist, then fore end running to the muzzle.
  const wide = 0.026;
  g.add(loft([
    { s: 0.12, ring: ring(0.022, 0.05, -0.11) }, { s: 0.18, ring: ring(0.022, 0.04, -0.085) }, { s: 0.26, ring: ring(0.023, 0.034, -0.05) },
    { s: 0.34, ring: ring(0.024, 0.031, -0.032) }, { s: 0.44, ring: ring(0.026, 0.03, -0.02) },
    { s: len - 0.06, ring: ring(wide, 0.028, -0.012) }], m.darkWood, 'z', 4));
  const bplate = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.17, 0.01), m.iron); bplate.position.set(0, -0.03, 0.118); g.add(bplate);
  g.add(rivets([[0.012, 0.03, 0.112], [-0.012, 0.03, 0.112], [0.012, -0.09, 0.112], [-0.012, -0.09, 0.112]], m.blackIron, 0.004));
  g.add(barrel(m, by, z0, len, bell ? 0.026 : 0.019, bell ? 0.026 : rifle ? 0.014 : 0.016, bell ? 0.05 : 0));
  // Breech plug and rear sight.
  const plug = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.05), m.blackIron); plug.position.set(0, by, 0.37); g.add(plug);
  if (!bell) { const fs = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.01), m.darkSteel); fs.position.set(0, by + 0.02, len - 0.04); g.add(fs); }
  // Bands (iron, pinned) and ramrod pipes under the barrel.
  const bz = bell ? [z0 + 0.12, len - 0.14] : rifle ? [0.55, 0.78, 1.02, len - 0.1] : [z0 + 0.15, 0.7, len - 0.12];
  for (const z of bz) { const b = band(m, z, 0.018, 0.02, 0.014); g.add(b); }
  const rr = ramrod(m, -0.002, 0.44, len - 0.01); g.add(rr);
  for (const z of [0.5, len - 0.12]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 5), m.brass); p.rotation.x = Math.PI / 2; p.position.set(0, -0.002, z); g.add(p); }
  // Lock on the right, brass side plate on the left, trigger guard below the wrist.
  g.add(lockwork(m, -0.0275, 0.025, 0.4));
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.07), m.brass); sp.position.set(0.0285, 0.0, 0.38); g.add(sp);
  g.add(trigger(m, 0.3, -0.032));
  const cap = lathe([[0.001, 0], [0.012, 0.004], [0.014, 0.03], [0.001, 0.04]], m.iron, 6); cap.rotation.x = Math.PI / 2; cap.position.set(0, by, len - 0.01); // end cap
  g.userData = { muzzle: V(0, by, len + (bell ? 0.13 : 0)), rear: V(0, -0.03, 0.36), front: V(0, 0.018, 0.36 + (len - 0.42) * foreAt), crank: V(0.03, 0.06, len - 0.05), base: null, ramrod: rr };
  return shadow(g);
}
export const makeRifle = () => { const g = makeLongGun({ len: 1.35, barrelLen: 1.0, foreAt: 0.3, rifle: true }); g.userData.cheek = true; return g; };
export const makeBlunderbuss = () => makeLongGun({ len: 0.95, barrelLen: 0.55, bell: true });

// Flintlock pistol: grip down from the origin (in the fist), barrel along +Z. Curved butt with an iron cap.
export function makePistol() {
  const m = mats(), g = new THREE.Group(), by = 0.06;
  g.add(loft([
    { s: -0.07, ring: ring(0.021, 0.03, -0.015) }, { s: -0.02, ring: ring(0.022, 0.034, -0.012) }, { s: 0.06, ring: ring(0.022, 0.032, -0.006) },
    { s: 0.2, ring: ring(0.02, 0.03, 0.0) }, { s: 0.3, ring: ring(0.018, 0.028, 0.012) }], m.darkWood, 'z', 4));
  // Curved grip hanging below: a tapered, raked loft ending in a rounded iron cap.
  const grip = loft([
    { s: 0.0, ring: ring(0.02, 0.0, 0.0) }, { s: -0.04, ring: ring(0.023, 0.0, 0.0) }], m.darkWood, 'y');
  grip.visible = false;
  const gp = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.01, -0.01), V(0, -0.04, -0.03), V(0, -0.09, -0.065), V(0, -0.125, -0.1)]), 8, 0.024, 6), m.darkWood);
  gp.scale.set(0.9, 1, 1); g.add(gp);
  const gcap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 5), m.blackIron); gcap.position.set(0, -0.128, -0.103); gcap.scale.set(0.85, 0.9, 1.15); g.add(gcap);
  const wrap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.005, -0.015), V(0, -0.04, -0.03)]), 4, 0.0255, 6), m.leather); wrap.visible = false;
  g.add(barrel(m, by, 0.1, 0.36, 0.021, 0.0165, 0));
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.0, 0.0001), m.iron); bell.visible = false;
  for (const z of [0.13, 0.33]) g.add(band(m, z, 0.05, 0.016, 0.012));
  g.add(rod(V(0, 0.034, 0.08), V(0, 0.034, 0.34), 0.0042, m.wood, 5));
  g.add(lockwork(m, -0.0225, 0.04, 0.02, 0.8));
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.05), m.brass); sp.position.set(0.0225, 0.025, 0.02); g.add(sp);
  g.add(trigger(m, 0.03, -0.005, 0.85));
  g.userData = { muzzle: V(0, by, 0.36) };
  return shadow(g);
}
