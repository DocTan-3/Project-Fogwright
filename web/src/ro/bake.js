// Sprite baker: renders the shared 3D characters into 2D sprite atlases for the Ragnarok-style mock-up.
// 8 facings (rows) x 16 frames (cols: 2 idle, 8 walk, 6 attack). Cell 128 x 144 px, character about 100 px tall.
// Run headless with tools/ro/bake.js. In a real build this runs offline and the game loads the PNG atlases.
import * as THREE from 'three';
import { loadCharacterAssets, buildRigged, LOOKS } from '../rigged.js';
import { makeArmoured } from '../armour/armour.js';

export const CELL_W = 160, CELL_H = 144, COLS = 16, ROWS = 8;
export const PPM = 76;                                   // pixels per metre at the character
export const PITCH = THREE.MathUtils.degToRad(42);       // same pitch as the world camera
const SS = 3;                                            // render 3x, box-filter down, then paint
const FEET = [0.5, 120 / 144];                           // feet land here in the cell
export const FRAMES = { idle: [0, 2], walk: [2, 8], attack: [10, 6] };

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.8;
renderer.shadowMap.enabled = false;
const toCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function downsample(src, w, h) { const c = toCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); return c; }

// Painted + ink-outlined pass (grim): posterise a little, mute toward warm grey, local contrast, sun-side rim, 1 px ink line.
export function paint(c, { ink = [14, 11, 10], levels = 16, outline = 1, mute = 0.2 } = {}) {
  const w = c.width, h = c.height, x = c.getContext('2d'), id = x.getImageData(0, 0, w, h), d = id.data;
  const a0 = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { a0[i] = d[i * 4 + 3] > 120 ? 1 : 0; d[i * 4 + 3] = a0[i] ? 255 : 0; }
  const q = 255 / levels;
  for (let i = 0; i < w * h; i++) if (a0[i]) {
    let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const l = 0.3 * r + 0.55 * g + 0.15 * b; r = r * (1 - mute) + l * mute; g = g * (1 - mute) + l * mute; b = b * (1 - mute) + l * mute;
    d[i * 4] = Math.round(r / q) * q; d[i * 4 + 1] = Math.round(g / q) * q; d[i * 4 + 2] = Math.round(b / q) * q;
  }
  const lum = new Float32Array(w * h); for (let i = 0; i < w * h; i++) lum[i] = 0.3 * d[i * 4] + 0.55 * d[i * 4 + 1] + 0.15 * d[i * 4 + 2];
  const base = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx; if (!a0[i]) continue;
    let sum = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * w + dx; if (xx + dx >= 0 && xx + dx < w && y + dy >= 0 && y + dy < h && a0[j]) { sum += lum[j]; n++; } }
    const k = (lum[i] - sum / n) * 1.5;
    for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = Math.max(0, Math.min(255, base[i * 4 + ch] + k));
    if (!a0[i - w - 1] || !a0[i - w] || !a0[i - 1]) { d[i * 4] = Math.min(255, d[i * 4] + 22); d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] + 18); d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] + 10); } }
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx; if (a0[i]) continue;
    let hit = 0; for (let dy = -outline; dy <= outline; dy++) for (let dx = -outline; dx <= outline; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a0[Y * w + X]) hit = 1; }
    if (hit) { out[i * 4] = ink[0]; out[i * 4 + 1] = ink[1]; out[i * 4 + 2] = ink[2]; out[i * 4 + 3] = 255; }
  }
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
    const i = y * w + xx; if (!a0[i]) continue;
    const L = (j) => d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2];
    const e = Math.max(Math.abs(L(i) - L(i + 1)), Math.abs(L(i) - L(i + w)));
    if (e > 140 && a0[i + 1] && a0[i + w]) { for (let k = 0; k < 3; k++) out[i * 4 + k] = out[i * 4 + k] * 0.5 + ink[k] * 0.5; }
  }
  id.data.set(out); x.putImageData(id, 0, 0); return c;
}

// ---- stage -------------------------------------------------------------------------------
export const A = await loadCharacterAssets();
const stage = new THREE.Scene();
stage.add(new THREE.HemisphereLight(0x8d98a0, 0x3a3026, 1.9));
const sun = new THREE.DirectionalLight(0xffd0a0, 2.6); sun.position.set(-8, 12, 6); stage.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x8aa0b0, 0.8); rim.position.set(5, 5, -7); stage.add(rim);
const fill = new THREE.DirectionalLight(0xd0c8b8, 1.3); fill.position.set(0, 5, 8); stage.add(fill);

export const LOADOUTS = {
  light:  { label: 'Light armour, sword', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword' }, tier: 'light', set: 'sword' },
  medium: { label: 'Medium armour, sword', look: { ...LOOKS.keeper, weapon: 'sword', hair: 'Hair_Buns', coat: '#4a5044', trim: '#7a3a2a' }, tier: 'medium', set: 'sword' },
  heavy:  { label: 'Heavy armour, iron arm', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword', hairColor: '#4a4038' }, tier: 'heavy', arm: 'veteran', set: 'sword' },
  gunarm: { label: 'Gun-arm (cannon bracer)', look: { ...LOOKS.hero, pauldron: false, weapon: 'sword', hair: 'Hair_Buzzed', beard: false }, tier: 'medium', armL: 'cannon', set: 'sword', attackClip: 'Spell_Simple_Shoot' },
  greyed: { label: 'Greyed (enemy)', look: { ...LOOKS.greyed }, tier: null, set: 'zombie' },
  smith:  { label: 'Dunn the smith', look: { ...LOOKS.smith, hairColor: '#8a8478' }, tier: null, set: 'folk' },
  fisher: { label: 'Fisher', look: { ...LOOKS.fisher }, tier: null, set: 'folk' },
  keeper: { label: 'Maren, innkeeper', look: { ...LOOKS.keeper }, tier: null, set: 'folk' },
};
const SETS = {
  sword: { idle: 'Sword_Idle', walk: 'Walk_Loop', attack: 'Sword_Attack' },
  zombie: { idle: 'Zombie_Idle_Loop', walk: 'Zombie_Walk_Fwd_Loop', attack: 'Zombie_Scratch' },
  folk: { idle: 'Idle_Loop', walk: 'Walk_Loop', attack: null },
};
export const built = {};
export function getChar(key, override = null) {
  const id = key + (override ? JSON.stringify(override) : '');
  if (built[id]) return built[id];
  const L = { ...LOADOUTS[key], ...(override || {}) }, c = buildRigged(L.look);
  const arm = makeArmoured(c, A); if (L.tier) arm.setAll(L.tier); if (L.arm) arm.setArm(L.arm); if (L.armL) arm.setArmL(L.armL);
  if (L.equip) for (const [s, t] of Object.entries(L.equip)) arm.equip(s, t);
  const mixer = new THREE.AnimationMixer(c.children[0]);
  return (built[id] = { c, arm, mixer, L, key });
}
export function pose(e, clipName, t = 0) {
  const clip = A.clips[clipName]; if (!clip) throw new Error('no clip ' + clipName);
  if (e.action) e.action.stop(); e.arm.posture.on = true; e.arm.posture.forClip(clipName);
  e.action = e.mixer.clipAction(clip); e.action.reset().play(); e.action.time = t * clip.duration; e.action.paused = true;
  e.mixer.update(0); e.arm.applyStance();
}
const _cam = (() => {
  const w = CELL_W / PPM, h = CELL_H / (PPM * Math.cos(PITCH));
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h * (1 - FEET[1]) * 0 + h * FEET[1] * Math.cos(PITCH) * 0 + 0, 0, 0.1, 100);
  return { w, h };
})();
// Ortho camera: looks down at PITCH, so a vertical metre covers cos(PITCH) * PPM pixels. Feet (world origin) land at FEET of the cell.
export function camera() {
  const wM = CELL_W / PPM, hM = CELL_H / PPM;      // screen-space extent in metres
  const cam = new THREE.OrthographicCamera(-wM * FEET[0], wM * (1 - FEET[0]), hM * FEET[1], -hM * (1 - FEET[1]), 0.1, 100);
  const D = 30; cam.position.set(0, Math.sin(PITCH) * D, Math.cos(PITCH) * D); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  return cam;
}
const CAM = camera();

// Render one character into a CELL_W x CELL_H canvas. `ry` = facing (0 = toward the camera / south).
export function render(e, { ry = 0, clip, t = 0, hideFn = null, raw = false } = {}) {
  stage.add(e.c); e.c.position.set(0, 0, 0); e.c.rotation.y = ry; pose(e, clip, t);
  if (hideFn) hideFn(true);
  const pw = CELL_W * SS, ph = CELL_H * SS;
  renderer.setSize(pw, ph, false); renderer.setClearColor(0, 0); renderer.render(stage, CAM);
  if (hideFn) hideFn(false);
  stage.remove(e.c);
  const c = downsample(renderer.domElement, CELL_W, CELL_H);
  return raw ? c : paint(c);
}

export function bakeAtlas(key) {
  const e = getChar(key), S = { ...SETS[e.L.set] }; if (e.L.attackClip) S.attack = e.L.attackClip;
  const atlas = toCanvas(CELL_W * COLS, CELL_H * ROWS), ax = atlas.getContext('2d');
  for (let dir = 0; dir < 8; dir++) {
    const ry = dir * Math.PI / 4;
    for (let i = 0; i < 2; i++) ax.drawImage(render(e, { ry, clip: S.idle, t: 0.5 * i }), (FRAMES.idle[0] + i) * CELL_W, dir * CELL_H);
    for (let i = 0; i < 8; i++) ax.drawImage(render(e, { ry, clip: S.walk, t: i / 8 }), (FRAMES.walk[0] + i) * CELL_W, dir * CELL_H);
    if (S.attack) for (let i = 0; i < 6; i++) ax.drawImage(render(e, { ry, clip: S.attack, t: i / 6 * 0.85 }), (FRAMES.attack[0] + i) * CELL_W, dir * CELL_H);
  }
  return atlas;
}
window.bake = { ready: true, LOADOUTS, CELL_W, CELL_H, COLS, ROWS, FRAMES, PPM, bakeAtlas, render, getChar, png: (c) => c.toDataURL('image/png'), THREE };

// ---- layered sprites: render one equipment layer at a time with the same camera and pose, composite in depth order, then paint once ----
export function classify(e) {
  const L = {}, put = (l, o) => (L[l] ||= []).push(o), seen = new Set();
  const boneOf = (o) => { for (let p = o; p; p = p.parent) if (p.isBone) return p.name; return ''; };
  for (const m of e.arm.shells) { put(m.userData.piece.slot, m); seen.add(m); }
  for (const r of e.arm.rigid) r.traverse((o) => { if (!o.isMesh) return; seen.add(o);
    const n = String(o.userData.rigid || r.userData.rigid || ''), b = boneOf(o);
    put(/arm/i.test(n) && !/pauldron/i.test(n) ? 'arm' : /nasal/.test(n) || /^Head$/i.test(b) ? 'helmet' : /buckle|pouch/.test(n) ? 'belt' : /hand|lowerarm/i.test(b) ? 'gloves' : /thigh|calf|foot|ball/i.test(b) ? 'legs' : 'chest', o); });
  e.c.traverse((o) => { if (!o.isMesh || seen.has(o)) return; put(o.isSkinnedMesh ? 'body' : 'weapon', o); });
  return L;
}
const LAYER_ORDER_HINT = ['body', 'legs', 'boots', 'chest', 'belt', 'gloves', 'helmet', 'arm', 'weapon'];
export function layerImages(e, { ry, clip, t = 0 }) {
  const L = classify(e), all = []; for (const l of Object.values(L)) all.push(...l);
  const out = [];
  for (const [name, meshes] of Object.entries(L)) {
    const set = new Set(meshes);
    // root-level helper: hide every mesh that is not in this layer (skinned meshes keep their skeleton, so the pose is identical)
    const was = all.map((o) => o.visible);
    const hideFn = (on) => { if (on) all.forEach((o) => { o.visible = set.has(o) ? was[all.indexOf(o)] : false; }); else all.forEach((o, i) => { o.visible = was[i]; }); };
    const c = render(e, { ry, clip, t, hideFn, raw: true });
    // depth key: distance of the layer's centre from the camera (larger = farther = drawn first)
    stage.add(e.c); e.c.rotation.y = ry; e.c.updateMatrixWorld(true);
    const bb = new THREE.Box3(); for (const o of meshes) if (o.visible !== false) bb.expandByObject(o); stage.remove(e.c);
    const cen = bb.getCenter(new THREE.Vector3()), z = cen.z * Math.cos(PITCH) - cen.y * Math.sin(PITCH);   // + = nearer the camera
    out.push({ name, c, z, empty: bb.isEmpty() });
  }
  return out.filter((l) => !l.empty).sort((a, b) => a.z - b.z);
}
// Worn pieces stack in a fixed order (the body goes late so the head and neck sit in front of the collar; the helmet last).
// Held or bolted-on parts (weapon, gun arm) go behind or in front of the whole stack by depth. This is the per-facing draw order a real build would store.
const STACK = ['legs', 'boots', 'chest', 'belt', 'gloves', 'body', 'helmet'];
export function composite(layers, skip = []) {
  const c = toCanvas(CELL_W, CELL_H), x = c.getContext('2d'), ls = layers.filter((l) => !skip.includes(l.name));
  const stack = STACK.map((n) => ls.find((l) => l.name === n)).filter(Boolean), bodyZ = (ls.find((l) => l.name === 'body') || { z: 0 }).z;
  const extra = ls.filter((l) => !STACK.includes(l.name)), behind = extra.filter((l) => l.z < bodyZ), front = extra.filter((l) => l.z >= bodyZ);
  for (const l of [...behind, ...stack, ...front]) x.drawImage(l.c, 0, 0);
  return paint(c);
}
window.bake.layerImages = layerImages; window.bake.composite = composite; window.bake.classify = (k, o) => { const L = classify(getChar(k, o)); return Object.fromEntries(Object.entries(L).map(([a, b]) => [a, b.length])); };

// ---- contact sheets for review ------------------------------------------------------------
const BGC = '#625f4c';
function bg(w, h) { const c = toCanvas(w, h), x = c.getContext('2d'); x.fillStyle = BGC; x.fillRect(0, 0, w, h); let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < w * h / 60; i++) { x.fillStyle = r() < 0.5 ? 'rgba(20,22,16,0.16)' : 'rgba(120,120,92,0.10)'; x.fillRect(r() * w, r() * h, 2 + r() * 3, 2); } return c; }
function label(x, text, px, py, size = 13) { x.font = `${size}px Georgia`; x.fillStyle = '#100d0a'; x.fillText(text, px + 1, py + 1); x.fillStyle = '#e0d6c2'; x.fillText(text, px, py); }
function shadow(x, cx, cy, sc = 1) { const g = x.createRadialGradient(cx, cy, 2, cx, cy, 30 * sc); g.addColorStop(0, 'rgba(8,6,4,0.55)'); g.addColorStop(1, 'rgba(8,6,4,0)'); x.save(); x.translate(cx, cy); x.scale(1, 0.45); x.translate(-cx, -cy); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 30 * sc, 0, 7); x.fill(); x.restore(); }
function put(x, img, px, py, k = 1) { x.imageSmoothingEnabled = false; shadow(x, px + CELL_W * k / 2 + 4 * k, py + 120 * k + 2 * k, k); x.drawImage(img, px, py, CELL_W * k, CELL_H * k); }

export function sheetCast() {
  const keys = Object.keys(LOADOUTS), pad = 6, W = keys.length * (CELL_W + pad) + pad, H = CELL_H + 34, c = bg(W, H), x = c.getContext('2d');
  keys.forEach((k, i) => { const e = getChar(k), S = SETS[e.L.set]; put(x, render(e, { ry: 0.0, clip: S.idle, t: 0 }), pad + i * (CELL_W + pad), 4); label(x, LOADOUTS[k].label, pad + i * (CELL_W + pad) + 4, CELL_H + 22, 11); });
  return c;
}
export function sheetFacings(key = 'heavy') {
  const names = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'], pad = 4, W = 8 * (CELL_W + pad) + pad, H = CELL_H * 3 + 60, c = bg(W, H), x = c.getContext('2d'), e = getChar(key), S = SETS[e.L.set];
  for (let d = 0; d < 8; d++) { const img = render(e, { ry: d * Math.PI / 4, clip: S.idle, t: 0 }); put(x, img, pad + d * (CELL_W + pad), 4); label(x, names[d], pad + d * (CELL_W + pad) + CELL_W / 2 - 8, CELL_H + 16, 12); }
  label(x, `${LOADOUTS[key].label}: 8 facings at 1x (${CELL_W} x ${CELL_H} px cells, character about 100 px tall), and the S, E, N facings at 3x with no smoothing`, 8, CELL_H + 40, 12);
  [0, 2, 4].forEach((d, i) => put(x, render(e, { ry: d * Math.PI / 4, clip: S.idle, t: 0 }), 40 + i * (CELL_W * 3 + 30), CELL_H + 52, 3));
  return c;
}
export function sheetWalk(key = 'medium', dir = 1) {
  const pad = 4, N = 8, W = N * (CELL_W + pad) + pad, H = CELL_H * 2 + 50, c = bg(W, H), x = c.getContext('2d'), e = getChar(key), S = SETS[e.L.set];
  for (let i = 0; i < N; i++) { put(x, render(e, { ry: dir * Math.PI / 4, clip: S.walk, t: i / N }), pad + i * (CELL_W + pad), 4); label(x, 'walk ' + (i + 1), pad + i * (CELL_W + pad) + 50, CELL_H + 16, 11); }
  const k2 = 'light', e2 = getChar(k2);
  for (let i = 0; i < 6; i++) { put(x, render(e2, { ry: 1 * Math.PI / 4, clip: 'Sword_Attack', t: i / 6 * 0.85 }), pad + i * (CELL_W + pad), CELL_H + 26); label(x, 'sword attack ' + (i + 1), pad + i * (CELL_W + pad) + 36, CELL_H * 2 + 42, 11); }
  return c;
}
export function sheetLayers() {
  const base = { look: { ...LOOKS.hero, pauldron: false, weapon: 'sword', hair: 'Hair_Buzzed', beard: false }, tier: 'medium', armL: 'cannon', set: 'sword' };
  const mk = (o) => getChar('gunarm', { ...base, ...o }), ry = Math.PI / 4, clip = 'Sword_Idle';
  const pad = 6, W = 9 * (CELL_W + pad) + pad, K = 2, H = 20 + CELL_H + 40 + 4 * (CELL_H * K / 1 + 44) + 20, c = bg(W, H), x = c.getContext('2d');
  // row 1: the layers of one character, drawn one by one, then composited
  const full = mk({}), L = layerImages(full, { ry, clip, t: 0 }), want = ['body', 'legs', 'boots', 'chest', 'belt', 'gloves', 'helmet', 'weapon', 'arm'];
  label(x, 'One character, split into 2D layers (same camera and pose; each layer is its own sprite sheet). Right: all layers composited and ink-outlined.', 8, 16, 13);
  const shown = ['body', 'legs', 'chest', 'gloves', 'helmet', 'weapon', 'arm'];
  shown.forEach((n, i) => { const l = L.find((q) => q.name === n); if (l) { const cc = toCanvas(CELL_W, CELL_H); cc.getContext('2d').drawImage(l.c, 0, 0); put(x, paint(cc), pad + i * (CELL_W + pad), 24); } label(x, n === 'legs' ? 'legs + boots' : n === 'arm' ? 'gun arm' : n, pad + i * (CELL_W + pad) + 44, CELL_H + 34, 12); });
  put(x, composite(L), pad + 7 * (CELL_W + pad), 24); label(x, 'composite', pad + 7 * (CELL_W + pad) + 44, CELL_H + 34, 12);
  put(x, render(full, { ry, clip, t: 0 }), pad + 8 * (CELL_W + pad), 24); label(x, 'direct 3D render', pad + 8 * (CELL_W + pad) + 30, CELL_H + 34, 12);
  // rows 2-5: swap one layer, everything else unchanged
  const rows = [
    ['Swap helmet', [['none', { equip: { helmet: null } }], ['light', { equip: { helmet: 'light' } }], ['medium', {}], ['heavy', { equip: { helmet: 'heavy' } }]]],
    ['Swap body armour (chest + legs + boots + gloves)', [['none (cloth)', { tier: null }], ['light', { tier: 'light' }], ['medium', {}], ['heavy', { tier: 'heavy' }]]],
    ['Swap arm', [['flesh', { armL: null }], ['iron arm (right)', { armL: null, arm: 'veteran' }], ['cannon bracer (left)', {}], ['scatter bell (left)', { armL: 'scatter' }]]],
    ['Swap weapon', [['none', { look: { ...base.look, weapon: 'none' } }], ['sword', {}]]],
  ];
  let y = CELL_H + 52;
  for (const [title, opts] of rows) {
    label(x, title, 8, y + 14, 13); y += 20;
    opts.forEach(([name, o], i) => { const e = mk(o); const img = composite(layerImages(e, { ry, clip, t: 0 })); put(x, img, pad + i * (CELL_W * K + 20), y, K); label(x, name, pad + i * (CELL_W * K + 20) + 90, y + CELL_H * K + 12, 12); });
    y += CELL_H * K + 22;
  }
  return c;
}
Object.assign(window.bake, { sheetCast, sheetFacings, sheetWalk, sheetLayers });
