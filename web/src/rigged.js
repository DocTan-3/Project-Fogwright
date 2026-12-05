// The shared character rig: Quaternius Universal Base Character (CC0) with the Universal
// Animation Library 1 + 2 clips (CC0, same skeleton, so no retargeting).
// One body for every people; the look comes from swappable parts and code-painted clothes:
//  - hair and beard: separate meshes rigged to the head bone, tinted per character
//  - clothes: painted onto the body in the shader by which bone a vertex follows
//    (coat, sleeves, bracers, belt, trousers, boots), with a painted cloth texture
//  - gear: rigid pieces attached to bones (pauldron, sword in the right hand + scabbard on the back, belt pouches, coat tails)
// Mid-way proportions: head and hands scaled up a little so faces and gear read from the camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { cloth, rust, greyWood } from './textures.js';
import { makeArmoured } from './armour/armour.js';
import { makeScabbard } from './models/sword.js';
import { mountWeapons, updateBow, reloadProps, stanceTwoHand } from './weapons.js';

const BASE = new URL('../assets/chars/', import.meta.url).href;
const HAIRS = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns'];

export const LOOKS = {
  hero: { weapons: ['sword', 'bow', 'crossbow', 'pistol', 'rifle', 'blunderbuss'], skin: '#e0b89c', hair: 'Hair_SimpleParted', hairColor: '#7a3c1e', beard: true, coat: '#4a5044', trim: '#7a3a2a', trousers: '#3a332c', boots: '#2a211b', pauldron: true, weapon: 'sword', height: 1.0 },
  fisher: { skin: '#c89a7a', hair: 'Hair_Buzzed', hairColor: '#5a5650', beard: true, coat: '#56606a', trim: '#3a3a3a', trousers: '#4a4034', boots: '#2e2620', pauldron: false, weapon: 'none', height: 0.97 },
  keeper: { body: 'f', skin: '#f0cdb2', hair: 'Hair_Long', hairColor: '#2a1c14', beard: false, coat: '#6a3a30', trim: '#b09060', trousers: '#3a3430', boots: '#30241c', pauldron: false, weapon: 'none', height: 0.95 },
  greyed: { skin: '#8a8a86', hair: 'Hair_SimpleParted', hairColor: '#4a4a48', beard: false, coat: '#4a4844', trim: '#3a3836', trousers: '#36342f', boots: '#2a2826', pauldron: false, weapon: 'none', height: 0.98, idle: 'Zombie_Idle_Loop', move: 'Zombie_Walk_Fwd_Loop' },
  greyedB: { body: 'f', skin: '#8e8c88', hair: 'Hair_Long', hairColor: '#55534e', beard: false, coat: '#50504a', trim: '#403e3a', trousers: '#3a3834', boots: '#2a2826', pauldron: false, weapon: 'none', height: 0.98, idle: 'Zombie_Idle_Loop', move: 'Zombie_Walk_Fwd_Loop' },
  wrought: { skin: '#5a5854', hair: null, hairColor: '#333', beard: false, coat: '#2e2c2a', trim: '#22201e', trousers: '#2a2826', boots: '#1e1c1a', pauldron: false, weapon: 'none', height: 1.55, extra: 'wrought', idle: 'Zombie_Idle_Loop', move: 'Walk_Loop' },
  smith: { skin: '#9a6a4a', hair: 'Hair_SimpleParted', hairColor: '#c8c0b0', beard: true, coat: '#3a3632', trim: '#6a4a2a', trousers: '#2e2a26', boots: '#221a14', pauldron: false, weapon: 'none', height: 1.03 },
};

let assets;
export async function loadCharacterAssets() {
  if (assets) return assets;
  const loader = new GLTFLoader();
  // Hosted builds that cannot serve .glb ship the files as base64 in window.FW_PACK (see tools/pack-web.py).
  const get = (f) => window.FW_PACK && window.FW_PACK[f] ? loader.parseAsync(Uint8Array.from(atob(window.FW_PACK[f]), (c) => c.charCodeAt(0)).buffer, BASE) : loader.loadAsync(BASE + f);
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
  // Ranged clips (bow, crossbow), retargeted from KayKit Character Animations (CC0).
  try {
    const r = await (await fetch(BASE + 'ranged.json')).json();
    for (const j of r) { const c = THREE.AnimationClip.parse(j); c.tracks = c.tracks.filter((t) => !t.name.startsWith('root.')); clips[c.name] = c; }
  } catch (e) { console.warn('ranged clips missing', e); }
  assets = { body, bodyF, clips, brows, beard, hairs: Object.fromEntries(HAIRS.map((h, i) => [h, hairs[i]])) };
  return assets;
}

// Whole-body clips never split (the legs are part of the move).
const FULL_BODY = new Set(['Roll', 'Sword_Dash', 'Hit_Knockback', 'Death01', 'Sword_Heavy_Combo']);
const LOWER = /^(root|pelvis|thigh|calf|foot|ball)/;
const splitCache = {};
function splitClip(name, part) {
  const key = name + '|' + part;
  if (!splitCache[key]) {
    const c = assets.clips[name];
    splitCache[key] = new THREE.AnimationClip(key, c.duration, c.tracks.filter((t) => LOWER.test(t.name) === (part === 'lo')));
  }
  return splitCache[key];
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
      .replace('#include <common>', `#include <common>
        varying vec4 vZA; varying vec3 vZB; varying vec3 vBind;
        void zoneAcc(float bf, float w, inout vec4 zA, inout vec3 zB) {
          int b = int(bf + 0.5);
          bool hand = (b >= ${B.handL[0]} && b <= ${B.handL[1]}) || (b >= ${B.handR[0]} && b <= ${B.handR[1]});
          if (b == 5 || b == 6) zB.y += w;
          else if (hand) zA.x += w;
          else if (b == ${B.foreL} || b == ${B.foreR}) zA.y += w;
          else if (b == ${B.thighL} || b == ${B.thighR}) zA.z += w;
          else if (b == ${B.calfL} || b == ${B.calfR}) zA.w += w;
          else if (b >= 57) zB.x += w;
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 zA = vec4(0.0); vec3 zB = vec3(0.0);
        zoneAcc(skinIndex.x, skinWeight.x, zA, zB); zoneAcc(skinIndex.y, skinWeight.y, zA, zB);
        zoneAcc(skinIndex.z, skinWeight.z, zA, zB); zoneAcc(skinIndex.w, skinWeight.w, zA, zB);
        vZA = zA; vZB = zB; vBind = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vZA; varying vec3 vZB; varying vec3 vBind;
        uniform vec3 uSkin, uCoat, uTrim, uTrousers, uBoots, uLeather; uniform sampler2D uCloth; uniform vec4 uMarks;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          // Zones come from smoothly interpolated skin weights (not one bone per triangle), so their edges run straight.
          float y = vBind.y;
          float coatW = max(0.0, 1.0 - vZA.x - vZA.y - vZA.z - vZA.w - vZB.x - vZB.y);
          float best = coatW; int zone = 0;
          if (vZA.x > best) { best = vZA.x; zone = 1; }
          if (vZA.y > best) { best = vZA.y; zone = 2; }
          if (vZA.z > best) { best = vZA.z; zone = 3; }
          if (vZA.w > best) { best = vZA.w; zone = 4; }
          if (vZB.x > best) { best = vZB.x; zone = 5; }
          if (vZB.y > best) { best = vZB.y; zone = 6; }
          vec3 c = vec3(-1.0);
          if (zone == 6) { if (y < uMarks.w) c = uTrim; }
          else if (zone == 1) {}
          else if (zone == 2) c = uLeather;
          else if (zone == 3) c = uTrousers;
          else if (zone == 4) c = y > uMarks.y ? uTrousers : uBoots;
          else if (zone == 5) c = uBoots;
          else c = y < uMarks.z - 0.035 * uMarks.w ? uTrousers : ((abs(y - uMarks.z) < 0.035 * uMarks.w) ? uLeather : uCoat);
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
  const hip = wp('pelvis');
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
    // Empty scabbard stays on the back.
    const sheath = makeScabbard(); sheath.scale.setScalar(s); sheath.rotation.z = 0.6;
    const at = wp('spine_03'); at.z -= fwd * 0.16 * s; at.y -= 0.05 * s;
    attachAt(bones.spine_03, sheath, at);
  } else {
    // Gutting knife at the belt for villagers.
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.03 * s, 0.2 * s, 0.05 * s), leather);
    const at = hip.clone(); at.x -= 0.17 * s; at.y -= 0.06 * s; attachAt(bones.pelvis, k, at);
  }
  if (look.extra === 'wrought') {
    // The Fog builds Wrought from memories: stone, ship timber and gate iron grown through the body.
    const stone = new THREE.MeshLambertMaterial({ color: 0x6a665e, map: rust(41) });
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a3a2c, map: greyWood(42) });
    const spots = [['spine_03', 0, 0.1, -0.18, 0.22], ['clavicle_l', 0.05, 0.1, 0, 0.17], ['clavicle_r', -0.05, 0.12, 0, 0.19], ['upperarm_r', 0, 0, -0.05, 0.13], ['lowerarm_l', 0, 0, 0, 0.12], ['spine_01', 0, 0, -0.15, 0.16], ['thigh_l', 0, -0.1, 0.05, 0.11]];
    spots.forEach(([b, dx, dy, dz, r], i) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r * s, 0), stone);
      rock.rotation.set(i, i * 2, i * 3);
      const at = wp(b).add(new THREE.Vector3(dx * s, dy * s, dz * s)); attachAt(bones[b], rock, at);
    });
    for (let i = 0; i < 3; i++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.7 * s, 0.06 * s), wood);
      beam.rotation.set(0.5 - i * 0.4, 0, 0.3 * (i - 1));
      const at = wp('spine_03').add(new THREE.Vector3((i - 1) * 0.12 * s, 0.25 * s, -0.2 * s)); attachAt(bones.spine_03, beam, at);
    }
    const gate = new THREE.Mesh(new THREE.TorusGeometry(0.1 * s, 0.025 * s, 4, 8), metal);
    attachAt(bones.lowerarm_r, gate, wp('lowerarm_r'));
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
  look = { ...look };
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
  bones.hand_l.scale.setScalar(1.22); bones.hand_r.scale.setScalar(1.22);

  // Which way does the face point (glTF should be +Z, but check)?
  root.updateMatrixWorld(true);
  const headP = bones.Head.getWorldPosition(new THREE.Vector3());
  const eyeP = eyes ? new THREE.Box3().setFromObject(eyes, true).getCenter(new THREE.Vector3()) : headP.clone().add(new THREE.Vector3(0, 0, 1));
  const fwd = Math.sign(eyeP.z - headP.z) || 1;
  if (fwd < 0) scene.rotation.y = Math.PI;
  addGear(root, bones, look, 1, H);
  // Weapons in hand (each fitted to the fist in its own holding pose); one shown at a time.
  for (const b of Object.values(bones)) { b.userData.rest = b.quaternion.clone(); b.userData.restPos = b.position.clone(); }
  const held = (look.weapon && look.weapon !== 'none') || look.weapons ? mountWeapons(scene, bones, A.clips, look.weapons || [look.weapon], H / 1.8 * 1.05) : {};
  let weapon = look.weapon;
  if (held[weapon]) held[weapon].visible = true;

  // Blob shadow.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);

  // Animation, in two layers like Albion: the legs (root, pelvis, legs) and the upper body
  // (spine up). Idle/walk/jog drive both; an attack or cast takes the upper body, and also
  // the legs only while standing still, so the character can run and swing or cast at once.
  const mixer = new THREE.AnimationMixer(scene);
  const IDLE = { sword: 'Sword_Idle', bow: 'KK_Ranged_Bow_Idle', crossbow: 'KK_Ranged_2H_Hold', pistol: 'Pistol_Idle_Loop', rifle: 'KK_Ranged_2H_Hold', blunderbuss: 'KK_Ranged_2H_Hold' };
  let idleName = look.idle || IDLE[look.weapon] || 'Idle_Loop';
  let drawing = false;
  const xbState = { kick: 0, reload: 0, reloadDur: 1, aim: 0, aimT: 0 };
  let pistolT = 0, pistolDur = 4;
  const edited = new Map();
  const postBones = ['pelvis', 'spine_01', 'spine_03', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r',
    ...['l', 'r'].flatMap((sd) => ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => [1, 2, 3].map((k) => `${f}_0${k}_${sd}`)))].map((n) => bones[n]).filter(Boolean);
  // Hips turn by `yaw` (world Y) and the spine turns back, so legs and chest can face different ways.
  const qy = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const turn = (bone, yaw) => { bone.getWorldQuaternion(qa); bone.parent.getWorldQuaternion(qb); qy.setFromAxisAngle(Y, yaw); bone.quaternion.copy(qb.invert().multiply(qy.multiply(qa))); bone.updateMatrixWorld(true); };
  const twistHips = (yaw) => { turn(bones.pelvis, yaw); turn(bones.spine_01, -yaw * 0.85); turn(bones.spine_03, -yaw * 0.15); };
  const moveName = look.move || 'Jog_Fwd_Loop';
  const layer = { up: { a: null, name: '' }, lo: { a: null, name: '' } };
  const set = (part, name, once, speed, fade, syncTo) => {
    const L = layer[part]; if (L.name === name && !once) return L.a;
    const a = mixer.clipAction(splitClip(name, part));
    if (L.a === a) { a.reset(); a.timeScale = speed; a.play(); L.name = name; return a; }
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.timeScale = speed;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    if (syncTo) a.time = syncTo.time % a.getClip().duration;
    a.play(); if (L.a) a.crossFadeFrom(L.a, fade, false);
    L.a = a; L.name = name; return a;
  };
  let moving = false, busy = 0, skill = null, skillSpeed = 1, full = false, dead = false;
  set('up', idleName, false, 1, 0); set('lo', idleName, false, 1, 0);
  const flashMats = [];
  scene.traverse((o) => { if (o.isSkinnedMesh && o.material && o.material.emissive) flashMats.push(o.material); });
  let flashT = 0;
  const start = (name, speed, hold = false) => {
    skill = name; skillSpeed = speed; full = hold || FULL_BODY.has(name);
    busy = hold ? 1e9 : A.clips[name].duration / speed - 0.12;
    set('up', name, true, speed, 0.1);
    if (!moving || full) set('lo', name, true, speed, 0.1);
  };
  root.userData = {
    bones,
    animate(dt, speed) {
      const nowMoving = speed > 0.1 && !full;
      if (busy > 0) busy -= dt;
      if (busy <= 0 && skill && !dead) skill = null, full = false;
      const loco = nowMoving ? moveName : idleName;
      if (skill) {
        // Legs: follow movement; when standing still, play the skill in sync with the arms.
        if (nowMoving) set('lo', loco, false, 1, 0.15);
        else if (layer.lo.name !== skill) set('lo', skill, true, skillSpeed, 0.15, layer.up.a);
      } else {
        set('lo', loco, false, 1, 0.18);
        if (layer.up.name !== loco) set('up', loco, false, 1, 0.18, layer.lo.a);
      }
      if (nowMoving) {
        const ts = Math.min(1.4, Math.max(0.7, speed / (moveName === 'Jog_Fwd_Loop' ? 3.6 : 1.6)));
        const dir = root.userData.back ? -0.85 : 1;
        layer.lo.a.timeScale = ts * dir; if (layer.up.name === moveName) layer.up.a.timeScale = ts * dir;
      }
      moving = nowMoving;
      if (flashT > 0) { flashT -= dt; const k = Math.max(0, flashT / 0.15); for (const m of flashMats) m.emissive.setRGB(k * 0.45, k * 0.35, k * 0.3); }
      // The mixer only writes a bone when its animated value changes, so undo last frame's
      // post-animation edits (hip twist, arm IK) first, or they pile up frame after frame.
      for (const [b, q] of edited) b.quaternion.copy(q);
      mixer.update(dt);
      edited.clear();
      for (const b of postBones) edited.set(b, b.quaternion.clone());
      if (Math.abs(root.userData.legYaw || 0) > 0.01) twistHips(root.userData.legYaw);
      // Armour stance (upright posture, bulk spread) before the weapon holds, so the hands still find the grips.
      if (root.userData.armour) { root.userData.armour.posture.forClip(skill || loco); root.userData.armour.applyStance(); }
      if (held.bow && weapon === 'bow') updateBow(held.bow, bones.hand_r, drawing, dt);
      if (held[weapon] && held[weapon].userData.two) {
        xbState.reload = xbState.reload > 0 ? xbState.reload + dt / xbState.reloadDur : 0; if (xbState.reload >= 1) xbState.reload = 0;
        // Carry (gun low across the body) until a shot or aim raises it to the shoulder; recoil and reload ride on top.
        xbState.aimT -= dt; const goal = xbState.aimT > 0 ? 1 : 0;
        xbState.aim += Math.sign(goal - xbState.aim) * Math.min(Math.abs(goal - xbState.aim), dt * (goal ? 5 : 2.5));
        xbState.kick = Math.max(0, xbState.kick - dt * 6);
        stanceTwoHand(held[weapon], bones, scene, xbState);
        reloadProps(held[weapon], xbState.reload);
      }
    },
    play(name, speed = 1) { if (dead || !A.clips[name]) return 0; start(name, speed); return A.clips[name].duration / speed; },
    flash() { flashT = 0.15; },
    // Equip one of the mounted weapons: shows it and switches the idle stance.
    setWeapon(w) {
      if (!held[w] && w !== 'none') return; for (const k in held) held[k].visible = k === w;
      weapon = w; idleName = IDLE[w] || 'Idle_Loop'; drawing = false; if (!skill) { set('up', idleName, false, 1, 0.15); set('lo', idleName, false, 1, 0.15); }
    },
    get weapon() { return weapon; },
    set drawing(v) { drawing = v; },
    kick() { if (held[weapon] && held[weapon].userData.two && !dead) { xbState.kick = 1; xbState.aimT = Math.max(xbState.aimT, 1.4); } },
    raise(sec = 1.5, force = false) { xbState.aimT = force ? sec : Math.max(xbState.aimT, sec); },
    flintReload(dur) { if (!dead) start('Pistol_Reload', 1.7 / dur); },
    reload(dur) { xbState.reload = 0.001; xbState.reloadDur = dur; },
    weaponObj(w = weapon) { return held[w]; },
    die() { if (dead) return; start('Death01', 1, true); dead = true; },
    get dead() { return dead; },
    get busy() { return busy > 0; },
    pose(name, t) { mixer.stopAllAction(); const a = mixer.clipAction(A.clips[name]); a.reset().play(); a.time = t; mixer.update(0); layer.up = { a: null, name: '' }; layer.lo = { a: null, name: '' }; },
  };
  if (look.armour) { // modular armour from armour/ (tier light|medium|heavy), optional veteran iron arm
    const arm = makeArmoured(root, A); arm.setAll(look.armour); if (look.cyberArm) arm.setArm(look.cyberArm);
    root.userData.armour = arm;
  }
  return root;
}
