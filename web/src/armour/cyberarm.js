// Cyber arms (cosmetic, right arm; they still grip any weapon). The veteran's iron arm follows the
// approved hybrid design (Godot MechKit hybrid_arm, 2026-12-01): a riveted socket cup with a leather
// strap over the stump and a domed pauldron, four iron struts and a brass-collared piston down the
// upper arm, a crosshead and cheek plates round an elbow drum, a big gear on the forearm meshing with
// a pinion on the upper arm, twin forearm rods with a hose down the outside, a brass wrist collar and
// a slim iron fist with clevis-hinged fingers on the rig's own finger bones.
// Thinner than a flesh arm and openly mechanical. Every part is rigid on its bone.
import { rigidMat } from './paint.js';
import { RG } from './body.js';

const STYLES = {
  veteran: { frame: 0x56534d, frameD: 0x403e3a, accent: 0xa88a4e, accentL: 0xb89a5a, piston: 0x625f58, hose: 0x2e2c2a, strap: 0x4e3622 },
};

export function addCyberArm(style, { THREE, B, body, bones, attach, bu, outer }) {
  const C = STYLES[style] || STYLES.veteran;
  const M = {
    // Iron: a neutral worn grain (the rust map turns it red-brown); brass carries the tarnish.
    frame: rigidMat(C.frame, 'cloth'), frameD: rigidMat(C.frameD, 'cloth'),
    // Grimy brass: tarnished and sooted like the iron, only a little warmer.
    accent: rigidMat(C.accent), accentL: rigidMat(C.accentL),
    piston: rigidMat(C.piston, 'cloth'), hose: rigidMat(C.hose, 'cloth'), strap: rigidMat(C.strap, 'cloth'),
  };
  const NAME = 'cyber arm';
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Yax = V(0, 1, 0);
  const jm = (bn) => B.jm[body.skeleton.bones.indexOf(bones[bn])].clone();

  // ---- measuring the flesh arm (radius about the bone line) ----
  function fleshRadius(region, a, b) {
    const ab = b.clone().sub(a), L2 = ab.lengthSq(), rs = [];
    for (let i = 0; i < B.n; i++) {
      if (B.region[i] !== region || B.side[i] >= 0) continue;
      const p = V(B.m[i * 3], B.m[i * 3 + 1], B.m[i * 3 + 2]);
      const t = p.clone().sub(a).dot(ab) / L2; if (t < 0.3 || t > 0.7) continue;
      rs.push(p.distanceTo(a.clone().addScaledVector(ab, t)));
    }
    rs.sort((x, y) => x - y);
    return rs.length ? rs[Math.floor(rs.length * 0.6)] : 0.04;
  }

  // ---- part helpers: parts live in a group at a joint, offsets in bind-space metres ----
  let tag = '';
  const shadow = (m) => { m.castShadow = true; m.userData.rigid = window.__armDbg ? NAME + ':' + tag : NAME; return m; };
  const put = (g, geo, mat, pos, axis = Yax, side = null) => {
    const m = shadow(new THREE.Mesh(geo, mat));
    m.position.copy(pos);
    if (side) { const y = axis.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }
    else m.quaternion.setFromUnitVectors(Yax, axis.clone().normalize());
    g.add(m); return m;
  };
  const pipeAB = (g, a, b, r, mat, seg = 10) => { const d = b.clone().sub(a); const m = put(g, new THREE.CylinderGeometry(r, r, d.length(), seg), mat, a.clone().add(b).multiplyScalar(0.5), d); return m; };
  const disc = (r, h, seg = 16) => new THREE.CylinderGeometry(r, r, h, seg);
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const ring = (R, r) => new THREE.TorusGeometry(R, r, 6, 20).rotateX(Math.PI / 2);
  const rivet = (r) => new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  function gearGeo(r, t, teeth) {
    const s = new THREE.Shape(), ro = r, ri = r - Math.max(0.004, r * 0.16), n = teeth * 4;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, k = i % 4, rr = k === 1 || k === 2 ? ro : ri;
      if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.22, 0, Math.PI * 2, true); s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 6 });
    geo.translate(0, 0, -t / 2); geo.rotateX(-Math.PI / 2); // axis along Y
    return geo;
  }
  const box = (g, size, mat, pos, axisY, side) => put(g, new THREE.BoxGeometry(size.x, size.y, size.z), mat, pos, axisY, side);
  const group = (bone, origin) => { const g = new THREE.Group(); attach(bones[bone], g, bu(origin.x, origin.y, origin.z)); return g; };

  // ---- the arm's frame (bind pose) ----
  const S = jm('upperarm_r'), E = jm('lowerarm_r'), W = jm('hand_r');
  const FRw = V(0, 0, 1);
  const UP = S.clone().sub(E).normalize();                 // up the upper arm
  const OUT = FRw.clone().cross(UP).normalize();            // across the elbow hinge, outward
  const FR = UP.clone().cross(OUT).normalize();             // front, square to both
  const UPf = E.clone().sub(W).normalize();                 // up the forearm
  const OUTf = FRw.clone().cross(UPf).normalize(), FRf = UPf.clone().cross(OUTf).normalize();
  const Lu = S.distanceTo(E), Lf = E.distanceTo(W);
  const rf = fleshRadius(RG.UPPERARM, S, E), rff = fleshRadius(RG.FOREARM, E, W);
  const hw = rf * 0.78, hd = rf * 0.72;                     // the frame: thinner than the flesh arm
  const at = (o, ...terms) => { const p = o.clone(); for (let i = 0; i < terms.length; i += 2) p.addScaledVector(terms[i], terms[i + 1]); return p; };

  // ================= upper arm =================
  const U = group('upperarm_r', S);
  const o = V();
  const Er = E.clone().sub(S);                              // elbow relative to the shoulder
  tag = 'cup';
  // Socket cup over the stump, leather strap round it, brass flange and rivets under it.
  const cupH = Lu * 0.2, cupR = rf * 0.98;
  put(U, lathe([[0, -cupH], [cupR * 0.86, -cupH], [cupR, -cupH * 0.8], [cupR * 1.04, -cupH * 0.2], [cupR * 0.96, 0.014], [0, 0.014]]), M.frameD, o, UP);
  put(U, new THREE.CylinderGeometry(cupR * 1.07, cupR * 1.07, 0.016, 16, 1, true), M.strap, at(o, UP, -cupH * 0.45), UP);
  put(U, new THREE.CylinderGeometry(cupR * 1.08, cupR * 1.08, 0.006, 16, 1, true), M.accentL, at(o, UP, -cupH * 0.45), UP);
  // A leather collar over the stump where the socket meets the body.
  put(U, lathe([[cupR * 0.96, 0.012], [cupR * 1.08, 0.02], [cupR * 0.9, 0.04], [cupR * 0.6, 0.045]], 14), M.strap, o, UP);
  const flY = -cupH;
  put(U, disc(cupR * 1.1, 0.011), M.accent, at(o, UP, flY - 0.004), UP);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, n = OUT.clone().multiplyScalar(Math.cos(a)).addScaledVector(FR, Math.sin(a)); put(U, rivet(0.005), M.accentL, at(o, UP, flY - 0.01, n, cupR * 0.95), UP.clone().negate()); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, n = OUT.clone().multiplyScalar(Math.cos(a)).addScaledVector(FR, Math.sin(a)); put(U, rivet(0.005), M.accent, at(o, UP, -cupH * 0.75, n, cupR * 1.0), n); }
  tag = 'pauldron';
  // Domed pauldron over the socket, on the collarbone (it stays put while the arm swings under it),
  // standing just outside whatever armour covers the shoulder, brass rim.
  const pd = OUT.clone().multiplyScalar(0.5).addScaledVector(UP, 0.6).add(V(0, 0.5, 0)).normalize(), pr = rf * 1.35;
  let reach = 0;
  for (let i = 0; i < B.n; i++) {
    const p = V(B.m[i * 3], B.m[i * 3 + 1], B.m[i * 3 + 2]); if (p.distanceTo(S) > pr * 1.1) continue;
    const q = p.addScaledVector(V(B.normal[i * 3], B.normal[i * 3 + 1], B.normal[i * 3 + 2]), outer ? outer[B.weld[i]] : 0).sub(S);
    const along = q.dot(pd), side = Math.sqrt(Math.max(0, q.lengthSq() - along * along));
    if (side < pr * 0.8) reach = Math.max(reach, along);
  }
  const PD = group('clavicle_r', S), pc = pd.clone().multiplyScalar(Math.max(reach, rf * 0.9) + 0.026 - pr);
  put(PD, new THREE.SphereGeometry(pr, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), M.frameD, pc, pd);
  put(PD, ring(pr * Math.sin(Math.PI * 0.42), 0.006), M.accent, pc.clone().addScaledVector(pd, pr * Math.cos(Math.PI * 0.42)), pd);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, n = OUT.clone().multiplyScalar(Math.cos(a)).addScaledVector(FR, Math.sin(a)).addScaledVector(pd, -OUT.clone().multiplyScalar(Math.cos(a)).addScaledVector(FR, Math.sin(a)).dot(pd)).normalize();
    const p = pc.clone().addScaledVector(pd, pr * 0.8).addScaledVector(n, pr * 0.6); put(PD, rivet(0.005), M.accentL, p, p.clone().sub(pc).normalize()); }
  // The mount that ties the socket to the body: an iron collar ring round the top of the cup on the
  // collarbone (the cup turns inside it like a ball joint), and two plates bolted onto the chest and
  // the shoulder blade, standing on whatever armour is there, with straps from the ring to each.
  tag = 'mount';
  put(PD, lathe([[cupR * 1.04, 0.022], [cupR * 1.22, 0.018], [cupR * 1.26, -0.004], [cupR * 1.2, -cupH * 0.42], [cupR * 1.04, -cupH * 0.46]], 16), M.frameD, o, UP);
  put(PD, ring(cupR * 1.24, 0.005), M.accent, at(o, UP, -cupH * 0.2), UP);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, n = OUT.clone().multiplyScalar(Math.cos(a)).addScaledVector(FR, Math.sin(a)); put(PD, rivet(0.0045), M.accentL, at(o, n, cupR * 1.25, UP, -cupH * 0.3), n); }
  const T = group('spine_03', S);
  for (const [dir, nm] of [[FR.clone().multiplyScalar(0.75).addScaledVector(OUT, -0.66).normalize(), 'front'], [FR.clone().multiplyScalar(-0.75).addScaledVector(OUT, -0.66).normalize(), 'back']]) {
    let best = -1, bs = -1e9;
    for (let i = 0; i < B.n; i++) {
      if (B.region[i] !== RG.TORSO) continue;
      const p = V(B.m[i * 3], B.m[i * 3 + 1], B.m[i * 3 + 2]), d = p.clone().sub(S);
      if (d.length() > 0.13 || Math.abs(d.y) > 0.07) continue;
      const sc = d.dot(dir) - Math.abs(d.y + 0.02) * 0.5; if (sc > bs) { bs = sc; best = i; }
    }
    if (best < 0) continue;
    const n = V(B.normal[best * 3], B.normal[best * 3 + 1], B.normal[best * 3 + 2]).normalize();
    const pc = V(B.m[best * 3], B.m[best * 3 + 1], B.m[best * 3 + 2]).addScaledVector(n, (outer ? outer[B.weld[best]] : 0) + 0.008).sub(S);
    const along = V(0, 1, 0).addScaledVector(n, -n.y).normalize();
    box(T, V(0.07, 0.009, 0.09), M.frameD, pc, n, along);                       // the plate, flat on the body
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const side = along.clone().cross(n).normalize();
      put(T, rivet(0.005), M.accentL, pc.clone().addScaledVector(n, 0.004).addScaledVector(side, u * 0.026).addScaledVector(along, v * 0.034), n);
    }
    // strap from the collar ring over to the plate
    const ringPt = at(o, dir, cupR * 1.2, UP, -0.004);
    const a = ringPt, b = pc.clone().addScaledVector(n, 0.002);
    const st = b.clone().sub(a);
    box(PD, V(0.04, st.length() + 0.012, 0.011), M.frame, a.clone().add(b).multiplyScalar(0.5), st, n);
  }
  // Cables from under the pauldron down into the socket (they bend, so they ride the arm).
  for (const az of [-0.6, 0.5]) pipeAB(U, at(o, UP, 0.03, FR, cupR * az, OUT, cupR * 0.3), at(o, UP, -cupH * 0.7, FR, cupR * az * 1.05, OUT, cupR * 0.95), 0.0065, M.hose, 6);
  tag = 'upper frame';
  // Crosshead above the elbow, four struts down to it with two brass bands, central piston.
  const dr = hd * 0.72, top = at(o, UP, flY - 0.02), xh = at(Er, UP, dr * 1.35);
  box(U, V(hw * 2, 0.026, hd * 1.9), M.frameD, xh, UP, OUT);
  const sx = hw * 0.62, sz = hd * 0.62;
  for (const ax of [-1, 1]) for (const az of [-1, 1]) {
    const off = OUT.clone().multiplyScalar(sx * ax).addScaledVector(FR, sz * az);
    pipeAB(U, top.clone().add(off), xh.clone().add(off), 0.0105, M.frame, 8);
    put(U, disc(0.016, 0.006, 8), M.frameD, xh.clone().add(off).addScaledVector(UP, 0.014), UP);
    put(U, disc(0.016, 0.006, 8), M.frameD, top.clone().add(off).addScaledVector(UP, -0.003), UP);
  }
  for (const t of [0.5]) {
    const c = top.clone().lerp(xh, t);
    for (const az of [-1, 1]) box(U, V(2 * sx + 0.026, 0.016, 0.009), M.accent, at(c, FR, (sz + 0.011) * az), UP, OUT);
    for (const ax of [-1, 1]) box(U, V(0.009, 0.016, 2 * sz + 0.03), M.accent, at(c, OUT, (sx + 0.011) * ax), UP, OUT);
  }
  // A solid core inside the struts so the upper arm reads as one limb: a tapered iron sleeve,
  // the piston riding in a slot down its front.
  { const len = top.distanceTo(xh); put(U, lathe([[0, 0], [sx * 1.05, 0], [sx * 1.12, -0.012], [sx * 0.92, -len + 0.01], [sx * 0.85, -len], [0, -len]], 12), M.frameD, top, UP); }
  const lugT = at(top, UP, -0.006, FR, sx * 1.0), lugB = at(xh, UP, 0.02, FR, sx * 1.0), ram = lugT.distanceTo(lugB), bl = ram * 0.58, DN = UP.clone().negate();
  box(U, V(0.03, 0.014, 0.022), M.frameD, lugT, UP, OUT); box(U, V(0.03, 0.014, 0.022), M.frameD, lugB, UP, OUT);
  put(U, lathe([[0, 0], [0.016, 0], [0.016, 0.008], [0.02, 0.008], [0.02, 0.016], [0.018, 0.016], [0.018, bl - 0.016], [0.02, bl - 0.016], [0.02, bl], [0.01, bl], [0, bl]], 10), M.frameD, lugT, DN);
  pipeAB(U, at(lugT, DN, bl - 0.01), lugB, 0.0085, M.piston);
  put(U, disc(0.023, 0.011, 12), M.accentL, at(lugT, DN, bl * 0.5), UP);
  tag = 'elbow';
  // Elbow: cheek plates from the crosshead round the drum, drum and axle across.
  for (const xs of [-1, 1]) {
    const px = OUT.clone().multiplyScalar(xs * hw * 0.98);
    box(U, V(0.009, dr * 1.35, dr * 2.1), M.frame, at(Er.clone().add(px), UP, dr * 0.68), UP, OUT);
    put(U, disc(dr * 1.05, 0.009, 16), M.frame, Er.clone().add(px), OUT);
    for (const az of [-1, 1]) put(U, rivet(0.0048), M.accentL, xh.clone().add(px).addScaledVector(OUT, xs * 0.0045).addScaledVector(FR, az * dr * 0.6).addScaledVector(UP, -0.02), OUT.clone().multiplyScalar(xs));
  }
  put(U, lathe([[0, -hw * 0.68], [dr * 0.85, -hw * 0.68], [dr, -hw * 0.6], [dr, hw * 0.6], [dr * 0.85, hw * 0.68], [0, hw * 0.68]], 16), M.frameD, Er, OUT);
  put(U, disc(0.0075, hw * 2.3, 10), M.piston, Er, OUT);
  tag = 'pinion';
  // The pinion on the upper arm, meshing with the forearm's big gear outside the outer cheek.
  const Rg = dr * 1.3, rp = Rg * 0.55, gx = hw * 0.98 + 0.014;
  const line = UP.clone().multiplyScalar(0.6).addScaledVector(FR, 0.8).normalize();
  const pinC = at(Er, OUT, gx, line, Rg + rp - 0.004);
  put(U, gearGeo(rp, 0.009, 8), M.accent, pinC, OUT);
  put(U, disc(0.006, 0.02, 8), M.piston, at(pinC, OUT, -0.006), OUT);
  box(U, V(0.008, 0.02, Rg + rp), M.frameD, at(Er.clone().add(pinC.clone().sub(Er).multiplyScalar(0.5)), OUT, -0.01), line, OUT);
  put(U, rivet(0.0075), M.piston, at(Er, OUT, gx + 0.008), OUT);
  tag = 'hose';
  // A hose from the cup down the outside to the crosshead.
  pipeAB(U, at(o, OUT, cupR * 0.9, UP, -cupH * 0.9, FR, -0.01), at(xh, OUT, hw * 1.05, FR, -0.01), 0.006, M.hose, 6);

  tag = 'forearm';
  // ================= forearm =================
  const L = group('lowerarm_r', E);
  const Wr = W.clone().sub(E);
  put(L, gearGeo(Rg, 0.009, 14), M.accent, at(V(), OUT, gx), OUT);                 // the big gear turns with the forearm
  box(L, V(hw * 1.7, 0.03, hd * 1.6), M.frameD, at(V(), UPf, -dr * 1.25), UPf, OUTf); // forearm lug under the drum
  const rodTop = at(V(), UPf, -dr * 1.3), rodBot = at(Wr, UPf, 0.03), rs = rff * 0.45;
  // Forearm casing: a tapered iron shell from the elbow lug to the wrist, the rods along its sides.
  { const len = rodTop.distanceTo(rodBot); put(L, lathe([[0, 0.01], [hw * 0.82, 0.01], [rff * 0.5, -0.01], [rff * 0.42, -len + 0.012], [rff * 0.5, -len], [0, -len]], 12), M.frameD, rodTop, UPf); }
  for (const az of [-1, 1]) pipeAB(L, at(rodTop, FRf, rs * az), at(rodBot, FRf, rs * az * 0.8), 0.0095, M.frame, 8);
  for (const t of [0.45]) { const c = rodTop.clone().lerp(rodBot, t); box(L, V(rff * 1.05, 0.012, rs * 2 + 0.02), M.frame, c, UPf, OUTf); }
  pipeAB(L, at(rodTop, OUTf, rff * 0.55, UPf, -0.02), at(rodBot, OUTf, rff * 0.45, UPf, 0.02), 0.0062, M.hose, 6);   // the veteran's hose
  put(L, lathe([[rff * 0.55, -0.03], [rff * 0.62, -0.012], [rff * 0.78, -0.008], [rff * 0.8, 0.008], [rff * 0.66, 0.014]], 14), M.accent, at(Wr, UPf, 0.022), UPf);
  put(L, ring(rff * 0.72, 0.004), M.accentL, at(Wr, UPf, 0.03), UPf);

  tag = 'hand';
  // ================= hand: slim iron fist, clevis-hinged fingers on the rig's finger bones =================
  const H = group('hand_r', W);
  const i1 = jm('index_01_r'), p1 = jm('pinky_01_r'), m1 = jm('middle_01_r');
  const palmY = m1.clone().sub(W), palmX = i1.clone().sub(p1);
  const palmC = W.clone().lerp(m1, 0.5).sub(W);
  box(H, V(palmX.length() + 0.012, palmY.length() * 1.05, 0.026), M.frame, palmC, palmY, palmX);
  for (const [a, b] of [[i1, p1]]) pipeAB(H, a.clone().sub(W).addScaledVector(palmX.clone().normalize(), 0.008), b.clone().sub(W).addScaledVector(palmX.clone().normalize(), -0.008), 0.0085, M.accentL, 10); // knuckle bar
  // Tendons along the back of the hand.
  const hx = palmX.clone().normalize(), hy = palmY.clone().normalize(), hn = hx.clone().cross(hy).normalize();
  const fingers = ['index', 'middle', 'ring', 'pinky'];
  for (const f of fingers) {
    const b1 = jm(f + '_01_r').sub(W);
    pipeAB(H, at(V(), hn, 0.012, hx, b1.dot(hx) * 0.4), at(b1, hn, 0.012), 0.0028, M.frameD, 5);
  }
  for (const f of [...fingers, 'thumb']) {
    for (const k of ['01', '02', '03']) {
      const bn = `${f}_${k}_r`, nx = k === '03' ? `${f}_04_leaf_r` : `${f}_0${+k + 1}_r`;
      if (!bones[bn] || !bones[nx]) continue;
      const a = jm(bn), b = jm(nx), seg = b.clone().sub(a), g = group(bn, a);
      const r = f === 'thumb' ? 0.0072 : 0.0062;
      // the link: a slim bar from this joint to the next, a hinge pin across at its root
      box(g, V(r * 1.7, seg.length() * (k === '03' ? 1.0 : 0.96), r * 1.7), M.frame, seg.clone().multiplyScalar(0.5), seg, hx);
      put(g, disc(r * 0.75, r * 2.6, 8), M.accentL, V(), hx);
    }
  }
  return { parts: [U, L, H] };
}
