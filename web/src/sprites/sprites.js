// Top-down sprite style test: the existing 3D characters rendered from a steep fixed camera into small
// outlined, painted-looking sprites (RimWorld / Norland feel), composited onto a top-down village.
// Everything is generated here; nothing in the game depends on it. Open web/sprites.html (headless: tools/sprites/render.js).
import * as THREE from 'three';
import { loadCharacterAssets, buildRigged, LOOKS } from '../rigged.js';
import { makeArmoured } from '../armour/armour.js';
import { buildTerrain, heightAt } from '../terrain.js';
import { buildVillage } from '../village.js';
import { sea } from '../effects.js';

const PPM = 56;              // pixels per metre
const CELL = 112;            // sprite cell: 112 x 112 px = 2 m x 2 m
const PITCH = THREE.MathUtils.degToRad(52);   // camera looks 52 degrees down
const SS = 3;                // render 3x then box-filter down
const SUN = new THREE.Vector3(-18, 22, 12);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

function lights(scene, shadows = false, ext = 8) {
  scene.add(new THREE.HemisphereLight(0x9aa6ae, 0x3a3026, 2.2));
  const sun = new THREE.DirectionalLight(0xffd6a0, 3.2); sun.position.copy(SUN); scene.add(sun, sun.target);
  if (shadows) { sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -ext * 2, right: ext * 2, top: ext * 2, bottom: -ext * 2, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; }
  return sun;
}
// Steep orthographic camera: screen x = world x, screen up = north (-z). `at` is the world point that lands on `anchor` (0..1 of the frame).
function orthoCam(wPx, hPx, at, anchor = [0.5, 0.5]) {
  const w = wPx / PPM, h = hPx / PPM;
  const cam = new THREE.OrthographicCamera(-w * anchor[0], w * (1 - anchor[0]), h * (1 - anchor[1]), -h * anchor[1], 0.1, 200);
  cam.position.set(at.x, at.y + Math.sin(PITCH) * 60, at.z + Math.cos(PITCH) * 60); cam.lookAt(at); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  return cam;
}
function toCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function downsample(src, w, h) { const c = toCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); return c; }

// ---- painted + outlined look (2D pass on a small sprite) ----------------------------------
function paint(c, { ink = [18, 14, 12], levels = 14, soot = 0.0, outline = 1 } = {}) {
  const w = c.width, h = c.height, x = c.getContext('2d'), id = x.getImageData(0, 0, w, h), d = id.data;
  const a0 = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { a0[i] = d[i * 4 + 3] > 110 ? 1 : 0; d[i * 4 + 3] = a0[i] ? 255 : 0; }
  const q = 255 / levels;
  for (let i = 0; i < w * h; i++) if (a0[i]) {
    // Posterise a little (painted blocks), mute saturation toward a warm grey, add soot toward the bottom edge of the cell.
    let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const l = 0.3 * r + 0.55 * g + 0.15 * b; r = r * 0.82 + l * 0.18; g = g * 0.82 + l * 0.18; b = b * 0.82 + l * 0.18;
    d[i * 4] = Math.round(r / q) * q; d[i * 4 + 1] = Math.round(g / q) * q; d[i * 4 + 2] = Math.round(b / q) * q;
  }
  // Local contrast (unsharp mask) so plates, straps and seams pop at this size, then a warm highlight on the sun-facing (NW) rim.
  const lum = new Float32Array(w * h); for (let i = 0; i < w * h; i++) lum[i] = 0.3 * d[i * 4] + 0.55 * d[i * 4 + 1] + 0.15 * d[i * 4 + 2];
  const base = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx; if (!a0[i]) continue;
    let sum = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * w + dx; if (xx + dx >= 0 && xx + dx < w && y + dy >= 0 && y + dy < h && a0[j]) { sum += lum[j]; n++; } }
    const k = (lum[i] - sum / n) * 1.6;
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, base[i * 4 + c] + k + (c === 0 ? 4 : 0)));
    if (!a0[i - w - 1] || !a0[i - w] || !a0[i - 1]) { d[i * 4] = Math.min(255, d[i * 4] + 34); d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] + 28); d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] + 16); } }
  // Outline: any transparent pixel next to a filled one becomes ink; and a darker inner rim on the shadow side.
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx; if (a0[i]) continue;
    let hit = 0; for (let dy = -outline; dy <= outline; dy++) for (let dx = -outline; dx <= outline; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a0[Y * w + X]) hit = 1; }
    if (hit) { out[i * 4] = ink[0]; out[i * 4 + 1] = ink[1]; out[i * 4 + 2] = ink[2]; out[i * 4 + 3] = 255; }
  }
  // Inner edge lines where depth changes a lot (colour jump), drawn as ink at 45% to separate limbs / gear.
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
    const i = y * w + xx; if (!a0[i]) continue;
    const L = (j) => d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2];
    const e = Math.max(Math.abs(L(i) - L(i + 1)), Math.abs(L(i) - L(i + w)));
    if (e > 150 && a0[i + 1] && a0[i + w]) { for (let k = 0; k < 3; k++) out[i * 4 + k] = out[i * 4 + k] * 0.55 + ink[k] * 0.45; }
  }
  id.data.set(out); x.putImageData(id, 0, 0); return c;
}

// ---- character sprites ------------------------------------------------------------------
const A = await loadCharacterAssets();
const stage = new THREE.Scene(); lights(stage);
const rimL = new THREE.DirectionalLight(0x9ab0c0, 0.9); rimL.position.set(4, 4, -6); stage.add(rimL);
const camFill = new THREE.DirectionalLight(0xd8d0c0, 1.6); camFill.position.set(0, 6, 5); stage.add(camFill);   // from the camera side so faces and fronts read

const LOADOUTS = {
  light:   { label: 'Light + sword', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword' }, tier: 'light', clip: 'Sword_Idle' },
  medium:  { label: 'Medium + sword', look: { ...LOOKS.keeper, weapon: 'sword', hair: 'Hair_Buns', coat: '#4a5044', trim: '#7a3a2a' }, tier: 'medium', clip: 'Sword_Idle' },
  heavy:   { label: 'Heavy + iron arm', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword', hairColor: '#4a4038' }, tier: 'heavy', arm: 'veteran', clip: 'Sword_Idle' },
  gunarm:  { label: 'Medium + cannon arm', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword', hair: 'Hair_Buzzed', beard: false }, tier: 'medium', armL: 'cannon', clip: 'Sword_Idle' },
  scatter: { label: 'Light + scatter arm', look: { ...LOOKS.hero, pauldron: false, weapon: 'none', hairColor: '#2a2420' }, tier: 'light', armL: 'scatter', clip: 'Idle_Loop' },
  fisher:  { label: 'Villager', look: { ...LOOKS.fisher }, tier: null, clip: 'Idle_Loop' },
  smith:   { label: 'Smith', look: { ...LOOKS.smith }, tier: null, clip: 'Idle_Loop' },
  greyed:  { label: 'Greyed (enemy)', look: { ...LOOKS.greyed }, tier: null, clip: 'Zombie_Idle_Loop' },
};
const built = {};
function getChar(key) {
  if (built[key]) return built[key];
  const L = LOADOUTS[key], c = buildRigged(L.look);
  const arm = makeArmoured(c, A); if (L.tier) arm.setAll(L.tier); if (L.arm) arm.setArm(L.arm); if (L.armL) arm.setArmL(L.armL);
  const mixer = new THREE.AnimationMixer(c.children[0]);
  return (built[key] = { c, arm, mixer, L });
}
function pose(e, clipName, t = 0) {
  const clip = A.clips[clipName]; if (!clip) throw new Error('no clip ' + clipName);
  if (e.action) e.action.stop(); e.arm.posture.on = true; e.arm.posture.forClip(clipName);
  e.action = e.mixer.clipAction(clip); e.action.reset().play(); e.action.time = t * clip.duration; e.action.paused = true;
  e.mixer.update(0); e.arm.applyStance();
}
// Render one character facing `ry` (0 = facing south, toward the camera) into a CELL x CELL transparent canvas. Feet land at (50%, 74%).
function sprite(key, { ry = 0, clip, t = 0, cell = CELL } = {}) {
  const e = getChar(key); stage.add(e.c); e.c.position.set(0, 0, 0); e.c.rotation.y = ry;
  pose(e, clip || e.L.clip, t);
  const px = cell * SS, w = cell / PPM;
  const cam = orthoCam(px, px, new THREE.Vector3(0, 0, 0), [0.5, 0.74]); cam.left = -w / 2; cam.right = w / 2; cam.top = 0.74 * w; cam.bottom = -0.26 * w; cam.updateProjectionMatrix();
  renderer.setSize(px, px, false); renderer.setClearColor(0, 0); renderer.render(stage, cam);
  stage.remove(e.c);
  return paint(downsample(renderer.domElement, cell, cell));
}
function blobShadow(ctx, x, y, rx = 22, ry = 9, a = 0.38) {   // soft shadow on the SE side, matching the NW sun
  const g = ctx.createRadialGradient(x + 5, y + 2, 1, x + 5, y + 2, rx);
  g.addColorStop(0, `rgba(10,8,6,${a})`); g.addColorStop(0.6, `rgba(10,8,6,${a * 0.6})`); g.addColorStop(1, 'rgba(10,8,6,0)');
  ctx.save(); ctx.translate(x + 5, y + 2); ctx.scale(1, ry / rx); ctx.translate(-x - 5, -y - 2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + 5, y + 2, rx, 0, 7); ctx.fill(); ctx.restore();
}

// ---- village scene (existing test village, viewed from above) -----------------------------
let village;
function renderVillage(wM = 42, hM = 30, cx = 1, cz = -1) {
  const scene = new THREE.Scene(); const FOG = new THREE.Color(0x3a4a50); scene.background = FOG;
  const sun = lights(scene, true, 24); scene.add(buildTerrain('desktop'));
  const info = buildVillage(scene); scene.add(sea());
  const shrubCols = new Set([0x3a4426, 0x5c5058, 0x26301f]);   // shrub materials render near-black from above: lift them
  scene.traverse((o) => { if (o.isMesh && o.material && o.material.color && shrubCols.has(o.material.color.getHex())) { o.material = o.material.clone(); o.material.map = null; o.material.color.multiplyScalar(o.material.color.getHex() === 0x5c5058 ? 0.6 : 0.85); o.castShadow = false; } });
  scene.traverse((o) => { if (o.isLight && o.isHemisphereLight) o.intensity = 4.2; });
  // keep it painted and flat: no point-light glow washes, no fog
  const w = wM * PPM, h = hM * PPM; const cam = orthoCam(w, h, new THREE.Vector3(cx, 0, cz), [0.5, 0.5]);
  renderer.toneMappingExposure = 2.8; renderer.setSize(w, h, false); renderer.setClearColor(FOG, 1); renderer.render(scene, cam); renderer.toneMappingExposure = 1.9;
  const out = toCanvas(w, h); out.getContext('2d').drawImage(renderer.domElement, 0, 0);
  village = { cam, w, h, scene };
  return out;
}
function project(p) { const v = new THREE.Vector3(p[0], heightAt(p[0], p[1]), p[1]).project(village.cam); return [(v.x * 0.5 + 0.5) * village.w, (1 - (v.y * 0.5 + 0.5)) * village.h]; }
// Painted grade for a whole scene: posterise, warm shadow, soot vignette, film grain.
function grade(c) {
  const x = c.getContext('2d'), w = c.width, h = c.height, id = x.getImageData(0, 0, w, h), d = id.data, q = 255 / 20;
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < w * h; i++) { const n = (rnd() - 0.5) * 7; for (let k = 0; k < 3; k++) { const v = d[i * 4 + k] + n; d[i * 4 + k] = Math.max(0, Math.min(255, Math.round(v / q) * q)); } }
  x.putImageData(id, 0, 0);
  const g = x.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, h * 0.95); g.addColorStop(0, 'rgba(20,14,10,0)'); g.addColorStop(1, 'rgba(20,14,10,0.5)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  return c;
}

// ---- sheets ---------------------------------------------------------------------------
function label(ctx, text, x, y, size = 12, col = '#d8cfbf') { ctx.font = `${size}px Georgia`; ctx.fillStyle = '#12100e'; ctx.fillText(text, x + 1, y + 1); ctx.fillStyle = col; ctx.fillText(text, x, y); }
const BG = '#6a6a52';
function groundBG(ctx, w, h) { ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h); let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < w * h / 40; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(30,34,24,0.18)' : 'rgba(110,112,80,0.12)'; ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2); } }

function sheetCharacters() {
  const keys = ['light', 'medium', 'heavy', 'gunarm', 'scatter', 'greyed'], pad = 10;
  const W = keys.length * (CELL + pad) + pad, H = CELL + 40, c = toCanvas(W, H), x = c.getContext('2d'); groundBG(x, W, H);
  keys.forEach((k, i) => { const ox = pad + i * (CELL + pad); blobShadow(x, ox + CELL / 2, 4 + CELL * 0.74); x.drawImage(sprite(k), ox, 4); label(x, LOADOUTS[k].label, ox - 2, CELL + 22, 10); });
  return c;
}
function sheetFacings(key = 'heavy') {
  const n = 8, pad = 6, W = n * (CELL + pad) + pad, H = CELL + 28, c = toCanvas(W, H), x = c.getContext('2d'); groundBG(x, W, H);
  const names = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  for (let i = 0; i < n; i++) { const ox = pad + i * (CELL + pad); blobShadow(x, ox + CELL / 2, 4 + CELL * 0.74); x.drawImage(sprite(key, { ry: i * Math.PI / 4 }), ox, 4); label(x, names[i], ox + CELL / 2 - 6, CELL + 20, 11); }
  return c;
}
function sheetWalk(key = 'medium', clip = 'Walk_Loop') {
  const n = 8, pad = 6, W = n * (CELL + pad) + pad, H = CELL + 28, c = toCanvas(W, H), x = c.getContext('2d'); groundBG(x, W, H);
  for (let i = 0; i < n; i++) { const ox = pad + i * (CELL + pad); blobShadow(x, ox + CELL / 2, 4 + CELL * 0.74); x.drawImage(sprite(key, { ry: Math.PI * 0.25, clip, t: i / n }), ox, 4); label(x, 'frame ' + (i + 1), ox + 14, CELL + 20, 10); }
  return c;
}
function scaleRef() { // sprite at 1:1 and at 4x (nearest) to show how it is actually drawn
  const s = sprite('gunarm'), c = toCanvas(CELL * 5 + 30, CELL * 4 + 10), x = c.getContext('2d'); groundBG(x, c.width, c.height);
  x.drawImage(s, 4, 4); x.imageSmoothingEnabled = false; x.drawImage(s, 20 + CELL, 4, CELL * 4, CELL * 4); label(x, '1x', 8, CELL + 14, 11); return c;
}

function villageScene() {
  const bg = renderVillage(); const x = bg.getContext('2d');
  const folk = [ // key, world x, z, facing (0 = south)
    ['light', -1.0, 3.8, 0.5], ['medium', 1.9, 4.4, -0.7], ['heavy', -3.6, 7.6, 0.9], ['gunarm', 3.8, 7.6, -0.9], ['scatter', 8.0, 7.0, 4.0],
    ['fisher', 9.6, 9.8, 3.6], ['smith', -6.4, 6.4, 1.2], ['greyed', -16.2, 6.4, 1.6], ['greyed', -17.4, 7.8, 1.3],
  ].sort((a, b) => a[2] - b[2]);
  for (const [k, wx, wz, ry] of folk) { const [px, py] = project([wx, wz]); blobShadow(x, px, py, 15, 6.5, 0.45); const s = sprite(k, { ry }); x.drawImage(s, Math.round(px - CELL / 2), Math.round(py - CELL * 0.74)); }
  grade(bg);
  label(bg.getContext('2d'), `Farhallow corner, ${PPM} px/m, sprites ${CELL}x${CELL}`, 12, 22, 14);
  return bg;
}

// ---- portrait: same models, close camera, same painted pass at higher res ---------------------
function portrait(key, { size = 256, ry = 0.25 } = {}) {
  const e = getChar(key); stage.add(e.c); e.c.position.set(0, 0, 0); e.c.rotation.y = ry; pose(e, 'Idle_Loop', 0.3);
  const head = new THREE.Vector3(); e.c.traverse((o) => { if (o.isBone && /^head$/i.test(o.name)) o.getWorldPosition(head); });
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 30); cam.position.set(head.x + 0.3, head.y + 0.35, head.z + 2.6); cam.lookAt(head.x, head.y - 0.1, head.z);
  const px = size * 2; renderer.setSize(px, px, false); renderer.toneMappingExposure = 2.4; renderer.setClearColor(0x2c2a26, 1); stage.background = new THREE.Color(0x2c2a26); renderer.render(stage, cam); stage.background = null; renderer.toneMappingExposure = 1.9;
  stage.remove(e.c);
  const c = downsample(renderer.domElement, size, size); const x = c.getContext('2d');
  grade(c);
  const g = x.createRadialGradient(size / 2, size / 2, size * 0.35, size / 2, size / 2, size * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,6,0.7)'); x.fillStyle = g; x.fillRect(0, 0, size, size);
  x.strokeStyle = '#6a5640'; x.lineWidth = 4; x.strokeRect(2, 2, size - 4, size - 4); x.strokeStyle = '#1a1511'; x.lineWidth = 2; x.strokeRect(6, 6, size - 12, size - 12);
  return c;
}
function sheetPortraits() {
  const keys = ['smith', 'medium', 'heavy', 'gunarm'], S = 220, c = toCanvas(keys.length * S + (keys.length + 1) * 8, S + 16), x = c.getContext('2d'); x.fillStyle = '#1c1a17'; x.fillRect(0, 0, c.width, c.height);
  keys.forEach((k, i) => x.drawImage(portrait(k, { size: S }), 8 + i * (S + 8), 8)); return c;
}

function villageZoom() { const v = villageScene(), c = toCanvas(900, 560), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(v, 700, 760, 450, 280, 0, 0, 900, 560); return c; }
window.sp = { villageZoom, CELL, PPM, LOADOUTS, sprite, sheetCharacters, sheetFacings, sheetWalk, scaleRef, villageScene, sheetPortraits, portrait,
  png: (c) => c.toDataURL('image/png'), ready: true };
