// Billboarded sprite actors and pixel-style skill effects for the Ragnarok-style mock-up.
// Everything is a function of time T (setTime), so screenshots are repeatable.
import * as THREE_NS from 'three';
import { heightAt } from '../terrain.js';

const TINT = new THREE_NS.Color(1.35, 1.32, 1.3), TINT_E = new THREE_NS.Color(1.25, 1.25, 1.22);
const DIRS = 8, PPM = 76, CELL_W = 160, CELL_H = 144, COLS = 16, ROWS = 8, PITCH = THREE_NS.MathUtils.degToRad(42);
const PW = CELL_W / PPM, PH = CELL_H / (PPM * Math.cos(PITCH));      // billboard size in metres (true vertical extent)
const FEET_Y = 120 / 144;                                           // feet position within the cell, from the top

const load = (url) => new Promise((res, rej) => new THREE_NS.TextureLoader().load(url, res, undefined, rej));
const nearest = (t) => { t.magFilter = THREE_NS.NearestFilter; t.minFilter = THREE_NS.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE_NS.SRGBColorSpace; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- pixel look for effect art: hard alpha, 4-tone colour ramp, 1 px ink edge ----------------
function pixelate(c, ramp, ink = [16, 12, 10]) {
  const w = c.width, h = c.height, x = c.getContext('2d'), id = x.getImageData(0, 0, w, h), d = id.data, a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 90 ? 1 : 0;
  for (let i = 0; i < w * h; i++) if (a[i]) {
    const l = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.55 + d[i * 4 + 2] * 0.15) / 255 * (d[i * 4 + 3] / 255 * 0.4 + 0.6);
    const k = Math.min(ramp.length - 1, Math.max(0, Math.floor(l * ramp.length)));
    d[i * 4] = ramp[k][0]; d[i * 4 + 1] = ramp[k][1]; d[i * 4 + 2] = ramp[k][2]; d[i * 4 + 3] = 255;
  } else d[i * 4 + 3] = 0;
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const i = y * w + xx; if (a[i]) continue;
    let hit = false; for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1; dx++) { const X = xx + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a[Y * w + X]) { hit = true; break; } }
    if (hit) { out[i * 4] = ink[0]; out[i * 4 + 1] = ink[1]; out[i * 4 + 2] = ink[2]; out[i * 4 + 3] = 255; } }
  id.data.set(out); x.putImageData(id, 0, 0); return c;
}
const RAMP_FIRE = [[40, 26, 22], [112, 40, 22], [196, 86, 30], [238, 156, 52], [255, 226, 150]];
const RAMP_STEEL = [[60, 62, 66], [124, 128, 132], [190, 194, 196], [246, 244, 232]];
const RAMP_SMOKE = [[30, 28, 28], [56, 52, 50], [88, 82, 76], [124, 116, 106]];

function slashFrames() {   // 6 frames of a crescent sweep, 128 x 128 each, strip layout
  const N = 6, S = 128, strip = canvas(S * N, S);
  for (let f = 0; f < N; f++) {
    const c = canvas(S, S), g = c.getContext('2d'), p = (f + 1) / N, a0 = -Math.PI * 0.92, a1 = a0 + Math.PI * 0.8 * p;
    g.translate(S / 2, S * 0.62);
    // crescent: outer arc from tail a0 to head a1, inner arc back; width grows toward the head
    const R = 50, steps = 28; g.beginPath();
    for (let i = 0; i <= steps; i++) { const t = i / steps, a = a0 + (a1 - a0) * t; g.lineTo(Math.cos(a) * (R + 2 + 7 * t), Math.sin(a) * (R + 2 + 7 * t) * 0.8); }
    for (let i = steps; i >= 0; i--) { const t = i / steps, a = a0 + (a1 - a0) * t; const wd = 3 + 15 * t * t; g.lineTo(Math.cos(a) * (R + 2 + 7 * t - wd), Math.sin(a) * (R + 2 + 7 * t - wd) * 0.8); }
    const lg = g.createLinearGradient(Math.cos(a0) * R, 0, Math.cos(a1) * R, 0); lg.addColorStop(0, 'rgba(150,150,150,0.5)'); lg.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = lg; g.fill();
    // sparks at the head
    g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const a = a1 + (rnd() - 0.2) * 0.5, r = R + 8 + rnd() * 16; g.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.8, 2, 2); }
    pixelate(c, RAMP_STEEL); strip.getContext('2d').drawImage(c, f * S, 0);
  }
  return strip;
}
function boomFrames() {    // 8 frames: fireball swells, cools to smoke. 128 x 128 each.
  const N = 8, S = 128, strip = canvas(S * N, S);
  const lumps = Array.from({ length: 16 }, (_, i) => ({ a: i / 16 * Math.PI * 2, k: 0.7 + rnd() * 0.5 }));
  for (let f = 0; f < N; f++) {
    const c = canvas(S, S), g = c.getContext('2d'), p = f / (N - 1), grow = 1 - Math.pow(1 - Math.min(1, p * 1.6), 2);
    g.translate(S / 2, S * 0.64);
    const R = 14 + 44 * grow, fade = Math.max(0, 1 - Math.max(0, p - 0.45) / 0.55);
    // smoke body (later frames), then the fire core
    g.fillStyle = `rgba(150,140,125,${0.15 + 0.85 * (1 - fade) * 0.8 + 0.2})`; g.beginPath();
    lumps.forEach((l, i) => { const r = R * l.k * (1 + 0.25 * p), x = Math.cos(l.a) * r, y = Math.sin(l.a) * r * 0.75 - p * 18; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill();
    if (fade > 0) {
      const gr = g.createRadialGradient(0, -p * 10, 2, 0, -p * 10, R * 0.95); gr.addColorStop(0, `rgba(255,250,200,${fade})`); gr.addColorStop(0.35, `rgba(255,170,60,${fade})`); gr.addColorStop(0.75, `rgba(150,50,20,${fade * 0.9})`); gr.addColorStop(1, 'rgba(80,30,20,0)');
      g.fillStyle = gr; g.beginPath(); lumps.forEach((l, i) => { const r = R * l.k * 0.9, x = Math.cos(l.a) * r, y = Math.sin(l.a) * r * 0.75 - p * 10; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill();
    }
    g.fillStyle = '#ffe9a0'; if (p < 0.6) for (let i = 0; i < 9; i++) { const a = rnd() * Math.PI * 2, r = R * (1.0 + rnd() * 0.7); g.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.75 - 6, 3, 3); }
    pixelate(c, p < 0.55 ? RAMP_FIRE : RAMP_SMOKE); strip.getContext('2d').drawImage(c, f * S, 0);
  }
  return strip;
}
function flashFrames() {   // muzzle flash, 3 frames, 64 x 64
  const N = 3, S = 64, strip = canvas(S * N, S);
  for (let f = 0; f < N; f++) {
    const c = canvas(S, S), g = c.getContext('2d'), R = [26, 20, 12][f]; g.translate(S / 2, S / 2);
    g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? R * 0.35 : R * (0.8 + rnd() * 0.3); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    pixelate(c, RAMP_FIRE); strip.getContext('2d').drawImage(c, f * S, 0);
  }
  return strip;
}
function ringTex() {       // ground shockwave, drawn flat: a thin broken ring of kicked-up dust with a few embers
  const S = 256, c = canvas(S, S), g = c.getContext('2d'); g.translate(S / 2, S / 2);
  for (let r = 122; r > 96; r -= 1) { const k = (r - 96) / 26, a = Math.pow(Math.sin(k * Math.PI), 0.8); g.strokeStyle = `rgba(255,${190 - 80 * k | 0},${110 - 50 * k | 0},${a})`; g.lineWidth = 1.7; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { const a = rnd() * 7, r = 96 + rnd() * 28; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 3 + rnd() * 6, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 30; i++) { const a = rnd() * 7, r = 70 + rnd() * 52; g.fillStyle = rnd() < 0.5 ? '#ffc070' : '#b89a78'; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 4, 4); }
  const out = canvas(128, 128), og = out.getContext('2d'); og.imageSmoothingEnabled = false; og.drawImage(c, 0, 0, 128, 128);
  return pixelate(out, [[44, 34, 26], [96, 74, 52], [168, 124, 76], [236, 186, 110]]);
}
function wedgeTex() {      // red skillshot indicator: a narrow cone, 2:1
  const c = canvas(256, 128), g = c.getContext('2d');
  g.fillStyle = 'rgba(190,40,30,0.38)'; g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 8); g.lineTo(256, 120); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,90,70,0.95)'; g.lineWidth = 3; g.stroke();
  return c;
}
function circleTex() {     // target circle at the end of the indicator
  const c = canvas(128, 128), g = c.getContext('2d'); g.fillStyle = 'rgba(190,40,30,0.30)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,90,70,0.95)'; g.lineWidth = 4; g.stroke(); return c;
}
function shadowTex() { const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(8,6,4,0.75)'); gr.addColorStop(0.6, 'rgba(8,6,4,0.45)'); gr.addColorStop(1, 'rgba(8,6,4,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; }
function plateTex(text, { hp = null, col = '#d8cfbf' } = {}) {   // RO-style name plate: text + optional HP bar, drawn at 1:1 pixels
  const c = canvas(96, 24), g = c.getContext('2d'); g.font = '11px Georgia'; g.textAlign = 'center';
  g.fillStyle = '#0e0b09'; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.fillText(text, 48 + dx, 11 + dy); g.fillStyle = col; g.fillText(text, 48, 11);
  if (hp !== null) { g.fillStyle = '#0e0b09'; g.fillRect(28, 15, 40, 6); g.fillStyle = '#4a1612'; g.fillRect(29, 16, 38, 4); g.fillStyle = '#b8402a'; g.fillRect(29, 16, 38 * hp, 4); }
  return c;
}

export async function makeActors(scene, world, THREE) {
  const meta = await (await fetch('assets/ro/meta.json')).json();
  const keys = ['light', 'medium', 'heavy', 'gunarm', 'greyed', 'smith', 'fisher', 'keeper'];
  const atlas = {}; await Promise.all(keys.map(async (k) => { atlas[k] = nearest(await load(`assets/ro/${k}.png`)); }));
  const geo = new THREE.PlaneGeometry(PW, PH);
  const shGeo = new THREE.PlaneGeometry(1.5, 0.85), shMap = new THREE.CanvasTexture(shadowTex());
  const list = [];
  const dirOf = (ry) => ((Math.round(ry / (Math.PI / 4)) % DIRS) + DIRS) % DIRS;

  // spec: key, name, hp (enemy bar), tint, then either `path` (patrol, ping-pong) or `at` + `face` (stand), optional `attack` {period, phase, dur}
  function add(spec) {
    const tex = atlas[spec.key].clone(); tex.needsUpdate = true; tex.repeat.set(1 / COLS, 1 / ROWS);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.45, fog: true, color: new THREE.Color(spec.tint || TINT) });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; scene.add(mesh);
    const sh = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ map: shMap, transparent: true, depthWrite: false, fog: true })); sh.rotation.x = -Math.PI / 2; sh.renderOrder = 2; sh.material.polygonOffset = true; sh.material.polygonOffsetFactor = -4; sh.material.polygonOffsetUnits = -4; scene.add(sh);
    let plate = null;
    if (spec.name) {
      const pt = new THREE.CanvasTexture(plateTex(spec.name, { hp: spec.hp ?? null, col: spec.hp != null ? '#e0b8a8' : '#d8cfbf' })); pt.magFilter = pt.minFilter = THREE.NearestFilter; pt.generateMipmaps = false;
      plate = new THREE.Mesh(new THREE.PlaneGeometry(96 / PPM, 24 / PPM), new THREE.MeshBasicMaterial({ map: pt, transparent: true, depthTest: false, fog: false })); plate.renderOrder = 10; scene.add(plate);
    }
    const a = { spec, mesh, sh, plate, x: 0, z: 0, dir: 0, anim: 'idle', frame: 0, flash: 0 };
    // patrol lengths
    if (spec.path) { a.seg = []; a.len = 0; for (let i = 0; i < spec.path.length - 1; i++) { const d = Math.hypot(spec.path[i + 1][0] - spec.path[i][0], spec.path[i + 1][1] - spec.path[i][1]); a.seg.push(d); a.len += d; } }
    list.push(a); return a;
  }
  function at(a, dist) {   // position along the ping-pong path
    const L = a.len, m = ((dist % (2 * L)) + 2 * L) % (2 * L), fwd = m <= L, s = fwd ? m : 2 * L - m;
    let acc = 0; const P = a.spec.path;
    for (let i = 0; i < a.seg.length; i++) { if (s <= acc + a.seg[i] || i === a.seg.length - 1) { const k = Math.min(1, (s - acc) / a.seg[i]), dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1];
      return { x: P[i][0] + dx * k, z: P[i][1] + dz * k, ry: Math.atan2(fwd ? dx : -dx, fwd ? dz : -dz) }; } acc += a.seg[i]; }
  }
  function update(t) {
    for (const a of list) {
      const s = a.spec; let ry = s.face || 0, anim = 'idle', frame = 0;
      if (s.path) { const sp = s.speed || 1.5, p = at(a, t * sp + (s.phase || 0)); a.x = p.x; a.z = p.z; ry = p.ry; anim = 'walk'; frame = Math.floor((t * (s.speed ? s.speed / 1.55 : 1) * 8.4 + (s.phase || 0) * 3) % 8); }
      else {
        a.x = s.at[0]; a.z = s.at[1]; frame = Math.floor(t * 1.2 + (s.seed || 0)) % 2;
        if (s.attack) { const A = s.attack, l = (((t - A.phase) % A.period) + A.period) % A.period; if (l < A.dur) { anim = 'attack'; frame = Math.min(5, Math.floor(l / A.dur * 6)); } }
        if (s.wobble && anim === 'idle') { a.x += Math.sin(t * 0.9 + (s.seed || 0)) * s.wobble; }
      }
      a.ry = ry; a.dir = dirOf(ry); a.anim = anim;
      const col = anim === 'idle' ? meta.frames.idle[0] + (frame % 2) : anim === 'walk' ? meta.frames.walk[0] + (frame % 8) : meta.frames.attack[0] + frame;
      a.mesh.material.map.offset.set(col / COLS, 1 - (a.dir + 1) / ROWS);
      const y = heightAt(a.x, a.z);
      a.mesh.position.set(a.x, y + (0.5 - FEET_Y) * -PH * -1 * 0 + PH * (FEET_Y - 0.5) , a.z);
      a.mesh.position.y = y + PH * (FEET_Y - 0.5) + 0.02; a.mesh.position.z = a.z + 0.02;
      a.sh.position.set(a.x + 0.28, y + 0.04, a.z - 0.12);
      if (a.plate) a.plate.position.set(a.x, y + 2.05 + (s.plateLift || 0), a.z + 0.3);
      a.flash = Math.max(0, a.flash - 0.016);
      const f = s.flashAt ? flashLevel(s.flashAt, t) : 0; const base = new THREE.Color(s.tint || TINT);
      a.mesh.material.color.copy(base).lerp(new THREE.Color(1.9, 0.6, 0.5), f);
    }
  }
  const flashLevel = (f, t) => { const l = (((t - f.phase) % f.period) + f.period) % f.period; return l < 0.22 ? 1 - l / 0.22 : 0; };
  return { list, add, update, PW, PH, meta, byName: (n) => { const [nm, k] = n.split('#'); return list.filter((a) => a.spec.name === nm)[k ? Number(k) - 1 : 0]; } };
}

// ---- skill effects -------------------------------------------------------------------------
export function makeFx(scene, actors, THREE) {
  const strip = (cv, n) => { const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / n, 1); return t; };
  const flat = (cv) => { const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
  const slashT = strip(slashFrames(), 6), boomT = strip(boomFrames(), 8), flashT = strip(flashFrames(), 3), ringT = flat(ringTex()), wedgeT = flat(wedgeTex()), circleT = flat(circleTex());
  const bb = (map, w, h, extra = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.4, fog: true, depthWrite: false, ...extra })); m.renderOrder = 6; m.visible = false; scene.add(m); return m; };
  // Ground effects: a small grid draped over the terrain, so they never sink into a bump. place(cx, cz, sizeX, sizeZ, yaw, lift)
  const gfl = (map, w, h, extra = {}) => {
    const NX = extra.nx || 12, NZ = extra.nz || 6; delete extra.nx; delete extra.nz;
    const g = new THREE.BufferGeometry(), pos = new Float32Array((NX + 1) * (NZ + 1) * 3), uv = new Float32Array((NX + 1) * (NZ + 1) * 2), idx = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const k = j * (NX + 1) + i; uv[k * 2] = i / NX; uv[k * 2 + 1] = 1 - j / NZ; if (i < NX && j < NZ) { const a = k, b = k + 1, c = k + NX + 1, d = k + NX + 2; idx.push(a, c, b, b, c, d); } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, fog: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra }));
    m.frustumCulled = false; m.renderOrder = 4; m.visible = false; scene.add(m);
    m.userData.place = (cx, cz, sx, sz, yaw = 0, lift = 0.07) => { const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = (i / NX - 0.5) * sx, v = (j / NZ - 0.5) * sz, x = cx + u * c + v * s, z = cz - u * s + v * c, k = (j * (NX + 1) + i) * 3; pos[k] = x; pos[k + 1] = heightAt(x, z) + lift; pos[k + 2] = z; }
      g.attributes.position.needsUpdate = true; };
    return m; };
  const px = 1 / 76;   // one effect pixel = one sprite pixel
  const slash = bb(slashT, 128 * px, 128 * px), boom = bb(boomT, 128 * px * 2.1, 128 * px * 2.1), flash = bb(flashT, 64 * px, 64 * px);
  const ring = gfl(ringT, 1, 1, { alphaTest: 0.3, nx: 16, nz: 16 }), ring2 = gfl(ringT, 1, 1, { alphaTest: 0.3, nx: 16, nz: 16 });
  const wedge = gfl(wedgeT, 1, 1, { nx: 30, nz: 6 }), circle = gfl(circleT, 1, 1, { nx: 12, nz: 12 });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0x15110e })); shell.visible = false; scene.add(shell);
  const trail = Array.from({ length: 7 }, () => bb(boomT, 0.5, 0.5)); trail.forEach((m) => { m.material = m.material.clone(); m.material.map = boomT.clone(); m.material.map.repeat.set(1 / 8, 1); m.material.map.offset.set(6 / 8, 0); m.material.opacity = 0.7; });
  const scorch = gfl(flat((() => { const c = canvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 60); gr.addColorStop(0, 'rgba(8,6,5,0.85)'); gr.addColorStop(0.7, 'rgba(8,6,5,0.5)'); gr.addColorStop(1, 'rgba(8,6,5,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c; })()), 1, 1, { alphaTest: 0.01, nx: 12, nz: 12 });
  const setFrame = (m, f, n) => { m.material.map.offset.x = f / n; };

  const events = { slash: [], cannon: [], ring: [] };
  const upd = (t) => {
    for (const m of [slash, boom, flash, ring, ring2, wedge, circle, shell, scorch, ...trail]) m.visible = false;
    // slash arcs: the player's sword swing
    for (const e of events.slash) {
      const a = actors.byName(e.who); if (!a) continue; const A = a.spec.attack, l = (((t - A.phase) % A.period) + A.period) % A.period;
      if (l >= 0.08 && l < A.dur + 0.18) { const f = Math.min(5, Math.floor((l - 0.08) / (A.dur) * 6)); setFrame(slash, f, 6); slash.visible = true;
        const dx = Math.sin(a.ry), dz = Math.cos(a.ry); slash.position.set(a.x + dx * 1.15, heightAt(a.x, a.z) + 1.25, a.z + dz * 1.15 + 0.1); slash.scale.set(dx < -0.1 ? -1.55 : 1.55, 1.55, 1); slash.rotation.z = dx < -0.1 ? 0.15 : -0.15; }
    }
    // cannon bracer: red telegraph, then flash + shell, then a blast at the target
    for (const e of events.cannon) {
      const a = actors.byName(e.who), tg = actors.byName(e.target); if (!a || !tg) continue;
      const l = (((t - e.phase) % e.period) + e.period) % e.period, ya = heightAt(a.x, a.z), yt = heightAt(tg.x, tg.z);
      const dx = tg.x - a.x, dz = tg.z - a.z, L = Math.hypot(dx, dz);
      if (l < e.tele) {   // telegraph: cone along the ground from the character to the target, and a circle where it will land
        wedge.visible = circle.visible = true; const yaw = -Math.atan2(dz, dx), w = 1.7;
        // cone from the character to the target: a strip, apex at the character, widening to 1.7 m
        wedge.userData.place(a.x + dx / 2, a.z + dz / 2, L, w * 1.5, yaw, 0.09);
        circle.userData.place(tg.x, tg.z, 2.0, 2.0, 0, 0.1);
      } else if (l < e.tele + 0.12) { const k = l - e.tele, mx = a.x + dx / L * 1.2, mz = a.z + dz / L * 1.2;
        flash.visible = true; setFrame(flash, Math.min(2, Math.floor(k / 0.04)), 3); flash.position.set(mx, ya + 1.15, mz + 0.2);
      } else if (l < e.tele + 0.12 + e.fly) { const k = (l - e.tele - 0.12) / e.fly;
        shell.visible = true; const sx = a.x + dx / L * 1.2, sz = a.z + dz / L * 1.2; shell.position.set(sx + (tg.x - sx) * k, ya + 1.15 + (yt + 0.9 - ya - 1.15) * k + Math.sin(k * Math.PI) * 0.9, sz + (tg.z - sz) * k + 0.2);
        trail.forEach((m, i) => { const kk = Math.max(0, k - (i + 1) * 0.06); m.visible = true; m.position.set(sx + (tg.x - sx) * kk, ya + 1.15 + (yt + 0.9 - ya - 1.15) * kk + Math.sin(kk * Math.PI) * 0.9, sz + (tg.z - sz) * kk + 0.2); m.scale.setScalar(0.5 + i * 0.1); m.material.opacity = 0.75 - i * 0.1; });
      } else if (l < e.tele + 0.12 + e.fly + 1.1) { const k = l - e.tele - 0.12 - e.fly, f = Math.min(7, Math.floor(k / 1.1 * 8));
        boom.visible = true; setFrame(boom, f, 8); boom.position.set(tg.x, yt + 1.5 + (f > 4 ? 0.3 : 0), tg.z + 0.25);
        scorch.visible = true; scorch.userData.place(tg.x, tg.z, 3.4, 2.6, 0, 0.06);
        ring.visible = true; const rk = Math.min(1, k / 0.5); ring.userData.place(tg.x, tg.z, 2 + rk * 4.4, (2 + rk * 4.4) * 0.8, 0, 0.12); ring.material.opacity = 1 - rk * 0.9;
      }
    }
    // warcry ring: expanding double ring at the heavy fighter's feet
    for (const e of events.ring) {
      const a = actors.byName(e.who); if (!a) continue; const l = (((t - e.phase) % e.period) + e.period) % e.period;
      if (l < 1.2) { const k = l / 1.2; ring2.visible = true; ring2.userData.place(a.x, a.z, (1.6 + k * 4.6), (1.6 + k * 4.6) * 0.8, 0, 0.12); ring2.material.opacity = 1 - k * 0.8; }
    }
  };
  return { update: upd, events, textures: { slash: slashT.image, boom: boomT.image, flash: flashT.image, ring: ringT.image }, meshes: { slash, boom, ring, ring2, wedge, circle } };
}
