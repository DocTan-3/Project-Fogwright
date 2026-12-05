// Code-built building shells for Farhallow: drystone, tarred ship timber,
// roped heather thatch with hanging stones, dormers, shutters, chimneys.
// Props (props.js) dress them afterwards.
import * as THREE from 'three';
import { M } from './materials.js';
import { box, place, projUV, jitter, rng, shadowed } from './util.js';

// ---------- pieces ----------

// Dark gradient skirt at the foot of a wall: damp, soot, splash-back.
let grimeTex;
function grimeMat() {
  if (!grimeTex) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64;
    const g = c.getContext('2d'); const grd = g.createLinearGradient(0, 0, 0, 64);
    grd.addColorStop(0, 'rgba(12,10,8,0)'); grd.addColorStop(1, 'rgba(12,10,8,0.75)');
    g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
    grimeTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: grimeTex, transparent: true, depthWrite: false });
}
const GRIME = grimeMat();

function grimeSkirt(w, d, h = 0.9) {
  const g = new THREE.Group();
  for (const [sx, sz, len, ry] of [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len + .04, h), GRIME);
    p.position.set(sx + Math.sign(sx) * 0.025, h / 2, sz + Math.sign(sz) * 0.025); p.rotation.y = ry;
    g.add(p);
  }
  return g;
}

// Drystone wall block with uneven faces, rough corner quoins and a boulder footing.
export function stoneBlock(w, h, d, seed = 1, mat = M.stone) {
  const g = new THREE.Group();
  const core = box(w, h, d, mat, { uv: 2.2, jit: 0.06, seg: 4, seed });
  core.position.y = h / 2; g.add(core);
  const r = rng(seed * 13);
  // Quoins: bigger dressed stones alternating long and short at each corner.
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
    let y = 0, k = 0;
    while (y < h - 0.1) {
      const sh = 0.32 + r() * 0.14, long = (k++ % 2 === 0);
      const sw = long ? 0.75 : 0.42, sd = long ? 0.42 : 0.75;
      const q = box(sw, Math.min(sh, h - y), sd, M.stoneWarm, { uv: 1.2, jit: 0.05, seg: 2, seed: seed + k * 7 + cx * 3 + cz });
      q.position.set(cx * (w / 2 - sw / 2 + 0.04), y + sh / 2, cz * (d / 2 - sd / 2 + 0.04));
      g.add(q); y += sh + 0.01;
    }
  }
  // Footing boulders.
  for (let i = 0; i < (w + d) * 1.6; i++) {
    const side = r() < w / (w + d) ? 'x' : 'z', t = r() - 0.5, s = 0.25 + r() * 0.25;
    const b = new THREE.Mesh(projUV(jitter(new THREE.DodecahedronGeometry(s, 0), s * 0.4, seed + i), 1.5), M.rock);
    const sg = r() < 0.5 ? -1 : 1;
    if (side === 'x') b.position.set(t * w, s * 0.3, sg * (d / 2 + 0.05));
    else b.position.set(sg * (w / 2 + 0.05), s * 0.3, t * d);
    b.scale.y = 0.6; b.rotation.set(r() * 3, r() * 3, r() * 3); g.add(b);
  }
  g.add(grimeSkirt(w, d));
  return shadowed(g);
}

// Triangular gable infill (stone or boards).
export function gable(span, rise, thick, mat, uv = 2) {
  const s = new THREE.Shape();
  s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, rise); s.closePath();
  let geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2);
  geo = projUV(geo, uv);
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
  return m;
}

// Vertex paint on thatch: darker, wetter eaves; patches of moss and old repairs; a
// paler weathered band under the ridge. Breaks up the repeat that made roofs read as carpet.
function paintThatch(geo, Ls, seed) {
  const r = rng(seed * 31), p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const patches = Array.from({ length: 5 }, () => [r() * 10 - 5, (r() - 0.5) * Ls, 0.6 + r() * 1.2, r() < 0.5]);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    c.setRGB(1, 1, 1);
    for (const [px, pz, rad, moss] of patches) {
      const d = Math.hypot(x - px, z - pz) / rad;
      if (d < 1) c.lerp(moss ? new THREE.Color(0.62, 0.72, 0.5) : new THREE.Color(1.25, 1.15, 1.0), (1 - d) * 0.6);
    }
    c.multiplyScalar(0.85 + r() * 0.2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  // Darken along both long edges (eave and ridge side) so the slab reads as thick wet straw.
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getZ(i)) / (Ls / 2);
    const k = 1 - Math.max(0, t - 0.75) * 1.6;
    col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// Steep roped heather thatch. Ridge along local X. Returns {group, ridgeY}.
export function thatchRoof({ L, D, pitch = 52, oh = 0.45, ohEnd = 0.35, th = 0.42, seed = 1, stones = true, mat = M.thatch, patches = 0 }) {
  const g = new THREE.Group();
  const a = THREE.MathUtils.degToRad(pitch);
  const half = D / 2 + oh, Ls = half / Math.cos(a) + th * 0.6;
  const eavesY = -oh * Math.tan(a), ridgeY = (D / 2) * Math.tan(a);
  const r = rng(seed);
  for (const side of [1, -1]) {
    let geo = new THREE.BoxGeometry(L + ohEnd * 2, th, Ls, 6, 1, 5);
    geo = jitter(geo, 0.12, seed + side);              // sagging, lumpy thatch
    geo = projUV(geo, 1.6, r(), r());
    paintThatch(geo, Ls, seed + side);
    const slab = new THREE.Mesh(geo, mat);
    slab.rotation.x = side * a;
    const cz = side * half / 2, cy = (eavesY + ridgeY) / 2;
    slab.position.set(0, cy + Math.cos(a) * th / 2, cz + side * Math.sin(a) * th / 2);
    g.add(slab);
    // Repairs: tarred sailcloth and plank patches pinned with stones where the thatch failed.
    for (let pi = 0; pi < patches; pi++) {
      const pw = 1.0 + r() * 1.2, pl = 0.9 + r() * 0.8;
      const patch = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.04, pl), r() < 0.5 ? M.patchCloth : M.tar);
      patch.position.set((r() - 0.5) * (L - pw), th / 2 + 0.09, (r() - 0.5) * Ls * 0.5);
      patch.rotation.y = (r() - 0.5) * 0.3; slab.add(patch);
      for (let k = 0; k < 3; k++) {
        const st = new THREE.Mesh(projUV(new THREE.DodecahedronGeometry(0.12, 0), 1.5), M.rock);
        st.position.set(patch.position.x + (k - 1) * pw * 0.35, th / 2 + 0.17, patch.position.z + (r() - 0.5) * pl * 0.6); st.scale.y = 0.6; slab.add(st);
      }
    }
    // Ropes over the thatch, eave to ridge, with weighting stones hanging at the eaves.
    const nR = Math.floor((L + ohEnd * 2) / 0.75);
    for (let i = 0; i <= nR; i++) {
      const x = -L / 2 - ohEnd + 0.2 + i * ((L + ohEnd * 2 - 0.4) / nR) + (i % nR ? (r() - 0.5) * 0.25 : 0);
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, Ls), M.rope);
      rope.rotation.order = 'YXZ'; rope.rotation.x = side * a; rope.rotation.y = (r() - 0.5) * 0.06;
      rope.position.set(x, cy + Math.cos(a) * (th + 0.02), cz + side * Math.sin(a) * (th + 0.02));
      g.add(rope);
      if (stones) {
        const ez = side * (half + 0.05), ey = eavesY + th * 0.2;
        const drop = 0.35 + r() * 0.35;
        const cord = new THREE.Mesh(new THREE.BoxGeometry(0.03, drop, 0.03), M.rope);
        cord.position.set(x, ey - drop / 2, ez); g.add(cord);
        const st = new THREE.Mesh(projUV(jitter(new THREE.DodecahedronGeometry(0.16, 0), 0.08, seed + i), 1.5), M.rock);
        st.scale.y = 1.3; st.position.set(x, ey - drop - 0.12, ez); st.rotation.set(r() * 3, r() * 3, 0); g.add(st);
      }
    }
    // Two horizontal ropes across each slope.
    for (const f of [0.35, 0.7]) {
      const rope = new THREE.Mesh(new THREE.BoxGeometry(L + ohEnd * 2, 0.05, 0.05), M.rope);
      const zz = side * half * (1 - f), yy = eavesY + (ridgeY - eavesY) * f;
      rope.position.set(0, yy + th + 0.03, zz + side * 0.03); g.add(rope);
    }
  }
  // Ridge roll: a fat sod-and-heather roll along the top.
  const ridge = new THREE.Mesh(projUV(jitter(new THREE.CylinderGeometry(0.32, 0.32, L + ohEnd * 2 + 0.1, 8, 6), 0.08, seed), 1.2), M.ridge);
  ridge.rotation.z = Math.PI / 2; ridge.position.y = ridgeY + th * 1.1; g.add(ridge);
  return { group: shadowed(g), ridgeY, eavesY };
}

// Window: frame, panes (dark or lit), crossbars, sill, and shutters (open, one maybe askew).
export function windowUnit(w = 0.8, h = 0.9, { lit = false, shutter = M.shutterRed, askew = false, seed = 1 } = {}) {
  const g = new THREE.Group(), r = rng(seed);
  g.add(place(box(w + 0.16, 0.1, 0.18, M.woodDark, { uv: 1 }), 0, h / 2 + 0.05, 0.02));
  g.add(place(box(w + 0.3, 0.1, 0.28, M.stoneWarm, { uv: 1, jit: 0.02 }), 0, -h / 2 - 0.05, 0.08)); // sill
  for (const s of [-1, 1]) g.add(place(box(0.08, h, 0.16, M.woodDark, { uv: 1 }), s * (w / 2 + 0.04), 0, 0.02));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? M.glassWarm : M.windowDark);
  pane.position.z = 0.0; g.add(pane);
  g.add(place(box(w, 0.04, 0.05, M.woodDark, { uv: 1 }), 0, 0, 0.03));
  g.add(place(box(0.04, h, 0.05, M.woodDark, { uv: 1 }), 0, 0, 0.03));
  if (shutter) for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(s * (w / 2 + 0.08), 0, 0.08);
    const sw = w / 2 + 0.04;
    const p = box(sw, h + 0.04, 0.05, shutter, { uv: 1.2 });
    p.position.x = s * sw / 2; hinge.add(p);
    for (const yy of [-h / 3, h / 3]) hinge.add(place(box(sw * 0.8, 0.05, 0.02, M.iron, { uv: 0.5 }), s * sw * 0.45, yy, 0.035));
    hinge.rotation.y = s * (askew && s > 0 ? 1.9 : 1.45 + r() * 0.2);
    if (askew && s > 0) hinge.rotation.z = -0.25;
    g.add(hinge);
  }
  return shadowed(g);
}

// Door: heavy plank door with iron straps, timber frame, stone lintel and step.
export function doorUnit(w = 1.4, h = 2.2, { mat = M.doorBlue, lintel = M.stoneWarm, ajar = 0 } = {}) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(place(box(0.16, h, 0.24, M.woodDark, { uv: 1.5 }), s * (w / 2 + 0.08), h / 2, 0.02));
  g.add(place(box(w + 0.7, 0.3, 0.34, lintel, { uv: 1.2, jit: 0.04, seg: 2 }), 0, h + 0.15, 0.04));
  g.add(place(box(w + 0.5, 0.16, 0.6, M.stoneDark, { uv: 1.2, jit: 0.04, seg: 2 }), 0, 0.04, 0.3));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.windowDark); back.position.set(0, h / 2, -0.04); g.add(back);
  const hinge = new THREE.Group(); hinge.position.set(-w / 2, 0, 0);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const p = box(w / n - 0.015, h - 0.02 - (i % 2) * 0.03, 0.07, mat, { uv: 1.3 });
    p.position.set((i + 0.5) * (w / n), h / 2, 0); hinge.add(p);
  }
  for (const yy of [0.35, h - 0.4]) hinge.add(place(box(w * 0.85, 0.07, 0.03, M.iron, { uv: 0.5 }), w * 0.43, yy, 0.05));
  hinge.add(place(box(0.06, 0.06, 0.06, M.iron), w - 0.18, h * 0.48, 0.06));
  hinge.rotation.y = -ajar;
  g.add(hinge); g.userData.leaf = hinge;
  return shadowed(g);
}

// Stone chimney stack with a slate cap and a pot.
export function chimney(h, seed = 2) {
  const g = new THREE.Group();
  g.add(place(box(0.9, h, 0.75, M.stoneDark, { uv: 1.6, jit: 0.05, seg: 3, seed }), 0, h / 2, 0));
  g.add(place(box(1.05, 0.08, 0.9, M.stoneWarm, { uv: 1 }), 0, h + 0.04, 0));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.4, 7), M.iron);
  pot.position.set(0.15, h + 0.28, 0); g.add(pot);
  // Soot stain down the stack top.
  const soot = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.9), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  soot.position.set(0, h - 0.45, 0.38); g.add(soot);
  g.userData.smokeTop = new THREE.Vector3(0.15, h + 0.5, 0);
  return shadowed(g);
}

// Hanging lantern on an iron bracket, with a real light.
export function lantern({ arm = 0.7, light = true, intensity = 6, dist = 9 } = {}) {
  const g = new THREE.Group();
  g.add(place(box(0.05, 0.05, arm, M.iron, { uv: 0.5 }), 0, 0, arm / 2));
  const brace = box(0.04, 0.04, arm * 0.7, M.iron, { uv: 0.5 });
  brace.position.set(0, -0.22, arm * 0.35); brace.rotation.x = -0.6; g.add(brace);
  const L = new THREE.Group(); L.position.set(0, -0.32, arm - 0.05);
  L.add(place(box(0.24, 0.05, 0.24, M.iron), 0, 0.17, 0));
  L.add(place(box(0.28, 0.05, 0.28, M.iron), 0, -0.17, 0));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.3, 0.19), M.glassWarm); L.add(glass);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.add(place(box(0.03, 0.34, 0.03, M.iron), sx * 0.1, 0, sz * 0.1));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), M.iron); cap.position.y = 0.27; cap.rotation.y = Math.PI / 4; L.add(cap);
  g.add(L);
  if (light) {
    const pl = new THREE.PointLight(0xffa04a, intensity, dist, 1.6);
    pl.position.set(0, -0.32, arm + 0.05); g.add(pl); g.userData.light = pl;
  }
  return shadowed(g);
}

// ---------- buildings ----------

// The Gull & Lantern: drystone ground floor, tarred ship-timber upper floor with
// a small jetty, steep roped thatch, a dormer, a stone chimney, and the Vigil lantern.
export function inn() {
  const g = new THREE.Group();
  const L = 9.5, D = 6.4, h1 = 3.0, h2 = 2.3, jet = 0.25;
  g.add(stoneBlock(L, h1, D, 21));
  // Floor beam and corner posts between storeys.
  g.add(place(box(L + jet * 2 + 0.1, 0.28, D + jet * 2 + 0.1, M.woodDark, { uv: 2 }), 0, h1 + 0.14, 0));
  const up = box(L + jet * 2, h2, D + jet * 2, M.tar, { uv: 1.6, jit: 0.02, seg: 2, seed: 5 });
  up.position.y = h1 + 0.28 + h2 / 2; g.add(up);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(place(box(0.24, h2, 0.24, M.woodDark, { uv: 1 }), sx * (L / 2 + jet), h1 + 0.28 + h2 / 2, sz * (D / 2 + jet)));
  // Curved ship-rib braces under the jetty (salvage).
  for (let i = -2; i <= 2; i++) {
    const b = box(0.14, 0.14, 0.7, M.tarV, { uv: 1 }); b.rotation.x = 0.8;
    b.position.set(i * 2, h1 - 0.15, D / 2 + 0.12); g.add(b);
  }
  const top = h1 + 0.28 + h2;
  const roof = thatchRoof({ L: L + jet * 2, D: D + jet * 2, pitch: 54, seed: 3 });
  roof.group.position.y = top; g.add(roof.group);
  // Gable ends in tarred boards.
  for (const s of [-1, 1]) {
    const gb = gable(D + jet * 2, roof.ridgeY, 0.2, M.tar, 1.6);
    gb.rotation.y = Math.PI / 2; gb.position.set(s * (L / 2 + jet - 0.08), top, 0); g.add(gb);
  }
  // Dormer on the front slope.
  const dor = new THREE.Group();
  dor.add(place(box(1.8, 1.5, 2.6, M.tar, { uv: 1.4 }), 0, 0.75, 0));
  const dr = thatchRoof({ L: 2.6, D: 1.8, pitch: 50, oh: 0.3, ohEnd: 0.2, th: 0.3, seed: 8, stones: false });
  dr.group.rotation.y = Math.PI / 2; dr.group.position.y = 1.5; dor.add(dr.group);
  const gbd = gable(1.8, dr.ridgeY, 0.12, M.tar, 1.4); gbd.position.set(0, 1.5, 1.25); dor.add(gbd);
  const dw = windowUnit(0.7, 0.7, { lit: true, shutter: null, seed: 4 }); dw.position.set(0, 0.8, 1.32); dor.add(dw);
  dor.position.set(1.2, top - 0.15, D / 2 - 0.4); g.add(dor);
  // Chimney at the west gable.
  const ch = chimney(top + roof.ridgeY + 0.9 - 0.2, 4); ch.position.set(-L / 2 - 0.2, 0, -0.6); g.add(ch);
  g.userData.smoke = [ch.position.clone().add(ch.userData.smokeTop)];
  // Front: door, windows, shutters, the Vigil lantern over the door, the sign.
  const door = doorUnit(1.4, 2.2, { mat: M.woodDark, ajar: 0.5 }); door.position.set(-0.6, 0, D / 2 + 0.02); g.add(door);
  const w1 = windowUnit(0.9, 0.9, { lit: true, shutter: M.shutterGreen, seed: 2 }); w1.position.set(-3.2, 1.6, D / 2 + 0.03); g.add(w1);
  const w2 = windowUnit(0.9, 0.9, { lit: true, shutter: M.shutterGreen, askew: true, seed: 3 }); w2.position.set(2.6, 1.6, D / 2 + 0.03); g.add(w2);
  const w3 = windowUnit(0.7, 0.8, { lit: false, shutter: M.shutterGreen, seed: 6 }); w3.position.set(-2.8, h1 + 1.4, D / 2 + jet + 0.03); g.add(w3);
  const w4 = windowUnit(0.7, 0.8, { lit: false, shutter: M.shutterGreen, seed: 7 }); w4.position.set(4.6 + jet + 0.03, h1 + 1.4, -1); w4.rotation.y = Math.PI / 2; g.add(w4);
  const w5 = windowUnit(0.8, 0.8, { lit: true, shutter: M.shutterGreen, seed: 9 }); w5.position.set(4.75 + 0.03, 1.6, 1.2); w5.rotation.y = Math.PI / 2; g.add(w5);
  const vigil = lantern({ arm: 0.55, intensity: 9, dist: 11 }); vigil.position.set(-0.6, 2.95, D / 2 + 0.1); g.add(vigil);
  g.userData.lights = [vigil.userData.light];
  // Sign on a bracket at the east corner.
  const sg = new THREE.Group();
  sg.add(place(box(0.08, 0.08, 1.3, M.iron), 0, 0, 0.65));
  for (const s of [-0.35, 0.35]) sg.add(place(box(0.02, 0.25, 0.02, M.iron), 0, -0.13, 0.65 + s));
  const board = box(0.06, 0.85, 0.85, M.wood, { uv: 1 });
  board.material = [M.sign, M.sign, M.woodDark, M.woodDark, M.woodDark, M.woodDark];
  board.geometry = new THREE.BoxGeometry(0.06, 0.85, 0.85);
  board.position.set(0, -0.68, 0.65); board.rotation.x = 0.06; sg.add(board);
  sg.position.set(L / 2 + 0.05, 2.7, D / 2 - 0.5); sg.rotation.y = Math.PI / 2; g.add(shadowed(sg));
  // Lean-to store on the east side: stone half-walls, plank roof.
  const lt = new THREE.Group();
  lt.add(stoneBlock(2.4, 1.9, 4.2, 31, M.stoneDark));
  const lr = box(3.0, 0.12, 4.8, M.woodDark, { uv: 1.2 }); lr.rotation.z = -0.32; lr.position.set(0.05, 2.3, 0); lt.add(lr);
  for (let i = 0; i < 6; i++) {
    const batten = place(box(3.0, 0.05, 0.1, M.tar, { uv: 1 }), 0.05, 2.38, -2.2 + i * 0.88);
    batten.rotation.z = -0.32; lt.add(batten);
  }
  lt.position.set(L / 2 + 1.2, 0, -0.8); g.add(lt);
  g.userData.footprint = [{ x: 0, z: 0, w: L + 0.4, d: D + 0.6 }, { x: L / 2 + 1.2, z: -0.8, w: 2.6, d: 4.4 }];
  return shadowed(g);
}

// A poor fisher's cottage: low drystone walls, stone gables, roped thatch,
// a wall patched with salvaged hull planks, faded door and shutters.
export function cottage({ seed = 40, door = M.doorBlue, shutter = M.shutterRed, patched = true } = {}) {
  const g = new THREE.Group();
  const L = 6.6, D = 4.6, h = 2.5;
  g.add(stoneBlock(L, h, D, seed));
  const roof = thatchRoof({ L, D, pitch: 50 + (seed % 3) * 3, oh: 0.5, seed: seed + 1, mat: seed % 2 ? M.thatch : M.thatchDark, patches: seed % 2 ? 1 : 2 });
  roof.group.position.y = h; g.add(roof.group);
  for (const s of [-1, 1]) {
    const gb = gable(D + 0.05, roof.ridgeY - 0.05, 0.5, M.stone, 2.2);
    gb.rotation.y = Math.PI / 2; gb.position.set(s * (L / 2 - 0.25), h, 0); g.add(gb);
  }
  const ch = chimney(h + roof.ridgeY + 0.8, seed); ch.position.set(L / 2 - 0.5, 0, 0); g.add(ch);
  g.userData.smoke = [ch.position.clone().add(ch.userData.smokeTop)];
  const d = doorUnit(1.4, 2.2, { mat: door }); d.position.set(-0.8, 0, D / 2 + 0.02); g.add(d);
  const w = windowUnit(0.7, 0.7, { lit: true, shutter, askew: seed % 3 === 0, seed }); w.position.set(1.4, 1.35, D / 2 + 0.03); g.add(w);
  const w2 = windowUnit(0.6, 0.6, { lit: false, shutter, seed: seed + 3 }); w2.position.set(-L / 2 - 0.03, 1.4, -0.6); w2.rotation.y = -Math.PI / 2; g.add(w2);
  if (patched) { // salvaged hull planks nailed over a collapsed corner
    const r = rng(seed);
    for (let i = 0; i < 5; i++) {
      const p = box(1.6 + r() * 0.6, 0.24, 0.06, M.tar, { uv: 1.2 });
      p.position.set(L / 2 - 1.3, 0.5 + i * 0.27, D / 2 + 0.05); p.rotation.z = (r() - 0.5) * 0.08; g.add(p);
    }
  }
  g.userData.footprint = [{ x: 0, z: 0, w: L + 0.4, d: D + 0.6 }];
  return shadowed(g);
}

// Smokehouse: tarred plank shed on a stone footing, louvred roof vent.
export function smokehouse() {
  const g = new THREE.Group();
  const L = 3.6, D = 3.0, h = 2.4;
  g.add(stoneBlock(L, 0.6, D, 55, M.stoneDark));
  g.add(place(box(L - 0.1, h - 0.6, D - 0.1, M.tarV, { uv: 1.4, jit: 0.03, seg: 2 }), 0, 0.6 + (h - 0.6) / 2, 0));
  const a = 0.6;
  for (const s of [1, -1]) {
    const p = box(L + 0.5, 0.1, D / 2 / Math.cos(a) + 0.4, M.woodDark, { uv: 1.2, jit: 0.03, seg: 2 });
    p.rotation.x = s * a; p.position.set(0, h + Math.tan(a) * D / 4, s * D / 4); g.add(p);
  }
  for (const s of [-1, 1]) {
    const gb = gable(D, Math.tan(a) * D / 2, 0.1, M.tarV, 1.4); gb.rotation.y = Math.PI / 2; gb.position.set(s * (L / 2 - 0.08), h, 0); g.add(gb);
  }
  g.add(place(box(1.0, 0.5, 0.8, M.tar, { uv: 1 }), 0, h + Math.tan(a) * D / 2 + 0.2, 0));
  g.add(place(box(1.2, 0.08, 1.0, M.woodDark, { uv: 1 }), 0, h + Math.tan(a) * D / 2 + 0.5, 0));
  const d = doorUnit(1.0, 1.7, { mat: M.woodDark, lintel: M.woodDark }); d.position.set(0, 0, D / 2); d.scale.setScalar(0.95); g.add(d);
  g.userData.smoke = [new THREE.Vector3(0, h + Math.tan(a) * D / 2 + 0.6, 0)];
  g.userData.footprint = [{ x: 0, z: 0, w: L + 0.3, d: D + 0.4 }];
  return shadowed(g);
}
