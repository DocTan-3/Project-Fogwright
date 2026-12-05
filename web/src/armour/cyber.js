// Rough cybernetic mock-up for the posture test (placeholders, not final parts):
//  - piston leg on the right: knee gear, a thigh-to-shin piston that follows the knee each frame,
//    a riveted shin plate and an ankle gear
//  - tool belt load: hammer, wrench, injector holster and a smoke bomb, on top of the belt pouches
//  - two back arms on a frame across the upper back
// Every part is a rigid mesh on a bone, so the clipping check sees all of it.
import { rigidMat } from './paint.js';

export const cyberCfg = {};
window.__cyberCfg = cyberCfg; // tuning from the console
export function addMockCyber({ THREE, B, body, bones, attach, clearance, bu, outer }) {
  const cfg = cyberCfg;
  const iron = rigidMat(0x9a958a), brass = rigidMat(0xc49a4e), dark = rigidMat(0x55524c), leather = rigidMat(0x3e2a1c, 'cloth'), wood = rigidMat(0x5a3e26, 'cloth');
  const jm = (bone) => B.jm[body.skeleton.bones.indexOf(bone)];
  const Y = new THREE.Vector3(0, 1, 0);
  const updaters = [];
  const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.rigid = name; return m; };
  // Cylinder from a to b (local metres).
  const rod = (a, b, r, mat, name) => {
    const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(r, r, 1, 10), mat, name);
    m.scale.y = d.length(); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, d.normalize());
    return m;
  };
  const gear = (r, t, teeth, mat, name) => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(r, r, t, 18), mat, name));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2, tooth = mesh(new THREE.BoxGeometry(r * 0.28, t, r * 0.22), mat, name);
      tooth.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); tooth.rotation.y = -a; g.add(tooth);
    }
    g.add(mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, t * 1.6, 10), dark, name));
    return g;
  };
  // ---- piston leg (right leg; set ANG to swing the strut from the outer side toward the back) ----
  {
    const ANG = cfg.pistonAng ?? 1.0, STAND = cfg.pistonStand ?? 0.03;
    const knee = jm(bones.calf_r), hip = jm(bones.thigh_r), ankle = jm(bones.foot_r);
    // Direction out of the leg: outer side (-X for the right leg) turned toward the back (-Z).
    const toDir = (a) => new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a));
    const DIR = toDir(ANG), SIDE = toDir(cfg.sideAng ?? 0.15);
    const spot = (region, y, j, stand, dir = DIR) => {
      let r = 0;
      for (let i = 0; i < B.n; i++) {
        if (B.region[i] !== region || B.side[i] !== -1) continue;
        const py = B.m[i * 3 + 1]; if (Math.abs(py - y) > 0.035) continue;
        const o = outer[B.weld[i]];
        const x = B.m[i * 3] + B.normal[i * 3] * o - j.x, z = B.m[i * 3 + 2] + B.normal[i * 3 + 2] * o - j.z;
        const l = Math.hypot(x, z); if (l < 1e-6 || (x * dir.x + z * dir.z) / l < 0.9) continue;
        r = Math.max(r, x * dir.x + z * dir.z);
      }
      return new THREE.Vector3(j.x + dir.x * (r + stand), y, j.z + dir.z * (r + stand));
    };
    // Bone axis lerp for the centre line at a height.
    const axis = (a, b, y) => a.clone().lerp(b, (y - a.y) / (b.y - a.y));
    const face = (g, dir = SIDE) => { g.lookAt(dir); return g; };
    // Knee gear, axis out of the leg.
    const kp = spot(8, knee.y, knee, cfg.kgStand ?? 0.026, SIDE);
    const kg = gear(0.036, 0.02, 10, brass, 'knee gear'); kg.rotation.x = Math.PI / 2; attach(bones.calf_r, face(new THREE.Group().add(kg)), bu(kp.x, kp.y, kp.z));
    // Shin plate with rivets and an ankle gear.
    const sy0 = ankle.y + 0.1, sy1 = knee.y - 0.08, sm = (sy0 + sy1) / 2;
    const sp = spot(8, sm, axis(knee, ankle, sm), 0.016, SIDE);
    const plate = new THREE.Group();
    plate.add(mesh(new THREE.BoxGeometry(0.05, sy1 - sy0, 0.014), iron, 'shin plate'));
    for (const t of [-0.4, 0, 0.4]) { const rv = mesh(new THREE.SphereGeometry(0.006, 6, 4), brass, 'shin plate'); rv.position.set(0, t * (sy1 - sy0), 0.008); plate.add(rv); }
    attach(bones.calf_r, face(plate), bu(sp.x, sp.y, sp.z));
    const ap = spot(8, ankle.y + 0.07, axis(knee, ankle, ankle.y + 0.07), 0.014, SIDE);
    const ag = gear(0.026, 0.014, 7, brass, 'ankle gear'); ag.rotation.x = Math.PI / 2; attach(bones.calf_r, face(new THREE.Group().add(ag)), bu(ap.x, ap.y, ap.z));
    // Piston: housing on the thigh, ram reaching the shin; re-aimed every frame.
    const ty = hip.y - (hip.y - knee.y) * 0.4, tp = spot(7, ty, axis(hip, knee, ty), STAND);
    const top = new THREE.Group(); attach(bones.thigh_r, top, bu(tp.x, tp.y, tp.z));
    const ey = knee.y - (cfg.ramDrop ?? 0.13), ep = spot(8, ey, axis(knee, ankle, ey), STAND);
    const end = new THREE.Object3D(); attach(bones.calf_r, end, bu(ep.x, ep.y, ep.z));
    const name = 'piston';
    const housing = rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1, 0), 0.024, iron, name);
    const ram = rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1, 0), 0.013, rigidMat(0xc8c4b8), name);
    const cap = mesh(new THREE.SphereGeometry(0.026, 10, 6), brass, name);
    top.add(housing, ram, cap);
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    updaters.push(() => {
      end.getWorldPosition(p); top.worldToLocal(p);
      const len = p.length(); d.copy(p).normalize();
      const hl = Math.min(0.15, len * 0.62);
      housing.scale.y = hl; housing.position.copy(d).multiplyScalar(hl / 2); housing.quaternion.setFromUnitVectors(Y, d);
      ram.scale.y = len - hl * 0.6; ram.position.copy(d).multiplyScalar(hl * 0.6 + (len - hl * 0.6) / 2); ram.quaternion.setFromUnitVectors(Y, d);
    });
  }

  // ---- tool belt load (on the hips, sides and back, clear of the thighs' swing) ----
  {
    const y = B.beltY * B.unit, cz = B.jm[1].z;
    const at = (ang, drop, extra = 0) => {
      const d = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
      const r = clearance(d.x, d.z, y - 0.05, y + 0.03, outer);
      return { p: bu(d.x * (r + extra), y - drop, cz + d.z * (r + extra)), d };
    };
    // The two belt-tool sockets (consumables, a small stack each) at the back of the hips, the warp pouch
    // (brass-clasp satchel, blue light at the seams) on the right hip.
    { const name = 'tonic injectors', { p, d } = at(cfg.injA ?? 2.2, cfg.injD ?? -0.045, 0.02), g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.07, 0.05, 0.025), leather, name));
      for (const x of [-0.022, 0, 0.022]) g.add(rod(new THREE.Vector3(x, 0.02, 0), new THREE.Vector3(x, 0.065, 0), 0.008, rigidMat(0x6a9a8a), name));
      g.lookAt(d); attach(bones.pelvis, g, p); }
    { const name = 'smoke bombs', { p, d } = at(cfg.smA ?? 2.8, cfg.smD ?? -0.035, 0.028), g = new THREE.Group();
      for (const x of [-0.028, 0.028]) {
        const b = mesh(new THREE.SphereGeometry(0.025, 10, 8), dark, name); b.position.x = x; g.add(b);
        g.add(rod(new THREE.Vector3(x, 0.02, 0), new THREE.Vector3(x, 0.042, 0), 0.004, brass, name));
      }
      g.lookAt(d); attach(bones.pelvis, g, p); }
    { const name = 'warp pouch', { p, d } = at(cfg.wpA ?? -2.45, cfg.wpD ?? -0.025, 0.03), g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.085, 0.085, 0.05), leather, name));
      const clasp = mesh(new THREE.BoxGeometry(0.03, 0.04, 0.008), brass, name); clasp.position.set(0, 0.0, 0.027); g.add(clasp);
      const glow = mesh(new THREE.BoxGeometry(0.087, 0.006, 0.052), new THREE.MeshBasicMaterial({ color: 0x5aa8ff }), name); glow.position.y = 0.03; g.add(glow);
      g.position.y = -0.02; const w = new THREE.Group(); w.add(g); w.lookAt(d); attach(bones.pelvis, w, p); }
  }

  // ---- back arms on a frame across the upper back ----
  {
    const s3 = jm(bones.spine_03), name = 'back arms';
    const yb = s3.y + 0.04;
    const rb = clearance(0, -1, yb - 0.06, yb + 0.06, outer, 0.3);
    const cz = B.jm[1].z;
    const base = bu(0, yb, cz - rb - (cfg.backStand ?? 0.04));
    const frame = new THREE.Group();
    frame.add(mesh(new THREE.BoxGeometry(0.2, 0.12, 0.035), iron, name));
    for (const s of [-1, 1]) {
      const sh = new THREE.Vector3(s * 0.08, 0.03, -0.03);
      const g = gear(0.045, 0.026, 9, brass, name); g.rotation.x = Math.PI / 2; g.position.copy(sh); frame.add(g);
      // Upper segment up and out, elbow behind and above the shoulder, forearm folded forward.
      const el = sh.clone().add(new THREE.Vector3(s * 0.1, 0.24, -0.14));
      const tip = el.clone().add(new THREE.Vector3(s * 0.07, 0.1, 0.13));
      frame.add(rod(sh, el, 0.026, iron, name), rod(el, tip, 0.02, iron, name));
      // Hydraulic line along the upper segment.
      frame.add(rod(sh.clone().add(new THREE.Vector3(0, 0.02, 0.03)), el.clone().add(new THREE.Vector3(0, -0.02, 0.03)), 0.007, brass, name));
      const eg = gear(0.032, 0.024, 8, brass, name); eg.position.copy(el); eg.rotation.z = Math.PI / 2; frame.add(eg);
      // Three-finger claw.
      for (const a of [0, 2.1, 4.2]) {
        const o = new THREE.Vector3(Math.cos(a) * 0.014, Math.sin(a) * 0.014, 0);
        frame.add(rod(tip.clone().add(o), tip.clone().add(o.multiplyScalar(2.2)).add(new THREE.Vector3(0, 0, 0.05)), 0.008, dark, name));
      }
    }
    attach(bones.spine_03, frame, base);
  }

  return { update() { for (const u of updaters) u(); } };
}
