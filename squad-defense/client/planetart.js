// Procedural planets and galaxies for the deployment map, drawn in code. A planet is shaded per pixel from
// 3D value noise on a sphere (so it can turn), with a palette per biome; galaxies are star clouds laid
// along spiral, barred, ring or irregular shapes. Both are cached and only redrawn at a low rate: the
// big planet costs a few ms per render, so the screen asks for a new frame about 12 times a second.

import { hashSeed } from '../src/rng.js';

function hash3(x, y, z) { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  let r = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) r += hash3(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return r;
}
function fbm(x, y, z, oct) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; }
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Palettes follow the game's biomes. Special effects: veins/lava pulse, embers speckle, clouds drift.
export const PLANET_STYLE = {
  dust: { name: 'Dustlands', c: [[120, 70, 35], [190, 125, 60], [225, 175, 100]], cl: [255, 230, 190], atm: [230, 150, 80], f: 2.2 },
  hive: { name: 'Hive Scar', c: [[40, 20, 22], [95, 40, 38], [150, 70, 55]], atm: [200, 80, 60], vein: [255, 90, 60], f: 3 },
  marsh: { name: 'Fungal Marsh', c: [[20, 55, 48], [55, 110, 70], [140, 150, 80]], cl: [210, 235, 210], atm: [110, 200, 150], f: 2.6 },
  ash: { name: 'Ash Flats', c: [[45, 45, 48], [95, 92, 92], [160, 150, 140]], ember: [255, 140, 40], atm: [170, 160, 150], f: 2.8 },
  rift: { name: 'Basalt Rift', c: [[18, 16, 18], [42, 36, 38], [80, 66, 60]], lava: [255, 110, 20], atm: [255, 120, 40], f: 2.4 },
};
const LIGHT = (() => { const v = [-0.55, -0.45, 0.7], m = Math.hypot(...v); return v.map((x) => x / m); })();

// Draw a planet of radius R into a fresh canvas (R*1.12 on each side for the atmosphere rim).
export function renderPlanet(biome, R, rot, seed) {
  const b = PLANET_STYLE[biome] ?? PLANET_STYLE.dust;
  const H = Math.ceil(R * 1.12), W = 2 * H + 2;
  const cv = document.createElement('canvas'); cv.width = cv.height = W;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, W), d = img.data;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const x = (px - H - 1) / R, y = (py - H - 1) / R, r2 = x * x + y * y, i = (py * W + px) * 4;
    if (r2 > 1.08) continue;
    const z = Math.sqrt(Math.max(0, 1 - r2));
    const nl = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
    if (r2 > 1) { // atmosphere rim
      const a = Math.max(0, 1 - (Math.sqrt(r2) - 1) / 0.08) * (0.25 + 0.75 * Math.max(0, x * LIGHT[0] + y * LIGHT[1] + 0.3));
      d[i] = b.atm[0]; d[i + 1] = b.atm[1]; d[i + 2] = b.atm[2]; d[i + 3] = a * 160; continue;
    }
    const sx = x * cr + z * sr, sz = -x * sr + z * cr, sy = y, f = b.f;
    const t = fbm(sx * f + seed, sy * f, sz * f + seed * 0.7, R > 70 ? 5 : 4);
    let col = t < 0.45 ? mixc(b.c[0], b.c[1], t / 0.45) : mixc(b.c[1], b.c[2], (t - 0.45) / 0.55);
    col = col.map((v) => Math.round((v / 255) * 5) / 5 * 255);
    let em = 0;
    if (b.vein) { const e = Math.abs(fbm(sx * 5 + seed, sy * 5, sz * 5, 3) - 0.5); if (e < 0.035) { col = b.vein; em = 1; } }
    if (b.lava) { const e = Math.abs(fbm(sx * 3.2 + seed, sy * 3.2, sz * 3.2, 4) - 0.5); if (e < 0.03) { col = b.lava; em = 1; } }
    if (b.ember) { const e = hash3(Math.floor(sx * 60), Math.floor(sy * 60), Math.floor(sz * 60)); if (e > 0.985) { col = b.ember; em = 1; } }
    if (b.cl) { const c = fbm(sx * 2.2 + 9, sy * 4.5, sz * 2.2 + 3, 4); if (c > 0.56) col = mixc(col, b.cl, Math.min(0.8, (c - 0.56) * 5)); }
    const lit = Math.pow(0.12 + 0.88 * nl, 1.1), rim = Math.pow(1 - z, 3) * 0.35 * Math.max(0.2, nl);
    let rr = col[0] * lit, gg = col[1] * lit, bb = col[2] * lit;
    if (em) { const k = 0.5 + 0.5 * Math.sin(rot * 3 + sx * 9); rr = Math.max(rr, col[0] * (0.6 + 0.4 * k)); gg = Math.max(gg, col[1] * (0.6 + 0.4 * k)); bb = Math.max(bb, col[2] * (0.6 + 0.4 * k)); }
    d[i] = Math.min(255, rr + b.atm[0] * rim); d[i + 1] = Math.min(255, gg + b.atm[1] * rim); d[i + 2] = Math.min(255, bb + b.atm[2] * rim); d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  cv.half = H + 1;
  return cv;
}

// Galaxies. type: spiral | barred | ring | irregular. Star clouds in additive light plus faint dust lanes.
export const GALAXY_STYLE = {
  spiral: { arms: 2, wind: 3.6, tilt: 0.55, roll: -0.35, pal: ['255,235,190', '255,170,110', '255,120,80', '255,110,70'] },
  barred: { arms: 2, wind: 2.8, tilt: 0.62, roll: 0.3, pal: ['235,235,255', '150,190,255', '200,210,240', '90,150,230'] },
  ring: { tilt: 0.45, roll: 0.15, stars: 3000, pal: ['210,255,235', '120,230,190', '190,240,255', '70,210,180'] },
  irregular: { tilt: 0.7, roll: -0.1, stars: 2400, pal: ['255,240,200', '230,160,255', '255,190,160', '200,110,230'] },
};
export function drawGalaxy(ctx, cx, cy, R, rot, seed, type) {
  const o = { type, ...GALAXY_STYLE[type] };
  let st = (hashSeed(`gal:${seed}`) % 2147483646) + 1;
  const rnd = () => (st = (st * 16807) % 2147483647) / 2147483647;
  const cs = Math.cos(o.roll), sn = Math.sin(o.roll), cr = Math.cos(rot), sr = Math.sin(rot);
  const P = (x, y) => { const rx = x * cr - y * sr, ry = x * sr + y * cr, ty = ry * o.tilt; return [cx + rx * cs - ty * sn, cy + rx * sn + ty * cs]; };
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    let d = Math.pow(rnd(), 0.6) * R * 0.85, a = rnd() * 7;
    if (type === 'spiral' || type === 'barred') a = Math.floor(rnd() * o.arms) * 2 * Math.PI / o.arms + d / R * o.wind + (rnd() - 0.5) * 0.3;
    const [x, y] = P(Math.cos(a) * d, Math.sin(a) * d), rr = R * (0.12 + 0.16 * rnd());
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, `rgba(${o.pal[3]},${0.1 + 0.1 * rnd()})`); g.addColorStop(1, `rgba(${o.pal[3]},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
  const N = o.stars ?? 5000;
  for (let i = 0; i < N; i++) {
    let x, y, d = Math.pow(rnd(), 0.65) * R, a;
    if (type === 'spiral') { a = Math.floor(rnd() * o.arms) * 2 * Math.PI / o.arms + d / R * o.wind + (rnd() - 0.5) * (0.55 + 1.1 * d / R); }
    else if (type === 'barred') {
      if (rnd() < 0.3) { const t = (rnd() * 2 - 1) * R * 0.42; x = t; y = (rnd() - 0.5) * R * 0.09; }
      else { const arm = Math.floor(rnd() * o.arms); d = R * 0.4 + Math.pow(rnd(), 0.8) * R * 0.6; a = arm * Math.PI + ((d - R * 0.4) / R) * o.wind + (rnd() - 0.5) * (0.5 + 0.9 * (d - R * 0.4) / R); const bx = Math.cos(arm * Math.PI) * R * 0.42; x = bx + Math.cos(a) * (d - R * 0.4); y = Math.sin(a) * (d - R * 0.4); }
    } else if (type === 'ring') { a = rnd() * 7; d = R * (0.6 + 0.12 * (rnd() + rnd() - 1)) * (rnd() < 0.2 ? 0.5 * rnd() + 0.1 : 1); }
    else { const k = Math.floor(rnd() * 5), ca = k * 1.3 + 3, cd = R * (0.15 + 0.45 * ((k * 37) % 10) / 10); x = Math.cos(ca) * cd + (rnd() - 0.5) * R * 0.35; y = Math.sin(ca) * cd * 0.8 + (rnd() - 0.5) * R * 0.3; }
    if (x === undefined) { x = Math.cos(a) * d; y = Math.sin(a) * d; }
    const [px, py] = P(x, y), core = 1 - Math.min(1, Math.hypot(x, y) / R);
    const col = core > 0.65 ? o.pal[0] : (rnd() < 0.5 ? o.pal[1] : o.pal[2]), big = rnd() < 0.025;
    ctx.fillStyle = `rgba(${col},${0.2 + 0.55 * rnd()})`;
    const s = big ? 2.6 : (rnd() < 0.2 ? 1.7 : 1.1); ctx.fillRect(px - s / 2, py - s / 2, s, s);
  }
  const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (type === 'ring' ? 0.2 : 0.38));
  gg.addColorStop(0, `rgba(${o.pal[0]},${type === 'ring' ? 0.25 : 0.7})`); gg.addColorStop(1, `rgba(${o.pal[0]},0)`);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.roll); ctx.scale(1, Math.max(0.35, o.tilt)); ctx.translate(-cx, -cy); ctx.fillStyle = gg; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R); ctx.restore();
  ctx.restore();
}

// Small line icons, 36 px box centred on x,y. Names match the site report and the chain.
export function drawIcon(ctx, k, x, y, col) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (pts, close) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); if (close) ctx.closePath(); ctx.stroke(); };
  if (k === 'geyser') { line([[-14, 12], [-5, 4], [5, 4], [14, 12]]); for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(dx, 2); ctx.quadraticCurveTo(dx + 4, -6, dx, -14); ctx.stroke(); } }
  else if (k === 'vent') { ctx.beginPath(); ctx.arc(0, 6, 9, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(0, -14); ctx.lineTo(3, 2); ctx.fill(); line([[-10, -4], [-13, -12]]); line([[10, -4], [13, -12]]); }
  else if (k === 'cliff') { line([[-15, -8], [0, -8], [0, 2], [15, 2], [15, 12], [-15, 12]], true); line([[-8, -2], [-8, 6]]); }
  else if (k === 'mouth') { ctx.beginPath(); ctx.ellipse(0, 4, 14, 9, 0, 0, 7); ctx.stroke(); for (let i = -2; i <= 2; i++) line([[i * 5, -2], [i * 5 + 2, 4]]); }
  else if (k === 'hold') line([[0, -14], [13, -8], [11, 8], [0, 15], [-11, 8], [-13, -8]], true);
  else if (k === 'uplink') { line([[0, 12], [0, -4]]); ctx.beginPath(); ctx.arc(0, -6, 4, 0, 7); ctx.fill(); for (const rr of [9, 15]) { ctx.beginPath(); ctx.arc(0, -6, rr, -2.4, -0.74); ctx.stroke(); } }
  else if (k === 'nest') { ctx.beginPath(); ctx.ellipse(0, 0, 10, 14, 0, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-6, -4); ctx.quadraticCurveTo(0, 2, 6, -4); ctx.stroke(); }
  else if (k === 'pin') { ctx.beginPath(); ctx.arc(0, -3, 8, 0, 7); ctx.stroke(); line([[-6, 3], [0, 14], [6, 3]]); }
  ctx.restore();
}
