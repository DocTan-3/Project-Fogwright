// Draws the tile grid as organic terrain into an offscreen canvas, once per map: height levels as
// soft-edged plateaus with a dark ledge face on their south side (light from the north), rock
// outcrops as lit blobs, and a scatter of small tufts. Shapes only, no textures. The grid under it
// is what the game rules use; this is only its look.

import { ROCK, hashCell } from '../src/map.js';
import { drawGround } from '../art/base.js';

// ground tone per height level: low ground is dark and cool, every step up is lighter and warmer
const TOP = ['#4a382f', '#6f5846', '#94775c', '#b89a74'];
const FACE_TOP = ['#8a735f', '#9a7e64', '#a98a6a', '#bb9a76']; // lit top of a cliff face, by the plateau's level
const FACE_BOT = '#1a120d';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function buildTerrain(map, px = 16) {
  const c = document.createElement('canvas');
  c.width = map.w * px; c.height = map.h * px;
  const g = c.getContext('2d');
  const H = (x, y) => (map.height ? map.height[y * map.w + x] : 0);
  const inMap = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;
  const rock = (x, y) => map.tiles[y * map.w + x] === ROCK;
  const lowerDir = (x, y) => {
    for (const [dx, dy] of DIRS) if (inMap(x + dx, y + dy) && H(x + dx, y + dy) < H(x, y)) return [dx, dy];
    return null;
  };
  const isCliff = (x, y) => (map.cliff ? map.cliff[y * map.w + x] === 1 : rock(x, y) && !!lowerDir(x, y));
  const lower = (x, y) => isCliff(x, y);
  const blob = (x, y, r, color, ox = 0, oy = 0) => {
    g.fillStyle = color;
    g.beginPath(); g.arc((x + 0.5 + ox) * px, (y + 0.5 + oy) * px, r * px, 0, Math.PI * 2); g.fill();
  };
  const maxLvl = map.height ? Math.max(...map.height) : 0;

  // 1. low ground
  g.fillStyle = TOP[0];
  g.fillRect(0, 0, c.width, c.height);

  // 2. plateaus as smooth, noise-warped contours. Each level is a blurred copy of its tile mask, cut at
  //    a threshold that wanders with noise, so edges become flowing lobes and coves instead of tile steps.
  //    The cliff face is the band between the outer contour and a second one pulled inward; a soft
  //    shadow falls on the lower ground to the south. This is only the look: the grid is untouched.
  const F = 12; // field pixels per tile
  const FW = map.w * F, FH = map.h * F;
  const noise = new Float32Array(FW * FH);
  const vn = (sd, x, y, cell) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hashCell(sd, gx, gy), b = hashCell(sd, gx + 1, gy), c2 = hashCell(sd, gx, gy + 1), d2 = hashCell(sd, gx + 1, gy + 1);
    return (a + (b - a) * sx) + ((c2 + (d2 - c2) * sx) - (a + (b - a) * sx)) * sy;
  };
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    noise[y * FW + x] = 0.6 * vn(301, x, y, F * 2.6) + 0.3 * vn(302, x, y, F * 1.1) + 0.1 * vn(303, x, y, F * 0.45);
  }
  const boxBlur = (a, r) => { // separable box blur, run twice for a soft falloff
    const t = new Float32Array(a.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < FH; y++) {
        let sum = 0; const o = y * FW;
        for (let x = -r; x <= r; x++) sum += a[o + Math.min(FW - 1, Math.max(0, x))];
        for (let x = 0; x < FW; x++) {
          t[o + x] = sum / (2 * r + 1);
          sum += a[o + Math.min(FW - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
        }
      }
      for (let x = 0; x < FW; x++) {
        let sum = 0;
        for (let y = -r; y <= r; y++) sum += t[Math.min(FH - 1, Math.max(0, y)) * FW + x];
        for (let y = 0; y < FH; y++) {
          a[y * FW + x] = sum / (2 * r + 1);
          sum += t[Math.min(FH - 1, y + r + 1) * FW + x] - t[Math.max(0, y - r) * FW + x];
        }
      }
    }
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  for (let lvl = 1; lvl <= maxLvl; lvl++) {
    const v = new Float32Array(FW * FH);
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (H(tx, ty) < lvl) continue;
      for (let yy = 0; yy < F; yy++) v.fill(1, (ty * F + yy) * FW + tx * F, (ty * F + yy) * FW + tx * F + F);
    }
    boxBlur(v, 6);
    const layer = document.createElement('canvas');
    layer.width = FW; layer.height = FH;
    const lg = layer.getContext('2d');
    const img = lg.createImageData(FW, FH), px4 = img.data;
    const topC = hex(TOP[lvl]), footC = hex(FACE_BOT), midC = hex('#5a4535'), litC = hex(FACE_TOP[Math.min(3, lvl)]), glow = hex('#ffe9c4');
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const k = y * FW + x, n = noise[(((y + lvl * 37) % FH) * FW + ((x + lvl * 53) % FW))];
      const T0 = 0.5 + (n - 0.5) * 0.32, T1 = T0 + 0.3;
      const val = v[k];
      let r = 0, gg = 0, b = 0, a = 0;
      if (val >= T1) {
        r = topC[0]; gg = topC[1]; b = topC[2]; a = 255;
        const lip = (val - T1) / 0.06;
        if (lip < 1) { const t = 0.38 * (1 - lip); r = mix(r, glow[0], t); gg = mix(gg, glow[1], t); b = mix(b, glow[2], t); }
      } else if (val >= T0) {
        const t = (val - T0) / (T1 - T0);
        const lo = t < 0.55 ? t / 0.55 : 1;
        const hi = t < 0.55 ? 0 : (t - 0.55) / 0.45;
        const grain = 0.9 + 0.2 * hashCell(9, x >> 1, y >> 1);
        r = mix(mix(footC[0], midC[0], lo), litC[0], hi) * grain; gg = mix(mix(footC[1], midC[1], lo), litC[1], hi) * grain; b = mix(mix(footC[2], midC[2], lo), litC[2], hi) * grain;
        a = 255;
      } else {
        const vs = y >= 7 ? v[k - 7 * FW] : 0; // light from the north: the shadow falls south
        const sh = Math.max(0, Math.min(1, (Math.max(val, vs) - (T0 - 0.24)) / 0.34));
        if (sh > 0) { a = Math.round(150 * sh * sh); }
      }
      const o = k * 4; px4[o] = r; px4[o + 1] = gg; px4[o + 2] = b; px4[o + 3] = a;
    }
    lg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(layer, 0, 0, c.width, c.height);
    // surface pattern for this level, so height reads without color: level 1 stippling, level 2 short
    // curved cracks, level 3 clustered pebbles (only well inside the plateau)
    const jit = (a, x, y) => hashCell(a, x, y);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (H(x, y) !== lvl || rock(x, y)) continue;
      let inner = true;
      for (const [dx, dy] of DIRS) if (!inMap(x + dx, y + dy) || H(x + dx, y + dy) < lvl) inner = false;
      if (!inner) continue;
      const X = x * px, Y = y * px;
      if (lvl === 1) {
        g.fillStyle = 'rgba(255,235,200,0.12)';
        for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(X + jit(21 + i, x, y) * px, Y + jit(31 + i, x, y) * px, 0.9 + jit(51 + i, x, y), 0, 6.3); g.fill(); }
      } else if (lvl === 2) {
        if (jit(61, x, y) < 0.55) {
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 1; g.lineCap = 'round';
          const cx = X + jit(62, x, y) * px, cy = Y + jit(63, x, y) * px, a = jit(64, x, y) * 6.3, l = px * (0.4 + 0.5 * jit(65, x, y));
          g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a) * l * 0.6 - Math.sin(a) * 3, cy + Math.sin(a) * l * 0.6 + Math.cos(a) * 3, cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke();
        }
      } else if (jit(71, x, y) < 0.7) {
        for (let i = 0; i < 3; i++) {
          const cx = X + jit(72 + i, x, y) * px, cy = Y + jit(75 + i, x, y) * px, r = 1.5 + 2.2 * jit(78 + i, x, y);
          g.fillStyle = 'rgba(255,240,215,0.13)'; g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.fill();
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0.4, 3.5); g.stroke();
        }
      }
    }
  }
  const jit = (a, x, y) => hashCell(a, x, y);

  // 4. ramps: one smooth sloping path cut through the cliff, narrow at the top and flaring where it meets
  //    the lower ground, softly feathered at its edges, with terrace lines across it and uphill chevrons
  for (const q of map.ramps ?? []) {
    const d = q.down, sx = d[1] !== 0 ? 1 : 0, sy = d[0] !== 0 ? 1 : 0;
    const open = [-1, 0, 1].filter((o) => inMap(q.x + sx * o, q.y + sy * o) && map.tiles[(q.y + sy * o) * map.w + q.x + sx * o] === 0);
    if (!open.length) continue;
    const mid = (open[0] + open[open.length - 1]) / 2, half = (open[open.length - 1] - open[0] + 1) / 2;
    const cx = q.x + 0.5 + sx * mid, cy = q.y + 0.5 + sy * mid; // centre of the opened strip, in tiles
    const ux = sx, uy = sy; // lateral axis
    const P = (a, b) => [(cx + d[0] * a + ux * b) * px, (cy + d[1] * a + uy * b) * px];
    const J = (n) => (jit(120 + n, q.x, q.y) - 0.5) * 0.28;
    // outline: top-left, along the left edge, flare, bottom, back up the right edge
    const left = [[-1.5, -(half - 0.25) + J(1)], [-0.2, -(half + 0.1) + J(2)], [1.2, -(half + 0.45) + J(3)], [2.5, -(half + 1.0) + J(4)]];
    const right = [[2.5, half + 1.0 + J(5)], [1.2, half + 0.45 + J(6)], [-0.2, half + 0.1 + J(7)], [-1.5, half - 0.25 + J(8)]];
    const pts = [...left, ...right].map(([a, b]) => P(a, b));
    const smooth = () => {
      g.beginPath();
      const n = pts.length;
      const m0 = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2];
      g.moveTo(m0[0], m0[1]);
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[(k + 1) % n];
        g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      g.closePath();
    };
    const top = P(-1.5, 0), bot = P(2.5, 0);
    const grad = g.createLinearGradient(top[0], top[1], bot[0], bot[1]);
    const lo = TOP[Math.max(0, Math.min(3, q.lvl - 1))];
    grad.addColorStop(0, TOP[Math.min(3, q.lvl)]); grad.addColorStop(0.35, '#a68a69'); grad.addColorStop(1, lo);
    g.save();
    g.shadowColor = 'rgba(166,138,105,0.9)'; g.shadowBlur = 7;
    g.fillStyle = grad; smooth(); g.fill();
    g.restore();
    g.save(); smooth(); g.clip();
    // terrace lines: shallow curves across the slope, closer together toward the bottom
    g.strokeStyle = 'rgba(40,22,10,0.22)'; g.lineWidth = 1.5; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a = -0.8 + k * 0.85 + (k * k) * 0.05;
      const l = P(a, -half - 1.2), r = P(a, half + 1.2), m = P(a + 0.28, 0);
      g.beginPath(); g.moveTo(l[0], l[1]); g.quadraticCurveTo(m[0], m[1], r[0], r[1]); g.stroke();
    }
    g.strokeStyle = 'rgba(255,238,200,0.18)';
    for (let k = 0; k < 4; k++) {
      const a = -0.8 + k * 0.85 + (k * k) * 0.05 - 0.08;
      const l = P(a, -half - 1.2), r = P(a, half + 1.2), m = P(a + 0.28, 0);
      g.beginPath(); g.moveTo(l[0], l[1]); g.quadraticCurveTo(m[0], m[1], r[0], r[1]); g.stroke();
    }
    g.restore();
    // two uphill chevrons, soft and small
    g.strokeStyle = 'rgba(40,22,10,0.4)'; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const a of [0.1, 0.9]) {
      const [x0, y0] = P(a, 0), k = px * 0.34;
      const tip = [x0 - d[0] * k * 0.5, y0 - d[1] * k * 0.5];
      g.beginPath();
      g.moveTo(x0 + d[0] * k * 0.35 - ux * k, y0 + d[1] * k * 0.35 - uy * k);
      g.lineTo(tip[0], tip[1]);
      g.lineTo(x0 + d[0] * k * 0.35 + ux * k, y0 + d[1] * k * 0.35 + uy * k);
      g.stroke();
    }
  }

  // outcrops (rock that is not a cliff edge) and the map border: the same smooth noise-warped contour as
  // the plateaus, so a clump reads as one lump of rock with a dark rim, a shadow to the south and a lit
  // north edge, never a string of circles
  {
    const v = new Float32Array(FW * FH);
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (!rock(tx, ty) || lower(tx, ty)) continue;
      for (let yy = 0; yy < F; yy++) v.fill(1, (ty * F + yy) * FW + tx * F, (ty * F + yy) * FW + tx * F + F);
    }
    boxBlur(v, 5);
    const layer = document.createElement('canvas');
    layer.width = FW; layer.height = FH;
    const lg = layer.getContext('2d');
    const img = lg.createImageData(FW, FH), d4 = img.data;
    const rim = hex('#2a201a'), body = hex('#4d4038'), lit = hex('#9a8272');
    const L = 3 * F / 4; // sample distance for the light direction
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const k = y * FW + x, n = noise[((y + 211) % FH) * FW + ((x + 97) % FW)];
      const T0 = 0.5 + (n - 0.5) * 0.4, val = v[k];
      let r = 0, gg = 0, b = 0, a = 0;
      if (val >= T0) {
        const t = Math.min(1, (val - T0) / 0.35);
        const grain = 0.92 + 0.16 * hashCell(13, x >> 1, y >> 1);
        r = mix(rim[0], body[0], t) * grain; gg = mix(rim[1], body[1], t) * grain; b = mix(rim[2], body[2], t) * grain; a = 255;
        // lit where the edge faces north: the ground to the north is lower than the ground to the south
        const up = y >= L ? v[k - L * FW] : 0, dn = y + L < FH ? v[k + L * FW] : 1;
        const lightAmt = Math.max(0, Math.min(1, (dn - up) * 1.4)) * (1 - t) * (0.5 + 0.5 * hashCell(17, x >> 2, y >> 2));
        r = mix(r, lit[0], lightAmt); gg = mix(gg, lit[1], lightAmt); b = mix(b, lit[2], lightAmt);
      } else {
        const vs = y >= 6 ? v[k - 6 * FW] : 0;
        const sh = Math.max(0, Math.min(1, (Math.max(val, vs) - (T0 - 0.22)) / 0.32));
        if (sh > 0) a = Math.round(170 * sh * sh);
      }
      const o = k * 4; d4[o] = r; d4[o + 1] = gg; d4[o + 2] = b; d4[o + 3] = a;
    }
    lg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(layer, 0, 0, c.width, c.height);
  }
  // tufts
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (map.tiles[y * map.w + x] !== 0) continue;
    const j = hashCell(11, x, y);
    if (j < 0.82) continue;
    g.fillStyle = j > 0.94 ? 'rgba(150,200,90,0.16)' : 'rgba(0,0,0,0.18)';
    g.beginPath(); g.arc((x + hashCell(3, x, y)) * px, (y + hashCell(5, x, y)) * px, px * (0.08 + 0.1 * j), 0, Math.PI * 2); g.fill();
  }
  // rocky texture (pebbles, cracks, dust, scrub) laid over every level, from the art kit
  const tex = document.createElement('canvas');
  tex.width = c.width; tex.height = c.height;
  drawGround(tex.getContext('2d'), 0, 0, tex.width, tex.height, { seed: 7, unit: px });
  g.globalAlpha = 0.45; g.globalCompositeOperation = 'overlay';
  g.drawImage(tex, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  return c;
}

// one pixel per tile, for the minimap
export function buildMiniTerrain(map) {
  const c = document.createElement('canvas');
  c.width = map.w; c.height = map.h;
  const g = c.getContext('2d');
  const img = g.createImageData(map.w, map.h);
  const lv = [[74, 56, 47], [111, 88, 70], [148, 119, 92], [184, 154, 116]];
  for (let k = 0; k < map.w * map.h; k++) {
    const t = map.tiles[k];
    const col = t === ROCK ? [26, 19, 15] : t === 2 ? [90, 76, 60] : lv[map.height ? map.height[k] : 0];
    img.data.set([...col, 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}
