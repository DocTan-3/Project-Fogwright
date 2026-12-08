// Terrain drawing, resolution independent. The game rules use a tile grid, and so does the picture: what you
// see is the collision mask itself, only with its corners softened. Cliff tiles, rock tiles and ramp tiles
// each become a smooth field (a blurred copy of the tile mask) cut at one fixed threshold, so a cliff face is
// drawn exactly where the tiles block you, a ramp exactly where the opened tiles let you through, and an edge
// never strays more than about a quarter tile from the tile edge. buildFields() is the DOM free part, shared
// with the tests that check art and collision agree. The picture is baked per chunk of the map, at the
// resolution the screen needs right now (16 to 64 pixels per tile), so it never looks stretched.

import { ROCK, FS, hashCell, buildFine } from '../src/map.js';
import { BIOME_IDS } from '../src/config.js';
import { drawProps } from './propart.js';
import { drawBiomeTile, drawBiomeStains, drawCaps, drawCorners, BIOME_TINT } from './biomeart.js';

// ground tone per height level: low ground is dark and cool, every step up is lighter and warmer
const TOP = ['#4a382f', '#6f5846', '#94775c', '#b89a74'];
const FACE_TOP = ['#8a735f', '#9a7e64', '#a98a6a', '#bb9a76']; // lit top of a cliff face, by the plateau's level
const FACE_BOT = '#1a120d';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const F_FULL = 8, F_BIG = 4, BIG_MAP = 60000; // field samples per tile; very large maps use the coarser grid (a quarter of the memory and build time)
const CT = 12; // tiles per chunk side
const TIERS = [16, 24, 32, 48, 64]; // pixels per tile a chunk can be baked at
export const SOLID_THR = 0.5; // a field above this is drawn as solid (a little under 0.5 so diagonal pinches join up)

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// The art fields of a map, no canvas needed. Returns samplers in world (tile) coordinates.
export function buildFields(map) {
  const H = (x, y) => (map.height ? map.height[y * map.w + x] : 0);
  const inMap = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;
  const rock = (x, y) => map.tiles[y * map.w + x] === ROCK;
  const lowerDir = (x, y) => {
    for (const [dx, dy] of DIRS) if (inMap(x + dx, y + dy) && H(x + dx, y + dy) < H(x, y)) return [dx, dy];
    return null;
  };
  const isCliff = (x, y) => (map.cliff ? map.cliff[y * map.w + x] === 1 : rock(x, y) && !!lowerDir(x, y));
  const isRamp = (x, y) => (map.ramp ? map.ramp[y * map.w + x] === 1 : false);
  const maxLvl = map.height ? map.height.reduce((a, b) => (b > a ? b : a), 0) : 0;

  const F = map.w * map.h > BIG_MAP ? F_BIG : F_FULL;
  const FW = map.w * F, FH = map.h * F;
  const boxBlur = (a, r) => { // separable box blur, run twice for a soft falloff
    r = Math.max(1, Math.round(r * F / F_FULL)); // radii are tuned for the full grid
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
  // fields from the FINE collision mask: what you see is what stops you. allV is the silhouette (lightly
  // softened, so its 0.5 contour is a smooth curve through the cell edges); the others only colour it.
  if (!map.fine) buildFine(map);
  const fine = map.fine, FWc = map.w * FS, K = F / FS;
  const maskFine = (pred, r) => {
    const v = new Float32Array(FW * FH);
    for (let cy = 0; cy < map.h * FS; cy++) for (let cx = 0; cx < FWc; cx++) {
      if (!pred(fine[cy * FWc + cx])) continue;
      for (let j = 0; j < K; j++) v.fill(1, (cy * K + j) * FW + cx * K, (cy * K + j) * FW + cx * K + K);
    }
    boxBlur(v, r);
    return v;
  };
  const maskLvl = (lvl, r) => { // cells at or above a height level, from the smooth level field
    const v = new Float32Array(FW * FH);
    for (let cy = 0; cy < map.h * FS; cy++) for (let cx = 0; cx < FWc; cx++) {
      if (map.fineLvl[cy * FWc + cx] < lvl) continue;
      for (let j = 0; j < K; j++) v.fill(1, (cy * K + j) * FW + cx * K, (cy * K + j) * FW + cx * K + K);
    }
    boxBlur(v, r);
    return v;
  };
  const cliffV = [null], topV = [null];
  for (let lvl = 1; lvl <= maxLvl; lvl++) {
    cliffV.push(maskFine((c) => c === 1 + lvl, 2));
    topV.push(map.fineLvl ? maskLvl(lvl, 4) : mask((x, y) => H(x, y) >= lvl, 3));
  }
  const outV = maskFine((c) => c === 1, 2);
  const allV = maskFine((c) => c !== 0, 1);
  const rampV = map.rampF ? (() => { const v = new Float32Array(FW * FH); for (let cy = 0; cy < map.h * FS; cy++) for (let cx = 0; cx < FWc; cx++) { if (!map.rampF[cy * FWc + cx]) continue; for (let j = 0; j < K; j++) v.fill(1, (cy * K + j) * FW + cx * K, (cy * K + j) * FW + cx * K + K); } boxBlur(v, 2); return v; })() : mask((x, y) => isRamp(x, y), 2);

  // which ramp record each ramp tile belongs to (nearest centre), for its slope direction
  const rampOwner = new Int16Array(map.w * map.h).fill(-1);
  const ramps = map.ramps ?? [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!isRamp(x, y)) continue;
    let best = -1, bd = 1e9;
    ramps.forEach((q, i) => { const d = Math.hypot(q.x - x - 0.5, q.y - y - 0.5); if (d < bd) { bd = d; best = i; } });
    rampOwner[y * map.w + x] = best;
  }

  const smp = (a, wx, wy) => { // bilinear sample of a field at world coordinates
    let fx = wx * F - 0.5, fy = wy * F - 0.5;
    fx = fx < 0 ? 0 : fx > FW - 1 ? FW - 1 : fx;
    fy = fy < 0 ? 0 : fy > FH - 1 ? FH - 1 : fy;
    const x0 = fx | 0, y0 = fy | 0, x1 = x0 + 1 < FW ? x0 + 1 : x0, y1 = y0 + 1 < FH ? y0 + 1 : y0;
    const tx = fx - x0, ty = fy - y0;
    const i0 = y0 * FW, i1 = y1 * FW;
    const top = a[i0 + x0] + (a[i0 + x1] - a[i0 + x0]) * tx;
    return top + (a[i1 + x0] + (a[i1 + x1] - a[i1 + x0]) * tx - top) * ty;
  };
  // is this point drawn as solid (cliff face or rock)? The same question the collision answers per tile.
  const solidArt = (wx, wy) => {
    return smp(allV, wx, wy) > SOLID_THR;
  };
  // is this point drawn as ramp surface (slope you can walk)?
  const rampArt = (wx, wy) => !solidArt(wx, wy) && smp(rampV, wx, wy) > 0.5;
  return { H, inMap, rock, isCliff, isRamp, maxLvl, cliffV, topV, outV, allV, rampV, rampOwner, ramps, smp, solidArt, rampArt };
}

export function buildTerrain(map) {
  const { H, inMap, isRamp, isCliff, maxLvl, cliffV, topV, outV, allV, rampV, rampOwner, ramps, smp } = buildFields(map);
  const topC = TOP.map(hex), litC = FACE_TOP.map(hex);
  const footC = hex(FACE_BOT), midC = hex('#47382c'), glow = hex('#ffe9c4');
  const rim = hex('#2a201a'), body = hex('#4d4038'), litRock = hex('#9a8272');
  const THR = SOLID_THR;
  // biome tint: each tile's share of every biome in a 5x5 window, as a colour and a strength, sampled smoothly
  const biomed = !!map.biome && map.biomeNames && map.biomeNames.length > 1;
  let tr, tg, tb, ts;
  if (biomed) {
    const N = map.w * map.h;
    tr = new Float32Array(N); tg = new Float32Array(N); tb = new Float32Array(N); ts = new Float32Array(N);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      let wr = 0, wg = 0, wb = 0, wsum = 0, st = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        n++; const b = map.biome[ny * map.w + nx]; if (!b) continue;
        const t = BIOME_TINT[BIOME_IDS[b]]; wr += t.c[0]; wg += t.c[1]; wb += t.c[2]; wsum++; st += t.s;
      }
      const k = y * map.w + x;
      if (wsum) { tr[k] = wr / wsum; tg[k] = wg / wsum; tb[k] = wb / wsum; ts[k] = st / n; }
    }
  }
  const tsmp = (a, wx, wy) => {
    const fx = Math.min(map.w - 1.001, Math.max(0, wx - 0.5)), fy = Math.min(map.h - 1.001, Math.max(0, wy - 0.5));
    const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i = y0 * map.w + x0;
    return (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + map.w] * (1 - tx) + a[i + map.w + 1] * tx) * ty;
  };

  // ---- one chunk, baked at px pixels per tile ----------------------------------------------
  function bakeChunk(cx, cy, px) {
    const tx0 = cx * CT, ty0 = cy * CT;
    const tw = Math.min(CT, map.w - tx0), th = Math.min(CT, map.h - ty0);
    const c = document.createElement('canvas');
    c.width = tw * px; c.height = th * px;
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height), d = img.data;
    const Ls = 0.75; // light direction sample distance (tiles)
    const S = 0.75; // shadow sample distance (tiles, to the north)
    for (let j = 0; j < c.height; j++) {
      const wy = ty0 + (j + 0.5) / px;
      for (let i = 0; i < c.width; i++) {
        const wx = tx0 + (i + 0.5) / px;
        const grain = 0.96 + 0.08 * hashCell(9, Math.floor(wx * 3), Math.floor(wy * 3));
        const tx = Math.min(map.w - 1, Math.floor(wx)), ty = Math.min(map.h - 1, Math.floor(wy));
        const lv = H(tx, ty);
        // ground tone: a smooth blend by height level, so tone never steps along the tile grid
        let r = topC[0][0], gg = topC[0][1], b = topC[0][2], lvF = 0;
        for (let l = 1; l <= maxLvl; l++) {
          const q = clamp01((smp(topV[l], wx, wy) - 0.3) / 0.4), a = q * q * (3 - 2 * q), tc = topC[Math.min(3, l)];
          r = mix(r, tc[0], a); gg = mix(gg, tc[1], a); b = mix(b, tc[2], a); lvF += a;
        }
        // solid ground: the silhouette is the tile mask (softened); inside it, a cliff face or an outcrop
        const va = smp(allV, wx, wy);
        let face = false;
        if (va > THR) {
          face = true;
          let bl = 0, bv = 0;
          for (let l = 1; l <= maxLvl; l++) { const v = smp(cliffV[l], wx, wy); if (v > bv) { bv = v; bl = l; } }
          const vo = smp(outV, wx, wy);
          if (bv >= vo && (bl > 0 || isCliff(tx, ty))) { // cliff face: lit at the plateau edge, dark at the foot
            const l = bl || Math.max(1, lv);
            const t = clamp01((smp(topV[l], wx, wy) - 0.5) / 0.45);
            // a sheer wall: dark body, a narrow bright rim only at the very top edge
            const lc = litC[Math.min(3, l)], hi = clamp01((t - 0.8) / 0.2), body = clamp01(t / 0.8);
            const strata = 0.93 + 0.07 * hashCell(21, Math.floor(wx * 9), Math.floor(wy * 9));
            r = mix(mix(footC[0], midC[0], body), lc[0], hi) * grain * strata; gg = mix(mix(footC[1], midC[1], body), lc[1], hi) * grain * strata; b = mix(mix(footC[2], midC[2], body), lc[2], hi) * grain * strata;
          } else { // rock outcrop
            const t = Math.min(1, (va - THR) / 0.3), gr = 0.92 + 0.16 * hashCell(13, Math.floor(wx * 5), Math.floor(wy * 5));
            r = mix(rim[0], body[0], t) * gr; gg = mix(rim[1], body[1], t) * gr; b = mix(rim[2], body[2], t) * gr;
            const up = smp(outV, wx, wy - Ls), dn = smp(outV, wx, wy + Ls);
            const la = clamp01((dn - up) * 1.4) * (1 - t) * (0.5 + 0.5 * hashCell(17, Math.floor(wx * 3), Math.floor(wy * 3)));
            r = mix(r, litRock[0], la); gg = mix(gg, litRock[1], la); b = mix(b, litRock[2], la);
          }
        } else {
          // shadow: light from the north, so ground south of a taller cliff or a rock is darker
          for (let l = 1; l <= maxLvl; l++) {
            const sh = clamp01((smp(cliffV[l], wx, wy - S) - 0.3) / 0.4) * clamp01(l - lvF);
            if (sh > 0) { const k = 1 - 0.6 * sh * sh; r *= k; gg *= k; b *= k; }
          }
          const sh = clamp01((smp(outV, wx, wy - S) - 0.3) / 0.35);
          if (sh > 0) { const k = 1 - 0.6 * sh * sh; r *= k; gg *= k; b *= k; }
        }
        // ramp surface: exactly the opened tiles, sloping from the upper tone to the lower tone
        const rv = face ? 0 : smp(rampV, wx, wy);
        if (rv > 0.3) {
          let q = null, bd = 9;
          for (const rr of ramps) { const dd = Math.hypot(rr.x - wx, rr.y - wy); if (dd < bd) { bd = dd; q = rr; } }
          if (q) {
            const bq = -(wx - q.x) * q.down[1] + (wy - q.y) * q.down[0];
            const al = clamp01((rv - 0.3) / 0.35) * (0.3 + 0.7 * clamp01((1 - Math.abs(bq) / 1.5) / 0.45));
            const a = (wx - q.x) * q.down[0] + (wy - q.y) * q.down[1];
            const s = clamp01(a / 3.6 + 0.5);
            const hiC = topC[Math.min(3, q.lvl)], loC = topC[Math.max(0, Math.min(3, q.lvl - 1))];
            // no markings: the slope blends into the ground. Tone eases from the upper level to the lower one
            // along the slope, the middle of the way is packed dirt a touch lighter and smoother, the sides
            // break up into scree, and light from the north makes a south-facing slope brighter than a
            // north-facing one. Collision is unchanged (it is still exactly the opened tiles).
            const bb = -(wx - q.x) * q.down[1] + (wy - q.y) * q.down[0];
            const across = clamp01(Math.abs(bb) / 1.8);
            const sm = s * s * (3 - 2 * s);
            let nr = mix(hiC[0], loC[0], sm), ng = mix(hiC[1], loC[1], sm), nb = mix(hiC[2], loC[2], sm);
            const lit = 1 + 0.16 * (-q.down[1]) * (1 - Math.abs(2 * s - 1)); // facing south = lit
            const worn = 1 + 0.04 * (1 - across * across);
            // wheel-and-boot streaks run down the slope (smooth, not blocky), a soft shadow at the upper lip
            const u = bb * 5, u0 = Math.floor(u), uf = u - u0, us = uf * uf * (3 - 2 * uf);
            const streak = hashCell(33, u0, 0) * (1 - us) + hashCell(33, u0 + 1, 0) * us;
            const along = a * 4, a0 = Math.floor(along), af = along - a0, as = af * af * (3 - 2 * af);
            const brk = hashCell(35, u0, a0) * (1 - as) + hashCell(35, u0, a0 + 1) * as;
            const sc = (1 - 0.1 * across) * (0.93 + 0.14 * streak * (0.6 + 0.8 * brk));
            const lip = 1 - 0.22 * clamp01(1 - s * 6) - 0.1 * clamp01(1 - (1 - s) * 5) * 0 + 0.08 * clamp01(1 - (1 - s) * 5);
            const k = lit * worn * sc * lip;
            nr *= k; ng *= k; nb *= k;
            if (rv < 0.62) { const e = 0.9 + 0.1 * (rv - 0.3) / 0.32; nr *= e; ng *= e; nb *= e; }
            r = mix(r, nr * grain, al); gg = mix(gg, ng * grain, al); b = mix(b, nb * grain, al);
          }
        }
        if (biomed) {
          const st = tsmp(ts, wx, wy);
          if (st > 0.01) {
            const k = st * (face ? 0.55 : 1), lum = (r + gg + b) / 3 / 112;
            r = mix(r, tsmp(tr, wx, wy) * lum, k); gg = mix(gg, tsmp(tg, wx, wy) * lum, k); b = mix(b, tsmp(tb, wx, wy) * lum, k);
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
    if (biomed) drawBiomeStains(g, map, tx0, ty0, tw, th);
    for (let y = ty0 - 1; y < ty0 + th + 1; y++) for (let x = tx0 - 1; x < tx0 + tw + 1; x++) {
      if (!inMap(x, y) || map.tiles[y * map.w + x] !== 0 || isRamp(x, y)) continue;
      const lv = H(x, y);
      if (biomed) { const bid = map.biome[y * map.w + x]; if (bid || map.mud[y * map.w + x]) drawBiomeTile(g, map, x, y, BIOME_IDS[bid], jit); }
      // ground detail: pebbles with a little shadow, hairline cracks, dust, tufts
      for (let i = 0; i < 2; i++) {
        if (i > 0 || jit(140, x, y) > 0.2) continue; // calm ground: a few pebbles, not a carpet
        const bx = x + jit(143 + i, x, y), by = y + jit(146 + i, x, y), rr = 0.04 + 0.13 * jit(149 + i, x, y) ** 2;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(bx + rr * 0.4, by + rr * 0.5, rr, rr * 0.8, 0, 0, 6.3); g.fill();
        { let pr = 150 + lv * 20, pg = 125 + lv * 15, pb = 100 + lv * 10;
          if (biomed) { const kk = y * map.w + x, st = ts[kk] * 0.9; pr = mix(pr, tr[kk] * 1.4, st); pg = mix(pg, tg[kk] * 1.4, st); pb = mix(pb, tb[kk] * 1.4, st); }
          g.fillStyle = `rgba(${pr | 0},${pg | 0},${pb | 0},0.55)`; } g.beginPath(); g.ellipse(bx, by, rr, rr * 0.8, jit(152, x, y) * 3, 0, 6.3); g.fill();
      }
      if (jit(160, x, y) < 0.06) {
        g.strokeStyle = 'rgba(20,10,5,0.28)'; g.lineWidth = 0.035; g.lineCap = 'round';
        let px0 = x + jit(161, x, y), py0 = y + jit(162, x, y), a = jit(163, x, y) * 6.3;
        g.beginPath(); g.moveTo(px0, py0);
        for (let s = 0; s < 4; s++) { a += (jit(164 + s, x, y) - 0.5) * 1.2; px0 += Math.cos(a) * 0.3; py0 += Math.sin(a) * 0.3; g.lineTo(px0, py0); }
        g.stroke();
      }
      const t = jit(11, x, y);
      if (t > 0.95) {
        g.fillStyle = t > 0.94 ? 'rgba(150,200,90,0.16)' : 'rgba(0,0,0,0.18)';
        g.beginPath(); g.arc(x + jit(3, x, y), y + jit(5, x, y), 0.08 + 0.1 * t, 0, 6.3); g.fill();
      }
      // per-level surface, only well inside a plateau: level 1 stippling, 2 curved cracks, 3 clustered pebbles
      if (lv === 0) continue;
      let inner = true;
      for (const [dx, dy] of DIRS) if (!inMap(x + dx, y + dy) || H(x + dx, y + dy) < lv || map.tiles[(y + dy) * map.w + x + dx] === ROCK) inner = false;
      if (!inner) continue;
      if (lv === 1) {
        g.fillStyle = 'rgba(255,235,200,0.07)';
        for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(x + jit(21 + i, x, y), y + jit(31 + i, x, y), 0.04 + 0.05 * jit(51 + i, x, y), 0, 6.3); g.fill(); }
      } else if (lv === 2) {
        if (jit(61, x, y) < 0.2) {
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 0.05; g.lineCap = 'round';
          const qx = x + jit(62, x, y), qy = y + jit(63, x, y), a = jit(64, x, y) * 6.3, l = 0.4 + 0.5 * jit(65, x, y);
          g.beginPath(); g.moveTo(qx, qy); g.quadraticCurveTo(qx + Math.cos(a) * l * 0.6 - Math.sin(a) * 0.15, qy + Math.sin(a) * l * 0.6 + Math.cos(a) * 0.15, qx + Math.cos(a) * l, qy + Math.sin(a) * l); g.stroke();
        }
      } else if (jit(71, x, y) < 0.25) {
        for (let i = 0; i < 3; i++) {
          const qx = x + jit(72 + i, x, y), qy = y + jit(75 + i, x, y), rr = 0.07 + 0.11 * jit(78 + i, x, y);
          g.fillStyle = 'rgba(255,240,215,0.13)'; g.beginPath(); g.arc(qx, qy, rr, 0, 6.3); g.fill();
          g.strokeStyle = 'rgba(25,12,6,0.22)'; g.lineWidth = 0.045; g.beginPath(); g.arc(qx, qy, rr, 0.4, 3.5); g.stroke();
        }
      }
    }
    if (biomed) drawCaps(g, map, tx0, ty0, tw, th);
    drawProps(g, map, cx, cy);
    drawCorners(g, map, tx0, ty0, tw, th, FACE_TOP);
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
    draw.started = true;
    ctx.fillStyle = TOP[0];
    ctx.fillRect(ox, oy, map.w * scale, map.h * scale);
    ctx.imageSmoothingEnabled = true;
    // bake the chunks nearest the middle of the screen first, and never spend more than the budget on one frame:
    // the first view fills in over a few frames instead of freezing the game for a second or more
    const order = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) order.push([cx, cy]);
    if (order.some(([cx, cy]) => !chunks.has(chunkKey(cx, cy)))) {
      const mx = (W / 2 - ox) / scale / CT - 0.5, my = (Hh / 2 - oy) / scale / CT - 0.5;
      order.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
    }
    for (const [cx, cy] of order) {
      const key = chunkKey(cx, cy);
      let ch = chunks.get(key);
      if (!ch && performance.now() - t0 < budgetMs) { ch = bakeChunk(cx, cy, tier); chunks.set(key, ch); }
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
