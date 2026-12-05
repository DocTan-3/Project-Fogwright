// Adam, the undying soldier (NPC): every implant at once. He is more machine than man, kept alive by Merrith's thread:
//  - the bridge-warden's iron face: one human eye, one dull lantern lens, a grille for a mouth, a broken crown,
//    votive tags on cords and Merrith's bridge mark on the brow
//  - a grafted brass torso: riveted iron bands, a furnace door where the heart was, a gorget, and a boiler with a stack on the back
//  - colossus arms (both): domed pauldrons with a round port, riveted barrels, red hoses, corrugated cables to the neck,
//    an elbow drum each and brass-capped fists
//  - piston legs (both): hip cups, a sleeve and a spring-and-piston strut on each thigh, knee drums with gears, shin tubes
// Rigid parts on bones, in bind-pose metres (see armour.js attach). NPC only; the body parts they replace are hidden by armour.js.
// Style rules (Doc Tan): grimy iron, solid cores, sockets bolted to the body, one upper arm and one elbow per limb, nothing glows.
import { rigidMat } from '../armour/paint.js';
import { RG } from '../armour/body.js';

export function addAdam(ctx) {
  const { THREE, B, bones, attach, bu } = ctx;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Y = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1);
  const M = {
    iron: rigidMat(0x55524c, 'cloth'), ironD: rigidMat(0x3a3834, 'cloth'), ironL: rigidMat(0x6a665e, 'cloth'),
    brass: rigidMat(0x84682f, 'cloth'), brassL: rigidMat(0x9a7e44, 'cloth'), bronze: rigidMat(0x7a5a2e, 'cloth'),
    hose: rigidMat(0x6b2a22, 'cloth'), black: rigidMat(0x121110, 'cloth'), leather: rigidMat(0x3a281a, 'cloth'),
    tag: rigidMat(0x8c8266, 'cloth'), glass: new THREE.MeshLambertMaterial({ color: 0x4a3818 }),
  };
  // Rounded box (width x, height y, depth z): bevelled edges so plates read as worked iron, not crates.
  const RB = (w, h, d) => {
    const b = Math.min(w, h, d) * 0.3, cw = Math.max(w - 2 * b, 0.0004), ch = Math.max(h - 2 * b, 0.0004), r = Math.min(cw, ch) * 0.35, sh = new THREE.Shape();
    sh.moveTo(-cw / 2 + r, -ch / 2); sh.lineTo(cw / 2 - r, -ch / 2); sh.quadraticCurveTo(cw / 2, -ch / 2, cw / 2, -ch / 2 + r); sh.lineTo(cw / 2, ch / 2 - r);
    sh.quadraticCurveTo(cw / 2, ch / 2, cw / 2 - r, ch / 2); sh.lineTo(-cw / 2 + r, ch / 2); sh.quadraticCurveTo(-cw / 2, ch / 2, -cw / 2, ch / 2 - r); sh.lineTo(-cw / 2, -ch / 2 + r); sh.quadraticCurveTo(-cw / 2, -ch / 2, -cw / 2 + r, -ch / 2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(d - 2 * b, 0.0004), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
    g.translate(0, 0, -(Math.max(d - 2 * b, 0.0004)) / 2); return g;
  };
  const dbl = (m) => { m.side = THREE.DoubleSide; return m; };
  dbl(M.iron); dbl(M.ironL); dbl(M.brassL); dbl(M.brass); dbl(M.bronze); dbl(M.ironD);
  const jm = (n) => B.jm[ctx.body.skeleton.bones.indexOf(bones[n])].clone();

  // A group on a bone whose children are placed in bind-pose metres.
  const group = (bone, name) => { const G = new THREE.Group(); attach(bones[bone], G, bu(0, 0, 0)); G.userData.rigidName = name; return G; };
  const tagMesh = (m, name) => { m.castShadow = true; m.userData.rigid = name; return m; };
  const put = (G, geo, mat, pos, axis = Y, up = null) => {
    const m = tagMesh(new THREE.Mesh(geo, mat), G.userData.rigidName); m.position.copy(pos);
    const y = axis.clone().normalize();
    if (up) { const x = up.clone().addScaledVector(y, -up.dot(y)).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }
    else m.quaternion.setFromUnitVectors(Y, y);
    G.add(m); return m;
  };
  const cyl = (G, r0, r1, len, mat, base, axis = Y, seg = 16) => put(G, new THREE.CylinderGeometry(r1, r0, len, seg), mat, base.clone().addScaledVector(axis.clone().normalize(), len / 2), axis);
  const ring = (G, R, r, mat, pos, axis = Y) => put(G, new THREE.TorusGeometry(R, r, 6, 24).rotateX(Math.PI / 2), mat, pos, axis);
  const tube = (G, pts, r, mat, seg = 40) => { const m = tagMesh(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7), mat), G.userData.rigidName); G.add(m); return m; };
  // Corrugated line: a tube with rings along it.
  const corrugated = (G, pts, r, mat, matRing, n) => {
    const c = new THREE.CatmullRomCurve3(pts); tube(G, pts, r, mat, n * 2);
    for (let i = 0; i <= n; i++) { const t = i / n; ring(G, r * 1.25, r * 0.28, matRing, c.getPoint(t), c.getTangent(t)); }
  };
  // Rivets as one instanced mesh: list of [position, normal].
  const rivets = (G, mat, list, r = 0.0055) => {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 6, 4), mat, list.length), o = new THREE.Object3D();
    list.forEach(([p, n], i) => { o.position.copy(p); o.quaternion.setFromUnitVectors(Y, n.clone().normalize()); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.userData.rigid = G.userData.rigidName; G.add(im); return im;
  };
  const rivetRing = (G, mat, c, R, n, axis, ph = 0, r = 0.0055) => {
    const y = axis.clone().normalize(), x = Math.abs(y.y) < 0.9 ? Y.clone().cross(y).normalize() : X.clone(), z = y.clone().cross(x), list = [];
    for (let i = 0; i < n; i++) { const t = ph + (i / n) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t)); list.push([c.clone().addScaledVector(d, R), d]); }
    return rivets(G, mat, list, r);
  };
  // Loft of ellipse-like rings (y, centre x/z, half width, front and back depth).
  const loft = (G, rings, mat, seg = 32) => {
    const pos = [], idx = [];
    for (const r of rings) for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      pos.push(r.cx + r.rx * s, r.y, r.cz + (c > 0 ? r.zf : r.zb) * c);
    }
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) {
      const a = k * seg + i, b = k * seg + (i + 1) % seg, c2 = a + seg, d = b + seg;
      idx.push(a, c2, b, b, c2, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = tagMesh(new THREE.Mesh(g, mat), G.userData.rigidName); G.add(m); return m;
  };
  const sinc = (a, b, t) => a + (b - a) * t;
  // Toothed gear: a disc with RB teeth round the rim, axis n.
  const gearAt = (G, c, R, n, teeth, mat, thick = 0.018) => { put(G, new THREE.CylinderGeometry(R, R, thick, 26), mat, c, n); put(G, new THREE.CylinderGeometry(R * 0.28, R * 0.28, thick * 1.6, 10), M.ironD, c, n);
    const x = Math.abs(n.y) < 0.9 ? Y.clone().cross(n).normalize() : X.clone(), z = n.clone().cross(x);
    for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); put(G, RB(R * 0.3, thick, R * 0.2), mat, c.clone().addScaledVector(d, R + R * 0.06), n, d); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); put(G, new THREE.CylinderGeometry(R * 0.1, R * 0.1, thick * 1.2, 8), M.black, c.clone().addScaledVector(d, R * 0.6), n); } };

  // ================================ the grafted torso ================================
  // Cross-sections of the real body (so the graft sits on it), thickened.
  const T = group('spine_03', 'grafted torso');
  const sect = (y) => {
    let mx = 0, zf = -9, zb = 9;
    for (let i = 0; i < B.n; i++) {
      if (B.region[i] !== RG.TORSO && B.region[i] !== RG.HIPS) continue;
      if (Math.abs(B.m[i * 3 + 1] - y) > 0.018 || Math.abs(B.m[i * 3]) > 0.3) continue;
      mx = Math.max(mx, Math.abs(B.m[i * 3])); zf = Math.max(zf, B.m[i * 3 + 2]); zb = Math.min(zb, B.m[i * 3 + 2]);
    }
    return { mx, zf, zb };
  };
  const YT = 1.46, ys = Array.from({ length: 10 }, (_, i) => 0.93 + (YT - 0.93) * (i / 9));
  const raw = ys.map((y) => ({ y, ...sect(y) })), tor = (y, grow) => {
    // linear interpolation of the measured sections, then the graft's own thickness
    let i = 0; while (i < ys.length - 2 && y > ys[i + 1]) i++;
    const t = THREE.MathUtils.clamp((y - ys[i]) / (ys[i + 1] - ys[i]), 0, 1), a = raw[i], b = raw[i + 1];
    const mx = sinc(a.mx, b.mx, t), zf = sinc(a.zf, b.zf, t), zb = sinc(a.zb, b.zb, t);
    return { y, cx: 0, cz: (zf + zb) / 2, rx: mx + grow, zf: (zf - zb) / 2 + grow, zb: (zf - zb) / 2 + grow };
  };
  const front = (y, grow = 0) => { const s = tor(y, grow); return s.cz + s.zf; };
  const rings = [];
  for (let y = 0.93; y <= YT + 0.001; y += 0.03) {
    // barrel chest: the graft swells a little over the ribs
    const swell = 0.034 + 0.03 * Math.exp(-Math.pow((y - 1.22) / 0.14, 2));
    rings.push(tor(y, swell));
  }
  { const t5 = tor(YT, 0.034); rings.push({ ...t5, y: YT + 0.03, rx: t5.rx * 0.6, zf: t5.zf * 0.8, zb: t5.zb * 0.8 }, { ...t5, y: YT + 0.055, rx: 0.1, zf: 0.085, zb: 0.085 }); }
  loft(T, rings, M.brass);
  // Riveted iron bands round the brass, a wide belly band, and a high collar band.
  const bands = [[0.965, 0.03, M.ironD], [1.06, 0.026, M.iron], [1.16, 0.028, M.iron], [1.34, 0.03, M.iron], [1.435, 0.024, M.ironD]];
  for (const [y, h, mat] of bands) {
    const rs = []; for (let k = 0; k <= 2; k++) { const yy = y + (k - 1) * h * 0.5, s = tor(yy, 0.034 + 0.03 * Math.exp(-Math.pow((yy - 1.22) / 0.14, 2)) + (k === 1 ? 0.012 : 0.004)); rs.push(s); }
    loft(T, rs, mat);
    const s = tor(y, 0.05 + 0.03 * Math.exp(-Math.pow((y - 1.22) / 0.14, 2))), list = [];
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); const zr = (c > 0 ? s.zf : s.zb); list.push([V(sn * s.rx, y, s.cz + c * zr), V(sn * s.rx / s.rx * 0.6, 0, c * 0.8)]); }
    rivets(T, M.brassL, list, 0.0058);
  }
  // Vertical seam plate down the back and a spine ridge.
  { const zb = tor(1.2, 0.07); put(T, RB(0.05, 0.44, 0.012), M.ironD, V(0, 1.2, zb.cz - zb.zb), Y); }

  // Furnace door where the heart was: round iron door, brass rim, grille slots, bolts, hinge and a latch bar. Shut and dark.
  { const fy = 1.2, fz = front(fy, 0.062), c = V(0, fy, fz);
    put(T, new THREE.CylinderGeometry(0.092, 0.1, 0.03, 28), M.ironD, c.clone().add(V(0, 0, -0.004)), Z);          // seat sunk into the plating
    ring(T, 0.095, 0.011, M.brass, c.clone().add(V(0, 0, 0.014)), Z);
    put(T, new THREE.CylinderGeometry(0.082, 0.082, 0.014, 28), M.iron, c.clone().add(V(0, 0, 0.012)), Z);           // the door
    for (let i = -2; i <= 2; i++) put(T, RB(0.1, 0.006, 0.009), M.black, c.clone().add(V(0, i * 0.02 + 0.01, 0.021)), Z);   // grille slots
    put(T, RB(0.02, 0.014, 0.1), M.ironL, c.clone().add(V(0.055, -0.005, 0.026)), Z);               // latch bar
    for (const dy of [-0.05, 0, 0.05]) put(T, new THREE.CylinderGeometry(0.0095, 0.0095, 0.03, 8), M.brassL, c.clone().add(V(-0.082, dy, 0.016)), Y);  // hinge knuckles
    rivetRing(T, M.brassL, c.clone().add(V(0, 0, 0.022)), 0.073, 8, Z, 0.2, 0.0065);
    // pressure gauge above the door, brass case, dark dial
    const gc = c.clone().add(V(0.0, 0.135, -0.0)); gc.z = front(gc.y, 0.062) + 0.002;
    put(T, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20), M.brass, gc, Z); ring(T, 0.03, 0.006, M.brassL, gc.clone().add(V(0, 0, 0.01)), Z);
    put(T, new THREE.CylinderGeometry(0.023, 0.023, 0.006, 20), M.black, gc.clone().add(V(0, 0, 0.012)), Z);
    put(T, RB(0.003, 0.02, 0.003), M.tag, gc.clone().add(V(0.004, 0.006, 0.017)), Y);
  }
  // Grafted ribs: three iron arches over the upper chest, riveted to the bands.
  for (const [y, w] of [[1.37, 0.1], [1.33, 0.115]]) { const c = V(0, y, front(y, 0.07) - 0.004); ring(T, w, 0.008, M.ironL, c, Z).scale.set(1, 0.5, 1); }

  // Gorget collar at the base of the neck, with brass rim and two cable sockets.
  const NK = group('neck_01', 'gorget');
  { const nc = jm('neck_01'); const c = V(0, nc.y - 0.005, nc.z + 0.004);
    put(NK, new THREE.CylinderGeometry(0.085, 0.11, 0.06, 24, 1, true), M.ironD, c, Y); ring(NK, 0.086, 0.009, M.brass, c.clone().add(V(0, 0.03, 0)), Y); ring(NK, 0.11, 0.01, M.brass, c.clone().add(V(0, -0.03, 0)), Y);
    rivetRing(NK, M.brassL, c.clone().add(V(0, -0.012, 0)), 0.114, 16, Y, 0.1);
    for (const sd of [-1, 1]) put(NK, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), M.brass, c.clone().add(V(sd * 0.115, -0.01, -0.01)), X.clone().multiplyScalar(sd)); }

  // Chest detail: riveted pectoral plates, tally bars (one per war), a valve wheel and steam pipes up the sides.
  for (let k = 0; k < 14; k++) { const x = -0.2 + (k % 5) * 0.0105 + Math.floor(k / 5) * 0.066, y = 1.23, z = front(y, 0.066) + 0.004; if (Math.abs(x) < 0.15) put(T, RB(0.0042, 0.026, 0.005), M.tag, V(x, y, z), Y); }
  { const y = 1.1, c = V(0.13, y, front(y, 0.07) + 0.012); ring(T, 0.026, 0.0055, M.ironL, c, Z); for (let k = 0; k < 4; k++) put(T, RB(0.05, 0.007, 0.007), M.ironL, c, Z).rotation.z = (k * Math.PI) / 4 + 0.2; put(T, new THREE.CylinderGeometry(0.007, 0.007, 0.03, 8), M.brass, c.clone().add(V(0, 0, -0.01)), Z); }
  { const sx = (y, x, g) => { const t = tor(y, g), q = Math.min(Math.abs(x) / t.rx, 0.98); return V(x, y, t.cz + t.zf * Math.sqrt(1 - q * q)); };
    for (const sd of [-1, 1]) tube(T, [1.02, 1.12, 1.22, 1.32, 1.4].map((y, k) => sx(y, sd * (0.15 + 0.012 * k), 0.07).add(V(0, 0, 0.012))), 0.0085, M.ironL, 24); }
  // Nape guard: overlapping iron lames from the gorget up to the skull, so no bare neck shows.
  { const nc = jm('neck_01'); let rn = 0, cnt = 0; for (let i = 0; i < B.n; i++) if (B.region[i] === RG.NECK) { rn += Math.hypot(B.m[i * 3], B.m[i * 3 + 2] - nc.z); cnt++; } rn = cnt ? rn / cnt : 0.05;
    for (let k = 0; k < 6; k++) { const y = nc.y - 0.002 + k * 0.021, r = rn + 0.026 - k * 0.002;
      put(NK, new THREE.CylinderGeometry(r, r + 0.005, 0.03, 20, 1, true), k % 2 ? M.iron : M.ironD, V(0, y, nc.z), Y); ring(NK, r + 0.004, 0.0035, M.brassL, V(0, y - 0.013, nc.z), Y);
      if (k % 2 === 0) rivetRing(NK, M.brassL, V(0, y, nc.z), r + 0.006, 12, Y, k, 0.0035); } }
  // The belly belt: a wide iron belt ring with a plated buckle, hip plates and a short skirt of riveted leather straps.
  const P = group('pelvis', 'belt');
  { const y = 0.955, s = tor(y, 0.07);
    loft(P, [tor(y - 0.035, 0.055), tor(y - 0.02, 0.078), tor(y + 0.02, 0.078), tor(y + 0.035, 0.055)], M.ironD);
    put(P, RB(0.1, 0.016, 0.075), M.brass, V(0, y, front(y, 0.082)), Z); put(P, RB(0.055, 0.012, 0.04), M.ironD, V(0, y, front(y, 0.09)), Z);
    for (const sd of [-1, 1]) { const p = tor(y - 0.12, 0.09); put(P, RB(0.014, 0.19, 0.12), M.iron, V(sd * (p.rx + 0.006), y - 0.11, p.cz), Y).rotation.z = sd * 0.1; }
    const list = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, sn = Math.sin(a), c = Math.cos(a), t = tor(y - 0.14, 0.1); const strap = put(P, RB(0.055, 0.17, 0.008), M.leather, V(sn * (t.rx + 0.005), y - 0.15, t.cz + c * (c > 0 ? t.zf : t.zb)), Y); strap.rotation.y = Math.atan2(sn, c); strap.rotation.order = 'YXZ'; list.push([V(sn * (t.rx + 0.009), y - 0.09, t.cz + c * (c > 0 ? t.zf : t.zb)), V(sn, 0, c)]); }
    rivets(P, M.brassL, list, 0.005); }

  // Hanging keys and tools on the belt (front and hips), after the tool-belt reference.
  { const y = 0.955;
    for (let i = 0; i < 7; i++) { const sd = i % 2 ? 1 : -1, x = sd * (0.05 + 0.035 * (i >> 1)), L = 0.07 + 0.02 * (i % 3), p = V(x, y - 0.02 - L / 2, front(y, 0.098) + 0.012);
      put(P, RB(0.012, L, 0.006), i % 3 ? M.ironL : M.brassL, p, Z); ring(P, 0.014, 0.004, M.iron, p.clone().add(V(0, L / 2, 0)), Z); put(P, RB(0.03, 0.012, 0.006), M.brassL, p.clone().add(V(0, -L / 2 + 0.006, 0)), Z); }
    put(P, new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8), M.brass, V(0.12, y - 0.09, front(y, 0.07) + 0.02), Y); }

  // ================================ back: frame, exhaust stacks and a mechanical back arm ================================
  const BK = group('spine_03', 'back arm');
  const zbk = tor(1.25, 0.07), bz = zbk.cz - zbk.zb, cz = bz - 0.03;
  { // frame: a plate bolted across the shoulder blades on two straps round the chest bands, with a pivot boss for the arm
    put(BK, RB(0.26, 0.34, 0.034), M.ironD, V(0, 1.3, bz - 0.014), Z);
    put(BK, RB(0.2, 0.26, 0.012), M.iron, V(0, 1.3, bz - 0.036), Z);
    for (const [x, y] of [[-0.1, 1.15], [0.1, 1.15], [-0.1, 1.45], [0.1, 1.45], [0, 1.3]]) put(BK, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6), M.brassL, V(x, y, bz - 0.046), Z);
    for (const y of [1.06, 1.34]) for (const sd of [-1, 1]) { const t = tor(y, 0.07); put(BK, RB(0.012, 0.2, 0.045), M.leather, V(sd * (t.rx * 0.95), y, t.cz - t.zb * 0.55), Z); }
    ring(BK, 0.13, 0.008, M.brass, V(0, 1.3, bz - 0.03), Z); ring(BK, 0.095, 0.006, M.brassL, V(0, 1.3, bz - 0.04), Z);
    // two exhaust stacks on the right of the plate, from the furnace hoses: flared, capped, sooty
    for (const [x, top] of [[-0.11, 1.74], [-0.15, 1.62]]) { const y0 = 1.34;
      cyl(BK, 0.026, 0.026, top - y0, M.ironD, V(x, y0, bz - 0.06), Y, 14); ring(BK, 0.031, 0.009, M.brass, V(x, y0 + (top - y0) * 0.5, bz - 0.06), Y); rivetRing(BK, M.brassL, V(x, y0 + (top - y0) * 0.5, bz - 0.06), 0.034, 10, Y, 0, 0.004);
      put(BK, new THREE.CylinderGeometry(0.044, 0.028, 0.05, 14, 1, true), M.ironD, V(x, top + 0.02, bz - 0.06), Y); ring(BK, 0.044, 0.007, M.brassL, V(x, top + 0.045, bz - 0.06), Y); put(BK, new THREE.CylinderGeometry(0.036, 0.036, 0.004, 14), M.black, V(x, top + 0.035, bz - 0.06), Y);
      put(BK, RB(0.05, 0.02, 0.05), M.brass, V(x, y0, bz - 0.05), Y); }
    for (const sd of [-1, 1]) { const t = tor(1.12, 0.075); corrugated(BK, [V(sd * 0.1, 1.2, bz - 0.04), V(sd * (t.rx + 0.01), 1.16, t.cz - t.zb * 0.25), V(sd * (t.rx + 0.02), 1.15, t.cz + t.zf * 0.25), V(sd * (t.rx * 0.5), 1.2, front(1.2, 0.07))], 0.014, M.hose, M.ironD, 12); }
    // --- the back arm: over the left shoulder, a utility arm (grab, carry, repair). One upper segment, one elbow, one forearm.
    const S0 = V(0.1, 1.33, bz - 0.08), E0 = V(0.21, 1.66, bz - 0.13), W0 = V(0.26, 1.74, bz + 0.17);
    const d1 = E0.clone().sub(S0).normalize(), d2 = W0.clone().sub(E0).normalize(), nrm = d1.clone().cross(d2).normalize();
    const gear = (c, R, n, teeth, mat, thick = 0.02) => { put(BK, new THREE.CylinderGeometry(R, R, thick, 24), mat, c, n); for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2, x = Math.abs(n.y) < 0.9 ? Y.clone().cross(n).normalize() : X.clone(), z = n.clone().cross(x), dd = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); put(BK, RB(0.012, thick, 0.02), mat, c.clone().addScaledVector(dd, R + 0.004), n, dd); } };
    const seg = (a, b, r0, r1, mat) => cyl(BK, r0, r1, a.distanceTo(b), mat, a, b.clone().sub(a), 18);
    const at = (a, b, t, ...x) => { const p = a.clone().lerp(b, t); for (let i = 0; i < x.length; i += 2) p.addScaledVector(x[i], x[i + 1]); return p; };
    // shoulder pivot: a boss through the plate and a big toothed gear
    cyl(BK, 0.05, 0.05, 0.05, M.ironD, S0.clone().add(V(0, 0, 0.0)), Z, 18); gear(S0.clone().add(V(0, 0, -0.045)), 0.062, Z, 14, M.brass, 0.022); put(BK, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10), M.ironD, S0.clone().add(V(0, 0, -0.06)), Z);
    // upper segment: tapered barrel, banded, with a hydraulic piston along its side
    seg(S0, E0, 0.056, 0.046, M.bronze);
    for (const t of [0.12, 0.4, 0.7, 0.92]) { const c = at(S0, E0, t), r = sinc(0.056, 0.046, t) + 0.006; ring(BK, r, 0.008, t === 0.4 ? M.brass : M.ironD, c, d1); rivetRing(BK, M.brassL, c, r + 0.004, 10, d1, t * 9, 0.0042); }
    { const side = nrm.clone(), a0 = at(S0, E0, 0.1, side, 0.07), a1 = at(S0, E0, 0.88, side, 0.07);
      cyl(BK, 0.017, 0.017, a0.distanceTo(a1) * 0.5, M.ironD, a0, d1, 12); cyl(BK, 0.008, 0.008, a0.distanceTo(a1) * 0.85, M.ironL, a0.clone().addScaledVector(d1, a0.distanceTo(a1) * 0.1), d1, 10); ring(BK, 0.02, 0.006, M.brass, a0.clone().addScaledVector(d1, a0.distanceTo(a1) * 0.5), d1);
      for (const p of [a0, a1]) put(BK, RB(0.03, 0.03, 0.03), M.brass, p, d1); }
    // elbow: a drum across the joint (axis = the bend's normal), toothed gear and cheek plates
    cyl(BK, 0.055, 0.055, 0.12, M.ironD, E0.clone().addScaledVector(nrm, -0.06), nrm, 20); gear(E0.clone().addScaledVector(nrm, 0.075), 0.065, nrm, 14, M.brass, 0.018); put(BK, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), M.ironD, E0.clone().addScaledVector(nrm, 0.09), nrm);
    ring(BK, 0.058, 0.007, M.brassL, E0.clone().addScaledVector(nrm, -0.062), nrm);
    // forearm: tapered, banded, arcing forward over the shoulder; a red hose from the shoulder boss along both segments
    seg(E0, W0, 0.046, 0.036, M.bronze);
    for (const t of [0.12, 0.45, 0.78]) { const c = at(E0, W0, t), r = sinc(0.046, 0.036, t) + 0.006; ring(BK, r, 0.007, t === 0.45 ? M.brass : M.ironD, c, d2); rivetRing(BK, M.brassL, c, r + 0.004, 10, d2, t * 7, 0.004); }
    tube(BK, [S0.clone().add(V(0, 0.03, -0.05)), at(S0, E0, 0.5, nrm, -0.075), E0.clone().addScaledVector(nrm, -0.08).add(V(0, -0.02, 0)), at(E0, W0, 0.5, nrm, -0.065), at(E0, W0, 0.93, nrm, -0.04)], 0.0095, M.hose, 40);
    // the claw: a wrist collar, a palm block, three two-link fingers curling in round a held thing, a pad
    const hp = W0.clone(); ring(BK, 0.04, 0.009, M.brass, hp, d2); put(BK, RB(0.085, 0.05, 0.085), M.ironD, hp.clone().addScaledVector(d2, 0.03), d2);
    put(BK, new THREE.SphereGeometry(0.036, 12, 8), M.iron, hp.clone().addScaledVector(d2, 0.05), d2);
    const px = nrm.clone(), py = d2.clone().cross(px).normalize();
    for (let i = 0; i < 3; i++) { const an = (i / 3) * Math.PI * 2 + 0.5, o = px.clone().multiplyScalar(Math.cos(an)).addScaledVector(py, Math.sin(an));
      const p0 = hp.clone().addScaledVector(d2, 0.07).addScaledVector(o, 0.034), p1 = p0.clone().addScaledVector(d2, 0.065).addScaledVector(o, 0.022), dir2 = d2.clone().multiplyScalar(0.55).addScaledVector(o, -0.83).normalize(), p2 = p1.clone().addScaledVector(dir2, 0.06), dir3 = d2.clone().multiplyScalar(-0.1).addScaledVector(o, -0.99).normalize(), p3 = p2.clone().addScaledVector(dir3, 0.025);
      for (const p of [p0, p1, p2]) put(BK, new THREE.SphereGeometry(0.0125, 8, 6), M.brassL, p, Y);
      cyl(BK, 0.0115, 0.0105, p0.distanceTo(p1), M.iron, p0, p1.clone().sub(p0), 8); cyl(BK, 0.0105, 0.008, p1.distanceTo(p2), M.ironD, p1, p2.clone().sub(p1), 8); put(BK, new THREE.ConeGeometry(0.008, 0.03, 6), M.ironL, p2.clone().addScaledVector(dir3, 0.013), dir3);
      cyl(BK, 0.005, 0.005, 0.03, M.brass, p0.clone().addScaledVector(py, -0.015), py, 6); }
  }

  // ================================ the iron face ================================
  // Plates are cut from the real head mesh (triangles inside a zone, pushed out along the skin) so they sit on any head.
  const H = group('Head', 'iron face');
  { const hc = B.headC, hs = B.headS, bY = B.browY, cY = B.chinY;
    // Radial profile of the head (distance from the head axis by height and angle, 0 = front, + toward the character's left).
    const NB = 48, hz = hc.z, prof = new Map();
    const R0 = (y) => { const k = Math.round(y * 1000); if (prof.has(k)) return prof.get(k); const r = new Float32Array(NB).fill(0);
      for (let i = 0; i < B.n; i++) { if (B.region[i] !== RG.HEAD || Math.abs(B.m[i * 3 + 1] - y) > 0.012) continue; const x = B.m[i * 3], z = B.m[i * 3 + 2] - hz; const a = Math.atan2(x, z), bi = ((Math.round((a / (Math.PI * 2)) * NB) % NB) + NB) % NB; r[bi] = Math.max(r[bi], Math.hypot(x, z)); }
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < NB; i++) if (!r[i]) r[i] = Math.max(r[(i + NB - 1) % NB], r[(i + 1) % NB]) * 0.98;
      const q = Float32Array.from(r, (v, i) => Math.max(v, r[(i + 1) % NB] * 0.96, r[(i + NB - 1) % NB] * 0.96) * 0.5 + v * 0.5); prof.set(k, q); return q; };
    // radius at (y, angle) with the shell's own thickness added
    const rAt = (y, a, grow) => { const r = R0(y), f = ((a / (Math.PI * 2)) * NB + NB * 4) % NB, i = Math.floor(f), t = f - i; return r[i % NB] * (1 - t) + r[(i + 1) % NB] * t + grow; };
    const surf = (y, a, grow) => { const r = rAt(y, a, grow); return V(r * Math.sin(a), y, hz + r * Math.cos(a)); };
    // A shell between two heights over an angle range, following the head: rings are lofted bottom to top.
    const shell = (y0, y1, a0, a1, grow, mat, { cap = false, rows = 4, seg = 36 } = {}) => {
      const pos = [], idx = [], N = seg;
      const ys = []; for (let k = 0; k <= rows; k++) ys.push(sinc(y0, y1, k / rows));
      for (const y of ys) for (let i = 0; i <= N; i++) { const p = surf(y, sinc(a0, a1, i / N), grow); pos.push(p.x, p.y, p.z); }
      for (let k = 0; k < rows; k++) for (let i = 0; i < N; i++) { const p = k * (N + 1) + i, q = p + N + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
      if (cap) { const c0 = pos.length / 3; pos.push(0, y1 + 0.012, hz); const top = rows * (N + 1); for (let i = 0; i < N; i++) idx.push(top + i, c0, top + i + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = tagMesh(new THREE.Mesh(g, mat), 'iron face'); H.add(m); return m;
    };
    const TAU = Math.PI * 2, eyeY = hc.y + 0.02, lowY = hc.y - 0.05, topY = hc.y + hs.y / 2 - 0.004;
    const RUST = dbl(rigidMat(0x74685a, 'cloth')), RUSTD = dbl(rigidMat(0x544a42, 'cloth'));                                   // worn, rust-streaked plate (the 'metal' paint map carries the rust)
    // A real face, partly replaced by a few fitted plates (Doc Tan's refs): forehead, nose, brow, the right eye, cheeks and scalp stay human flesh.
    shell(cY - 0.008, lowY + 0.004, -1.75, 1.75, 0.016, RUST, { rows: 4, seg: 44 });                     // jaw and mouth plate, ear to ear, under the nose
    shell(lowY + 0.004, lowY + 0.012, -1.75, 1.75, 0.019, M.brass, { rows: 1, seg: 44 });                  // its brass top edge
    shell(cY - 0.045, lowY + 0.03, 1.5, TAU - 1.5, 0.013, RUSTD, { rows: 5, seg: 36 });                   // rear of the jaw, round under the ears, so no bare nape
    shell(eyeY - 0.034, eyeY + 0.034, 0.1, 0.78, 0.015, RUST, { rows: 3, seg: 14 });                      // a small plate round the left eye, holding the lens
    shell(eyeY - 0.034, eyeY + 0.034, 0.78, 1.3, 0.013, RUSTD, { rows: 3, seg: 10 });                      // and a strap on to the temple
    shell(bY - 0.045, topY - 0.05, 1.5, 2.45, 0.011, RUSTD, { rows: 4, seg: 14 });                        // a skull plate behind the left ear
    { const rl = (y, a0, a1, n, g, r = 0.0042) => rivets(H, M.brassL, Array.from({ length: n }, (_, i) => { const a = sinc(a0, a1, i / (n - 1)), p = surf(y, a, g); return [p, V(Math.sin(a), 0, Math.cos(a))]; }), r);
      rl(lowY - 0.002, -1.62, 1.62, 15, 0.0185); rl(cY + 0.004, -1.5, 1.5, 12, 0.0175); rl(eyeY + 0.026, 0.2, 1.2, 6, 0.0155); rl(eyeY - 0.026, 0.2, 1.2, 6, 0.0155); rl(bY - 0.035, 1.6, 2.35, 5, 0.0125); }
    // grille over the mouth, set into the jaw plate
    { const g0 = lowY - 0.01, g1 = cY + 0.018;
      for (let i = -4; i <= 4; i++) { const a = i * 0.13, y = (g0 + g1) / 2, p = surf(y, a, 0.0165); put(H, RB(0.0072, g0 - g1 - 0.006, 0.005), M.black, p, V(0, 1, 0)).rotation.y = a; }
      shell(g1 - 0.004, g1 + 0.003, -0.62, 0.62, 0.0185, M.brass, { rows: 1, seg: 14 }); }
    // neck: plate bands run from the jaw plate down into the gorget (ref: the plate runs into a collar)
    { const nc2 = jm('neck_01'); for (const sd of [-1, 1]) { const p = surf(cY - 0.02, sd * 0.55, 0.018); put(H, RB(0.016, 0.06, 0.008), M.brassL, p, V(0, 1, 0)).rotation.y = sd * 0.55; } }
    // the lantern lens over the left eye: brass ring, dull amber glass
    { const a = 0.36, c = surf(eyeY, a, 0.018), n = V(Math.sin(a), 0, Math.cos(a));
      put(H, new THREE.CylinderGeometry(0.029, 0.032, 0.018, 22), M.brass, c, n); ring(H, 0.029, 0.0065, M.brassL, c.clone().addScaledVector(n, 0.01), n);
      put(H, new THREE.CylinderGeometry(0.022, 0.022, 0.016, 22), M.glass, c.clone().addScaledVector(n, 0.006), n);
      put(H, new THREE.SphereGeometry(0.022, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, c.clone().addScaledVector(n, 0.011), n).scale.set(1, 0.5, 1);
      rivetRing(H, M.brassL, c.clone().addScaledVector(n, 0.011), 0.032, 8, n, 0.3, 0.0036); }
    // broken crown: an iron band round the cranium with spikes, some snapped
    { const cy = bY + 0.034, rr = R0(cy).reduce((a, b) => a + b, 0) / NB + 0.024;
      ring(H, rr, 0.0085, M.brass, V(0, cy, hc.z), Y);
      const hs2 = [0.07, 0.0, 0.055, 0.04, 0.0, 0.065, 0.025];
      hs2.forEach((h, i) => { const a = (i / hs2.length) * Math.PI * 2 + 0.2, x = Math.sin(a) * rr, z = hc.z + Math.cos(a) * rr;
        const hh = h || 0.012, sp = put(H, new THREE.ConeGeometry(0.0125, hh, 6), h ? M.brass : M.ironD, V(x, cy + hh / 2, z), Y); sp.rotation.set(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12); if (!h) sp.rotation.z += 0.5; });
      // Merrith's bridge mark on the brow: a small arch on two piers
      const mc = surf(bY - 0.002, 0, 0.007);
      put(H, new THREE.TorusGeometry(0.013, 0.0026, 5, 14, Math.PI), M.brassL, mc.clone().add(V(0, -0.004, 0)), Y).rotation.set(0, 0, 0);
      for (const sd of [-1, 1]) put(H, RB(0.0045, 0.01, 0.004), M.brassL, mc.clone().add(V(sd * 0.013, -0.009, 0)), Y);
      put(H, RB(0.036, 0.004, 0.004), M.brassL, mc.clone().add(V(0, -0.014, 0)), Y);
      // votive tags on cords from the crown: small tin and paper plates
      [[-0.98, 0.07, 1], [-0.55, 0.05, 2], [0.65, 0.065, 3], [1.05, 0.045, 4], [2.45, 0.06, 5], [-2.4, 0.05, 6]].forEach(([a, len, k]) => {
        const top = V(Math.sin(a) * (rr + 0.004), cy - 0.006, hc.z + Math.cos(a) * (rr + 0.004));
        put(H, new THREE.CylinderGeometry(0.0013, 0.0013, len, 4), M.leather, top.clone().add(V(0, -len / 2, 0)), Y);
        const tg = put(H, RB(0.02, 0.028, 0.0035), k % 2 ? M.tag : M.ironL, top.clone().add(V(0, -len - 0.012, 0)), Y); tg.rotation.set(0, a, 0);
        put(H, RB(0.01, 0.003, 0.004), M.black, top.clone().add(V(Math.sin(a) * 0.002, -len - 0.008, Math.cos(a) * 0.002)), Y).rotation.y = a; }); }
  }

  // ================================ colossus arms ================================
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'l' : 'r', sh = jm('upperarm_' + S), el = jm('lowerarm_' + S), wr = jm('hand_' + S), cl = jm('clavicle_' + S);
    const au = el.clone().sub(sh), Lu = au.length(); au.normalize(); const af = wr.clone().sub(el), Lf = af.length(); af.normalize();
    const up = Y.clone(), fr = Z.clone();
    const dsh = sh.clone().sub(cl).multiplyScalar(0.38);                                      // the shoulder is pushed this far outward (armour.js widens the upperarm bone to match)
    const pu = (t, ...x) => { const p = sh.clone().addScaledVector(au, t); for (let i = 0; i < x.length; i += 2) p.addScaledVector(x[i], x[i + 1]); return p; };
    const pf = (t, ...x) => { const p = el.clone().addScaledVector(af, t); for (let i = 0; i < x.length; i += 2) p.addScaledVector(x[i], x[i + 1]); return p; };
    // --- pauldron: a big dome on the collarbone, brass rim, a round port on its outer face
    const PD = group('clavicle_' + S, 'colossus arm');
    { const dir = au.clone().multiplyScalar(0.45).addScaledVector(up, 0.9).normalize(), c = sh.clone().addScaledVector(au, -0.005).addScaledVector(up, -0.02), R = 0.15;
      put(PD, new THREE.SphereGeometry(R, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.bronze, c, dir);
      ring(PD, R * 0.998, 0.014, M.brass, c, dir);
      rivetRing(PD, M.brassL, c, R * 0.99, 18, dir, 0, 0.0075);
      // lames hanging off the dome edge (the dome keeps still, the arm swings under it)
      for (const [d, r] of [[0.075, 0.12]]) { ring(PD, r, 0.011, M.ironD, c.clone().addScaledVector(dir, 0.04), dir); }
      // the port: a flange disc, a bored socket and a brass plug, on the outer face
      const pdir = au.clone().multiplyScalar(0.9).addScaledVector(up, 0.42).normalize(), pc = c.clone().addScaledVector(pdir, R * 0.93);
      put(PD, new THREE.CylinderGeometry(0.052, 0.058, 0.022, 20), M.ironD, pc, pdir); ring(PD, 0.052, 0.008, M.brass, pc.clone().addScaledVector(pdir, 0.012), pdir);
      put(PD, new THREE.CylinderGeometry(0.034, 0.034, 0.014, 18), M.black, pc.clone().addScaledVector(pdir, 0.01), pdir);
      put(PD, new THREE.CylinderGeometry(0.022, 0.022, 0.016, 14), M.brassL, pc.clone().addScaledVector(pdir, 0.016), pdir);
      rivetRing(PD, M.brassL, pc.clone().addScaledVector(pdir, 0.012), 0.047, 8, pdir, 0.2, 0.0055);
      // corrugated cable from a gorget socket over the shoulder to the dome's inner side, and one down the chest side
      const nc = jm('neck_01'), g0 = V(sd * 0.115, nc.y - 0.045, nc.z - 0.01);
      const PDkids = PD.children.slice(); PDkids.forEach((ch) => ch.position.add(dsh));              // shift the pauldron out with the arm
      const CB = group('clavicle_' + S, 'colossus arm'), cd = c.clone().add(dsh);
      corrugated(CB, [g0.clone().add(V(sd * 0.02, 0, 0)), g0.clone().add(V(sd * 0.07, 0.07, -0.02)), cd.clone().addScaledVector(dir, 0.12).add(V(-sd * 0.02, 0.0, 0.015)), cd.clone().addScaledVector(dir, 0.08).addScaledVector(au, -0.05)], 0.016, M.hose, M.ironD, 14);
      // shoulder yoke: a banded iron bar from the gorget out under the dome, so the wider shoulder is carried by the chest
      { const y0 = V(sd * 0.07, nc.y - 0.035, nc.z), y1 = cd.clone().addScaledVector(dir, -0.045); cyl(CB, 0.05, 0.062, y0.distanceTo(y1), M.ironD, y0, y1.clone().sub(y0), 16);
        for (const t of [0.3, 0.62]) { const p = y0.clone().lerp(y1, t); ring(CB, sinc(0.05, 0.062, t) + 0.006, 0.008, M.brass, p, y1.clone().sub(y0)); rivetRing(CB, M.brassL, p, sinc(0.05, 0.062, t) + 0.012, 10, y1.clone().sub(y0), t * 5, 0.0045); } } }
    // --- upper arm: tapered riveted barrel in three bands, red hoses along the inside, a brass collar at the shoulder
    const UA = group('upperarm_' + S, 'colossus arm');
    { const r0 = 0.094, r1 = 0.086;
      cyl(UA, r0, r1, Lu * 0.98, M.bronze, pu(0.0), au, 24);
      ring(UA, r0 + 0.006, 0.014, M.brass, pu(0.015), au);
      for (const t of [0.3, 0.62]) { ring(UA, sinc(r0, r1, t) + 0.008, 0.013, M.ironD, pu(Lu * t), au); rivetRing(UA, M.brassL, pu(Lu * t), sinc(r0, r1, t) + 0.014, 14, au, t * 9, 0.0055); }
      ring(UA, r1 + 0.007, 0.013, M.brass, pu(Lu * 0.94), au);
      // a plate down the front, riveted
      put(UA, RB(0.012, Lu * 0.55, 0.085), M.ironD, pu(Lu * 0.45, fr, r0 + 0.008), au, fr);
      // red hoses from the port down the inside to the elbow, with brass fittings
      for (const dz of [-0.035, 0.035]) { const cc = [pu(0.02, up, -(r0 + 0.012), fr, dz), pu(Lu * 0.45, up, -(r0 + 0.026), fr, dz * 1.3), pu(Lu * 0.93, up, -(r1 + 0.012), fr, dz * 0.8)]; tube(UA, cc, 0.0135, M.hose, 24); for (const p of [cc[0], cc[2]]) put(UA, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), M.brassL, p, au); } }
    // --- elbow: a hinge drum across the joint (vertical axis in the bind pose), brass caps, bolts and cheek plates
    const EL = group('lowerarm_' + S, 'colossus arm');
    { put(EL, new THREE.CylinderGeometry(0.098, 0.098, 0.2, 24), M.ironD, el, up);
      for (const d of [-1, 1]) { put(EL, new THREE.CylinderGeometry(0.082, 0.082, 0.014, 20), M.brass, el.clone().addScaledVector(up, d * 0.104), up); ring(EL, 0.084, 0.008, M.brassL, el.clone().addScaledVector(up, d * 0.112), up); put(EL, new THREE.CylinderGeometry(0.02, 0.02, 0.012, 8), M.ironD, el.clone().addScaledVector(up, d * 0.116), up); }
      rivetRing(EL, M.brassL, el.clone().addScaledVector(up, 0.112), 0.07, 8, up, 0.2, 0.0065); rivetRing(EL, M.brassL, el.clone().addScaledVector(up, -0.112), 0.07, 8, up, 0.5, 0.0065);
      for (const d of [-1, 1]) put(EL, RB(0.012, 0.1, 0.16), M.iron, el.clone().addScaledVector(up, d * 0.095).addScaledVector(au, -0.07), au, up); }
    // --- forearm: a huge tapered casing, plated, with a brass wrist collar
    { const r0 = 0.1, r1 = 0.118;
      cyl(EL, r0, r1, Lf * 0.98, M.bronze, pf(0.0), af, 24);
      for (const t of [0.12, 0.5, 0.88]) { ring(EL, sinc(r0, r1, t) + 0.008, 0.013, t === 0.88 ? M.brass : M.ironD, pf(Lf * t), af); rivetRing(EL, M.brassL, pf(Lf * t), sinc(r0, r1, t) + 0.014, 14, af, t * 7, 0.0055); }
      put(EL, RB(0.012, Lf * 0.5, 0.09), M.ironD, pf(Lf * 0.5, up, sinc(r0, r1, 0.5) + 0.008), af, up);          // plate on the outside of the forearm
      put(EL, RB(0.012, Lf * 0.5, 0.09), M.ironD, pf(Lf * 0.5, up, -(sinc(r0, r1, 0.5) + 0.008)), af, up);
      // red hose with fittings, along the front
      const hh = [pf(Lf * 0.1, fr, r0 + 0.014), pf(Lf * 0.5, fr, sinc(r0, r1, 0.5) + 0.028, up, 0.02), pf(Lf * 0.92, fr, r1 + 0.014)]; tube(EL, hh, 0.012, M.hose, 20);
      for (const p of [hh[0], hh[2]]) put(EL, new THREE.CylinderGeometry(0.018, 0.018, 0.018, 10), M.brassL, p, af); }
    // --- extra plating: lames on the upper arm, riveted columns, a perforated vent on the forearm, lames hanging off the pauldron
    for (let k = 0; k < 3; k++) put(UA, RB(0.014, Lu * 0.17, 0.12 - k * 0.006), M.iron, pu(Lu * (0.22 + 0.19 * k), up, 0.088 - k * 0.003), au, up);
    rivets(UA, M.brassL, Array.from({ length: 7 }, (_, k) => [pu(Lu * (0.1 + 0.12 * k), fr, 0.094), fr]), 0.0058);
    rivets(EL, M.brassL, Array.from({ length: 7 }, (_, k) => [pf(Lf * (0.1 + 0.12 * k), fr, 0.112), fr]), 0.0058);
    { const vc = pf(Lf * 0.5, up, 0.118); put(EL, new THREE.CylinderGeometry(0.052, 0.052, 0.014, 22), M.brass, vc, up); ring(EL, 0.052, 0.006, M.brassL, vc.clone().addScaledVector(up, 0.006), up);
      const vx = af.clone().cross(up).normalize(), vy = up.clone().cross(vx).normalize();
      for (const [rr, n] of [[0, 1], [0.025, 6], [0.045, 10]]) for (let q = 0; q < n; q++) { const a2 = (q / n) * Math.PI * 2; put(EL, new THREE.CylinderGeometry(0.0058, 0.0058, 0.004, 8), M.black, vc.clone().addScaledVector(up, 0.0075).addScaledVector(vx, Math.cos(a2) * rr).addScaledVector(vy, Math.sin(a2) * rr), up); } }
    { const dir = au.clone().multiplyScalar(0.45).addScaledVector(up, 0.9).normalize(), c = sh.clone().addScaledVector(au, -0.005).addScaledVector(up, -0.02);
      for (const [k, rr] of [[1, 0.148], [2, 0.14]]) put(PD, new THREE.CylinderGeometry(rr, rr - 0.006, 0.03, 26, 1, true), k % 2 ? M.ironD : M.iron, c.clone().addScaledVector(dir, -0.03 * k + 0.012), dir); }
    // --- brass-capped fist, hanging low: a gauntlet cuff past the wrist, the back of the hand, four finger blocks curled under, a thumb and a brass knuckle cap
    // blocks are (across the palm, along the arm, through the palm) in the arm's own frame
    const FS = group('hand_' + S, 'colossus arm');
    { const hb = (t, dy = 0, dz = 0) => wr.clone().addScaledVector(af, t).addScaledVector(up, dy).addScaledVector(fr, dz);
      const blk = (dz, len, th, mat, pos) => put(FS, RB(th, len, dz), mat, pos, af, up);
      cyl(FS, 0.118, 0.122, 0.1, M.bronze, hb(-0.01), af, 24); ring(FS, 0.122, 0.012, M.brass, hb(0.0), af); ring(FS, 0.124, 0.012, M.ironD, hb(0.09), af);
      rivetRing(FS, M.brassL, hb(0.045), 0.124, 14, af, 0.2, 0.0055);
      const h0 = 0.1;                                                                                 // the hand starts here, below the cuff
      blk(0.17, 0.15, 0.125, M.iron, hb(h0 + 0.075, 0.0));                                              // back of the hand
      const K = (t, dy, dz) => hb(h0 + t, dy, dz);
      const link = (p, q, r0, r1, mat) => cyl(FS, r0, r1, p.distanceTo(q), mat, p, q.clone().sub(p), 10);
      const knob = (p, r, mat = M.brassL) => put(FS, new THREE.SphereGeometry(r, 10, 7), mat, p, Y);
      for (let i = 0; i < 4; i++) { const dz = (i - 1.5) * 0.043;                                       // four fingers: down the back of the hand, round the knuckle, curled under, tip tucked to the palm
        const k0 = K(0.15, 0.042, dz), k1 = K(0.215, 0.045, dz), k2 = K(0.235, -0.002, dz), k3 = K(0.185, -0.03, dz);
        knob(k0, 0.0225); link(k0, k1, 0.0205, 0.0195, M.iron); knob(k1, 0.021); link(k1, k2, 0.0195, 0.0185, M.ironD); knob(k2, 0.0195); link(k2, k3, 0.0185, 0.0165, M.iron); knob(k3, 0.0165, M.ironL);
        put(FS, new THREE.CylinderGeometry(0.0065, 0.0065, 0.044, 8), M.brass, k1, new THREE.Vector3(0, 0, 1)); }
      blk(0.19, 0.036, 0.034, M.brass, K(0.158, 0.066, 0));                                             // brass knuckle cap across the four knuckles
      rivets(FS, M.brassL, [-0.075, -0.025, 0.025, 0.075].map((dz) => [K(0.158, 0.085, dz), up]), 0.0062);
      { const t0 = K(0.07, -0.015, 0.088), t1 = K(0.135, -0.04, 0.105), t2 = K(0.2, -0.052, 0.085), t3 = K(0.235, -0.04, 0.052);       // the thumb lies across the front of the fingers
        knob(t0, 0.025, M.iron); link(t0, t1, 0.024, 0.021, M.iron); knob(t1, 0.022); link(t1, t2, 0.021, 0.0185, M.ironD); knob(t2, 0.019); link(t2, t3, 0.0185, 0.016, M.iron); knob(t3, 0.016, M.ironL); }
      rivets(FS, M.brassL, [-0.06, 0.06].map((dz) => [K(0.03, 0.064, dz), up]), 0.0062); }
  }

  // ================================ piston legs ================================
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'l' : 'r', hip = jm('thigh_' + S), kn = jm('calf_' + S), an = jm('foot_' + S);
    const ut = hip.clone().sub(kn), Lt = ut.length(); ut.normalize();                           // up the thigh
    const us = kn.clone().sub(an); us.y = Math.abs(us.y); const Ls = us.length();
    const th = (t, ...x) => { const p = hip.clone().addScaledVector(ut, -t); for (let i = 0; i < x.length; i += 2) p.addScaledVector(x[i], x[i + 1]); return p; };
    const sn = (t, ...x) => { const p = kn.clone().addScaledVector(V(0, -1, 0), t); for (let i = 0; i < x.length; i += 2) p.addScaledVector(x[i], x[i + 1]); return p; };
    // --- hip cup: a socket bolted to the pelvis (the thigh swings inside it)
    const HP = group('pelvis', 'piston leg');
    { const c = hip.clone().add(V(0, 0.02, 0));
      put(HP, new THREE.SphereGeometry(0.108, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M.ironD, c, V(sd * 0.25, 1, 0)); ring(HP, 0.1, 0.012, M.brass, c.clone().add(V(0, -0.064, 0)), Y);
      rivetRing(HP, M.brassL, c.clone().add(V(0, -0.064, 0)), 0.105, 12, Y, 0.1, 0.0058); }
    { const out = X.clone().multiplyScalar(sd), c = hip.clone().addScaledVector(out, 0.12);
      gearAt(HP, c.clone().add(V(0, 0.01, 0)), 0.07, out, 14, M.brass, 0.02);
      gearAt(HP, c.clone().add(V(0, -0.1, 0.075)), 0.038, out, 9, M.brassL, 0.02);
      cyl(HP, 0.012, 0.012, 0.05, M.ironL, c.clone().add(V(0, -0.1, 0.075)).addScaledVector(out, -0.04), out, 8); }
    // --- thigh: an open cage, banded, with a piston down the front and a coil spring behind
    const TH = group('thigh_' + S, 'piston leg');
    { const r0 = 0.096, r1 = 0.078;
      // an open cage instead of a sleeve: a dark core, six rods and diagonal braces between the hoops
      cyl(TH, 0.05, 0.042, Lt - 0.04, M.ironD, th(0.02), V(0, -1, 0), 14);
      const cage = (rad0, rad1, n, tA, tB, toth) => { const pts = (t, k) => { const a = (k / n) * Math.PI * 2, rr = sinc(rad0, rad1, t); return toth(t, V(Math.sin(a) * rr, 0, Math.cos(a) * rr)); };
        for (let k = 0; k < n; k++) { const a0 = pts(0, k), a1 = pts(1, k); cyl(TH === null ? null : cageG, 0.0115, 0.0115, a0.distanceTo(a1), M.iron, a0, a1.clone().sub(a0), 8); }
        for (const [t0, t1] of [[tA, 0.45], [0.45, tB]]) for (let k = 0; k < n; k++) { const a0 = pts(t0, k), a1 = pts(t1, (k + 1) % n); cyl(cageG, 0.0065, 0.0065, a0.distanceTo(a1), M.ironL, a0, a1.clone().sub(a0), 6); } };
      var cageG = TH; cage(r0 - 0.012, r1 - 0.012, 6, 0.12, 0.8, (t, o) => th(Lt * (0.03 + 0.92 * t), X, o.x, Z, o.z));
      for (const t of [0.12, 0.45, 0.8]) { ring(TH, sinc(r0, r1, t / 0.9) + 0.007, 0.012, t === 0.45 ? M.brass : M.ironD, th(Lt * t), V(0, 1, 0)); rivetRing(TH, M.brassL, th(Lt * t), sinc(r0, r1, t) + 0.013, 12, Y, t * 6, 0.0055); }
      // front piston: housing, ram, brackets
      const f0 = th(0.04, Z, r0 + 0.026), f1 = th(Lt - 0.03, Z, r1 + 0.026);
      cyl(TH, 0.0185, 0.0185, Lt * 0.42, M.ironD, f0, V(0, -1, 0), 12); cyl(TH, 0.0095, 0.0095, Lt * 0.6, M.ironL, f0.clone().add(V(0, -Lt * 0.2, 0)), V(0, -1, 0), 10);
      for (const p of [f0, f1]) put(TH, RB(0.05, 0.026, 0.03), M.brass, p.clone().add(V(0, 0, -0.013)), Y);
      if (false) for (const t of [0.22, 0.52]) { const pl = put(TH, RB(0.016, Lt * 0.24, 0.08), M.iron, th(Lt * t, X.clone().multiplyScalar(sd), sinc(r0, r1, t) + 0.012), Y); rivets(TH, M.brassL, [-0.025, 0.025].map((dz) => [th(Lt * t, X.clone().multiplyScalar(sd), sinc(r0, r1, t) + 0.022).add(V(0, Lt * 0.09, dz)), X.clone().multiplyScalar(sd)]), 0.0052); }
      // rear coil spring
      { const pts = []; const N = 90; for (let i = 0; i <= N; i++) { const t = i / N, a = t * 14 * Math.PI * 2, c = th(0.05 + (Lt - 0.12) * t, Z, -(sinc(r0, r1, t) + 0.032)); pts.push(c.addScaledVector(X, Math.cos(a) * 0.016).addScaledVector(Z, Math.sin(a) * 0.016)); }
        tube(TH, pts, 0.0042, M.ironL, 260); } }
    // big visible gear train on the outer thigh (clockwork look)
    { const out = X.clone().multiplyScalar(sd), g1 = th(Lt * 0.4, out, 0.1), g2 = th(Lt * 0.72, out, 0.1, Z, 0.045);
      gearAt(TH, g1, 0.06, out, 16, M.brass, 0.014); gearAt(TH, g2, 0.034, out, 10, M.brassL, 0.014); gearAt(TH, th(Lt * 0.2, out, 0.1, Z, -0.03), 0.028, out, 9, M.brassL, 0.014);
      const r = th(Lt * 0.88, out, 0.095, Z, -0.02), r2 = th(Lt * 0.5, out, 0.095, Z, 0.07); cyl(TH, 0.007, 0.007, r.distanceTo(r2), M.ironL, r, r2.clone().sub(r), 6); }
    // --- knee: a brass drum across the joint (axis X) with a toothed gear on the outer face and cheek plates
    const KN = group('calf_' + S, 'piston leg');
    { put(KN, new THREE.CylinderGeometry(0.082, 0.082, 0.19, 22), M.ironD, kn, X);
      const out = X.clone().multiplyScalar(sd);
      put(KN, new THREE.CylinderGeometry(0.075, 0.075, 0.016, 22), M.brass, kn.clone().addScaledVector(out, 0.1), out);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; put(KN, RB(0.016, 0.026, 0.024), M.brassL, kn.clone().addScaledVector(out, 0.1).add(V(0, Math.sin(a) * 0.082, Math.cos(a) * 0.082)), out).rotation.x = -a; }
      put(KN, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), M.ironD, kn.clone().addScaledVector(out, 0.112), out);
      put(KN, new THREE.CylinderGeometry(0.075, 0.075, 0.014, 22), M.brass, kn.clone().addScaledVector(out, -0.1), out);
      rivetRing(KN, M.brassL, kn.clone().addScaledVector(out, 0.109), 0.052, 8, out, 0.2, 0.0055);
      // shin: a long tube, plated at the front; a tendon cable behind
      const r0 = 0.07, r1 = 0.058, top = 0.0;
      cyl(KN, 0.042, 0.036, Ls * 0.82, M.ironD, sn(0.06), V(0, -1, 0), 14);
      { const n = 5; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, o = (rr) => V(Math.sin(a) * rr, 0, Math.cos(a) * rr), a0 = sn(0.06, X, o(r0 - 0.01).x, Z, o(r0 - 0.01).z), a1 = sn(Ls * 0.88, X, o(r1 - 0.01).x, Z, o(r1 - 0.01).z);
          cyl(KN, 0.0105, 0.0105, a0.distanceTo(a1), M.iron, a0, a1.clone().sub(a0), 8);
          const b = (k + 1) % n, ab = (b / n) * Math.PI * 2, p0 = sn(Ls * 0.14, X, Math.sin(a) * (r0 - 0.012), Z, Math.cos(a) * (r0 - 0.012)), p1 = sn(Ls * 0.5, X, Math.sin(ab) * (r0 - 0.016), Z, Math.cos(ab) * (r0 - 0.016)), p2 = sn(Ls * 0.82, X, Math.sin(a) * (r1 - 0.01), Z, Math.cos(a) * (r1 - 0.01));
          cyl(KN, 0.0065, 0.0065, p0.distanceTo(p1), M.ironL, p0, p1.clone().sub(p0), 6); cyl(KN, 0.0065, 0.0065, p1.distanceTo(p2), M.ironL, p1, p2.clone().sub(p1), 6); } }
      // heel strut behind the calf: a rod from the back of the knee to the heel, with a coil spring round it
      { const h0 = sn(Ls * 0.1, Z, -0.07), h1 = sn(Ls * 0.9, Z, -0.04); cyl(KN, 0.011, 0.011, h0.distanceTo(h1), M.ironL, h0, h1.clone().sub(h0), 8);
        const pts = [], N = 60, d = h1.clone().sub(h0); for (let i = 0; i <= N; i++) { const t = i / N, a = t * 12 * Math.PI * 2; pts.push(h0.clone().addScaledVector(d, t).addScaledVector(X, Math.cos(a) * 0.022).addScaledVector(Z, Math.sin(a) * 0.022)); } tube(KN, pts, 0.0045, M.brassL, 200); }
      for (const t of [0.14, 0.5, 0.82]) { ring(KN, sinc(r0, r1, t) + 0.007, 0.011, t === 0.5 ? M.brass : M.ironD, sn(Ls * t), V(0, 1, 0)); rivetRing(KN, M.brassL, sn(Ls * t), sinc(r0, r1, t) + 0.012, 12, Y, t * 5, 0.005); }
      put(KN, RB(0.05, Ls * 0.3, 0.012), M.ironD, sn(Ls * 0.45, Z, r0 + 0.003), Y);
      cyl(KN, 0.014, 0.014, Ls * 0.7, M.hose, sn(Ls * 0.1, Z, -(r0 + 0.012)), V(0, -1, 0), 8);
      // knee guard (a brass-rimmed iron cup over the front of the knee), thigh outer plates and shin fins
      { const kc = kn.clone().add(V(0, 0.005, 0.075)); put(KN, new THREE.SphereGeometry(0.066, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.ironD, kc, Z); ring(KN, 0.066, 0.008, M.brass, kc, Z); rivetRing(KN, M.brassL, kc, 0.062, 9, Z, 0.2, 0.0048); }
      for (const t of [0.2, 0.55]) put(KN, RB(0.014, Ls * 0.22, 0.07), M.iron, sn(Ls * t, X.clone().multiplyScalar(sd), 0.075 - t * 0.02), Y);
      { const out = X.clone().multiplyScalar(sd);
        gearAt(KN, sn(Ls * 0.3, out, 0.075), 0.036, out, 11, M.brass, 0.013); gearAt(KN, sn(Ls * 0.55, out, 0.075, Z, 0.03), 0.026, out, 8, M.brassL, 0.013); gearAt(KN, sn(Ls * 0.88, out, 0.07), 0.03, out, 9, M.brass, 0.013);
        const q0 = sn(Ls * 0.12, out, 0.08, Z, 0.07), q1 = sn(Ls * 0.88, out, 0.08, Z, 0.05); cyl(KN, 0.0065, 0.0065, q0.distanceTo(q1), M.ironL, q0, q1.clone().sub(q0), 6); }
      // the ankle collar (the boots carry on from here)
      ring(KN, 0.062, 0.014, M.brass, sn(Ls * 0.86), V(0, 1, 0)); } }
  return {};
}
