// Rigid detail that sits on top of the cut-and-pushed shells: pauldrons, cops, gorget, crest, bandolier.
// Built in the T-pose bind space (arms along X, left = +X) and attached to the bone they ride on, so they
// follow every clip. Called from armour.js each rebuild, after the shells are placed.
import { rigidMat } from './paint.js';
import { mats } from '../models/parts.js';

export function addDetails(ctx) {
  const { THREE, B, bones, attach, bu, clearance, outer, state } = ctx;
  const MM = mats(), iron = MM.darkSteel.clone(), dark = MM.iron.clone(), brass = MM.brass.clone(), leather = rigidMat(0x3e2a1c, 'cloth'), strapM = rigidMat(0x2e2016, 'cloth');
  iron.color.setHex(0x6c7076); dark.color.setHex(0x4e4c4a); brass.color.setHex(0x7a6030);
  for (const m of [iron, dark, brass, leather, strapM]) m.side = THREE.DoubleSide;
  const sh = (s) => B.jm[s > 0 ? 8 : 32], el = (s) => B.jm[s > 0 ? 9 : 33];
  const up = (b, o, _unused, p) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.userData.rigid = o.userData.rigid; } }); return attach(b, o, bu(p.x, p.y, p.z)); };
  const name = (o, n) => { o.userData.rigid = n; return o; };

  // Dome pauldron: a hemisphere over the shoulder, tilted out along the arm, with n overlapping half-lames running down the arm.
  function pauldron(s, r, lames, mat) {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat); dome.scale.set(1.2, 0.8, 1.1); dome.rotation.z = -s * 0.5; g.add(dome);
    for (let i = 0; i < lames; i++) {
      const rr = r * (0.97 - i * 0.07), l = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * 0.97, 0.052, 10, 1, true, -Math.PI / 2 - 0.15, Math.PI + 0.3), mat);
      l.rotation.z = Math.PI / 2; l.position.set(s * (0.075 + i * 0.045), -0.01 - i * 0.004, 0); g.add(l);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.004, 4, 12, Math.PI + 0.3), brass); edge.rotation.set(0, Math.PI / 2, 0); edge.position.copy(l.position); edge.position.x += s * 0.026; edge.rotation.z = -Math.PI / 2 - 0.15; g.add(edge); edge.visible = false;
    }
    // Rivets along the dome crown.
    for (let i = -1; i <= 1; i++) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.007, 5, 3), brass); rv.position.set(s * 0.01 + i * 0.0, 0.08 * Math.cos(i * 0.7) * 0.92, i * 0.07); g.add(rv); }
    return g;
  }
  for (const s of [-1, 1]) {
    const bone = bones[s > 0 ? 'upperarm_l' : 'upperarm_r'], p = sh(s);
    if (state.chest === 'heavy') {
      const g = pauldron(s, 0.112, 3, iron); name(g, 'pauldron'); up(bone, g, null, { x: p.x + s * 0.02, y: p.y + 0.015, z: p.z });
      // Couter: elbow cop with a rim, riding on the forearm bone.
      const e = el(s), c = new THREE.Group(), cop = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), iron);
      cop.rotation.x = -Math.PI / 2 + 0.3; cop.scale.set(1, 0.7, 1); c.add(cop);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.006, 4, 12), brass); rim.rotation.x = -Math.PI / 2 + 0.3; rim.position.set(0, 0.0, 0.0); c.add(rim);
      name(c, 'couter'); c.position.set(0, 0, 0); up(bones[s > 0 ? 'lowerarm_l' : 'lowerarm_r'], c, null, { x: e.x, y: e.y + 0.03, z: e.z - 0.05 });
    } else if (state.chest === 'medium') {
      const g = pauldron(s, 0.085, 2, dark); name(g, 'shoulder cop'); up(bone, g, null, { x: p.x + s * 0.015, y: p.y + 0.012, z: p.z });
      // Strap and buckle across the cop.
    } else if (state.chest === 'light') {
      // Rolled leather shoulder pad.
      const pad = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 5, 12, Math.PI * 1.2), leather); pad.rotation.set(Math.PI / 2, 0, s > 0 ? -0.5 : Math.PI + 0.5 - 0.2);
      const g = new THREE.Group(); g.add(pad); pad.rotation.set(0, Math.PI / 2, 0); name(g, 'shoulder pad'); g.rotation.z = -s * 0.4;
      up(bone, g, null, { x: p.x + s * 0.02, y: p.y + 0.005, z: p.z });
    }
  }
  // Neck: gorget (heavy) or mail collar (medium).
  const nk = B.jm[5];
  if (state.chest === 'heavy') {
    for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.088 - i * 0.012, 0.014, 5, 14), iron); t.rotation.x = Math.PI / 2; t.scale.set(1, 1.15, 1); name(t, 'gorget'); up(bones.spine_03, t, null, { x: 0, y: nk.y - 0.015 + i * 0.026, z: nk.z - 0.01 }); }
  } else if (state.chest === 'medium') {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 5, 14), dark); t.rotation.x = Math.PI / 2; t.scale.set(1, 1.1, 0.8); name(t, 'mail collar'); up(bones.spine_03, t, null, { x: 0, y: nk.y - 0.005, z: nk.z - 0.01 });
  }
  // Helmet crest ridge (heavy sallet) and a studded brow band (medium cap).
  const top = B.headBox.max.y * B.unit, hc = B.headC;
  if (state.helmet === 'heavy') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.03, 0.2), iron); name(crest, 'crest'); crest.rotation.x = 0.1;
    up(bones.Head, crest, null, { x: 0, y: top + 0.012, z: hc.z - 0.015 });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.012), iron); tail.rotation.x = 0.5; name(tail, 'sallet tail'); up(bones.Head, tail, null, { x: 0, y: hc.y - 0.02, z: hc.z - 0.13 });
  } else if (state.helmet === 'medium') {
    for (let i = -3; i <= 3; i++) { const a = i * 0.34, rv = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 5, 3), brass); name(rv, 'cap rivet'); up(bones.Head, rv, null, { x: Math.sin(a) * 0.098, y: B.browY + 0.012, z: hc.z + Math.cos(a) * 0.1 }); }
  }
  // Light: a bandolier strap across the chest, with a buckle and three small pouches.
  if (state.chest === 'light') {
    const cz = B.jm[1].z, fr = clearance(0, 1, 1.2, 1.42, outer, 0.1) + cz, g = new THREE.Group();
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.014), strapM); strap.rotation.z = 0.62; g.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 0.008), brass); buckle.position.set(0.02, 0.06, 0.004); g.add(buckle);
    for (let i = 0; i < 3; i++) { const pch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.062, 0.03), leather); pch.position.set(-0.07 - i * 0.05 + 0.06, -0.12 - i * 0.07 + 0.0, 0.018); pch.rotation.z = 0.0; g.add(pch);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.053, 0.022, 0.032), strapM); fl.position.set(pch.position.x, pch.position.y + 0.024, 0.018); g.add(fl); }
    g.position.set(0, 0, 0); name(g, 'bandolier'); up(bones.spine_03, g, null, { x: 0.0, y: 1.2, z: fr + 0.03 });
  }
}
