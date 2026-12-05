// Set pieces for the Farhallow tutorial, all code-built: the north gate, the last ship,
// fires, the Fog hound, a few props, and the bell.
import * as THREE from 'three';
import { M } from '../materials.js';
import { box, place, shadowed, rng } from '../util.js';
import { heightAt } from '../terrain.js';
import { lantern } from '../buildings.js';

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

// ---------- fire: a few flame cones that flicker, plus a warm light ----------
export function makeFire(scene, pos, { size = 1, light = null } = {}) {
  const g = new THREE.Group(); g.position.copy(pos);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 6, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb030 : 0xff6a1a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set((i - 1.5) * 0.18, 0.5, (i % 2 - 0.5) * 0.2); m.userData.ph = i * 1.7; g.add(m); flames.push(m);
  }
  if (light) { light.position.set(0, 1.2, 0); g.add(light); }
  g.scale.setScalar(size);
  scene.add(g);
  let t = Math.random() * 10;
  const f = { obj: g, light, size, on: false,
    // Fires are pooled and built at start so lighting one never adds a light or a shader mid-game.
    ignite(p, sz = 1) { g.position.copy(p); g.scale.setScalar(sz); f.size = sz; f.on = true; },
    update(dt) { if (!f.on) { if (light) light.intensity = 0; return; } t += dt; flames.forEach((m) => { const k = 0.8 + 0.35 * Math.sin(t * 9 + m.userData.ph) + 0.2 * Math.sin(t * 23 + m.userData.ph); m.scale.set(1, k, 1); m.rotation.y += dt * 2; }); if (light) light.intensity = (14 + 6 * Math.sin(t * 11)) * f.size; } };
  return f;
}

// ---------- the north gate: palisade, two leaves, brazier ----------
export function makeGate(scene, solids, o = {}) {
  const g = new THREE.Group(); const X = o.x ?? -2.3, Z = o.z ?? -14.2, OPEN = 4, FULL = !!o.full;
  const stake = (x, h) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, h, 6), M.woodDark); s.position.set(x, h / 2 - 0.1, 0); s.castShadow = true; const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 6), M.woodDark); tip.position.y = h / 2 + 0.2; s.add(tip); return s; };
  const r = rng(77);
  for (let x = -5.6; x <= 8.6 && !FULL; x += 0.34) { if (x > X - OPEN / 2 - 0.2 && x < X + OPEN / 2 + 0.2) continue; const s = stake(x, 3.2 + r() * 0.7); s.rotation.z = (r() - 0.5) * 0.05; g.add(s); }
  for (const s of [-1, 1]) { const post = box(0.55, 5.2, 0.55, M.tarV); post.position.set(X + s * (OPEN / 2 + 0.3), 2.5, 0); g.add(post); }
  const lintel = box(OPEN + 1.8, 0.5, 0.6, M.tarV); lintel.position.set(X, 5.0, 0); g.add(lintel);
  for (const y of FULL ? [] : [1.0, 3.6]) { const rail = box(14.2, 0.18, 0.2, M.woodDark); rail.position.set(1.5, y, 0.22); g.add(rail); }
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
  if (!FULL) sol.push({ x: (lx0 + lx1) / 2, z: Z, w: lx1 - lx0, d: 0.7, ry: 0 }, { x: (rx0 + rx1) / 2, z: Z, w: rx1 - rx0, d: 0.7, ry: 0 });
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
export function makeShip(scene, pier = { x: 10.2, z: 10.6, ry: 0.34, len: 14 }) {
  const g = new THREE.Group(); const L = 9, W = 3.8;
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
  const ry = pier.ry, c = Math.cos(ry), s = Math.sin(ry), lx = 3.0, lz = pier.len - 6.4, PX = pier.x, PZ = pier.z;
  g.position.set(PX + lx * c + lz * s, -0.7, PZ - lx * s + lz * c); g.rotation.y = ry;
  scene.add(g); g.updateMatrixWorld(true);
  // Gangplank: pier deck (0.55) to ship deck (1.45) across the gap.
  const plank = box(0.9, 0.08, 1.8, M.wood, { uv: 1 }); const pl = new THREE.Group(); pl.add(plank);
  const px = PX + 1.2 * c + lz * s, pz = PZ - 1.2 * s + lz * c; pl.position.set(px, 0.7, pz); pl.rotation.y = ry + Math.PI / 2; plank.rotation.x = 0; plank.rotation.z = 0.0; pl.rotation.z = 0; scene.add(pl);
  return { g, plank: pl, boardAt: new THREE.Vector3(PX + 0.4 * c + lz * s, 0.6, PZ - 0.4 * s + lz * c), deckAt: g.localToWorld(new THREE.Vector3(0.7, 1.55, 1.0)), deckSpots: [g.localToWorld(new THREE.Vector3(-0.7, 1.55, 2.0)), g.localToWorld(new THREE.Vector3(0.9, 1.55, 2.3))],
    cast: { t: 0, on: false }, update(dt, time) { g.position.y = -0.7 + Math.sin(time * 1.1) * 0.03; g.rotation.z = Math.sin(time * 0.9) * 0.012; if (this.cast.on) { this.cast.t += dt; g.position.x += dt * 0.5; g.position.z += dt * 0.15; } } };
}

// ---------- the Fog hound: low-poly quadruped with the rig interface combat expects ----------
export function makeHound() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skin = new THREE.MeshLambertMaterial({ color: 0x55575a }), dark = new THREE.MeshLambertMaterial({ color: 0x2a2c2f }), pale = new THREE.MeshLambertMaterial({ color: 0x8a8c88 }), eye = new THREE.MeshBasicMaterial({ color: 0xd6f4e4 });
  const put = (parent, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o; };
  const sph = new THREE.SphereGeometry(1, 9, 7), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 6), cone = (r, h) => new THREE.ConeGeometry(r, h, 5);
  // A gaunt, hunch-backed hound: deep chest, tucked waist, ribs showing, long thin legs.
  put(body, sph, skin, 0, 0.86, 0.42, 0.27, 0.3, 0.42);                  // chest and shoulders
  put(body, sph, skin, 0, 0.8, -0.18, 0.2, 0.22, 0.45);                   // waist
  put(body, sph, skin, 0, 0.84, -0.62, 0.23, 0.26, 0.3);                  // haunch
  for (let i = 0; i < 4; i++) put(body, new THREE.TorusGeometry(0.24, 0.018, 4, 10, Math.PI), pale, 0, 0.84, 0.5 - i * 0.2, 1, 1, 1, 0, 0, Math.PI);
  for (let i = 0; i < 7; i++) put(body, cone(0.025, 0.1), dark, 0, 1.12 - Math.abs(i - 3) * 0.015 - (i > 4 ? 0.06 : 0), 0.65 - i * 0.22);   // spine ridge
  put(body, cyl(0.1, 0.075, 0.42), skin, 0, 1.0, 0.82, 1, 1, 1, 0.9, 0, 0);       // neck
  const head = new THREE.Group(); head.position.set(0, 1.08, 1.0); body.add(head);
  put(head, sph, skin, 0, 0, 0, 0.13, 0.12, 0.17);
  put(head, cone(0.075, 0.34), dark, 0, -0.03, 0.27, 1, 1, 1, Math.PI / 2, 0, 0);   // snout
  const jaw = new THREE.Group(); jaw.position.set(0, -0.08, 0.1); head.add(jaw);
  put(jaw, cone(0.05, 0.3), dark, 0, -0.02, 0.17, 1, 1, 1, Math.PI / 2, 0, 0);
  for (let i = 0; i < 4; i++) { put(jaw, cone(0.012, 0.06), pale, (i % 2 ? 1 : -1) * 0.03, 0.03, 0.24 - i * 0.04, 1, 1, 1, Math.PI, 0, 0); }
  for (const sd of [-1, 1]) { put(head, new THREE.SphereGeometry(0.022, 6, 5), eye, sd * 0.07, 0.04, 0.12); put(head, cone(0.055, 0.2), dark, sd * 0.08, 0.15, -0.07, 1, 1, 1, -0.5, 0, -sd * 0.3); }
  put(body, cone(0.05, 0.7), dark, 0, 0.78, -0.98, 1, 1, 1, -2.0, 0, 0);               // tail
  const legs = [];
  for (const [x, z, fore] of [[-0.14, 0.5, 1], [0.14, 0.5, 1], [-0.15, -0.62, 0], [0.15, -0.62, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.78, z); body.add(hip);
    put(hip, cyl(0.075, 0.05, 0.42), skin, 0, -0.2, 0);
    const knee = new THREE.Group(); knee.position.set(0, -0.4, 0); hip.add(knee);
    put(knee, cyl(0.05, 0.03, 0.42), dark, 0, -0.2, fore ? 0 : -0.05, fore ? 0 : 0.35, 0, 0);
    put(knee, new THREE.BoxGeometry(0.09, 0.05, 0.16), dark, 0, -0.42, 0.04);
    hip.userData = { knee, phase: (z > 0 ? 0 : Math.PI) + (x < 0 ? 0 : Math.PI * 0.5) }; legs.push(hip);
  }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);
  const mats = [skin, dark];
  let t = 0, anim = null, at = 0, flashT = 0, dead = false, deadT = 0, busy = 0;
  root.userData = {
    bones: {}, get busy() { return busy > 0; },
    animate(dt, speed) {
      t += dt * (1 + speed * 2.5); if (busy > 0) busy -= dt;
      legs.forEach((l) => { const w = Math.min(1, speed / 1.5), ph = t * 6 + l.userData.phase; l.rotation.x = Math.sin(ph) * 0.8 * w; l.userData.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.9 * w; });
      let hx = 0, by = 0, bx = 0;
      if (anim) { at += dt; const k = at / anim.dur;
        if (anim.name === 'bite') { hx = Math.sin(Math.min(1, k) * Math.PI) * 0.9; bx = -0.15 * Math.sin(Math.min(1, k) * Math.PI); body.position.z = Math.sin(Math.min(1, k) * Math.PI) * 0.4; jaw.rotation.x = -hx * 0.6; }
        else if (anim.name === 'crouch') { by = -0.18; bx = -0.2; hx = 0.4; body.position.z = 0; legs.forEach((l) => { l.rotation.x = 0.4; }); }
        else if (anim.name === 'leap') { by = 0.25; bx = 0.25; legs.forEach((l, i) => { l.rotation.x = i < 2 ? -0.9 : 0.9; }); }
        if (k >= 1) { anim = null; body.position.z = 0; jaw.rotation.x = 0; } }
      else { body.position.z = 0; }
      body.position.y = by + Math.abs(Math.sin(t * 6)) * 0.04 * Math.min(1, speed); body.rotation.x = bx; head.rotation.x = Math.sin(t * 3) * 0.05 + hx;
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

// ---------- the Wrought: a shape the Fog built from memories of beast, wall and ship ----------
// (lore.md: "part beast, part wall, part ship"). Not a person: a hull-bodied, four-legged mass of
// tarred planking, ship's ribs and stone, with a stone-and-timber jaw and a broken mast on its back.
export function makeWrought() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const W = Object.fromEntries(['tarV', 'woodDark', 'stone', 'stoneDark', 'iron', 'sailcloth', 'rope'].map((k) => [k, M[k].clone()])); // own copies: flashing must not light up the village
  const eye = new THREE.MeshBasicMaterial({ color: 0xdff6ea });
  const fogM = new THREE.MeshLambertMaterial({ color: 0x20262a, transparent: true, opacity: 0.32, depthWrite: false });
  const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o; };
  // Hull body: a long scaled sphere of tarred planking, with ribs standing proud of the back.
  const hull = add(body, new THREE.SphereGeometry(1, 14, 10), W.tarV, 0, 2.15, 0); hull.scale.set(1.15, 1.0, 2.0);
  for (let i = 0; i < 7; i++) { const z = -1.9 + i * 0.62, k = Math.cos((z / 2.0) * 1.35); const r = 1.12 * Math.max(0.35, k); const rib = add(body, new THREE.TorusGeometry(r, 0.07, 5, 12, Math.PI), W.woodDark, 0, 2.1, z); rib.rotation.set(0, 0, 0); rib.scale.set(1, 1.0, 1); rib.position.y = 2.1; }
  // Slabs of drystone wall knocked onto its flanks.
  for (const [x, y, z, r] of [[-1.12, 2.3, 0.6, 0.25], [1.1, 2.0, -0.4, -0.3], [-1.05, 1.8, -1.0, 0.1], [1.12, 2.45, 1.0, -0.15], [0.1, 3.0, -0.2, 0]]) { const s = add(body, new THREE.BoxGeometry(0.95, 0.8, 0.5), W.stone, x, y, z); s.rotation.set(r, x > 0 ? 0.6 : -0.6, r * 0.5); if (y > 2.9) { s.rotation.set(0.1, 0.2, 0); s.scale.set(1.3, 0.8, 1.6); } }
  // Broken mast and a tatter of sail, ropes trailing.
  const mast = add(body, new THREE.CylinderGeometry(0.1, 0.16, 3.4, 6), W.woodDark, 0.1, 3.9, -0.8, 0.25, 0, 0.12);
  const sail = add(body, new THREE.PlaneGeometry(1.3, 1.9, 3, 3), W.sailcloth, 0.55, 4.0, -0.95, 0.2, 0.4, 0.1); sail.material = W.sailcloth;
  for (const [x, z] of [[-0.5, 0.3], [0.7, -1.4], [-0.8, -1.0]]) add(body, new THREE.CylinderGeometry(0.025, 0.025, 1.8, 4), W.rope, x, 1.6, z, 0, 0, 0.1);
  // Head: a wedge of stone and timber, a hinged jaw full of iron stakes, cold eyes.
  const head = new THREE.Group(); head.position.set(0, 2.25, 2.0); body.add(head);
  add(head, new THREE.BoxGeometry(1.05, 0.85, 1.4), W.stoneDark, 0, 0.1, 0.5).rotation.x = 0.12;
  add(head, new THREE.BoxGeometry(0.7, 0.35, 0.9), W.tarV, 0, 0.45, 0.2).rotation.x = -0.15;
  const jaw = new THREE.Group(); jaw.position.set(0, -0.3, 0.1); head.add(jaw);
  add(jaw, new THREE.BoxGeometry(0.85, 0.28, 1.3), W.woodDark, 0, -0.05, 0.55);
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.15; add(jaw, new THREE.ConeGeometry(0.05, 0.28, 4), W.iron, x, 0.16, 1.0 - (i % 2) * 0.1); add(head, new THREE.ConeGeometry(0.05, 0.3, 4), W.iron, x, -0.28, 1.05 - (i % 2) * 0.1, Math.PI); }
  for (const s of [-1, 1]) { add(head, new THREE.SphereGeometry(0.075, 6, 5), eye, s * 0.32, 0.32, 1.12); add(head, new THREE.ConeGeometry(0.14, 0.9, 5), W.woodDark, s * 0.55, 0.6, 0.3, -0.5, 0, -s * 0.5); }
  // Legs: spar and stone, jointed, with iron bands.
  const legs = [];
  for (const [x, z, long] of [[-0.8, 1.2, 1], [0.8, 1.2, 1], [-0.8, -1.2, 0.85], [0.8, -1.2, 0.85]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.7, z); body.add(hip);
    add(hip, new THREE.CylinderGeometry(0.3, 0.22, 1.1 * long, 6), W.woodDark, 0, -0.55 * long, 0);
    const knee = new THREE.Group(); knee.position.set(0, -1.1 * long, 0); hip.add(knee);
    add(knee, new THREE.CylinderGeometry(0.22, 0.12, 1.0 * long, 6), W.tarV, 0, -0.5 * long, 0.1, 0.18, 0, 0);
    add(knee, new THREE.BoxGeometry(0.55, 0.28, 0.75), W.stone, 0, -1.0 * long, 0.2);
    add(hip, new THREE.CylinderGeometry(0.32, 0.32, 0.12, 6), W.iron, 0, -0.9 * long, 0);
    hip.userData = { knee, phase: z > 0 ? (x < 0 ? 0 : Math.PI) : (x < 0 ? Math.PI : 0) }; legs.push(hip);
  }
  const wisps = []; for (let i = 0; i < 7; i++) { const w = add(root, new THREE.SphereGeometry(0.6 + (i % 3) * 0.2, 7, 6), fogM, Math.cos(i * 0.9) * 1.5, 0.35, Math.sin(i * 0.9) * 1.8); wisps.push(w); }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1.6, 18), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);
  const mats = [W.tarV, W.woodDark, W.stone, W.stoneDark, W.iron];
  let t = 0, anim = null, at = 0, flashT = 0, dead = false, deadT = 0, busy = 0;
  const kn = Math.PI / 2;
  root.userData = {
    bones: {}, get busy() { return busy > 0; },
    animate(dt, speed) {
      t += dt; if (busy > 0) busy -= dt;
      const w = Math.min(1, speed / 1.4), gait = t * (speed > 3 ? 7 : 3.2);
      legs.forEach((l) => { const s = Math.sin(gait + l.userData.phase); l.rotation.x = s * 0.5 * w; l.userData.knee.rotation.x = Math.max(0, -Math.cos(gait + l.userData.phase)) * 0.7 * w; });
      let rise = 0, drop = 0, jawOpen = 0.08 + Math.sin(t * 1.5) * 0.04;
      if (anim) { at += dt; const k = Math.min(1, at / anim.dur);
        if (anim.name === 'slam') { rise = k < 0.62 ? -0.45 * (k / 0.62) : -0.45 + 0.75 * Math.min(1, (k - 0.62) / 0.12); jawOpen = k < 0.62 ? 0.6 : 0.1; }
        else if (anim.name === 'charge') { drop = -0.35 * Math.min(1, k * 2); rise = 0.22 * Math.min(1, k * 2); jawOpen = 0.5; }
        if (at >= anim.dur) anim = null; }
      body.rotation.x += (rise - body.rotation.x) * Math.min(1, dt * 14);
      body.position.y += ((drop + Math.abs(Math.sin(gait)) * 0.1 * w) - body.position.y) * Math.min(1, dt * 12);
      jaw.rotation.x = jawOpen; head.rotation.y = Math.sin(t * 0.8) * 0.12; mast.rotation.z = 0.12 + Math.sin(t * 1.3) * 0.02;
      wisps.forEach((o, i) => { o.position.y = 0.3 + Math.sin(t * 0.8 + i) * 0.12; o.rotation.y += dt * 0.2; });
      if (flashT > 0) { flashT -= dt; mats.forEach((m) => m.emissive && m.emissive.setRGB(flashT * 2.5, flashT * 2, flashT * 1.6)); } else mats.forEach((m) => m.emissive && m.emissive.setRGB(0, 0, 0));
      if (dead) { deadT += dt; body.position.y = -Math.min(1.2, deadT * 0.6); body.rotation.z = Math.min(0.35, deadT * 0.3); }
    },
    play(name, sp = 1) { if (dead) return 0; const d = name === 'Punch_Cross' ? 1.2 / sp : name === 'Hit_Knockback' ? 0.8 / sp : 0; if (!d) return 0; anim = { name: name === 'Punch_Cross' ? 'slam' : 'charge', dur: d }; at = 0; busy = d; return d; },
    flash() { flashT = 0.12; }, die() { dead = true; }, get dead() { return dead; }, pose() {}, weaponObj() { return null; },
  };
  return root;
}
