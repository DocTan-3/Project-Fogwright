// Fogwright three.js test scene: a grim painted corner of Farhallow.
import * as THREE from 'three';
import { buildTerrain, heightAt, useFull } from './terrain.js';
import { buildFarhallow } from './world.js';
import { buildVillage, collide, walkY, makeOccluderFade } from './village.js';
import { grass, sea, groundFog, smoke } from './effects.js';
import { loadCharacterAssets, buildRigged, LOOKS } from './rigged.js';
import { makeCamera } from './camera.js';
import { makeControls, SKILL_KEYS, SKILL_ROWS } from './controls.js';
import { buildHud } from './hud.js';
import { makeCombat, SKILLS } from './combat/combat.js';
import { makeBot } from './combat/bot.js';
import { makeShowcase } from './combat/showcase.js';
import { makeDummy } from './combat/dummy.js';
import { makeTouch } from './touch.js';
import { makeTutorial } from './tutorial/story.js';
import { makeWrought, makeHound } from './tutorial/set.js';

const params = new URLSearchParams(location.search);
const play = params.has('play') || !!window.FW_PLAY;
const quality = params.get('q') === 'phone' ? 'phone' : 'desktop';
const Q = quality === 'phone'
  ? { pr: 1, shadow: 1024, grass: 2500, fog: 14 }
  : { pr: Math.min(devicePixelRatio, 2), shadow: 2048, grass: 9000, fog: 26 };

const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'phone', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Q.pr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x5d625f);
scene.background = FOG;
scene.fog = new THREE.FogExp2(FOG, 0.016);

// Light: low, cold late-afternoon sun through sea haze; deep shadow, warm lamps.
const hemi = new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd6a0, 3.6);
sun.position.set(-18, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 80 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const FULL = params.has('full') || (play && !params.has('corner')); useFull(FULL);
window.__fwQuality = quality;
const ground = buildTerrain(quality);
scene.add(ground);
const { solids, smokes, buildings, anchors, tick: doorTick } = FULL ? buildFarhallow(scene) : buildVillage(scene);
const fadeOccluders = makeOccluderFade(buildings);
const water = sea(); scene.add(water);
const grassMesh = grass(Q.grass, solids.map((s) => ({ x: s.x, z: s.z, w: s.w + 0.6, d: s.d + 0.6 }))); scene.add(grassMesh);
const mist = groundFog(Q.fog); scene.add(mist);
const smokeFx = smokes.map((p, i) => { const s = smoke(p, { dark: i === smokes.length - 1 }); scene.add(s); return s; });

// The player: one customised character on the shared rig, plus a few villagers in other looks.
await loadCharacterAssets();
if (params.has('armour')) { LOOKS.hero.armour = params.get('armour') || 'medium'; if (params.has('arm')) LOOKS.hero.cyberArm = params.get('arm') || 'veteran'; }
if (play) { LOOKS.hero.weapon = 'none'; LOOKS.hero.armour = 'none'; }
const player = buildRigged(LOOKS.hero);
if (play && player.userData.armour) player.userData.armour.setBelt(false);
const villagers = [
  ['fisher', 9.6, 9.4, 2.6], ['keeper', 1.2, -2.2, 0.2], ['smith', -9.6, 3.8, 0.9],
].slice(0, play ? 0 : 3).map(([look, x, z, ry]) => { const v = buildRigged(LOOKS[look]); v.position.set(x, heightAt(x, z), z); v.rotation.y = ry; scene.add(v); return v; });
player.position.set(-0.8, heightAt(-0.8, 0.6), 0.6); if (FULL && anchors) player.position.set(anchors.start.x, heightAt(anchors.start.x, anchors.start.z), anchors.start.z);
scene.add(player);

const camRig = makeCamera();
camRig.zoom = Number(params.get('zoom')) || 30;
camRig.jump(player.position);

let goal = null, focus = null, posed = false, manualMove = false, legYaw = 0, wasBack = false;
const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.33, 20), new THREE.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0.8, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);

const hud = buildHud(SKILL_ROWS, SKILLS);
const ports = portraits(); ports.dog = ports.greyed; hud.setPortraits(ports);

// Unit-frame portraits: render each face once into a small offscreen canvas.
function portraits() {
  const size = 128, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.setSize(size, size); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
  const out = {};
  for (const [key, look] of [['hero', 'hero'], ['greyed', 'greyed'], ['wrought', 'wrought'], ['dummy', 'dummy']]) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x2a241c);
    sc.add(new THREE.HemisphereLight(0xd8d0c0, 0x3a3026, 1.8));
    const key1 = new THREE.DirectionalLight(0xffe0b0, 3.2); key1.position.set(1.2, 1.5, 2); sc.add(key1);
    const ch = look === 'dummy' ? makeDummy() : buildRigged(LOOKS[look]); sc.add(ch); ch.userData.animate(0.5, 0); ch.updateMatrixWorld(true);
    const head = ch.userData.bones.Head.getWorldPosition(new THREE.Vector3()); head.y += 0.06;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 10);
    cam.position.set(head.x + 0.18, head.y + 0.04, head.z + (look === 'wrought' ? 1.1 : 0.75)); cam.lookAt(head);
    r.render(sc, cam); out[key] = r.domElement.toDataURL('image/jpeg', 0.85);
  }
  r.dispose(); r.forceContextLoss();
  return out;
}
const combat = makeCombat({ scene, camera: camRig.cam, player, solids, hud, waves: !params.has('dummy') && !play });
// Day to Fog night, 0..1 (the tutorial drives this as the Fog rolls in).
const MOOD = { day: { sun: 3.6, hemi: 2.1, fog: new THREE.Color(0x5d625f), dens: 0.016, sc: new THREE.Color(0xffd6a0) }, night: { sun: 2.2, hemi: 2.5, fog: new THREE.Color(0x41484a), dens: 0.022, sc: new THREE.Color(0xd08050) } };
function setMoodK(k) {
  const a = MOOD.day, b = MOOD.night, L = THREE.MathUtils.lerp;
  lamp.intensity = k * 14; sun.intensity = L(a.sun, b.sun, k); sun.color.copy(a.sc).lerp(b.sc, k); hemi.intensity = L(a.hemi, b.hemi, k);
  const fc = a.fog.clone().lerp(b.fog, k); scene.background = fc; scene.fog.color = fc; scene.fog.density = L(a.dens, b.dens, k);
}
const perf = { n: 0, sum: 0, level: 0 };
let tut = null, lastFocus = null, snapFade = 0;
const lamp = new THREE.PointLight(0xffc888, 0, 14, 1.5); scene.add(lamp); // the hero's own glow once the Fog is in
let route = null, routeEnd = null;
// Click-to-move walks around buildings: the nav grid (built from collision) gives a route; straight when the way is clear.
function routeTo(p) {
  if (!tut || !tut.nav) { route = null; goal = p.clone(); return; }
  if (!routeEnd || Math.hypot(routeEnd.x - p.x, routeEnd.z - p.z) > 0.3 || !route) {
    routeEnd = p.clone(); const r = tut.nav.path(player.position, p); route = r && r.length > 1 ? r.map((q) => new THREE.Vector3(q.x, 0, q.z)) : null;
    if (r && r.length === 1) { route = null; }
  }
  goal = route ? route[0].clone() : p.clone();
}
const goalTo = (p) => { if (p) { manualMove = true; routeTo(p); } else { goal = null; route = null; routeEnd = null; manualMove = false; } };
const walkables = []; scene.traverse((o) => { if (o.userData.walkable) walkables.push(o); });
makeControls({
  dom: renderer.domElement, camRig, ground, walkables,
  onMove: (p, click) => {
    if (tut) { if (tut.cutscene) return; if (click) tut.cancel(); }
    // Melee: moving cancels the auto-attack. Ranged: keep firing on the move (kiting).
    focus = null; manualMove = true; if (click) routeTo(p); else { route = null; routeEnd = null; goal = p.clone(); } if (!combat.weapon.ranged) combat.stopAuto();
    if (click) { combat.aimStop(); marker.position.copy(p).y += 0.05; marker.visible = true; marker.userData.t = 0; }
  },
  onCursor: (p) => combat.setCursor(p),
  onLeftClick: (ray) => { if (tut && (tut.cutscene || tut.click(ray))) return; combat.leftClick(ray); },
  onSpace: () => combat.autoAttack(),
  onSkillDown: (k) => { if (k === 'd') combat.blockDown(); else if (k === 'f') combat.dodge(); else combat.aimStart(k); },
  onSkillUp: (k) => { if (k === 'd') combat.blockUp(); },
});

// Phone layout: on-screen joystick and buttons (also on any touch-first device).
let stickMove = null;
const touchUI = (quality === 'phone' || matchMedia('(pointer: coarse)').matches)
  ? makeTouch({ combat, player, skills: SKILLS, setMove: (v) => { stickMove = v; } }) : null;
if (touchUI) {
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camRig.cam);
    touchUI.tapTarget(r);
  });
}

addEventListener('resize', () => {
  camRig.cam.aspect = innerWidth / innerHeight; camRig.cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const SPEED = 3.6;
if (play) {
  tut = makeTutorial({ scene, player, combat, solids, collide, anchors: FULL ? anchors : null, hud, buildings, camera: camRig.cam, setGoal: goalTo, setMood: setMoodK });
  renderer.compile(scene, camRig.cam);
  tut.start(Number(params.get('beat')) || 0);
}
let bot = null;

const clock = new THREE.Timer();
let time = 0;
const manual = params.has('manual');
function frame(fixed) {
  clock.update(); const real = fixed ?? Math.min(clock.getDelta(), 0.05); const dt = real * (tut ? tut.timeScale : 1); time += dt;
  let speed = 0, moveYaw = null;
  if (bot) bot(dt);
  if (showcase) showcase.update(dt);
  if (tut) tut.update(dt, real, camRig.cam);
  if (doorTick) doorTick(dt, [player.position, ...(tut ? Object.values(tut.npcs).filter((n) => n.visible).map((n) => n.obj.position) : [])]);
  if (combat.wantMove && !manualMove) goal = combat.wantMove;
  if (tut && tut.cutscene) { goal = null; speed = tut.cutSpeed; }
  if (stickMove) goal = player.position.clone().addScaledVector(stickMove, 1.5);
  if (combat.locked || combat.dashing) goal = null;
  if (goal) {
    const d = new THREE.Vector3(goal.x - player.position.x, 0, goal.z - player.position.z);
    const len = d.length();
    if (route && len < 0.35 && route.length > 1) { route.shift(); goal = route[0].clone(); }
    else if (len < 0.12) { goal = null; manualMove = false; route = null; routeEnd = null; }
    else {
      d.normalize(); const step = Math.min(len, (tut ? tut.speed : SPEED) * dt);
      player.position.x += d.x * step; player.position.z += d.z * step;
      const want = Math.atan2(d.x, d.z);
      moveYaw = want;
      speed = tut ? tut.speed : SPEED;
    }
  }
  // Facing: while a swing, shot or cast is out, turn quickly onto the target and keep tracking it;
  // otherwise face the way you run. Running while attacking, the hips twist so the legs keep
  // running the way you move while the chest stays on the target.
  combat.moving = moveYaw !== null;
  const faceYaw = combat.casting ? combat.castYaw : moveYaw;
  if (faceYaw !== null) { const diff = Math.atan2(Math.sin(faceYaw - player.rotation.y), Math.cos(faceYaw - player.rotation.y)); player.rotation.y += diff * Math.min(1, dt * (combat.casting ? 16 : 12)); }
  let wantLeg = 0, back = false;
  if (combat.casting && moveYaw !== null) {
    const d = Math.atan2(Math.sin(moveYaw - player.rotation.y), Math.cos(moveYaw - player.rotation.y));
    // Running away from the target: backpedal (jog played in reverse, hips turned toward the run's opposite).
    back = Math.abs(d) > (wasBack ? 1.7 : 2.3); // hysteresis, so the legs don't flip back and forth
    const dd = back ? Math.atan2(Math.sin(d + Math.PI), Math.cos(d + Math.PI)) : d;
    wantLeg = THREE.MathUtils.clamp(dd, -1.1, 1.1);
  }
  player.userData.back = back; wasBack = back;
  legYaw += (wantLeg - legYaw) * Math.min(1, dt * 10); if (window.fw && fw.forceLeg != null) legYaw = fw.forceLeg; player.userData.legYaw = legYaw;
  if (!(tut && tut.cutscene)) collide(player.position, solids);
  if (!(tut && tut.cutscene && tut.beat === 'ship' && player.position.y > 0.5)) player.position.y = walkY(player.position);
  if (!posed) player.userData.animate(dt, speed);
  for (const v of villagers) v.userData.animate(dt, 0);
  if (marker.visible) { marker.userData.t += dt; marker.material.opacity = Math.max(0, 0.8 - marker.userData.t); if (marker.userData.t > 0.8) marker.visible = false; }

  lamp.position.set(player.position.x, player.position.y + 3.2, player.position.z);
  // Keep the shadow box centred on the player so detail stays sharp.
  sun.target.position.set(player.position.x, 0, player.position.z);
  sun.position.set(player.position.x - 18, 22, player.position.z + 12);

  grassMesh.userData.update(time);
  water.userData.update(time);
  mist.userData.update(time, dt);
  for (const s of smokeFx) s.userData.update(time, dt);
  combat.update(dt);
  if (touchUI) touchUI.update(combat.state());
  camRig.follow(focus || (tut && tut.focus) || (showcase ? showcase.focus() : player.position), dt);
  const fcs = tut && tut.focus || null; if (fcs !== lastFocus) { lastFocus = fcs; snapFade = 3; }
  fadeOccluders(camRig.cam, (fcs ? fcs.clone() : player.position.clone()).add(new THREE.Vector3(0, fcs ? 0.5 : 1.2, 0)), dt, snapFade-- > 0);
  const sh = combat.vfx.shakeOffset(dt); if (sh) camRig.cam.position.add(sh);
  // Auto quality: if the machine struggles, drop the pixel ratio first, then the shadow map size.
  if (fixed === undefined && !params.has('q')) {
    perf.n++; perf.sum += real;
    if (perf.n >= 90) {
      const avg = perf.sum / perf.n; perf.n = 0; perf.sum = 0;
      if (avg > 0.03 && perf.level < 2) {
        perf.level++;
        if (perf.level === 1 && renderer.getPixelRatio() > 1) renderer.setPixelRatio(1), renderer.setSize(innerWidth, innerHeight);
        else { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
        console.log('auto quality level', perf.level, 'avg ms', (avg * 1000).toFixed(1));
      }
    }
  }
  if (!window.__noRender && (fixed === undefined || fixed.render !== false)) renderer.render(scene, camRig.cam);
  if (!manual) requestAnimationFrame(() => frame());
}
// ?dummy: training-dummy showcase, one move at a time.
const showcase = params.has('dummy') ? makeShowcase({
  combat, player, hud,
  setGoal(g) { goal = g; manualMove = !!g; },
  place(x, z, ry) { player.position.set(x, heightAt(x, z), z); player.rotation.y = ry; goal = null; },
  jump(p) { camRig.jump(p); },
  zoom(z) { camRig.zoom = z; },
}) : null;
frame(manual ? 1 / 30 : undefined);

// Hooks for screenshots and quick checks from the console.
window.fw = {
  setZoom(z) { camRig.zoom = z; camRig.snap(); },
  moveTo(x, z) { player.position.set(x, heightAt(x, z), z); camRig.jump(player.position); },
  face(a) { player.rotation.y = a; },
  // Evening: the sun sinks, the Fog thickens, lamps carry the scene.
  tut: () => tut, setMoodK,
  spawn(k, x, z) { return combat.spawn(k, x, z, { obj: k === 'wrought' ? makeWrought() : k === 'dog' ? makeHound() : undefined, threat: false }); },
  setMood(m) {
    const eve = m === 'evening';
    sun.intensity = eve ? 0.9 : 3.6; sun.color.set(eve ? 0xd08050 : 0xffd6a0);
    hemi.intensity = eve ? 1.3 : 2.1;
    const fc = new THREE.Color(eve ? 0x34383a : 0x5d625f);
    scene.background = fc; scene.fog.color = fc; scene.fog.density = eve ? 0.024 : 0.016;
  },
  lineup() {
    const all = [player, ...villagers];
    all.forEach((c, i) => { const x = -0.6 + i * 1.05, z = 5.2; c.position.set(x, heightAt(x, z), z); c.rotation.y = -0.38; });
    goal = null; focus = new THREE.Vector3(1, heightAt(1, 5.2) - 0.2, 5.2); camRig.zoom = 6; camRig.jump(focus);
  },
  play(n) { posed = false; player.userData.play(n); },
  pose(n, t) { posed = true; player.userData.pose(n, t); },
  weapon(w) { player.userData.setWeapon(w); },
  // Scripted input for recordings (?manual steps time by hand).
  bird(x, z, h = 150, fov = 40) { const c = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 1, 600); c.position.set(x, h, z + 0.01); c.up.set(0, 0, -1); c.lookAt(x, 0, z); const d = scene.fog.density; scene.fog.density = 0.0015; renderer.render(scene, c); scene.fog.density = d; },
  look(x, y, z, az = 0, dist = 14, pitch = 28, fov = 38) { const c = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.5, 400); const p = pitch * Math.PI / 180; c.position.set(x + Math.sin(az) * Math.cos(p) * dist, y + Math.sin(p) * dist, z + Math.cos(az) * Math.cos(p) * dist); c.lookAt(x, y + 1.5, z); renderer.render(scene, c); },
  tp(x, z) { player.position.set(x, heightAt(x, z), z); },
  tutTick(n, dt = 1 / 30) { for (let i = 0; i < n; i++) tut.update(dt, dt, camRig.cam); },
  step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(dt); },
  cursor(x, z) { combat.setCursor(new THREE.Vector3(x, heightAt(x, z), z)); },
  aim(k) { combat.aimStart(k); },
  confirm() { combat.confirm(); },
  go(x, z) { routeTo(new THREE.Vector3(x, heightAt(x, z), z)); },
  wave() { combat.spawnWave(); },
  bot(on = true) { bot = on ? makeBot(combat, player, (g) => { goal = g; }) : null; },
  state() { return combat.state(); },
  get _bones() { return player.userData.bones; },
  dbg() { const t = combat.state().tgt; return { rot: player.rotation.y, castYaw: combat.castYaw, casting: combat.casting, leg: legYaw, auto: combat.state().auto, tyaw: t ? Math.atan2(t.obj.position.x - player.position.x, t.obj.position.z - player.position.z) : null, px: player.position.x, pz: player.position.z, chest: (() => { const b = player.userData.bones; const l = b.upperarm_l.getWorldPosition(new THREE.Vector3()), r = b.upperarm_r.getWorldPosition(new THREE.Vector3()); const d = l.sub(r); return Math.atan2(d.z, -d.x); })(), hips: (() => { const b = player.userData.bones; const l = b.thigh_l.getWorldPosition(new THREE.Vector3()), r = b.thigh_r.getWorldPosition(new THREE.Vector3()); const d = l.sub(r); return Math.atan2(d.z, -d.x); })(), xb: (() => { const o = player.userData.weaponObj('crossbow'); if (!o) return null; const v = new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld); return Math.atan2(v.x, v.z); })() }; },
  show(n) { showcase && showcase.show(n); },
  closeup(z) { if (!showcase) return; showcase.closeup(!!z); if (z) { camRig.zoom = z; camRig.snap(); camRig.jump(showcase.focus()); } },
  info() { return renderer.info.render; },
  // Debug: look at the hero's hands from a side angle (yaw relative to his facing, degrees).
  peek(side = 90, dist = 1.6, h = 1.3) { const a = player.rotation.y + side * Math.PI / 180, c = camRig.cam, p = player.position;
    const saved = c.position.clone(), sq = c.quaternion.clone();
    c.position.set(p.x + Math.sin(a) * dist, p.y + h + 0.3, p.z + Math.cos(a) * dist); c.lookAt(p.x, p.y + h, p.z); renderer.render(scene, c); c.position.copy(saved); c.quaternion.copy(sq); },
};
