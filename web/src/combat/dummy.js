// Training dummy: a straw-stuffed sack on a post with a swinging crossbar arm.
// Exposes the same userData API as a rigged character (animate, play, flash, die)
// so combat can treat it like any enemy. Hits make it wobble; attacks swing or rock it.
import * as THREE from 'three';
import { M } from '../materials.js';
import * as T from '../textures.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);
let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    sack: lam({ map: T.cloth(11), color: 0x9a8662 }),
    straw: lam({ map: T.heatherThatch(12), color: 0xb09a5a }),
    mark: lam({ color: 0x7a2a1e }),
  };
  return mats;
}

export function makeDummy() {
  const m = materials();
  const root = new THREE.Group();
  const sway = new THREE.Group(); root.add(sway); // pivots at the base
  const cyl = (rt, rb, h, mat, seg = 8) => { const g = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); g.castShadow = g.receiveShadow = true; return g; };
  // Base: a cross of timbers and a stake.
  for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.14), M.woodDark); b.rotation.y = r; b.position.y = 0.06; b.castShadow = b.receiveShadow = true; root.add(b); }
  const post = cyl(0.06, 0.07, 1.9, M.woodDark); post.position.y = 0.95; sway.add(post);
  // Body sack, bound with rope.
  const body = cyl(0.26, 0.22, 0.85, m.sack, 10); body.position.y = 1.15; body.scale.z = 0.8; sway.add(body);
  for (const y of [0.82, 1.15, 1.48]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.02, 4, 12), M.rope); r.rotation.x = Math.PI / 2; r.position.y = y; r.scale.y = 0.8; sway.add(r); }
  const mark = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), m.mark); mark.position.set(0, 1.25, 0.215); sway.add(mark);
  // Head sack with straw tuft.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), m.sack); head.position.y = 1.78; head.scale.set(1, 1.1, 0.9); head.castShadow = true; sway.add(head);
  const tuft = cyl(0.02, 0.1, 0.14, m.straw, 6); tuft.position.y = 1.97; sway.add(tuft);
  // Crossbar arm that swings round (the "strike").
  const arm = new THREE.Group(); arm.position.y = 1.5; sway.add(arm);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), M.wood); bar.castShadow = true; arm.add(bar);
  for (const s of [-1, 1]) { const pad = cyl(0.09, 0.09, 0.22, m.sack, 8); pad.rotation.z = Math.PI / 2; pad.position.x = s * 0.72; arm.add(pad); }

  let wob = 0, wobV = 0, armT = -1, rock = 0, rockT = -1, bob = -1, flashT = 0;
  const flashMats = [m.sack];
  root.userData = {
    bones: { Head: head },
    animate(dt) {
      // Damped spring wobble from hits.
      wobV += (-wob * 60 - wobV * 6) * dt; wob += wobV * dt;
      // Strike: the arm sweeps round fast.
      if (armT >= 0) { armT += dt; arm.rotation.y = -Math.sin(Math.min(1, armT / 0.35) * Math.PI) * 2.2; if (armT > 0.35) armT = -1; }
      // Heavy: lean back, then slam forward. Charge: lean forward hard.
      if (rockT >= 0) { rockT += dt; const k = rockT / 0.5; rock = k < 1 ? Math.sin(k * Math.PI) * 0.45 * (bob ? -1 : 1) : 0; if (k >= 1) rockT = -1; }
      sway.rotation.x = wob + rock;
      if (flashT > 0) { flashT -= dt; const k = Math.max(0, flashT / 0.15); for (const x of flashMats) x.emissive.setRGB(k * 0.45, k * 0.35, k * 0.3); }
    },
    play(name) {
      if (name === 'strike') armT = 0;
      else if (name === 'heavy') { rockT = 0; bob = 1; }
      else if (name === 'charge') { rockT = 0; bob = 0; }
      else wobV -= 2.5; // any hit reaction
      return 0.4;
    },
    flash() { flashT = 0.15; wobV -= 1.5; },
    die() {},
    dead: false, busy: false,
    pose() {},
  };
  return root;
}
