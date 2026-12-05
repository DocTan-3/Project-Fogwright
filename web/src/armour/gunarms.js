// Steampunk gun arms for the left-arm slot. Each style replaces the flesh arm, hand included: a bracer on the forearm
// fused to a barrel that carries on past the wrist. Everything is rigid on the forearm bone (parts in bind pose, metres).
// Look: grimy dark iron, tarnished brass, rivets, coiled hoses, perforated vent plates (mood photo from Doc Tan, 2026-12-05).
import { rigidMat } from './paint.js';
import { mountPoints, buildSocketArm } from './armL.js';

function kit(ctx) {
  const { THREE, attach, bu } = ctx, M = mountPoints('l', ctx), Y = new THREE.Vector3(0, 1, 0);
  const mat = { iron: rigidMat(0x6d6a63, 'cloth'), dark: rigidMat(0x474440, 'cloth'), brass: rigidMat(0x7d6531, 'cloth'), brassL: rigidMat(0x927848, 'cloth'), hose: rigidMat(0x55514b, 'cloth'), black: rigidMat(0x151413, 'cloth'), glow: rigidMat(0x9a5a22) };
  const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // Frame of the forearm in bind pose: a = along (elbow to wrist and on), s = outward-up side, f = front.
  const a = M.axis.clone(), f0 = v(0, 0, 1), s = f0.clone().cross(a).normalize(), f = a.clone().cross(s).normalize();
  const G = new THREE.Group(); G.userData.rigid = 'gun arm';
  const at = (...t) => { const p = M.bind.elbow.clone(); for (let i = 0; i < t.length; i += 2) p.addScaledVector(t[i], t[i + 1]); return p; };
  const put = (geo, m, pos, axis = a, up = null) => {
    const o = new THREE.Mesh(geo, m); o.castShadow = true; o.position.copy(pos);
    const y = axis.clone().normalize();
    if (up) { const x = up.clone().addScaledVector(y, -up.dot(y)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }
    else o.quaternion.setFromUnitVectors(Y, y);
    G.add(o); return o;
  };
  const cyl = (r0, r1, len, m, base, axis = a, seg = 14) => put(new THREE.CylinderGeometry(r1, r0, len, seg), m, base.clone().addScaledVector(axis, len / 2), axis);
  const ring = (R, r, m, pos, axis = a) => put(new THREE.TorusGeometry(R, r, 6, 20).rotateX(Math.PI / 2), m, pos, axis);
  const rivets = (R, n, m, pos, axis, r = 0.0055, ph = 0) => {
    const x = s.clone(), y = f.clone();
    for (let i = 0; i < n; i++) { const t = ph + (i / n) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); put(new THREE.SphereGeometry(r, 6, 4), m, pos.clone().addScaledVector(d, R), d); }
  };
  // A coil spring hose along a path (list of points), `turns` coils of radius R round it.
  const spring = (pts, R, turns, r = 0.0085) => {
    const base = new THREE.CatmullRomCurve3(pts), P = [], N = Math.round(turns * 12);
    for (let i = 0; i <= N; i++) {
      const t = i / N, c = base.getPoint(t), tg = base.getTangent(t), nx = tg.clone().cross(v(0, 1, 0.3)).normalize(), ny = tg.clone().cross(nx).normalize(), ph = t * turns * Math.PI * 2;
      P.push(c.addScaledVector(nx, Math.cos(ph) * R).addScaledVector(ny, Math.sin(ph) * R));
    }
    const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), N * 2, r, 5), mat.hose); o.castShadow = true; G.add(o); return o;
  };
  const vent = (R, pos, axis) => { // brass perforated disc facing `axis`
    put(new THREE.CylinderGeometry(R, R, 0.016, 24), mat.brass, pos, axis);
    ring(R, 0.007, mat.brassL, pos.clone().addScaledVector(axis, 0.006), axis);
    const holes = [[0, 0]]; for (const [rr, n] of [[0.32, 6], [0.62, 12]]) for (let i = 0; i < n; i++) holes.push([rr * Math.cos((i / n) * Math.PI * 2), rr * Math.sin((i / n) * Math.PI * 2)]);
    const x = a.clone().cross(axis).normalize(), y = axis.clone().cross(x).normalize();
    for (const [hx, hy] of holes) put(new THREE.CylinderGeometry(R * 0.075, R * 0.075, 0.004, 8), mat.black, pos.clone().addScaledVector(axis, 0.0085).addScaledVector(x, hx * R * 0.85).addScaledVector(y, hy * R * 0.85), axis);
  };
  return { THREE, M, mat, a, s, f, v, at, put, cyl, ring, rivets, spring, vent, G, attach, bu };
}

// ---- 1. Cannon bracer (the mood photo): riveted forearm bracer, perforated vent disc, coiled hoses, long barrel -------------
function cannon(ctx) {
  buildSocketArm(ctx, false);
  const k = kit(ctx), { THREE, M, mat, a, s, f, at, cyl, ring, rivets, put, spring, vent, v } = k;
  const Lf = M.bind.elbow.distanceTo(M.bind.wrist), base = at(a, 0.02);
  cyl(0.062, 0.062, Lf - 0.02, mat.iron, base);                                   // forearm bracer
  for (const t of [0.02, 0.5 * Lf, Lf - 0.04]) { ring(0.064, 0.01, mat.dark, at(a, t)); rivets(0.066, 12, mat.brassL, at(a, t), a); }
  put(new THREE.BoxGeometry(0.16, 0.012, 0.1), mat.brass, at(a, 0.5 * Lf, s, 0.064), a, s); // brass perforated panel on the outer side
  const ch = at(a, Lf);                                                           // chamber starts at the wrist
  cyl(0.078, 0.078, 0.16, mat.dark, ch);                                          // fat chamber
  for (const t of [0, 0.075, 0.155]) { ring(0.08, 0.011, mat.brass, ch.clone().addScaledVector(a, t)); rivets(0.082, 14, mat.brassL, ch.clone().addScaledVector(a, t), a, 0.005); }
  vent(0.088, ch.clone().addScaledVector(a, 0.08).addScaledVector(s, 0.1), s);   // vent disc on the outer side
  cyl(0.042, 0.036, 0.3, mat.iron, ch.clone().addScaledVector(a, 0.16));          // long barrel
  for (let i = 0; i < 4; i++) ring(0.046, 0.008, mat.dark, ch.clone().addScaledVector(a, 0.2 + i * 0.065));
  const mz = ch.clone().addScaledVector(a, 0.46);
  put(new THREE.BoxGeometry(0.1, 0.085, 0.11), mat.dark, mz.clone().addScaledVector(a, 0.04), a, s); // muzzle block
  put(new THREE.BoxGeometry(0.02, 0.012, 0.06), mat.black, mz.clone().addScaledVector(a, 0.05).addScaledVector(s, 0.036), a, s);
  cyl(0.016, 0.016, 0.03, mat.black, mz.clone().addScaledVector(a, 0.09));        // bore
  // Coiled hoses: one over the top, one looping under to the vent disc, plus a magazine box under the bracer.
  spring([at(a, 0.07, s, 0.06), at(a, 0.14, s, 0.085), at(a, Lf + 0.04, s, 0.095), at(a, Lf + 0.1, s, 0.07)], 0.018, 8);
  spring([at(a, Lf * 0.85, s, -0.045, f, 0.035), at(a, Lf * 0.7, s, -0.1, f, 0.06), at(a, Lf * 0.4, s, -0.13, f, 0.06), at(a, Lf * 0.1, s, -0.09, f, 0.04)], 0.016, 9);
  put(new THREE.BoxGeometry(0.1, 0.05, 0.07), mat.black, at(a, Lf * 0.7, s, -0.065), a, s);
  return k.G;
}


// ---- 2. Scatter bell: a short flared bell mouth over a cluster of barrels, a big boiler drum on the forearm -------------------
function scatter(ctx) {
  buildSocketArm(ctx, false);
  const k = kit(ctx), { THREE, M, mat, a, s, f, at, cyl, ring, rivets, put, spring, v } = k;
  const Lf = M.bind.elbow.distanceTo(M.bind.wrist), base = at(a, 0.02);
  cyl(0.06, 0.06, Lf - 0.02, mat.iron, base);                                     // forearm bracer
  for (const t of [0.02, Lf - 0.04]) { ring(0.062, 0.01, mat.dark, at(a, t)); rivets(0.064, 12, mat.brassL, at(a, t), a); }
  // Boiler drum strapped along the outside of the forearm: banded, with a brass dome end and a gauge.
  const dr = 0.05, dc = at(a, 0.04, s, 0.085);
  cyl(dr, dr, Lf - 0.04, mat.dark, dc);
  for (const t of [0.0, 0.5 * (Lf - 0.04), Lf - 0.05]) { ring(dr + 0.004, 0.007, mat.brass, dc.clone().addScaledVector(a, t)); }
  put(new THREE.SphereGeometry(dr, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.brass, dc.clone().addScaledVector(a, Lf - 0.04), a);
  put(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 16), mat.brassL, dc.clone().addScaledVector(a, 0.12).addScaledVector(s, dr + 0.006), s); // gauge
  put(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 16), mat.black, dc.clone().addScaledVector(a, 0.12).addScaledVector(s, dr + 0.014), s);
  // Barrel cluster past the wrist: a ring of five short barrels inside a flaring bell.
  const w = at(a, Lf);
  cyl(0.07, 0.07, 0.08, mat.dark, w); ring(0.072, 0.01, mat.brass, w); ring(0.072, 0.01, mat.brass, w.clone().addScaledVector(a, 0.08)); rivets(0.074, 14, mat.brassL, w.clone().addScaledVector(a, 0.08), a);
  const bell = new THREE.LatheGeometry([[0.06, 0], [0.075, 0.05], [0.1, 0.11], [0.115, 0.15], [0.11, 0.155], [0.095, 0.11], [0.07, 0.05], [0.052, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  put(bell, mat.iron, w.clone().addScaledVector(a, 0.08), a);
  ring(0.113, 0.009, mat.brass, w.clone().addScaledVector(a, 0.235)); rivets(0.116, 16, mat.brassL, w.clone().addScaledVector(a, 0.235), a, 0.005);
  const x = s.clone(), y = f.clone();
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2, o = x.clone().multiplyScalar(Math.cos(t) * 0.052).addScaledVector(y, Math.sin(t) * 0.052), p = w.clone().addScaledVector(a, 0.08).add(o);
    cyl(0.021, 0.021, 0.15, mat.black, p); cyl(0.027, 0.027, 0.1, mat.iron, p.clone().addScaledVector(a, 0.0)); ring(0.027, 0.005, mat.brass, p.clone().addScaledVector(a, 0.1));
  }
  cyl(0.02, 0.02, 0.15, mat.black, w.clone().addScaledVector(a, 0.08));          // centre barrel
  spring([at(a, Lf - 0.02, s, 0.1), at(a, Lf + 0.03, s, 0.12), at(a, Lf + 0.07, s, 0.085), at(a, Lf + 0.09, s, 0.06)], 0.014, 6);
  spring([at(a, 0.1, s, 0.1), at(a, 0.12, s, 0.01, f, 0.09), at(a, 0.2, f, 0.09, s, -0.03)], 0.014, 5);
  return k.G;
}

// ---- 3. Rotary: a spinning bundle of six barrels on a crank housing, fed from a boiler tank and an ammo belt box --------------
function rotary(ctx) {
  buildSocketArm(ctx, false);
  const k = kit(ctx), { THREE, M, mat, a, s, f, at, cyl, ring, rivets, put, spring, G } = k;
  const Lf = M.bind.elbow.distanceTo(M.bind.wrist), base = at(a, 0.02);
  cyl(0.058, 0.058, Lf - 0.02, mat.iron, base);
  for (const t of [0.02, 0.55 * Lf, Lf - 0.04]) { ring(0.06, 0.009, mat.dark, at(a, t)); rivets(0.062, 10, mat.brassL, at(a, t), a); }
  // Gear housing at the wrist with a brass drive gear on the outer side.
  const h = at(a, Lf);
  cyl(0.075, 0.075, 0.12, mat.dark, h); ring(0.077, 0.01, mat.brass, h); ring(0.077, 0.01, mat.brass, h.clone().addScaledVector(a, 0.12)); rivets(0.079, 14, mat.brassL, h.clone().addScaledVector(a, 0.12), a);
  const gear = new THREE.CylinderGeometry(0.058, 0.058, 0.016, 16);
  put(gear, mat.brass, h.clone().addScaledVector(a, 0.06).addScaledVector(s, 0.088), s);
  for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, d = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); put(new THREE.BoxGeometry(0.014, 0.016, 0.012), mat.brass, h.clone().addScaledVector(a, 0.06).addScaledVector(s, 0.088).addScaledVector(d, 0.06), s, d); }
  put(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), mat.dark, h.clone().addScaledVector(a, 0.06).addScaledVector(s, 0.1), s);
  // The spinning barrel bundle: its own group so it can turn about the bore axis (G.userData.spin).
  const rot = new THREE.Group(), c = h.clone().addScaledVector(a, 0.12);
  rot.position.copy(c); rot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().normalize());
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.position.set(x, y, z); rot.add(o); return o; };
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), mat.dark, 0, 0.18, 0);                               // hub
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2, x = Math.cos(t) * 0.05, z = Math.sin(t) * 0.05;
    add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.36, 8), mat.iron, x, 0.18, z);
    add(new THREE.CylinderGeometry(0.019, 0.019, 0.02, 8), mat.black, x, 0.355, z); }
  for (const y of [0.02, 0.2, 0.35]) { const o = add(new THREE.TorusGeometry(0.056, 0.0095, 6, 20).rotateX(Math.PI / 2), y === 0.02 ? mat.dark : mat.brass, 0, y, 0); }
  add(new THREE.CylinderGeometry(0.066, 0.066, 0.02, 18), mat.dark, 0, 0.0, 0);
  G.add(rot); G.userData.spin = rot;
  // Boiler tank on the upper side of the forearm, hose to the housing, ammo box below.
  const tc = at(a, 0.04, s, 0.1);
  cyl(0.06, 0.06, Lf * 0.8, mat.dark, tc);
  put(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.brass, tc.clone().addScaledVector(a, Lf * 0.8), a);
  put(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.brass, tc, a.clone().negate());
  for (const t of [0.2, 0.5, 0.78]) ring(0.063, 0.008, mat.brass, tc.clone().addScaledVector(a, t * Lf));
  put(new THREE.CylinderGeometry(0.014, 0.018, 0.04, 10), mat.brassL, tc.clone().addScaledVector(a, Lf * 0.4).addScaledVector(s, 0.07), s); // safety valve
  spring([tc.clone().addScaledVector(a, Lf * 0.8).addScaledVector(s, 0.01), at(a, Lf + 0.02, s, 0.12), at(a, Lf + 0.05, s, 0.12), h.clone().addScaledVector(a, 0.07).addScaledVector(s, 0.03).addScaledVector(f, 0.07)], 0.014, 7);
  put(new THREE.BoxGeometry(0.1, 0.07, 0.09), mat.black, at(a, Lf * 0.55, s, -0.08), a, s);
  spring([at(a, Lf * 0.55, s, -0.08, f, 0.0), at(a, Lf * 0.8, s, -0.13, f, 0.09), at(a, Lf + 0.04, s, -0.05, f, 0.08)], 0.011, 8);
  return G;
}

// ---- 4. Lobber (v3): a banded plate bracer carrying a stubby mortar tube on a round breech, shells racked down the side ----------
function lobber(ctx) {
  buildSocketArm(ctx, false);
  const k = kit(ctx), { THREE, M, mat, a, s, f, at, cyl, ring, rivets, put, spring, G } = k;
  const Lf = M.bind.elbow.distanceTo(M.bind.wrist);
  // Forearm of overlapping riveted plate bands, each a little wider than the last toward the wrist.
  const n = 6, seg = (Lf - 0.03) / n;
  for (let i = 0; i < n; i++) {
    const r = 0.056 + i * 0.004, p = at(a, 0.03 + i * seg);
    cyl(r, r, seg * 1.15, i % 2 ? mat.iron : mat.dark, p);
    ring(r + 0.002, 0.006, i % 2 ? mat.brass : mat.dark, p.clone().addScaledVector(a, seg * 1.12)); if (i % 2) rivets(r + 0.004, 10, mat.brassL, p.clone().addScaledVector(a, seg * 0.55), a, 0.0045, i * 0.26);
  }
  // Round breech: a heavy sphere at the wrist banded in brass, with a pressure cap pointing back at the elbow.
  const w = at(a, Lf + 0.05);
  put(new THREE.SphereGeometry(0.088, 18, 12), mat.dark, w, a);
  ring(0.089, 0.012, mat.brass, w, a); ring(0.072, 0.01, mat.brass, w.clone().addScaledVector(a, 0.052), a); ring(0.072, 0.01, mat.brass, w.clone().addScaledVector(a, -0.052), a);
  rivets(0.09, 14, mat.brassL, w, a, 0.0065);
  put(new THREE.SphereGeometry(0.035, 12, 8), mat.brass, w.clone().addScaledVector(a, -0.085), a);
  // Mortar tube: thick-walled, set into the top of the breech and leaning forward, brass flange bands, a clean rim.
  const up = s.clone().multiplyScalar(0.8).addScaledVector(a, 0.6).normalize(), tb = w.clone().addScaledVector(s, 0.05);
  cyl(0.072, 0.058, 0.07, mat.dark, tb, up);
  cyl(0.058, 0.058, 0.15, mat.iron, tb.clone().addScaledVector(up, 0.07), up);
  ring(0.075, 0.012, mat.brass, tb.clone().addScaledVector(up, 0.07), up);
  ring(0.062, 0.009, mat.dark, tb.clone().addScaledVector(up, 0.15), up);
  cyl(0.058, 0.072, 0.05, mat.dark, tb.clone().addScaledVector(up, 0.22), up);                               // thickened lip
  ring(0.074, 0.013, mat.brass, tb.clone().addScaledVector(up, 0.27), up);
  put(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 18), mat.black, tb.clone().addScaledVector(up, 0.255), up);   // dark bore inside the lip
  put(new THREE.ConeGeometry(0.04, 0.07, 12), mat.brassL, tb.clone().addScaledVector(up, 0.262), up);          // shell nose in the bore
  // Pressure gauge on the tube base.
  const gp = tb.clone().addScaledVector(up, 0.045).addScaledVector(f, 0.06);
  put(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 16), mat.brassL, gp, f); put(new THREE.CylinderGeometry(0.023, 0.023, 0.004, 16), mat.black, gp.clone().addScaledVector(f, 0.008), f);
  // Shell rack: three shells lying along the forearm, brass bodies with dark noses, held by two iron straps.
  for (let i = 0; i < 3; i++) {
    const o = s.clone().multiplyScalar(0.012 + i * 0.044).addScaledVector(f, 0.088 + (i === 1 ? 0.004 : 0)), p = at(a, 0.07).add(o);
    cyl(0.02, 0.02, 0.14, mat.brass, p); put(new THREE.ConeGeometry(0.02, 0.035, 10), mat.dark, p.clone().addScaledVector(a, 0.155), a); ring(0.021, 0.004, mat.brassL, p.clone().addScaledVector(a, 0.02), a);
  }
  for (const t of [0.09, 0.19]) put(new THREE.BoxGeometry(0.014, 0.16, 0.024), mat.iron, at(a, t, s, 0.056, f, 0.092), a, s);
  // Hoses: breech to a small tank under the forearm, and a loop up to the gauge.
  put(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 12), mat.dark, at(a, Lf * 0.55, s, -0.07, f, -0.03), a); ring(0.034, 0.006, mat.brass, at(a, Lf * 0.55 - 0.05, s, -0.07, f, -0.03), a); ring(0.034, 0.006, mat.brass, at(a, Lf * 0.55 + 0.05, s, -0.07, f, -0.03), a);
  spring([at(a, Lf * 0.55 + 0.06, s, -0.07, f, -0.03), at(a, Lf + 0.02, s, -0.08, f, 0.02), w.clone().addScaledVector(s, -0.05).addScaledVector(f, 0.05)], 0.014, 6);
  spring([gp.clone().addScaledVector(f, 0.015), at(a, Lf - 0.02, s, 0.09, f, 0.08), at(a, Lf * 0.7, s, 0.1, f, 0.03), at(a, Lf * 0.55, s, 0.08)], 0.012, 8);
  return G;
}

export const GUN_ARMS = {
  scatter: (ctx) => { const G = scatter(ctx); const M = mountPoints('l', ctx); ctx.attach(M.bones.elbow, G, ctx.bu(0, 0, 0)); },
  rotary: (ctx) => { const G = rotary(ctx); const M = mountPoints('l', ctx); ctx.attach(M.bones.elbow, G, ctx.bu(0, 0, 0)); },
  lobber: (ctx) => { const G = lobber(ctx); const M = mountPoints('l', ctx); ctx.attach(M.bones.elbow, G, ctx.bu(0, 0, 0)); },
  cannon: (ctx) => { const G = cannon(ctx); const { attach, bu } = ctx; const M = mountPoints('l', ctx); attach(M.bones.elbow, G, bu(0, 0, 0));},
};
