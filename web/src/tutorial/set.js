// Set pieces for the Farhallow tutorial, all code-built: the north gate, the last ship,
// fires, the Fog hound, a few props, and the bell.
import * as THREE from 'three';
import { M } from '../materials.js';
import { box, place, shadowed, rng } from '../util.js';
import { heightAt } from '../terrain.js';
import { lantern } from '../buildings.js';

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

// ---------- fire: a few flame cones that flicker, plus a warm light ----------
export function makeFire(scene, pos, { size = 1, light = true } = {}) {
  const g = new THREE.Group(); g.position.copy(pos);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.28 * size, 1.1 * size, 6, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb030 : 0xff6a1a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set((i - 1.5) * 0.18 * size, 0.5 * size, (i % 2 - 0.5) * 0.2 * size); m.userData.ph = i * 1.7; g.add(m); flames.push(m);
  }
  let pl = null;
  if (light) { pl = new THREE.PointLight(0xff8030, 18 * size, 16, 1.6); pl.position.y = 1.2 * size; g.add(pl); }
  scene.add(g);
  let t = Math.random() * 10;
  return { obj: g, light: pl, update(dt) { t += dt; flames.forEach((f) => { const k = 0.8 + 0.35 * Math.sin(t * 9 + f.userData.ph) + 0.2 * Math.sin(t * 23 + f.userData.ph); f.scale.set(1, k, 1); f.rotation.y += dt * 2; }); if (pl) pl.intensity = (14 + 6 * Math.sin(t * 11)) * size; },
    out() { scene.remove(g); } };
}

// ---------- the north gate: palisade, two leaves, brazier ----------
export function makeGate(scene, solids) {
  const g = new THREE.Group(); const X = -2.3, Z = -14.2, OPEN = 4;
  const stake = (x, h) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, h, 6), M.woodDark); s.position.set(x, h / 2 - 0.1, 0); s.castShadow = true; const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 6), M.woodDark); tip.position.y = h / 2 + 0.2; s.add(tip); return s; };
  const r = rng(77);
  for (let x = -5.6; x <= 8.6; x += 0.34) { if (x > X - OPEN / 2 - 0.2 && x < X + OPEN / 2 + 0.2) continue; const s = stake(x, 3.2 + r() * 0.7); s.rotation.z = (r() - 0.5) * 0.05; g.add(s); }
  for (const s of [-1, 1]) { const post = box(0.55, 5.2, 0.55, M.tarV); post.position.set(X + s * (OPEN / 2 + 0.3), 2.5, 0); g.add(post); }
  const lintel = box(OPEN + 1.8, 0.5, 0.6, M.tarV); lintel.position.set(X, 5.0, 0); g.add(lintel);
  for (const y of [1.0, 3.6]) { const rail = box(14.2, 0.18, 0.2, M.woodDark); rail.position.set(1.5, y, 0.22); g.add(rail); }
  const leaves = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(X + s * OPEN / 2, 0, 0);
    const leaf = box(OPEN / 2, 3.6, 0.22, M.wood); leaf.position.set(-s * OPEN / 4, 1.8, 0); piv.add(leaf);
    for (const y of [0.7, 2.9]) { const band = box(OPEN / 2, 0.14, 0.26, M.iron); band.position.set(-s * OPEN / 4, y, 0); piv.add(band); }
    const bar = box(OPEN + 0.2, 0.16, 0.16, M.woodDark); bar.position.set(-s * OPEN / 2, 1.8, 0.2); if (s > 0) piv.add(bar);
    g.add(piv); leaves.push({ piv, s, vel: 0, rot: 0, pos: new THREE.Vector3() });
  }
  // The brazier on the left post (a gatehouse fire basket): flames added by the story.
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.28, 0.4, 8), M.iron); basket.position.set(X - OPEN / 2 - 1.2, 1.4, 0.2);
  const leg = box(0.12, 1.2, 0.12, M.iron); leg.position.set(X - OPEN / 2 - 1.2, 0.6, 0.2); g.add(basket, leg);
  g.position.set(0, heightAt(X, Z) - 0.02, Z); scene.add(g);
  const sol = [
    { x: -3.6 - 0.9, z: Z, w: 3.2, d: 0.7, ry: 0 }, { x: X + 3.4, z: Z, w: 12.8 - 3.4 + 1.5, d: 0.7, ry: 0 },
  ];
  // Left wall bit spans -5.6..(X-OPEN/2-0.2); right spans (X+OPEN/2+0.2)..8.6.
  sol.length = 0;
  const lx0 = -5.6, lx1 = X - OPEN / 2 - 0.2, rx0 = X + OPEN / 2 + 0.2, rx1 = 8.6;
  sol.push({ x: (lx0 + lx1) / 2, z: Z, w: lx1 - lx0, d: 0.7, ry: 0 }, { x: (rx0 + rx1) / 2, z: Z, w: rx1 - rx0, d: 0.7, ry: 0 });
  const closed = { x: X, z: Z, w: OPEN, d: 0.6, ry: 0 };
  solids.push(...sol, closed);
  return {
    pos: new THREE.Vector3(X, 0, Z), brazierAt: new THREE.Vector3(X - OPEN / 2 - 1.2, heightAt(X, Z) + 1.6, Z + 0.2), basket,
    // The gate bursts: leaves fly inward (south), collision removed.
    burst() { const i = solids.indexOf(closed); if (i >= 0) solids.splice(i, 1); leaves.forEach((l) => { l.vel = 7; l.hit = true; }); },
    update(dt) {
      for (const l of leaves) if (l.hit) {
        l.vel = Math.max(0, l.vel - dt * 9); l.rot += (l.vel * dt) * l.s * 0.5; l.piv.rotation.y = l.rot; l.piv.position.z += l.vel * dt * 0.4;
        l.piv.rotation.x = Math.min(0.5, l.piv.rotation.x + dt * 0.2);
      }
    },
    knockBrazier() { basket.rotation.z = 1.2; basket.position.y = 0.3; basket.position.x -= 0.7; },
  };
}

// ---------- the last ship, moored alongside the pier ----------
export function makeShip(scene) {
  const g = new THREE.Group(); const L = 14, W = 4.4;
  const prof = new THREE.Shape(); prof.moveTo(-W / 2, 0); prof.lineTo(W / 2, 0); prof.lineTo(W / 2 * 1.08, 1.5); prof.lineTo(-W / 2 * 1.08, 1.5); prof.closePath();
  // Hull: tapered box built from a lofted loop of sections.
  const geo = new THREE.BufferGeometry(); const pos = [], idx = []; const N = 14;
  const sec = (t) => { const w = W / 2 * Math.max(0.05, Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94) ** 0.8)); const up = t > 0.85 ? (t - 0.85) * 6 : 0; return { w, up, keel: -0.9 + Math.abs(t - 0.5) * 0.6 }; };
  for (let i = 0; i <= N; i++) { const t = i / N, s = sec(t), z = (t - 0.5) * L; pos.push(-s.w * 1.1, 1.5 + s.up, z, -s.w, 0.3, z, 0, s.keel, z, s.w, 0.3, z, s.w * 1.1, 1.5 + s.up, z); }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 1, c = a + 5, d = b + 5; idx.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const hull = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x3a3028, side: THREE.DoubleSide })); hull.castShadow = true; g.add(hull);
  const deck = box(W * 0.9, 0.1, L * 0.75, M.wood, { uv: 1.5 }); deck.position.set(0, 1.45, 0); g.add(deck);
  for (const x of [-1, 1]) { const rail = box(0.12, 0.08, L * 0.8, M.woodDark); rail.position.set(x * W * 0.5, 2.05, 0); g.add(rail); for (let z = -L * 0.38; z <= L * 0.38; z += 1.2) { const p = box(0.08, 0.6, 0.08, M.woodDark); p.position.set(x * W * 0.5, 1.75, z); g.add(p); } }
  for (const [z, h] of [[1.5, 9.5], [-3.2, 8]]) { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 6), M.woodDark); mast.position.set(0, 1.5 + h / 2, z); mast.castShadow = true; g.add(mast);
    const yard = box(0.1, 0.1, 3.8, M.woodDark); yard.position.set(0, 1.5 + h * 0.8, z); g.add(yard);
    const sail = box(0.04, h * 0.45, 3.4, M.sailcloth); sail.position.set(0.1, 1.5 + h * 0.58, z); sail.rotation.z = 0.04; g.add(sail); }
  const cab = box(2.6, 1.3, 3, M.tar, { uv: 1.5 }); cab.position.set(0, 2.15, -L * 0.3); g.add(cab);
  const lamp = lantern({ arm: 0.4, intensity: 6, dist: 10 }); lamp.position.set(0, 3.2, L * 0.36); g.add(lamp);
  g.userData.lamp = lamp;
  // Placement: alongside the pier tip (pier at (10.2,10.6), yaw 0.34, 14 m long).
  const ry = 0.34, c = Math.cos(ry), s = Math.sin(ry), lx = 3.3, lz = 9.2;
  g.position.set(10.2 + lx * c + lz * s, -0.15, 10.6 - lx * s + lz * c); g.rotation.y = ry;
  scene.add(g);
  // Gangplank: pier deck (0.55) to ship deck (1.45) across the gap.
  const plank = box(0.9, 0.08, 2.6, M.wood, { uv: 1 }); const pl = new THREE.Group(); pl.add(plank);
  const px = 10.2 + 1.6 * c + 10.6 * s, pz = 10.6 - 1.6 * s + 10.6 * c; pl.position.set(px, 1.0, pz); pl.rotation.y = ry + Math.PI / 2; plank.rotation.x = 0; plank.rotation.z = 0.0; pl.rotation.z = 0; scene.add(pl);
  return { g, plank: pl, boardAt: new THREE.Vector3(10.2 + 0.2 * c + 10.2 * s, 0.6, 10.6 - 0.2 * s + 10.2 * c), deckAt: new THREE.Vector3(g.position.x - 0.3, 1.6, g.position.z - 2.0),
    cast: { t: 0, on: false }, update(dt, time) { g.position.y = -0.15 + Math.sin(time * 1.1) * 0.04; g.rotation.z = Math.sin(time * 0.9) * 0.012; if (this.cast.on) { this.cast.t += dt; g.position.x += dt * 0.5; g.position.z += dt * 0.15; } } };
}

// ---------- the Fog hound: low-poly quadruped with the rig interface combat expects ----------
export function makeHound() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skin = new THREE.MeshLambertMaterial({ color: 0x4a4a48 }), dark = new THREE.MeshLambertMaterial({ color: 0x2c2c2a }), eye = new THREE.MeshBasicMaterial({ color: 0xc8e0d0 });
  const part = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; body.add(o); return o; };
  part(new THREE.BoxGeometry(0.45, 0.42, 1.0), skin, 0, 0.7, 0);
  part(new THREE.BoxGeometry(0.4, 0.38, 0.4), dark, 0, 0.82, 0.62).rotation.x = -0.2;       // shoulders hump
  const head = new THREE.Group(); head.position.set(0, 0.88, 0.95); body.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.34), skin); head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.3), dark); snout.position.set(0, -0.05, 0.28); head.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.26), dark); jaw.position.set(0, -0.15, 0.27); head.add(jaw);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), eye); e.position.set(s * 0.1, 0.05, 0.17); head.add(e); const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), dark); ear.position.set(s * 0.1, 0.22, -0.05); head.add(ear); }
  const tail = part(new THREE.BoxGeometry(0.08, 0.08, 0.6), dark, 0, 0.72, -0.75); tail.rotation.x = 0.5;
  const legs = [];
  for (const [x, z] of [[-0.17, 0.4], [0.17, 0.4], [-0.17, -0.4], [0.17, -0.4]]) { const l = new THREE.Group(); l.position.set(x, 0.5, z); const bone = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.55, 0.11), dark); bone.position.y = -0.27; bone.castShadow = true; l.add(bone); body.add(l); legs.push(l); }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 14), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);
  const mats = [skin, dark];
  let t = 0, anim = null, at = 0, flashT = 0, dead = false, deadT = 0, busy = 0;
  root.userData = {
    bones: {}, get busy() { return busy > 0; },
    animate(dt, speed) {
      t += dt * (1 + speed * 2.5); if (busy > 0) busy -= dt;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 6 + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI * 0.5 : 0)) * 0.7 * Math.min(1, speed / 1.5); });
      let hx = 0, by = 0, bx = 0;
      if (anim) { at += dt; const k = at / anim.dur;
        if (anim.name === 'bite') { hx = Math.sin(Math.min(1, k) * Math.PI) * 0.9; bx = -0.15 * Math.sin(Math.min(1, k) * Math.PI); body.position.z = Math.sin(Math.min(1, k) * Math.PI) * 0.4; jaw.rotation.x = -hx * 0.6; }
        else if (anim.name === 'crouch') { by = -0.18; bx = -0.2; hx = 0.4; body.position.z = 0; legs.forEach((l) => { l.rotation.x = 0.4; }); }
        else if (anim.name === 'leap') { by = 0.25; bx = 0.25; legs.forEach((l, i) => { l.rotation.x = i < 2 ? -0.9 : 0.9; }); }
        if (k >= 1) { anim = null; body.position.z = 0; jaw.rotation.x = 0; } }
      else { body.position.z = 0; }
      body.position.y = by + Math.abs(Math.sin(t * 6)) * 0.03 * Math.min(1, speed); body.rotation.x = bx; head.rotation.x = Math.sin(t * 3) * 0.05 + hx;
      if (flashT > 0) { flashT -= dt; mats.forEach((m) => m.emissive && m.emissive.setRGB(flashT * 3, flashT * 2.4, flashT * 2)); }
      if (dead) { deadT += dt; body.rotation.z = Math.min(1.5, deadT * 5); body.position.y = Math.max(-0.3, 0 - deadT * 0.5) * 0.3; }
    },
    play(name) { const d = { bite: 0.5, crouch: 0.9, leap: 0.4 }[name]; if (!d || dead) return 0; anim = { name, dur: d }; at = 0; busy = d; return d; },
    flash() { flashT = 0.15; }, die() { dead = true; }, get dead() { return dead; }, pose() {}, weaponObj() { return null; },
  };
  return root;
}

// ---------- the bell: a synthesised bronze strike ----------
let actx = null;
export function bell(strikes = 6, gap = 1.3) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    for (let n = 0; n < strikes; n++) {
      const t0 = actx.currentTime + n * gap;
      for (const [f, a, d] of [[196, 0.5, 3.2], [196 * 2.01, 0.3, 2.4], [196 * 2.76, 0.22, 1.6], [196 * 5.4, 0.1, 0.8]]) {
        const o = actx.createOscillator(), gn = actx.createGain(); o.type = 'sine'; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(a * 0.5, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + d);
        o.connect(gn).connect(actx.destination); o.start(t0); o.stop(t0 + d + 0.1);
      }
    }
  } catch (e) { /* no audio */ }
}
