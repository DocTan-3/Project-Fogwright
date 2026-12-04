// Hand-made props that dress the code-built shells. Each is small and placed by hand
// in scene.js so the corner reads as lived-in, not generated.
import * as THREE from 'three';
import { M } from './materials.js';
import { needles, bark } from './textures.js';
import { box, place, projUV, jitter, rng, shadowed, R, mergeByMaterial } from './util.js';

export function barrel(s = 1, tipped = false) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.06, t * 0.85)); }
  const body = new THREE.Mesh(projUV(new THREE.LatheGeometry(pts, 10), 0.9), M.woodDark);
  g.add(body);
  for (const y of [0.12, 0.42, 0.73]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.31 + (y === 0.42 ? 0.05 : 0.02), 0.022, 4, 12), M.iron);
    hoop.rotation.x = Math.PI / 2; hoop.position.y = y; g.add(hoop);
  }
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.29, 10), M.wood); lid.rotation.x = -Math.PI / 2; lid.position.y = 0.83; g.add(lid);
  g.scale.setScalar(s);
  if (tipped) { g.rotation.z = Math.PI / 2; g.position.y = 0.33 * s; }
  return shadowed(g);
}

export function crate(s = 0.6, seed = 1) {
  const g = new THREE.Group(), r = rng(seed);
  g.add(box(s, s, s, M.wood, { uv: 1, jit: 0.02, seed }));
  for (const yy of [-s / 2 + 0.05, s / 2 - 0.05]) for (const sd of [-1, 1]) {
    g.add(place(box(s + 0.02, 0.07, 0.03, M.woodDark, { uv: 1 }), 0, yy, sd * (s / 2 + 0.01)));
  }
  g.children.forEach((c) => (c.position.y += s / 2));
  g.rotation.y = r() * 0.6;
  return shadowed(g);
}

// Lobster/creel pot: half-barrel of bent withies with netting ends.
export function creel(seed = 1) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.28, 0.28, 0.7, 8, 1, true, 0, Math.PI);
  const frame = new THREE.Mesh(geo, M.net); frame.rotation.z = Math.PI / 2; frame.rotation.y = Math.PI / 2; g.add(frame);
  for (let i = 0; i < 4; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 4, 10, Math.PI), M.woodDark);
    hoop.position.z = -0.33 + i * 0.22; g.add(hoop);
  }
  g.add(place(box(0.6, 0.04, 0.72, M.woodDark, { uv: 1 }), 0, 0, 0));
  g.position.y = 0.02; g.rotation.y = R() * 3;
  return shadowed(g);
}

// Net drying between two posts, sagging.
export function netRack(len = 3.2) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = box(0.12, 2.1, 0.12, M.woodDark, { uv: 1, jit: 0.02 }); p.position.set(s * len / 2, 1.05, 0); p.rotation.z = s * 0.05; g.add(p);
  }
  g.add(place(box(len + 0.3, 0.06, 0.06, M.rope, { uv: 1 }), 0, 2.0, 0));
  const geo = new THREE.PlaneGeometry(len, 1.5, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, Math.sin((x / len + 0.5) * Math.PI) * 0.18 * (0.75 - y / 1.5) + Math.sin(x * 5) * 0.03);
    pos.setY(i, y - Math.sin((x / len + 0.5) * Math.PI) * 0.15 * (0.5 - y / 1.5));
  }
  geo.computeVertexNormals();
  // Net mesh texture: cross-hatch on transparent.
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.strokeStyle = 'rgba(70,64,50,1)'; x.lineWidth = 3;
  for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 64, 64); x.stroke(); x.beginPath(); x.moveTo(i + 64, 0); x.lineTo(i, 64); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len * 3, 4.5);
  const mat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, color: 0x9a9080 });
  const net = new THREE.Mesh(geo, mat); net.position.y = 1.2; net.castShadow = true; g.add(net);
  // Floats.
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), M.shutterRed);
    f.position.set(-len / 2 + 0.3 + i * (len - 0.6) / 5, 1.93, 0.05); g.add(f);
  }
  return shadowed(g);
}

// An old clinker boat turned keel-up on trestles: shelter and store.
export function upturnedBoat(len = 4.6) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const hw = 0.85, n = 12;
  for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; shape.lineTo(Math.cos(t) * hw, Math.sin(t) * 0.75); }
  // Hull as a lathe-free strip: strakes (planks) stacked around a half-ellipse, tapered at the ends.
  for (let k = 0; k < 7; k++) {
    const a0 = k / 7 * Math.PI, a1 = (k + 1) / 7 * Math.PI;
    const geo = new THREE.BufferGeometry();
    const seg = 10, verts = [];
    for (let i = 0; i < seg; i++) {
      const z0 = -len / 2 + i / seg * len, z1 = z0 + len / seg;
      const w0 = Math.pow(Math.sin(i / seg * Math.PI), 0.6) * 0.9 + 0.1, w1 = Math.pow(Math.sin((i + 1) / seg * Math.PI), 0.6) * 0.9 + 0.1;
      const p = (a, z, w) => [Math.cos(a) * hw * w, Math.sin(a) * 0.75 * (0.6 + 0.4 * w), z];
      verts.push(...p(a0, z0, w0), ...p(a1, z0, w0), ...p(a1, z1, w1), ...p(a0, z0, w0), ...p(a1, z1, w1), ...p(a0, z1, w1));
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(projUV(geo, 1.2), k % 2 ? M.tar : M.tarV);
    m.material = m.material.clone(); m.material.side = THREE.DoubleSide;
    g.add(m);
  }
  const keel = box(0.1, 0.12, len, M.woodDark, { uv: 1 }); keel.position.y = 0.78; g.add(keel);
  g.position.y = 0.05;
  return shadowed(g);
}

export function wattleFence(len = 4, h = 0.9, seed = 2) {
  const g = new THREE.Group(), r = rng(seed);
  const n = Math.round(len / 0.45);
  for (let i = 0; i <= n; i++) {
    const p = box(0.06, h + 0.15 + r() * 0.15, 0.06, M.woodDark, { uv: 1 });
    p.position.set(-len / 2 + i * len / n, (h + 0.15) / 2, 0); p.rotation.z = (r() - 0.5) * 0.15; g.add(p);
  }
  for (let j = 0; j < 7; j++) {
    const w = box(len, 0.06, 0.05, M.wood, { uv: 1, jit: 0.04, seg: 6, seed: seed + j });
    w.position.set(0, 0.15 + j * (h - 0.2) / 6, (j % 2 ? 1 : -1) * 0.03); g.add(w);
  }
  return shadowed(g);
}

// Field wall: stacked rough stones with a coping of upright slabs.
export function dryWall(len = 6, h = 0.9, seed = 3) {
  const g = new THREE.Group(), r = rng(seed);
  const core = box(len, h, 0.6, M.stone, { uv: 1.6, jit: 0.1, seg: 6, seed }); core.position.y = h / 2; g.add(core);
  for (let x = -len / 2 + 0.15; x < len / 2; x += 0.22 + r() * 0.1) {
    const s = box(0.1 + r() * 0.06, 0.3 + r() * 0.12, 0.55, M.stoneDark, { uv: 1, jit: 0.04, seed: seed + x * 10 });
    s.position.set(x, h + 0.13, 0); s.rotation.z = 0.25 + (r() - 0.5) * 0.2; g.add(s);
  }
  return shadowed(g);
}

// The village well with its stone ring, windlass, and the old waystone beside it.
export function wellAndWaystone() {
  const g = new THREE.Group();
  const ringGeo = projUV(jitter(new THREE.CylinderGeometry(0.95, 1.05, 0.85, 12, 3, true), 0.05, 4), 1.4);
  const ring = new THREE.Mesh(ringGeo, M.stone); ring.material = M.stone.clone(); ring.material.side = THREE.DoubleSide;
  ring.position.y = 0.42; g.add(ring);
  const lip = new THREE.Mesh(projUV(new THREE.TorusGeometry(1.0, 0.13, 5, 12), 1), M.stoneWarm); lip.rotation.x = Math.PI / 2; lip.position.y = 0.86; g.add(lip);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.92, 12), new THREE.MeshLambertMaterial({ color: 0x0b0f10 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.3; g.add(water);
  for (const s of [-1, 1]) g.add(place(box(0.16, 1.8, 0.16, M.woodDark, { uv: 1 }), s * 1.0, 0.9, 0));
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.1, 7), M.wood); axle.rotation.z = Math.PI / 2; axle.position.y = 1.55; g.add(axle);
  g.add(place(box(0.05, 0.6, 0.05, M.rope), 0.2, 1.2, 0));
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.25, 8), M.woodDark); bucket.position.set(0.2, 0.92 + 0.13, 0.0); g.add(bucket);
  const rf = new THREE.Group();
  for (const s of [-1, 1]) { const p = box(2.5, 0.06, 0.9, M.woodDark, { uv: 1.2 }); p.rotation.x = s * 0.6; p.position.set(0, 2.0, s * 0.37); rf.add(p); }
  g.add(rf);
  // Waystone: older than the village, leaning, lamp kept lit by the shrine keeper.
  // Pale paving ring and lichen-crowned top so it reads from the high camera.
  const ws = new THREE.Group();
  const pave = new THREE.Mesh(projUV(jitter(new THREE.CylinderGeometry(1.15, 1.2, 0.12, 9, 1), 0.06, 70), 1.0), M.stoneWarm);
  pave.position.y = 0.06; ws.add(pave);
  const sg = new THREE.CylinderGeometry(0.2, 0.34, 2.9, 4, 6); sg.rotateY(Math.PI / 4); sg.scale(1.3, 1, 0.8);
  const st = new THREE.Mesh(projUV(jitter(sg, 0.07, 77), 1.4), M.stoneDark);
  st.position.y = 1.5; ws.add(st);
  const lichen = new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(0.24, 1), 0.06, 5), new THREE.MeshLambertMaterial({ color: 0x6a7258 }));
  lichen.scale.set(0.9, 0.25, 0.6); lichen.position.y = 2.95; ws.add(lichen);
  // Carved bands and the ring glyph, worn almost smooth.
  for (const y of [0.9, 2.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.46), M.stoneWarm); b.position.y = y; b.scale.x = 1.1 - y * 0.12; ws.add(b); }
  const glyph = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 4, 12), new THREE.MeshBasicMaterial({ color: 0x6f8c84 }));
  glyph.position.set(0, 1.6, 0.24); ws.add(glyph);
  // Iron hook and lamp.
  const hook = box(0.04, 0.04, 0.55, M.iron); hook.position.set(0, 2.7, 0.25); ws.add(hook);
  const lamp = new THREE.Group();
  lamp.add(place(box(0.2, 0.06, 0.2, M.iron), 0, 0.15, 0));
  lamp.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), M.glassWarm));
  lamp.add(place(box(0.2, 0.05, 0.2, M.iron), 0, -0.13, 0));
  lamp.position.set(0, 2.42, 0.5); ws.add(lamp);
  const pl = new THREE.PointLight(0xffb060, 4, 7, 1.6); pl.position.set(0, 2.3, 0.6); ws.add(pl);
  // Offerings at the foot: candle stubs, a shell, a little cairn.
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08 + i * 0.02, 5), new THREE.MeshLambertMaterial({ color: 0xc8bca0 })); c.position.set(-0.35 + i * 0.16, 0.16, 0.45 + (i % 2) * 0.08); ws.add(c); }
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 - i * 0.025, 0), M.stoneWarm); c.position.set(0.5, 0.16 + i * 0.12, 0.3); c.scale.y = 0.6; ws.add(c); }
  ws.rotation.z = 0.06; ws.rotation.y = -0.5; ws.position.set(2.6, 0, 0.4); g.add(ws);
  g.userData.lights = [pl];
  g.userData.footprint = [{ x: 0, z: 0, w: 2.3, d: 2.3 }, { x: 2.6, z: 0.4, w: 0.9, d: 0.8 }];
  return shadowed(g);
}

export function bench(len = 1.8) {
  const g = new THREE.Group();
  g.add(place(box(len, 0.08, 0.35, M.wood, { uv: 1 }), 0, 0.45, 0));
  for (const s of [-1, 1]) g.add(place(box(0.08, 0.45, 0.3, M.woodDark, { uv: 1 }), s * (len / 2 - 0.15), 0.22, 0));
  return shadowed(g);
}

// Hand-cart with one wheel off, leaning on its shafts.
export function cart() {
  const g = new THREE.Group();
  const bed = new THREE.Group();
  bed.add(place(box(1.6, 0.08, 1.1, M.wood, { uv: 1 }), 0, 0, 0));
  for (const s of [-1, 1]) bed.add(place(box(1.6, 0.35, 0.06, M.wood, { uv: 1 }), 0, 0.2, s * 0.55));
  bed.add(place(box(0.06, 0.35, 1.1, M.wood, { uv: 1 }), -0.8, 0.2, 0));
  for (const s of [-1, 1]) bed.add(place(box(1.6, 0.06, 0.06, M.woodDark, { uv: 1 }), 1.5, -0.02, s * 0.4));
  bed.position.set(0, 0.55, 0); bed.rotation.z = -0.22; g.add(bed);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 4, 12), M.woodDark); wheel.position.set(-0.2, 0.45, 0.62); g.add(wheel);
  for (let i = 0; i < 3; i++) { const sp = box(0.04, 0.88, 0.04, M.wood); sp.rotation.z = i * Math.PI / 3; sp.position.copy(wheel.position); g.add(sp); }
  const fallen = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 4, 12), M.woodDark); fallen.rotation.x = Math.PI / 2 - 0.15; fallen.position.set(0.3, 0.06, -1.1); g.add(fallen);
  g.add(place(barrel(0.6), -0.3, 0.6, 0));
  return shadowed(g);
}

// Fish-drying rack: a frame of poles hung with split fish.
export function fishRack() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) { const p = box(0.08, 1.8, 0.08, M.woodDark); p.position.set(s * 1.2, 0.9, t * 0.3); p.rotation.x = t * 0.15; g.add(p); }
  }
  for (const y of [1.25, 1.7]) g.add(place(box(2.6, 0.05, 0.05, M.wood), 0, y, 0));
  const fishMat = new THREE.MeshLambertMaterial({ color: 0x8a7a60 });
  for (const y of [1.25, 1.7]) for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 4), fishMat);
    f.position.set(-1.1 + i * 0.27, y - 0.24, (i % 2) * 0.04); f.rotation.x = Math.PI; f.scale.z = 0.4; g.add(f);
  }
  return shadowed(g);
}

// Wind-bent Scots pine: a curving trunk leaning away from the north-west wind, bare lower
// stubs, and flat ragged needle clumps that stream to the south-east.
const NEEDLE = new THREE.MeshLambertMaterial({ map: needles(15), color: 0xb4c0a2 });
const BARK = new THREE.MeshLambertMaterial({ map: bark(16), color: 0x8a7a70 });
export function pine(h = 7, seed = 1) {
  const g = new THREE.Group(), r = rng(seed);
  const lean = 0.12 + r() * 0.1;
  // Trunk: a tube along a bent curve (leans SE, kinks back near the top).
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector3(Math.sin(t * 1.4) * h * lean + (r() - .5) * 0.15, t * h, Math.sin(t * 1.4) * h * lean * 0.6 + (r() - .5) * 0.15));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 10, 0.2, 6, false);
  const pos = tube.attributes.position; // taper toward the top
  for (let i = 0; i < pos.count; i++) {
    const seg = Math.floor(i / 7) / 10, c = curve.getPoint(seg);
    const k = 1 - seg * 0.7;
    pos.setX(i, c.x + (pos.getX(i) - c.x) * k); pos.setZ(i, c.z + (pos.getZ(i) - c.z) * k);
  }
  tube.computeVertexNormals();
  g.add(new THREE.Mesh(projUV(tube, 1.2), BARK));
  // Dead stubs low down.
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + r() * 0.3, p = curve.getPoint(t);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.7, 4), BARK);
    st.position.copy(p); st.rotation.set(r() * 0.6, r() * 6, Math.PI / 2 - 0.3); g.add(st);
  }
  // Needle clumps: flattened lumpy discs on short limbs, blown downwind.
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const t = 0.5 + (i / n) * 0.5, p = curve.getPoint(Math.min(t, 1));
    const rad = (1.5 - (i / n) * 0.8) * (0.8 + r() * 0.4);
    const a = r() * 6.28;
    const off = new THREE.Vector3(Math.cos(a) * rad * 0.5 + rad * 0.35, 0, Math.sin(a) * rad * 0.5 + rad * 0.25);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, off.length(), 4), BARK);
    limb.position.copy(p).addScaledVector(off, 0.5);
    limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), off.clone().normalize()); g.add(limb);
    const clump = new THREE.Mesh(projUV(jitter(new THREE.IcosahedronGeometry(rad, 1), rad * 0.45, seed * 7 + i), 1.3), NEEDLE);
    clump.scale.set(1.2, 0.38, 1.0); clump.position.copy(p).add(off); clump.position.y += 0.15;
    clump.rotation.y = r() * 3; g.add(clump);
  }
  g.rotation.y = (r() - 0.5) * 0.3;
  return mergeByMaterial(g);
}

// Sessile oak, stunted by the sea wind: short thick trunk, crooked limbs, lumpy crown.
const OAKLEAF = new THREE.MeshLambertMaterial({ map: needles(18), color: 0x9a9a70 });
export function oak(h = 5.5, seed = 1, dead = false) {
  const g = new THREE.Group(), r = rng(seed);
  const trunk = new THREE.Mesh(projUV(jitter(new THREE.CylinderGeometry(0.22, 0.42, h * 0.45, 7, 3), 0.12, seed), 1.2), BARK);
  trunk.position.y = h * 0.22; g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * 6.28 + r(), len = h * (0.35 + r() * 0.2);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, len, 5), BARK);
    const dir = new THREE.Vector3(Math.cos(a) * 0.8 + 0.3, 1, Math.sin(a) * 0.8 + 0.2).normalize();
    limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    limb.position.set(0, h * 0.42, 0).addScaledVector(dir, len / 2); g.add(limb);
    if (!dead) {
      const tip = new THREE.Vector3(0, h * 0.42, 0).addScaledVector(dir, len);
      const rad = 1.0 + r() * 0.6;
      const c = new THREE.Mesh(projUV(jitter(new THREE.IcosahedronGeometry(rad, 1), rad * 0.4, seed * 5 + i), 1.3), OAKLEAF);
      c.scale.y = 0.7; c.position.copy(tip); g.add(c);
    }
  }
  if (!dead) { const top = new THREE.Mesh(projUV(jitter(new THREE.IcosahedronGeometry(1.6, 1), 0.6, seed * 9), 1.3), OAKLEAF); top.scale.y = 0.65; top.position.set(0.4, h * 0.85, 0.3); g.add(top); }
  g.rotation.y = r() * 6;
  return mergeByMaterial(g);
}

// Dense edge of woodland that hides the edge of the playable area: two or three staggered
// rows of pines and oaks with holly/hazel scrub in front so no gaps show from the camera.
export function treeline(points, { depth = 4, spacing = 2.4, seed = 50 } = {}) {
  const g = new THREE.Group(), r = rng(seed);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const d = b.clone().sub(a), L = d.length(), n = Math.ceil(L / spacing);
    const out = new THREE.Vector3(-d.z, 0, d.x).normalize(); // left of travel = outward
    for (let k = 0; k < n; k++) for (let row = 0; row < depth; row++) {
      const p = a.clone().addScaledVector(d, (k + (row % 2) * 0.5 + (r() - 0.5) * 0.4) / n).addScaledVector(out, row * 2.2 + r() * 0.8);
      const pick = r();
      const t = pick < 0.6 ? pine(6.5 + r() * 4, seed + i * 50 + k * 5 + row) : oak(5 + r() * 2.5, seed + i * 50 + k * 5 + row, pick > 0.93);
      t.position.copy(p); g.add(t);
      if (row === 0 && r() < 0.7) { const sb = shrub(r() < 0.5 ? 'gorse' : 'holly', 1.1 + r() * 0.6, seed + k * 3 + i); sb.position.copy(p).addScaledVector(out, -1.4); g.add(sb); }
    }
  }
  return g;
}

export function rock(s = 1, seed = 1) {
  const m = new THREE.Mesh(projUV(jitter(new THREE.DodecahedronGeometry(s, 1), s * 0.35, seed), 2), M.rock);
  m.scale.y = 0.55; m.position.y = s * 0.2; m.rotation.y = seed;
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Low clumps of gorse (dark green, a few dull yellow flowers) and ash-grey heather.
export function shrub(kind = 'gorse', s = 1, seed = 1) {
  const g = new THREE.Group(), r = rng(seed);
  const col = kind === 'gorse' ? 0x3a4426 : kind === 'holly' ? 0x26301f : 0x5c5058;
  const mat = new THREE.MeshLambertMaterial({ color: col, map: M.thatch.map });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(0.45 * s * (0.6 + r() * 0.5), 0), 0.15 * s, seed + i), mat);
    b.position.set((r() - 0.5) * s, 0.25 * s, (r() - 0.5) * s); b.scale.y = 0.7; g.add(b);
  }
  if (kind === 'gorse') {
    const fl = new THREE.MeshLambertMaterial({ color: 0x9a8a3a });
    for (let i = 0; i < 8; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), fl); f.position.set((r() - 0.5) * s * 1.1, 0.3 * s + r() * 0.25 * s, (r() - 0.5) * s * 1.1); g.add(f); }
  }
  return mergeByMaterial(g);
}

// Woodpile under a lean-to board.
export function woodpile(len = 2) {
  const g = new THREE.Group();
  const logMat = M.wood;
  for (let row = 0; row < 4; row++) for (let i = 0; i < Math.round(len / 0.22) - row; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 6), logMat);
    l.rotation.x = Math.PI / 2; l.position.set(-len / 2 + 0.11 + i * 0.22 + row * 0.11, 0.1 + row * 0.18, 0); g.add(l);
  }
  return shadowed(g);
}
