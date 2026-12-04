// Stand-in customisable character, built in code with "mid-way" proportions:
// slightly big head, hands and gear, so face, hair, beard and kit read from the fixed camera.
// The real body will be the shared Quaternius rig (see docs in web/README.md); this file
// keeps the same customisation keys so the swap is a loader change, not a design change.
import * as THREE from 'three';
import { cloth, greyWood, rust } from './textures.js';
import { M } from './materials.js';
import { shadowed } from './util.js';

export const DEFAULT_LOOK = {
  skin: '#c9a184',
  hair: 'topknot',      // topknot | long | shaved | braids
  hairColor: '#6b3a22',
  beard: 'braided',     // braided | full | short | none
  build: 0.6,           // 0 lean .. 1 heavy
  height: 1.0,
  coat: '#4a4f45',
  trim: '#7a3a2a',
  scar: true,
  pauldron: true,
  backWeapon: 'sword',  // sword | axe | none
};

const lam = (color, map) => new THREE.MeshLambertMaterial(map ? { color, map } : { color });
const cap = (r, l, mat, seg = 8) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, seg), mat);

function limb(len, r0, r1, mat) {
  // Tapered limb hanging from its pivot (pivot at top).
  const g = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 8), mat);
  g.position.y = -len / 2;
  return g;
}

export function buildCharacter(look = DEFAULT_LOOK) {
  const L = { ...DEFAULT_LOOK, ...look };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const k = L.build;                               // heavy widens torso, arms, neck
  const skin = lam(L.skin);
  const hairM = lam(L.hairColor, cloth(21));
  const coat = lam(L.coat, cloth(22));
  const trim = lam(L.trim, cloth(23));
  const leather = lam('#3b2b20', cloth(24));
  const boot = lam('#2a211b', cloth(25));
  const metal = new THREE.MeshLambertMaterial({ map: rust(26), color: 0xa09890 });

  // Hips and legs.
  const hipY = 0.86;
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17 + k * 0.03, 0.15, 0.2, 10), leather);
  pelvis.position.y = hipY; body.add(pelvis);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.1, hipY - 0.05, 0); body.add(hip);
    hip.add(limb(0.42, 0.085 + k * 0.015, 0.065, coat));
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    knee.add(limb(0.36, 0.065, 0.055, leather));
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.24), boot); b.position.set(0, -0.36, 0.04); knee.add(b);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.12, 8), boot); cuff.position.y = -0.27; knee.add(cuff);
    legs.push({ hip, knee });
  }

  // Torso: long coat that flares below the belt, chest wider when heavy.
  const torso = new THREE.Group(); torso.position.y = hipY; body.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.2 + k * 0.05, 0.16 + k * 0.03, 0.5, 10), coat);
  chest.scale.z = 0.72; chest.position.y = 0.3; torso.add(chest);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17 + k * 0.03, 0.25 + k * 0.03, 0.42, 10, 1, true), coat);
  skirt.material = coat.clone(); skirt.material.side = THREE.DoubleSide;
  skirt.scale.z = 0.8; skirt.position.y = -0.14; torso.add(skirt);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175 + k * 0.03, 0.175 + k * 0.03, 0.07, 10), leather);
  belt.scale.z = 0.8; belt.position.y = 0.06; torso.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.02), metal); buckle.position.set(0, 0.06, 0.15); torso.add(buckle);
  // Belt tools: two consumable sockets (see design: belt tools).
  for (const s of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.06), leather); pouch.position.set(s * 0.13, 0.0, 0.11); pouch.rotation.y = s * 0.5; torso.add(pouch);
  }
  // Coat trim down the front and a scarf/collar.
  const tr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.02), trim); tr.position.set(0.04, 0.12, 0.155 + k * 0.02); torso.add(tr);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11 + k * 0.02, 0.05, 6, 12), trim); collar.rotation.x = Math.PI / 2; collar.position.y = 0.55; torso.add(collar);

  // Arms with big hands.
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (0.25 + k * 0.05), 0.5, 0); torso.add(sh);
    sh.add(limb(0.32, 0.07 + k * 0.02, 0.06, coat));
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    el.add(limb(0.28, 0.06, 0.05, leather));
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.11), skin); hand.position.y = -0.33; el.add(hand);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, 0.04), skin); thumb.position.set(-s * 0.05, -0.31, 0.04); el.add(thumb);
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.13, 8), leather); bracer.position.y = -0.2; el.add(bracer);
    arms.push({ sh, el, s });
  }
  if (L.pauldron) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.14 + k * 0.02, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), metal);
    p.scale.set(1.15, 0.8, 1.05); p.position.set(-(0.26 + k * 0.05), 0.53, 0); p.rotation.z = 0.35; torso.add(p);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 4, 12), leather);
    strap.rotation.set(0.2, 0.6, 0.7); strap.position.set(-0.04, 0.32, 0); strap.scale.z = 0.7; torso.add(strap);
  }

  // Back weapon.
  if (L.backWeapon === 'sword') {
    const sw = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.015), metal); blade.position.y = 0; sw.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), metal); guard.position.y = 0.47; sw.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 6), leather); grip.position.y = 0.6; sw.add(grip);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), metal); pommel.position.y = 0.72; sw.add(pommel);
    const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.86, 0.04), leather); sheath.position.y = -0.02; sw.add(sheath);
    sw.position.set(0.02, 0.3, -0.18 - k * 0.03); sw.rotation.z = 0.55; torso.add(sw);
  } else if (L.backWeapon === 'axe') {
    const ax = new THREE.Group();
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), lam('#5a4636', greyWood(3))); ax.add(haft);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.03), metal); head.position.set(0.1, 0.4, 0); ax.add(head);
    ax.position.set(0, 0.3, -0.2); ax.rotation.z = -0.5; torso.add(ax);
  }

  // Head: big for mid-way proportions; heavy brow, nose, ears, eyes, cheekbones.
  const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.06 + k * 0.02, 0.07 + k * 0.02, 0.1, 8), skin); nk.position.y = 0.03; neck.add(nk);
  const head = new THREE.Group(); head.position.y = 0.2; neck.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skin); skull.scale.set(0.92, 1.05, 1.0); head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.17), skin); jaw.position.set(0, -0.09, 0.03); head.add(jaw);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.05), skin); brow.position.set(0, 0.035, 0.125); brow.rotation.x = -0.2; head.add(brow);
  const browHair = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), hairM);
  for (const s of [-1, 1]) { const b = browHair.clone(); b.position.set(s * 0.05, 0.05, 0.145); b.rotation.z = s * -0.15; head.add(b); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 4), skin); nose.position.set(0, -0.01, 0.16); nose.rotation.x = Math.PI / 2 + 0.5; head.add(nose);
  const eyeW = new THREE.MeshBasicMaterial({ color: 0xd8d0c0 }), eyeP = new THREE.MeshBasicMaterial({ color: 0x1a2a2c });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeW); e.position.set(s * 0.052, 0.005, 0.128); e.scale.z = 0.5; head.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), eyeP); p.position.set(s * 0.052, 0.005, 0.14); head.add(p);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), skin); ear.scale.set(0.4, 1, 0.7); ear.position.set(s * 0.14, 0, 0.0); head.add(ear);
  }
  if (L.scar) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.01), lam('#8a4a40')); sc.position.set(0.055, 0.0, 0.145); sc.rotation.z = 0.3; head.add(sc);
  }

  // Hair styles.
  if (L.hair === 'topknot' || L.hair === 'shaved') {
    const cap0 = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.1), L.hair === 'shaved' ? lam(new THREE.Color(L.hairColor).lerp(new THREE.Color(L.skin), 0.55)) : hairM);
    cap0.scale.set(0.95, 1.05, 1.03); cap0.position.y = 0.01; head.add(cap0);
    if (L.hair === 'topknot') {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.28), hairM); ridge.position.set(0, 0.15, -0.01); head.add(ridge);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), hairM); knot.position.set(0, 0.17, -0.12); head.add(knot);
      const tail = cap(0.035, 0.22, hairM); tail.position.set(0, 0.04, -0.19); tail.rotation.x = 0.35; head.add(tail);
    }
  } else if (L.hair === 'long' || L.hair === 'braids') {
    const cap0 = new THREE.Mesh(new THREE.SphereGeometry(0.162, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.8), hairM);
    cap0.position.y = 0.005; cap0.rotation.x = -0.25; head.add(cap0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.08), hairM); back.position.set(0, -0.12, -0.1); head.add(back);
    if (L.hair === 'braids') for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), hairM); b.position.set(s * 0.13, -0.07 - i * 0.06, 0.04); head.add(b); }
    }
  }

  // Beards.
  if (L.beard !== 'none') {
    const bm = hairM;
    const mous = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.04), bm); mous.position.set(0, -0.055, 0.15); head.add(mous);
    if (L.beard === 'short') {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.09, 0.15), bm); b.position.set(0, -0.11, 0.06); head.add(b);
    } else {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bm); b.scale.set(1.0, 1.0, 0.75); b.position.set(0, -0.13, 0.09); head.add(b);
      for (const s of [-1, 1]) { const sb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.12), bm); sb.position.set(s * 0.1, -0.06, 0.04); head.add(sb); }
      if (L.beard === 'braided') {
        for (let i = 0; i < 5; i++) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.035 - i * 0.003, 6, 5), bm);
          bead.position.set(0, -0.22 - i * 0.055, 0.13 - i * 0.008); head.add(bead);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 4, 8), metal); ring.rotation.x = Math.PI / 2; ring.position.set(0, -0.36, 0.11); head.add(ring);
      }
    }
  }

  // Height and build scaling.
  root.scale.setScalar(L.height * 1.02);
  shadowed(root);

  // Blob shadow keeps the character grounded even when the real shadow is soft.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), M.sootBlob); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);

  let phase = 0;
  root.userData.animate = (dt, speed) => {
    const moving = speed > 0.1;
    phase += dt * (moving ? 9 : 1.6);
    const sw = moving ? Math.sin(phase) * 0.6 : 0;
    legs[0].hip.rotation.x = sw; legs[1].hip.rotation.x = -sw;
    legs[0].knee.rotation.x = moving ? Math.max(0, -Math.sin(phase)) * 0.9 : 0;
    legs[1].knee.rotation.x = moving ? Math.max(0, Math.sin(phase)) * 0.9 : 0;
    for (const a of arms) {
      a.sh.rotation.x = moving ? -sw * a.s * 0.7 : Math.sin(phase) * 0.03;
      a.sh.rotation.z = a.s * 0.08;
      a.el.rotation.x = -0.25 - (moving ? 0.2 : 0);
    }
    body.position.y = moving ? Math.abs(Math.cos(phase)) * 0.04 : Math.sin(phase) * 0.006;
    torso.rotation.x = moving ? 0.08 : 0;
    head.rotation.y = moving ? 0 : Math.sin(phase * 0.4) * 0.12;
  };
  return root;
}
