// Terrain drawing, resolution independent. The game rules use a tile grid, but what you see is not
// the grid: every height level and every rock clump is a smooth field (a blurred copy of its tile
// mask) cut at a noise-warped threshold, so edges flow in any direction, diagonals included. The fields
// are built once per map. The picture itself is baked per chunk of the map, at the resolution the
// screen needs right now (16 to 64 pixels per tile, stepping up as you zoom in), so it never looks
// stretched. Ramps are slopes of any angle. Everything is a pure function of the map, so every
// chunk matches its neighbours.

import { ROCK, hashCell } from '../src/map.js';

// ground tone per height level: low ground is dark and cool, every step up is lighter and warmer
const TOP = ['#4a382f', '#6f5846', '#94775c', '#b89a74'];
const FACE_TOP = ['#8a735f', '#9a7e64', '#a98a6a', '#bb9a76']; // lit top of a cliff face, by the plateau's level
const FACE_BOT = '#1a120d';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const F = 8; // field samples per tile
const CT = 12; // tiles per chunk side
const TIERS = [16, 24, 32, 48, 64]; // pixels per tile a chunk can be baked at

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function buildTerrain(map) {
  const H = (x, y) => (map.height ? map.height[y * map.w + x] : 0);
  const inMap = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;
  const rock = (x, y) => map.tiles[y * map.w + x] === ROCK;
  const lowerDir = (x, y) => {
    for (const [dx, dy] of DIRS) if (inMap(x + dx, y + dy) && H(x + dx, y + dy) < H(x, y)) return [dx, dy];
    return null;
  };
  const isCliff = (x, y) => (map.cliff ? map.cliff[y * map.w + x] === 1 : rock(x, y) && !!lowerDir(x, y));
  const maxLvl = map.height ? Math.max(...map.height) : 0;

  // ---- fields (once per map) ------------------------------------------------------------
  const FW = map.w * F, FH = map.h * F;
  const vn = (sd, x, y, cell) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hashCell(sd, gx, gy), b = hashCell(sd, gx + 1, gy), c = hashCell(sd, gx, gy + 1), d = hashCell(sd, gx + 1, gy + 1);
    const top = a + (b - a) * sx;
    return top + (c + (d - c) * sx - top) * sy;
  };
  const noise = new Float32Array(FW * FH);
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
  const mask = (pred, r) => {
    const v = new Float32Array(FW * FH);
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (!pred(tx, ty)) continue;
      for (let yy = 0; yy < F; yy++) v.fill(1, (ty * F + yy) * FW + tx * F, (ty * F + yy) * FW + tx * F + F);
    }
    boxBlur(v, r);
    return v;
  };
  const levelV = [null];
  for (let lvl = 1; lvl <= maxLvl; lvl++) levelV.push(mask((x, y) => H(x, y) >= lvl, 4));
  const outV = mask((x, y) => rock(x, y) && !isCliff(x, y), 3);

  // bilinear sample of a field at field coordinates
  const smp = (a, fx, fy) => {
    fx = fx < 0 ? 0 : fx > FW - 1 ? FW - 1 : fx;
    fy = fy < 0 ? 0 : fy > FH - 1 ? FH - 1 : fy;
    const x0 = fx | 0, y0 = fy | 0, x1 = x0 + 1 < FW ? x0 + 1 : x0, y1 = y0 + 1 < FH ? y0 + 1 : y0;
    const tx = fx - x0, ty = fy - y0;
    const i0 = y0 * FW, i1 = y1 * FW;
    const top = a[i0 + x0] + (a[i0 + x1] - a[i0 + x0]) * tx;
    return top + (a[i1 + x0] + (a[i1 + x1] - a[i1 + x0]) * tx - top) * ty;
  };
  const smpWrap = (fx, fy, ox, oy) => smp(noise, (((fx + ox) % FW) + FW) % FW, (((fy + oy) % FH) + FH) % FH);

  const topC = TOP.map(hex), litC = FACE_TOP.map(hex);
  const footC = hex(FACE_BOT), midC = hex('#5a4535'), glow = hex('#ffe9c4');
  const rim = hex('#2a201a'), body = hex('#4d4038'), litRock = hex('#9a8272');

  // ---- one chunk, baked at px pixels per tile ----------------------------------------------
  function bakeChunk(cx, cy, px) {
    const tx0 = cx * CT, ty0 = cy * CT;
    const tw = Math.min(CT, map.w - tx0), th = Math.min(CT, map.h - ty0);
    const c = document.createElement('canvas');
    c.width = tw * px; c.height = th * px;
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height), d = img.data;
    const Ls = 0.75 * F; // light direction sample distance (field samples)
    const S = 6; // shadow sample distance (field samples, to the north)
    for (let j = 0; j < c.height; j++) {
      const wy = ty0 + (j + 0.5) / px, fy = wy * F - 0.5;
      for (let i = 0; i < c.width; i++) {
        const wx = tx0 + (i + 0.5) / px, fx = wx * F - 0.5;
        const grain = 0.9 + 0.2 * hashCell(9, Math.floor(wx * 6), Math.floor(wy * 6));
        let r = topC[0][0], gg = topC[0][1], b = topC[0][2];
        for (let l = 1; l <= maxLvl; l++) {
          const v = levelV[l], val = smp(v, fx, fy);
          const n = smpWrap(fx, fy, l * 53, l * 37);
          const T0 = 0.5 + (n - 0.5) * 0.32, T1 = T0 + 0.3;
          if (val >= T1) {
            const t = topC[l]; r = t[0]; gg = t[1]; b = t[2];
            const lip = (val - T1) / 0.06;
            if (lip < 1) { const m = 0.38 * (1 - lip); r = mix(r, glow[0], m); gg = mix(gg, glow[1], m); b = mix(b, glow[2], m); }
          } else if (val >= T0) {
            const t = (val - T0) / (T1 - T0);
            const lo = t < 0.55 ? t / 0.55 : 1, hi = t < 0.55 ? 0 : (t - 0.55) / 0.45, lc = litC[Math.min(3, l)];
            r = mix(mix(footC[0], midC[0], lo), lc[0], hi) * grain; gg = mix(mix(footC[1], midC[1], lo), lc[1], hi) * grain; b = mix(mix(footC[2], midC[2], lo), lc[2], hi) * grain;
          } else if (val > T0 - 0.3) {
            const vs = smp(v, fx, fy - S); // light from the north: the shadow falls south
            const sh = clamp01((Math.max(val, vs) - (T0 - 0.24)) / 0.34);
            if (sh > 0) { const k = 1 - 0.67 * sh * sh; r *= k; gg *= k; b *= k; }
          }
        }
        const vo = smp(outV, fx, fy);
        if (vo > 0.12) {
          const n = smpWrap(fx, fy, 97, 211);
          const T0 = 0.5 + (n - 0.5) * 0.4;
          if (vo >= T0) {
            const t = Math.min(1, (vo - T0) / 0.35), gr = 0.92 + 0.16 * hashCell(13, Math.floor(wx * 5), Math.floor(wy * 5));
            r = mix(rim[0], body[0], t) * gr; gg = mix(rim[1], body[1], t) * gr; b = mix(rim[2], body[2], t) * gr;
            const up = smp(outV, fx, fy - Ls), dn = smp(outV, fx, fy + Ls);
            const la = clamp01((dn - up) * 1.4) * (1 - t) * (0.5 + 0.5 * hashCell(17, Math.floor(wx * 3), Math.floor(wy * 3)));
            r = mix(r, litRock[0], la); gg = mix(gg, litRock[1], la); b = mix(b, litRock[2], la);
          } else {
            const vs = smp(outV, fx, fy - S);
            const sh = clamp01((Math.max(vo, vs) - (T0 - 0.22)) / 0.32);
            if (sh > 0) { const k = 1 - 0.67 * sh * sh; r *= k; gg *= k; b *= k; }
          }
        }
        const o = (j * c.width + i) * 4;
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    // vector detail, drawn in tile units so it is as sharp as the chunk. Items of the tiles around the
    // chunk are drawn too (they are clipped by the canvas), so nothing is cut at a chunk border.
    g.setTransform(px, 0, 0, px, -tx0 * px, -ty0 * px);
    const jit = (a, x, y) => hashCell(a, x, y);
    for (let y = ty0 - 1; y < ty0 + th + 1; y++) for (let x = tx0 - 1; x < tx0 + tw + 1; x++) {
      if (!inMap(x, y) || map.tiles[y * map.w + x] !== 0) continue;
      const lv = H(x, y);
      // ground detail: pebbles with a little shadow, hairline cracks, dust, tufts
      for (let i = 0; i < 2; i++) {
        if (jit(140 + i, x, y) > 0.55) continue;
        const bx = x + jit(143 + i, x, y), by = y + jit(146 + i, x, y), rr = 0.04 + 0.13 * jit(149 + i, x, y) ** 2;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(bx + rr * 0.4, by + rr * 0.5, rr, rr * 0.8, 0, 0, 6.3); g.fill();
        g.fillStyle = `rgba(${150 + lv * 20},${125 + lv * 15},${100 + lv * 10},0.55)`; g.beginPath(); g.ellipse(bx, by, rr, rr * 0.8, jit(152, x, y) * 3, 0, 6.3); g.fill();
      }
      if (jit(160, x, y) < 0.22) {
        g.strokeStyle = 'rgba(20,10,5,0.28)'; g.lineWidth = 0.035; g.lineCap = 'round';
        let px0 = x + jit(161, x, y), py0 = y + jit(162, x, y), a = jit(163, x, y) * 6.3;
        g.beginPath(); g.moveTo(px0, py0);
        for (let s = 0; s < 4; s++) { a += (jit(164 + s, x, y) - 0.5) * 1.2; px0 += Math.cos(a) * 0.3; py0 += Math.sin(a) * 0.3; g.lineTo(px0, py0); }
        g.stroke();
      }
      const t = jit(11, x, y);
      if (t > 0.82) {
        g.fillStyle = t > 0.94 ? 'rgba(150,200,90,0.16)' : 'rgba(0,0,0,0.18)';
        g.beginPath(); g.arc(x + jit(3, x, y), y + jit(5, x, y), 0.08 + 0.1 * t, 0, 6.3); g.fill();
      }
      // per-level surface, only well inside a plateau: level 1 stippling, 2 curved cracks, 3 clustered pebbles
      if (lv === 0) continue;
      let inner = true;
      for (const [dx, dy] of DIRS) if (!inMap(x + dx, y + dy) || H(x + dx, y + dy) < lv || map.tiles[(y + dy) * map.w + x + dx] === ROCK) inner = false;
      if (!inner) continue;
      if (lv === 1) {
        g.fillStyle = 'rgba(255,235,200,0.12)';
        for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + jit(21 + i, x, y), y + jit(31 + i, x, y), 0.04 + 0.05 * jit(51 + i, x, y), 0, 6.3); g.fill(); }
      } else if (lv === 2) {
        if (jit(61, x, y) < 0.55) {
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 0.05; g.lineCap = 'round';
          const qx = x + jit(62, x, y), qy = y + jit(63, x, y), a = jit(64, x, y) * 6.3, l = 0.4 + 0.5 * jit(65, x, y);
          g.beginPath(); g.moveTo(qx, qy); g.quadraticCurveTo(qx + Math.cos(a) * l * 0.6 - Math.sin(a) * 0.15, qy + Math.sin(a) * l * 0.6 + Math.cos(a) * 0.15, qx + Math.cos(a) * l, qy + Math.sin(a) * l); g.stroke();
        }
      } else if (jit(71, x, y) < 0.7) {
        for (let i = 0; i < 3; i++) {
          const qx = x + jit(72 + i, x, y), qy = y + jit(75 + i, x, y), rr = 0.07 + 0.11 * jit(78 + i, x, y);
          g.fillStyle = 'rgba(255,240,215,0.13)'; g.beginPath(); g.arc(qx, qy, rr, 0, 6.3); g.fill();
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 0.045; g.beginPath(); g.arc(qx, qy, rr, 0.4, 3.5); g.stroke();
        }
      }
    }

    // ramps: a sloping path at any angle, narrow at the top and flaring where it meets the lower ground,
    // feathered at the edges, with terrace lines across it and two soft uphill chevrons
    for (const q of map.ramps ?? []) {
      if (q.x < tx0 - 5 || q.x > tx0 + tw + 5 || q.y < ty0 - 5 || q.y > ty0 + th + 5) continue;
      const dx = q.down[0], dy = q.down[1], ux = -dy, uy = dx;
      const P = (a, b) => [q.x + dx * a + ux * b, q.y + dy * a + uy * b];
      const J = (n) => (jit(120 + n, Math.floor(q.x * 2), Math.floor(q.y * 2)) - 0.5) * 0.3;
      const left = [[-2.0, -1.2 + J(1)], [-0.4, -1.55 + J(2)], [1.2, -1.95 + J(3)], [2.9, -2.6 + J(4)]];
      const right = [[2.9, 2.6 + J(5)], [1.2, 1.95 + J(6)], [-0.4, 1.55 + J(7)], [-2.0, 1.2 + J(8)]];
      const pts = [...left, ...right].map(([a, b]) => P(a, b));
      const smooth = () => {
        g.beginPath();
        const n = pts.length;
        g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
        for (let k = 0; k < n; k++) {
          const a = pts[k], b = pts[(k + 1) % n];
          g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        }
        g.closePath();
      };
      const top = P(-2.0, 0), bot = P(2.9, 0);
      const grad = g.createLinearGradient(top[0], top[1], bot[0], bot[1]);
      grad.addColorStop(0, TOP[Math.min(3, q.lvl)]); grad.addColorStop(0.4, '#a68a69'); grad.addColorStop(1, TOP[Math.max(0, Math.min(3, q.lvl - 1))]);
      g.save();
      g.shadowColor = 'rgba(166,138,105,0.9)'; g.shadowBlur = px * 0.45;
      g.fillStyle = grad; smooth(); g.fill();
      g.restore();
      g.save(); smooth(); g.clip();
      for (const [col, off] of [['rgba(40,22,10,0.22)', 0], ['rgba(255,238,200,0.18)', -0.08]]) {
        g.strokeStyle = col; g.lineWidth = 0.09; g.lineCap = 'round';
        for (let k = 0; k < 4; k++) {
          const a = -1.1 + k * 0.95 + k * k * 0.05 + off;
          const l = P(a, -3), r2 = P(a, 3), m = P(a + 0.3, 0);
          g.beginPath(); g.moveTo(l[0], l[1]); g.quadraticCurveTo(m[0], m[1], r2[0], r2[1]); g.stroke();
        }
      }
      g.restore();
      g.strokeStyle = 'rgba(40,22,10,0.42)'; g.lineWidth = 0.12; g.lineJoin = 'round'; g.lineCap = 'round';
      for (const a of [-0.2, 0.8]) {
        const [x0, y0] = P(a, 0), k = 0.5;
        g.beginPath();
        g.moveTo(x0 + dx * k * 0.35 - ux * k, y0 + dy * k * 0.35 - uy * k);
        g.lineTo(x0 - dx * k * 0.5, y0 - dy * k * 0.5);
        g.lineTo(x0 + dx * k * 0.35 + ux * k, y0 + dy * k * 0.35 + uy * k);
        g.stroke();
      }
    }
    return c;
  }

  // ---- drawing -----------------------------------------------------------------------------
  let tier = 32;
  let chunks = new Map(), older = new Map();
  const chunkKey = (cx, cy) => cx + ',' + cy;
  const pickTier = (needed) => {
    const fit = TIERS.find((t) => t >= needed) ?? TIERS[TIERS.length - 1];
    if (needed > tier || needed < tier * 0.55) return fit;
    return tier;
  };

  // draw the visible chunks. ctx is in CSS pixels; dpr says how many device pixels that is.
  function draw(ctx, ox, oy, scale, W, Hh, dpr = 1, budgetMs = 14) {
    const want = pickTier(scale * dpr);
    if (want !== tier) { older = chunks; chunks = new Map(); tier = want; }
    const cx0 = Math.max(0, Math.floor(-ox / scale / CT)), cx1 = Math.min(Math.ceil(map.w / CT) - 1, Math.floor((W - ox) / scale / CT));
    const cy0 = Math.max(0, Math.floor(-oy / scale / CT)), cy1 = Math.min(Math.ceil(map.h / CT) - 1, Math.floor((Hh - oy) / scale / CT));
    const t0 = performance.now();
    let first = !draw.started; draw.started = true;
    ctx.fillStyle = TOP[0];
    ctx.fillRect(ox, oy, map.w * scale, map.h * scale);
    ctx.imageSmoothingEnabled = true;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = chunkKey(cx, cy);
      let ch = chunks.get(key);
      if (!ch && (first || performance.now() - t0 < budgetMs)) { ch = bakeChunk(cx, cy, tier); chunks.set(key, ch); }
      if (!ch) ch = older.get(key);
      if (!ch) continue;
      const x = ox + cx * CT * scale, y = oy + cy * CT * scale;
      const w = ch.width / tier * scale, h = ch.height / tier * scale;
      ctx.drawImage(ch, Math.floor(x), Math.floor(y), Math.ceil(w) + 1, Math.ceil(h) + 1);
    }
    if (chunks.size > 0 && older.size > 0) {
      let done = true;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!chunks.has(chunkKey(cx, cy))) done = false;
      if (done) older = new Map();
    }
    // keep memory bounded: drop chunks far from the view
    if (chunks.size > 80) {
      for (const k of chunks.keys()) {
        const [a, b] = k.split(',').map(Number);
        if (a < cx0 - 2 || a > cx1 + 2 || b < cy0 - 2 || b > cy1 + 2) chunks.delete(k);
      }
    }
  }
  return { draw };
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
