// The shared character rig: Quaternius Universal Base Character (CC0) with the Universal
// Animation Library 1 + 2 clips (CC0, same skeleton, so no retargeting).
// One body for every people; the look comes from swappable parts and code-painted clothes:
//  - hair and beard: separate meshes rigged to the head bone, tinted per character
//  - clothes: painted onto the body in the shader by which bone a vertex follows
//    (coat, sleeves, bracers, belt, trousers, boots), with a painted cloth texture
//  - gear: rigid pieces attached to bones (pauldron, sword on the back, belt pouches, coat tails)
// Mid-way proportions: head and hands scaled up a little so faces and gear read from the camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { cloth, rust, greyWood } from './textures.js';

const BASE = new URL('../assets/chars/', import.meta.url).href;
const HAIRS = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns'];

export const LOOKS = {
  hero: { skin: '#e0b89c', hair: 'Hair_Buns', hairColor: '#7a3c1e', beard: true, coat: '#4a5044', trim: '#7a3a2a', trousers: '#3a332c', boots: '#2a211b', pauldron: true, weapon: 'sword', height: 1.0 },
  fisher: { skin: '#c89a7a', hair: 'Hair_Buzzed', hairColor: '#5a5650', beard: true, coat: '#56606a', trim: '#3a3a3a', trousers: '#4a4034', boots: '#2e2620', pauldron: false, weapon: 'none', height: 0.97 },
  keeper: { body: 'f', skin: '#f0cdb2', hair: 'Hair_Long', hairColor: '#2a1c14', beard: false, coat: '#6a3a30', trim: '#b09060', trousers: '#3a3430', boots: '#30241c', pauldron: false, weapon: 'none', height: 0.95 },
  smith: { skin: '#9a6a4a', hair: 'Hair_SimpleParted', hairColor: '#c8c0b0', beard: true, coat: '#3a3632', trim: '#6a4a2a', trousers: '#2e2a26', boots: '#221a14', pauldron: false, weapon: 'none', height: 1.03 },
};

let assets;
export async function loadCharacterAssets() {
  if (assets) return assets;
  const loader = new GLTFLoader();
  const get = (f) => loader.loadAsync(BASE + f);
  const [body, bodyF, anims, brows, beard, ...hairs] = await Promise.all([
    get('body_m.glb'), get('body_f.glb'), get('anims.glb'), get('Eyebrows_Regular.glb'), get('Hair_Beard.glb'), ...HAIRS.map((h) => get(h + '.glb')),
  ]);
  const clips = {};
  // Clips were made on the mannequin; scale pelvis translation to this body's hip height
  // and drop root motion so the game moves the character.
  let manPelvis = null; anims.scene.traverse((o) => { if (o.name === 'pelvis') manPelvis = o.position.length(); });
  let bodyPelvis = null; body.scene.traverse((o) => { if (o.name === 'pelvis') bodyPelvis = o.position.length(); });
  const k = manPelvis && bodyPelvis ? bodyPelvis / manPelvis : 1;
  for (const c of anims.animations) {
    c.tracks = c.tracks.filter((t) => !t.name.startsWith('root.'));
    for (const t of c.tracks) if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= k;
    clips[c.name] = c;
  }
  assets = { body, bodyF, clips, brows, beard, hairs: Object.fromEntries(HAIRS.map((h, i) => [h, hairs[i]])) };
  return assets;
}

// ---- clothes painted in the shader -------------------------------------------------------
const B = { head: [5, 6], handL: [10, 30], handR: [34, 54], foreL: 9, foreR: 33, upperL: 8, upperR: 32, thighL: 55, thighR: 60, calfL: 56, calfR: 61 };
function bodyMaterial(src, look, marks) {
  const m = new THREE.MeshLambertMaterial({ map: src.map });
  const u = {
    uSkin: { value: new THREE.Color(look.skin) }, uCoat: { value: new THREE.Color(look.coat) },
    uTrim: { value: new THREE.Color(look.trim) }, uTrousers: { value: new THREE.Color(look.trousers) },
    uBoots: { value: new THREE.Color(look.boots) }, uLeather: { value: new THREE.Color('#3b2b20') },
    uCloth: { value: cloth(31) }, uMarks: { value: new THREE.Vector4(marks.hem, marks.boot, marks.belt, marks.collar) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nflat varying float vBone; varying vec3 vBind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wm = skinWeight.x; float jb = skinIndex.x;
        if (skinWeight.y > wm) { wm = skinWeight.y; jb = skinIndex.y; }
        if (skinWeight.z > wm) { wm = skinWeight.z; jb = skinIndex.z; }
        if (skinWeight.w > wm) { wm = skinWeight.w; jb = skinIndex.w; }
        vBone = jb; vBind = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        flat varying float vBone; varying vec3 vBind;
        uniform vec3 uSkin, uCoat, uTrim, uTrousers, uBoots, uLeather; uniform sampler2D uCloth; uniform vec4 uMarks;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          int b = int(vBone + 0.5);
          float y = vBind.y;
          vec3 c = vec3(-1.0);
          bool hand = (b >= ${B.handL[0]} && b <= ${B.handL[1]}) || (b >= ${B.handR[0]} && b <= ${B.handR[1]});
          if (b == 5 || b == 6) { if (b == 5 && y < uMarks.w) c = uTrim; }
          else if (hand) {}
          else if (b == ${B.foreL} || b == ${B.foreR}) c = uLeather;
          else if (b == ${B.thighL} || b == ${B.thighR}) c = y > uMarks.x ? uCoat : uTrousers;
          else if (b == ${B.calfL} || b == ${B.calfR}) c = y > uMarks.y ? uTrousers : uBoots;
          else if (b >= 57) c = uBoots;
          else c = (abs(y - uMarks.z) < 0.035 * uMarks.w) ? uLeather : uCoat;
          if (c.r >= 0.0) {
            float t = texture2D(uCloth, vMapUv * 7.0).r;
            // Painted shading: darker toward the hem, worn lighter on raised areas.
            float shade = mix(0.75, 1.05, smoothstep(uMarks.y, uMarks.w, y));
            diffuseColor.rgb = c * (0.65 + 0.45 * t) * shade;
          } else {
            diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3,0.59,0.11))), diffuseColor.rgb, 0.6) * uSkin * 1.05;
          }
        }`);
  };
  m.userData.u = u;
  return m;
}

// ---- gear ---------------------------------------------------------------------------------
const lam = (color, map) => new THREE.MeshLambertMaterial(map ? { color, map } : { color });
function attachAt(bone, obj, worldPos) { obj.position.copy(worldPos); bone.attach(obj); return obj; }

function addGear(root, bones, look, fwd, H) {
  root.updateMatrixWorld(true);
  const wp = (n) => bones[n].getWorldPosition(new THREE.Vector3());
  const metal = new THREE.MeshLambertMaterial({ map: rust(26), color: 0xa09890 });
  const leather = lam('#3b2b20', cloth(24));
  const coat = lam(look.coat, cloth(22));
  const s = H / 1.8;
  // Coat tails: four panels hung from the hips, each following its thigh so legs don't poke through.
  const hip = wp('pelvis');
  for (const side of [-1, 1]) for (const fb of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.22 * s, 0.38 * s, 6, 1, true, 0, Math.PI / 2), coat);
    p.material = coat.clone(); p.material.side = THREE.DoubleSide;
    p.rotation.y = (side > 0 ? 0 : Math.PI / 2) + (fb * fwd > 0 ? 0 : Math.PI) - Math.PI / 4 + Math.PI / 4;
    const at = hip.clone(); at.y -= 0.17 * s;
    attachAt(bones[side < 0 ? 'thigh_l' : 'thigh_r'], p, at);
  }
  // Belt pouches (the two consumable sockets).
  for (const side of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.1 * s, 0.06 * s), leather);
    const at = hip.clone(); at.x += side * 0.14 * s; at.z += fwd * 0.08 * s; at.y += 0.02 * s;
    attachAt(bones.pelvis, pouch, at);
  }
  if (look.pauldron) {
    const sh = wp('upperarm_l');
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), metal);
    p.scale.set(1.2, 0.75, 1.1); sh.y += 0.05 * s;
    attachAt(bones.clavicle_l, p, sh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115 * s, 0.012 * s, 4, 12), leather); rim.rotation.x = Math.PI / 2;
    attachAt(bones.clavicle_l, rim, sh);
  }
  if (look.weapon === 'sword') {
    const g = new THREE.Group();
    g.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.014), metal)));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.04), metal); guard.position.y = 0.44; g.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), leather); grip.position.y = 0.56; g.add(grip);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 4), metal); pom.position.y = 0.67; g.add(pom);
    const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.8, 0.035), leather); sheath.position.y = -0.02; g.add(sheath);
    g.scale.setScalar(s); g.rotation.z = 0.6;
    const at = wp('spine_03'); at.z -= fwd * 0.16 * s; at.y -= 0.05 * s;
    attachAt(bones.spine_03, g, at);
  } else {
    // Gutting knife at the belt for villagers.
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.03 * s, 0.2 * s, 0.05 * s), leather);
    const at = hip.clone(); at.x -= 0.17 * s; at.y -= 0.06 * s; attachAt(bones.pelvis, k, at);
  }
  // Scarf/collar.
  const neck = wp('neck_01');
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.075 * s, 0.03 * s, 6, 12), lam(look.trim, cloth(23)));
  scarf.rotation.x = Math.PI / 2; neck.y -= 0.02 * s;
  attachAt(bones.spine_03, scarf, neck);
}

// ---- build ---------------------------------------------------------------------------------
export function buildRigged(look = LOOKS.hero) {
  const A = assets;
  const scene = skClone((look.body === 'f' ? A.bodyF : A.body).scene);
  const root = new THREE.Group(); root.add(scene);
  const bones = {}; let bodyMesh = null, eyes = null, brows0 = null;
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; if (/hero/i.test(o.name)) bodyMesh = o; else if (o.name === 'Eyes') eyes = o; else brows0 = o; }
  });
  // Normalise size to ~1.78 m (x height option).
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(bodyMesh, true);
  const H0 = bb.max.y - bb.min.y;
  const H = (look.body === 'f' ? 1.68 : 1.78) * look.height;
  scene.scale.multiplyScalar(H / H0);
  scene.position.y -= bb.min.y * (H / H0);

  // Clothing marks in the mesh's own bind space.
  const g = bodyMesh.geometry; g.computeBoundingBox();
  const gb = g.boundingBox, gh = gb.max.y - gb.min.y;
  const marks = { hem: gb.min.y + gh * 0.40, boot: gb.min.y + gh * 0.14, belt: gb.min.y + gh * 0.555, collar: gb.min.y + gh * 0.83 };
  marks.belt = marks.belt; marks.collar = marks.collar;
  const uMarks = marks; uMarks.w = marks.collar;
  bodyMesh.material = bodyMaterial(bodyMesh.material, look, { hem: marks.hem, boot: marks.boot, belt: marks.belt, collar: marks.collar });
  if (eyes) eyes.material = new THREE.MeshLambertMaterial({ map: eyes.material.map });
  const hairMat = new THREE.MeshLambertMaterial({ color: look.hairColor, side: THREE.DoubleSide });
  if (brows0) brows0.visible = false; // replaced by the tinted brow part below

  // Swappable parts rigged to the head: rebind each to this body's skeleton by bone name.
  function addPart(gltf, mat) {
    let part = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh && !part) part = o; });
    if (!part) return;
    const mesh = new THREE.SkinnedMesh(part.geometry, mat);
    const sk = new THREE.Skeleton(part.skeleton.bones.map((b) => bones[b.name]), part.skeleton.boneInverses);
    bodyMesh.parent.add(mesh);
    mesh.bind(sk, bodyMesh.bindMatrix);
    mesh.castShadow = true; mesh.frustumCulled = false;
    return mesh;
  }
  const hm = hairMat.clone(); hm.map = null;
  addPart(A.brows, new THREE.MeshLambertMaterial({ color: new THREE.Color(look.hairColor).multiplyScalar(0.8) }));
  if (look.hair && A.hairs[look.hair]) addPart(A.hairs[look.hair], hairMat);
  if (look.beard) addPart(A.beard, hairMat);

  // Mid-way proportions: bigger head and hands.
  bones.Head.scale.setScalar(1.14);
  bones.hand_l.scale.setScalar(1.15); bones.hand_r.scale.setScalar(1.15);

  // Which way does the face point (glTF should be +Z, but check)?
  root.updateMatrixWorld(true);
  const headP = bones.Head.getWorldPosition(new THREE.Vector3());
  const eyeP = eyes ? new THREE.Box3().setFromObject(eyes, true).getCenter(new THREE.Vector3()) : headP.clone().add(new THREE.Vector3(0, 0, 1));
  const fwd = Math.sign(eyeP.z - headP.z) || 1;
  if (fwd < 0) scene.rotation.y = Math.PI;
  addGear(root, bones, look, 1, H);

  // Blob shadow.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);

  // Animation.
  const mixer = new THREE.AnimationMixer(scene);
  const act = (n) => mixer.clipAction(A.clips[n]);
  const idleName = look.weapon === 'sword' ? 'Sword_Idle' : 'Idle_Loop';
  let base = act(idleName); base.play();
  let moving = false, busy = 0;
  const once = (n) => {
    const a = act(n); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    a.crossFadeFrom(base, 0.12, false); a.play(); a.setEffectiveWeight(1);
    busy = A.clips[n].duration - 0.15;
    return a;
  };
  let skillAction = null;
  root.userData = {
    bones,
    animate(dt, speed) {
      const nowMoving = speed > 0.1;
      if (busy > 0) { busy -= dt; if (busy <= 0 && skillAction) { base.reset().play(); base.crossFadeFrom(skillAction, 0.2, false); skillAction = null; } }
      else if (nowMoving !== moving) {
        const next = act(nowMoving ? 'Jog_Fwd_Loop' : idleName);
        next.reset().play(); next.crossFadeFrom(base, 0.18, false); base = next;
      }
      moving = nowMoving;
      mixer.update(dt);
    },
    play(name) { if (A.clips[name]) skillAction = once(name); },
    pose(name, t) { const a = act(name); mixer.stopAllAction(); a.play(); a.time = t; mixer.update(0); },
  };
  return root;
}
