// Heavy crossbow (common tier): shaped ash stock with a flared butt, a steel prod lashed to the
// fore end, stirrup, iron nut and trigger, a pistol grip, a fore-grip and a small windlass for the reload.
// Stock along +Z (grip at the origin), prod across X at the front.
import * as THREE from 'three';
import { mats, shadow, loft, lathe, rod, rivets, binding, sweep, V } from './parts.js';
import { makeArrow } from './bow.js';

const ring = (w, top, bot) => [[-w * 0.7, top], [w * 0.7, top], [w, (top + bot) / 2], [w * 0.7, bot], [-w * 0.7, bot], [-w, (top + bot) / 2]];

export function makeCrossbow() {
  const m = mats(), g = new THREE.Group();
  // Stock: flared butt, slim wrist, long fore end.
  g.add(loft([
    { s: -0.49, ring: ring(0.034, 0.045, -0.115) }, { s: -0.42, ring: ring(0.032, 0.04, -0.1) }, { s: -0.3, ring: ring(0.03, 0.033, -0.07) },
    { s: -0.12, ring: ring(0.034, 0.032, -0.04) }, { s: 0.05, ring: ring(0.036, 0.032, -0.044) }, { s: 0.3, ring: ring(0.034, 0.031, -0.036) },
    { s: 0.7, ring: ring(0.032, 0.03, -0.028) }], m.wood, 'z', 4));
  // Tiller strip along the top (bolt channel) and a butt plate.
  const chan = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.004, 0.62), m.darkWood); chan.position.set(0, 0.0325, 0.38); g.add(chan);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 0.012), m.iron); plate.position.set(0, -0.035, -0.495); g.add(plate);
  g.add(rivets([[0.02, 0.02, -0.502], [-0.02, 0.02, -0.502], [0.02, -0.09, -0.502], [-0.02, -0.09, -0.502]], m.blackIron, 0.005));
  // Iron bands round the stock.
  for (const z of [-0.2, 0.1, 0.5]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.082, 0.026), m.iron); band.position.set(0, -0.006, z); g.add(band); }
  // Prod: a steel bow lying across the front, bent back toward the shooter; lashed to the stock with a thick cord bridle.
  const pts = []; for (let i = 0; i <= 12; i++) { const y = -0.36 + (0.72 * i) / 12, k = y / 0.36; pts.push(V(0, y, 0.66 - 0.085 * k * k)); }
  const prod = sweep(new THREE.CatmullRomCurve3(pts), (u) => 0.03 - 0.014 * Math.abs(u - 0.5) * 2, (u) => 0.014 - 0.006 * Math.abs(u - 0.5) * 2, m.darkSteel, 24);
  prod.rotation.z = -Math.PI / 2; prod.position.y = 0.035; g.add(prod);
  const bridle = new THREE.Group(); for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 4, 8), m.cord); t.rotation.y = Math.PI / 2; t.position.set(-0.03 + i * 0.01, 0.034, 0.664); bridle.add(t); }
  bridle.children.forEach((t) => { t.rotation.y = 0; t.rotation.x = 0; t.scale.set(1, 0.9, 1); t.position.set(0, 0.0, 0.66 - 0.0); });
  // bridle as turns of cord around the stock tip plus the prod centre
  const lash = binding(0.0, 0.0, 0, m.cord, 1); lash.visible = false;
  for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.074, 0.008), m.cord); t.position.set(0, 0.0, 0.6 + i * 0.011); g.add(t); }
  for (const s of [-1, 1]) { const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 4), m.blackIron); tip.position.set(0.36 * s, 0.035, 0.66 - 0.085); tip.scale.set(1.3, 1, 1); g.add(tip); }
  // Stirrup at the front.
  const stir = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 4, 10), m.iron); stir.position.set(0, 0.0, 0.73); stir.rotation.y = Math.PI / 2; stir.scale.set(1, 1, 1); g.add(stir);
  // String (x across, resting at the nut) with a bound serving.
  const sg = new THREE.BufferGeometry().setFromPoints([V(-0.355, 0.035, 0.575), V(0, 0.035, 0.3), V(0.355, 0.035, 0.575)]);
  g.add(new THREE.Line(sg, m.string));
  // Nut and lock: iron housing behind the string, with a lever below.
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.06), m.blackIron); nut.position.set(0, 0.04, 0.29); g.add(nut);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.05, 0.12), m.iron); lock.position.set(0, 0.0, 0.26); g.add(lock);
  g.add(rivets([[0.0245, 0.01, 0.23], [0.0245, 0.01, 0.29], [-0.0245, 0.01, 0.23], [-0.0245, 0.01, 0.29]], m.blackIron, 0.005));
  // Trigger and guard.
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 4, 10, Math.PI), m.iron); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -0.02, -0.06); g.add(guard);
  const trig = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.045, 0.01), m.blackIron); trig.position.set(0, -0.04, -0.045); trig.rotation.x = 0.3; g.add(trig);
  // Pistol grip for the right hand (leather-wrapped), fore-grip for the left.
  const pg = lathe([[0.001, -0.1], [0.022, -0.095], [0.026, -0.04], [0.022, 0.0], [0.001, 0.0]], m.darkWood, 7); pg.position.set(0, -0.045, -0.1); pg.rotation.x = -0.25; pg.scale.z = 1.3; g.add(pg);
  const pgw = binding(-0.09, -0.01, 0.027, m.cord, 5, 0.002); pgw.position.set(0, -0.045, -0.1); pgw.rotation.x = -0.25; pgw.scale.z = 1.3; g.add(pgw);
  const fg = lathe([[0.001, -0.09], [0.026, -0.085], [0.028, -0.03], [0.026, 0.03], [0.028, 0.085], [0.001, 0.09]], m.leather, 7); fg.rotation.x = Math.PI / 2; fg.position.set(0, -0.06, 0.3); g.add(fg);
  // Small windlass the left/right hand turns when reloading: axle + bent handle at the crank point.
  const wl = new THREE.Group(); wl.add(rod(V(-0.035, 0, 0), V(0.05, 0, 0), 0.007, m.iron, 5)); wl.add(rod(V(0.05, 0, 0), V(0.05, 0.05, 0), 0.005, m.iron, 4)); wl.add(rod(V(0.05, 0.05, 0), V(0.05, 0.05, 0.035), 0.007, m.leather, 5));
  wl.position.set(0.0, 0.03, 0.58); g.add(wl);
  // The bolt, resting in the channel (hidden while reloading).
  const bolt = makeArrow(0.36); bolt.scale.set(1.6, 1.6, 1); bolt.position.set(0, 0.047, 0.3); g.add(bolt);
  g.userData = { muzzle: V(0, 0.05, 0.75), bolt, rear: V(0, -0.1, -0.1), front: V(0, -0.07, 0.3), crank: V(0.05, 0.03, 0.7), base: null, wind: wl };
  return shadow(g);
}
