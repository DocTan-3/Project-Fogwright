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

export const GUN_ARMS = {
  cannon: (ctx) => { const G = cannon(ctx); const { attach, bu } = ctx; const M = mountPoints('l', ctx); attach(M.bones.elbow, G, bu(0, 0, 0));},
};
