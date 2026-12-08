// Big operation maps: seeded terrain heights with cliffs between levels (ramps to cross them),
// rock outcrops, ruins of destructible walls, fuel tanks, a drop zone, an extraction zone and
// objective sites. The grid underneath is what the rules, pathing, building and sight use; the
// client draws it organically (see client/terrain.js).

import { makeRng, rand, randInt, shuffled } from './rng.js';
import { OBJECTIVE_TYPES, OPS, BIOME_IDS } from './config.js';
import { FLOOR, ROCK, WALL, FS, carve, hashCell, buildFine } from './map.js';
import { choosePads, PAD } from './landing.js';
import { applyLandforms } from './landforms.js';
import { placeProps } from './props.js';

// smooth value noise on a lattice (no trig), seeded
function valueNoise(seedHash, x, y, cell) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = x / cell - gx, fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (ix, iy) => hashCell(seedHash, ix, iy);
  const a = v(gx, gy) + (v(gx + 1, gy) - v(gx, gy)) * sx;
  const b = v(gx, gy + 1) + (v(gx + 1, gy + 1) - v(gx, gy + 1)) * sx;
  return a + (b - a) * sy;
}

export function generateOpMap(seed, opts = {}) {
  const w = opts.w ?? OPS.mapW;
  const h = opts.h ?? OPS.mapH;
  const r = makeRng(`opmap:${seed}`);
  const sh = makeRng(`noise:${seed}`).s;
  const N = w * h;
  const tiles = new Array(N).fill(FLOOR);
  const height = new Array(N).fill(0);

  // 1. terrain levels: a smooth noise field sampled at fine resolution (FS cells per tile), cut into levels.
  //    The level contours are smooth curves; tile heights are sampled from this field.
  const FW = w * FS, FH = h * FS;
  const noiseF = new Float32Array(FW * FH);
  for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
    const x = (cx + 0.5) / FS, y = (cy + 0.5) / FS;
    noiseF[cy * FW + cx] = 0.65 * valueNoise(sh, x, y, 19) + 0.35 * valueNoise(sh ^ 0x5bd1e995, x, y, 7);
  }
  // 1b. landforms: open fields, mesas, mountain ranges and canyons on top of the rolling noise (src/landforms.js)
  const land = opts.landforms === false ? null : applyLandforms(seed, w, h, FS, noiseF, FW, FH, { strength: opts.landStrength ?? 1 });
  const quant = (n) => (n < 0.4 ? 0 : n < 0.58 ? 1 : n < 0.74 ? 2 : 3);
  const LEVEL_MID = [0.2, 0.49, 0.66, 0.85];

  // 2. special places, spread out
  const places = [];
  const far = (x, y, d) => places.every((p) => Math.hypot(p.x - x, p.y - y) >= d);
  const pick = (x0, x1, minDist) => {
    for (let t = 0; t < 600; t++) {
      const x = x0 + randInt(r, Math.max(1, x1 - x0)), y = 8 + randInt(r, h - 16);
      if (far(x, y, minDist)) return { x, y };
    }
    return { x: x0, y: 8 + randInt(r, h - 16) };
  };
  const flip = rand(r) < 0.5; // drop on the left or the right
  const drop = pick(flip ? w - 16 : 8, flip ? w - 8 : 16, 0); places.push(drop);
  const extract = pick(flip ? 8 : w - 16, flip ? 16 : w - 8, 40); places.push(extract);
  const types = shuffled(r, OBJECTIVE_TYPES).slice(0, opts.objectives ?? OPS.objectives);
  const objSites = types.map((type) => { const p = pick(22, w - 22, 22); places.push(p); return { type, ...p }; });

  // 2b. biomes: Dustlands around the drop zone, the others around far-apart centres (a warped nearest-centre
  //     split, so borders are organic). Each non-dust biome also gets a set piece at its centre.
  const rb = makeRng(`biome:${seed}`);
  const nBiomes = Math.max(1, Math.min(5, opts.biomes ?? 1));
  const centres = [{ id: 0, x: drop.x, y: drop.y, k: 0.65 }];
  for (const name of (opts.only ?? shuffled(rb, BIOME_IDS.filter((b) => b !== 'dust')).slice(0, nBiomes - 1))) {
    let best = null;
    for (let t = 0; t < 400; t++) {
      const c = { id: BIOME_IDS.indexOf(name), x: 14 + rand(rb) * (w - 28), y: 14 + rand(rb) * (h - 28), k: 1 };
      const nearest = Math.min(...centres.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
      if (!best || nearest > best.n) best = { c, n: nearest };
      if (nearest >= Math.min(w, h) * 0.5) break;
    }
    centres.push(best.c);
  }
  const bsh = makeRng(`biomewarp:${seed}`).s;
  const biomeAt = (x, y) => {
    const wx = (valueNoise(bsh, x, y, 14) - 0.5) * 18, wy = (valueNoise(bsh ^ 0x9e3779b9, x, y, 14) - 0.5) * 18;
    let bi = 0, bd = 1e9;
    for (const c of centres) { const d = Math.hypot(x + wx - c.x, y + wy - c.y) * c.k; if (d < bd) { bd = d; bi = c.id; } }
    return bi;
  };
  const biome = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) biome[y * w + x] = biomeAt(x + 0.5, y + 0.5);
  const setPieces = [];
  for (const c of centres.slice(1)) {
    // a set piece site inside its biome, away from the other places
    let site = null;
    for (let t = 0; t < 2400 && !site; t++) {
      const spread = 24 + Math.floor(t / 400) * 8, need = t < 800 ? 24 : t < 1600 ? 16 : 11;
      const x = Math.round(c.x + (rand(rb) - 0.5) * spread), y = Math.round(c.y + (rand(rb) - 0.5) * spread);
      if (x < 12 || y < 12 || x >= w - 12 || y >= h - 12 || biome[y * w + x] !== c.id || !far(x, y, need)) continue;
      site = { x, y };
    }
    if (!site) continue;
    places.push(site);
    setPieces.push({ biome: BIOME_IDS[c.id], ...site });
  }
  // tilt the terrain per biome: Ash Flats flatten (long sightlines), the Rift gets steeper
  const tiltMask = (id) => {
    const m = new Float32Array(N);
    for (let k = 0; k < N; k++) m[k] = biome[k] === id ? 1 : 0;
    for (let pass = 0; pass < 3; pass++) { // blur so the tilt fades in over a few tiles
      const t = new Float32Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let sum = 0, n = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) { sum += m[ny * w + nx]; n++; } }
        t[y * w + x] = sum / n;
      }
      m.set(t);
    }
    return m;
  };
  const ashId = BIOME_IDS.indexOf('ash'), riftId = BIOME_IDS.indexOf('rift');
  if (centres.some((c) => c.id === ashId || c.id === riftId)) {
    const ash = tiltMask(ashId), rift = tiltMask(riftId);
    const bil = (m, x, y) => {
      const fx = Math.min(w - 1.001, Math.max(0, x - 0.5)), fy = Math.min(h - 1.001, Math.max(0, y - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const a = m[y0 * w + x0] * (1 - tx) + m[y0 * w + x0 + 1] * tx, b = m[(y0 + 1) * w + x0] * (1 - tx) + m[(y0 + 1) * w + x0 + 1] * tx;
      return a * (1 - ty) + b * ty;
    };
    for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
      const x = (cx + 0.5) / FS, y = (cy + 0.5) / FS, i = cy * FW + cx;
      const wa = bil(ash, x, y), wr = bil(rift, x, y);
      if (wa > 0.01) noiseF[i] += (0.3 - noiseF[i]) * 0.8 * wa;
      if (wr > 0.01) noiseF[i] = noiseF[i] + (noiseF[i] - 0.5) * 0.7 * wr;
    }
  }

  // 2c. landing pads for the troop carrier: flat open rectangles (14 x 9, either way round) spread over the map.
  //     Reserved now so the terrain is flattened for them, nothing is built on them, and they are connected.
  const padSites = [];
  const nPads = Math.max(2, Math.round(N / 4000));
  for (let i = 0; i < nPads; i++) {
    const long = rand(rb) < 0.5, hw = (long ? PAD.w : PAD.h) / 2, hh = (long ? PAD.h : PAD.w) / 2;
    let site = null;
    for (let t = 0; t < 600 && !site; t++) {
      const x = Math.round(hw + 4 + rand(rb) * (w - 2 * hw - 8)), y = Math.round(hh + 4 + rand(rb) * (h - 2 * hh - 8));
      if (!far(x, y, t < 300 ? 26 : 18)) continue;
      site = { x, y, rect: { hw, hh }, pad: true };
    }
    if (site) { places.push(site); padSites.push(site); }
  }
  const inPad = (x, y, m) => padSites.some((q) => Math.abs(x - q.x) <= q.rect.hw + m && Math.abs(y - q.y) <= q.rect.hh + m);
  // distance from (x, y) to a place's footprint: a circle around the centre, or the pad rectangle
  const reachOf = (p, x, y) => (p.rect ? Math.hypot(Math.max(0, Math.abs(x - p.x - 0.5) - p.rect.hw), Math.max(0, Math.abs(y - p.y - 0.5) - p.rect.hh)) : Math.hypot(x - p.x - 0.5, y - p.y - 0.5));

  // 3. flatten the ground around each place to the level at its centre (blended smoothly into the terrain)
  for (const p of places) {
    const lvl = quant(noiseF[(p.y * FS + FS / 2) * FW + p.x * FS + FS / 2]), mid = LEVEL_MID[lvl];
    const ex = p.rect ? p.rect.hw + 2 : 0, ey = p.rect ? p.rect.hh + 2 : 0;
    for (let cy = Math.max(0, Math.floor((p.y - 8 - ey) * FS)); cy < Math.min(FH, Math.ceil((p.y + 9 + ey) * FS)); cy++) for (let cx = Math.max(0, Math.floor((p.x - 8 - ex) * FS)); cx < Math.min(FW, Math.ceil((p.x + 9 + ex) * FS)); cx++) {
      const wx = (cx + 0.5) / FS, wy = (cy + 0.5) / FS;
      const d = p.rect ? reachOf(p, wx, wy) + 5.5 - 1.8 : Math.hypot(wx - p.x - 0.5, wy - p.y - 0.5); // a pad is flat out to 1.8 tiles beyond its edge
      if (d >= 7.5) continue;
      const q = d <= 5.5 ? 1 : (7.5 - d) / 2, wgt = q * q * (3 - 2 * q);
      noiseF[cy * FW + cx] += (mid - noiseF[cy * FW + cx]) * wgt;
    }
  }
  const Lf = new Uint8Array(FW * FH);
  for (let i = 0; i < Lf.length; i++) Lf[i] = quant(noiseF[i]);
  cleanLedges(Lf, FW, FH, LEDGE.minWidth * FS / 2);
  if (land) for (let pass = 0; pass < 3; pass++) { cleanBands(Lf, FW, FH, LEDGE.minWidth * FS / 2); cleanLedges(Lf, FW, FH, LEDGE.minWidth * FS / 2); } // sharp landforms can leave a thin step between two ledges
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) height[y * w + x] = Lf[(y * FS + FS / 2) * FW + x * FS + FS / 2];

  // 4. cliffs: a tile next to lower ground is a cliff face (stops walking, not fire from above).
  //    Ramps are then cut on purpose: every plateau gets one to three, and plateaus with a place on them
  //    get at least two, so no fortress is a dead end for bugs or squads.
  const cliff = new Array(N).fill(0);
  const lowerDir = (x, y) => {
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && height[ny * w + nx] < height[y * w + x]) return [dx, dy];
    }
    return null;
  };
  // The cliff band: every cell within CLIFF_W tiles of lower ground, on the high side of a contour. A chamfer
  // distance transform per level boundary; band cells carry code 1 + their level.
  const band = new Uint8Array(FW * FH);
  const CLIFF_W = 1.0 * FS;
  for (let l = 1; l <= 3; l++) {
    const dist = new Float32Array(FW * FH);
    for (let i = 0; i < dist.length; i++) dist[i] = Lf[i] < l ? 0 : 1e6;
    for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
      const i = cy * FW + cx; let d = dist[i];
      if (cx > 0) d = Math.min(d, dist[i - 1] + 1);
      if (cy > 0) { d = Math.min(d, dist[i - FW] + 1); if (cx > 0) d = Math.min(d, dist[i - FW - 1] + 1.414); if (cx < FW - 1) d = Math.min(d, dist[i - FW + 1] + 1.414); }
      dist[i] = d;
    }
    for (let cy = FH - 1; cy >= 0; cy--) for (let cx = FW - 1; cx >= 0; cx--) {
      const i = cy * FW + cx; let d = dist[i];
      if (cx < FW - 1) d = Math.min(d, dist[i + 1] + 1);
      if (cy < FH - 1) { d = Math.min(d, dist[i + FW] + 1); if (cx < FW - 1) d = Math.min(d, dist[i + FW + 1] + 1.414); if (cx > 0) d = Math.min(d, dist[i + FW - 1] + 1.414); }
      dist[i] = d;
    }
    for (let i = 0; i < dist.length; i++) if (Lf[i] >= l && dist[i] <= CLIFF_W && Lf[i] > l - 1 && !band[i]) band[i] = 1 + Lf[i];
  }
  // A tile is cliff rock as soon as any band cell lies in it, and takes the plateau's level. So an open tile is
  // free of band and of level changes, and two open tiles never meet across a contour: only ramps cross.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let top = -1;
    for (let j = 0; j < FS; j++) for (let i = 0; i < FS; i++) { const c = band[(y * FS + j) * FW + x * FS + i]; if (c) top = Math.max(top, c - 1); }
    if (top >= 0) { tiles[y * w + x] = ROCK; cliff[y * w + x] = 1; height[y * w + x] = top; }
  }
  // A ramp is an oriented slab (any angle, not just the four grid directions): it opens every cliff tile
  // whose centre lies inside it, so a ramp cut across a diagonal cliff line is a diagonal band of open tiles.
  const rampTiles = new Set();
  const ramps = [];
  const downhill = (x, y) => { // way down the slope, from the height gradient smoothed over a 7x7 window
    let gx = 0, gy = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) {
        const wgt = (height[ny * w + nx] - height[y * w + x]) / (dx * dx + dy * dy);
        gx += wgt * dx; gy += wgt * dy;
      }
    }
    const l = Math.hypot(gx, gy);
    if (l < 1e-6) return null;
    return [-gx / l, -gy / l];
  };
  const openRamp = (cx, cy, down, hi) => {
    let n = 0;
    for (let ty = Math.floor(cy) - 3; ty <= Math.floor(cy) + 3; ty++) for (let tx = Math.floor(cx) - 3; tx <= Math.floor(cx) + 3; tx++) {
      if (tx < 1 || ty < 1 || tx >= w - 1 || ty >= h - 1) continue;
      const k = ty * w + tx;
      if (!cliff[k] || tiles[k] !== ROCK || height[k] !== hi) continue;
      const ex = tx + 0.5 - cx, ey = ty + 0.5 - cy;
      const a = ex * down[0] + ey * down[1], b = -ex * down[1] + ey * down[0];
      if (Math.abs(a) <= 1.8 && Math.abs(b) <= 1.5) { tiles[k] = FLOOR; cliff[k] = 0; rampTiles.add(k); n++; }
    }
    return n;
  };
  // a ramp only counts if open ground lies at both ends: level ground above, lower ground below
  const tryRamp = (x, y, lvl) => {
    const dir = downhill(x, y) ?? lowerDir(x, y);
    if (!dir) return null;
    const cx = x + 0.5, cy = y + 0.5;
    const at = (ax, ay) => { const tx = Math.floor(ax), ty = Math.floor(ay); return tx > 0 && ty > 0 && tx < w - 1 && ty < h - 1 ? ty * w + tx : -1; };
    const top = at(cx - dir[0] * 2.2, cy - dir[1] * 2.2), bot = at(cx + dir[0] * 2.2, cy + dir[1] * 2.2);
    if (top < 0 || bot < 0 || tiles[top] !== FLOOR || tiles[bot] !== FLOOR || height[top] < lvl || height[bot] >= lvl) return null;
    if (!openRamp(cx, cy, dir, lvl)) return null;
    const rec = { x: cx, y: cy, lvl, down: dir };
    ramps.push(rec);
    return rec;
  };
  cutRamps(r, w, h, height, cliff, places, tryRamp);

  // 5. rock outcrops (never on a ramp)
  const onRamp = (x, y) => ramps.some((q) => Math.abs(q.x - x - 0.5) <= 3.5 && Math.abs(q.y - y - 0.5) <= 3.5);
  const outcrops = Math.round(N / 180);
  for (let c = 0; c < outcrops; c++) {
    let x = 2 + randInt(r, w - 4), y = 2 + randInt(r, h - 4);
    const size = 3 + randInt(r, 14);
    for (let i = 0; i < size; i++) {
      if (far(x, y, 7) && !onRamp(x, y) && !inPad(x, y, 2)) tiles[y * w + x] = ROCK;
      const d = randInt(r, 4);
      x = Math.min(w - 2, Math.max(1, x + (d === 0 ? 1 : d === 1 ? -1 : 0)));
      y = Math.min(h - 2, Math.max(1, y + (d === 2 ? 1 : d === 3 ? -1 : 0)));
    }
  }

  let massifTiles = null;
  // 5b. mountain massifs: the tallest crests of a range are impassable rock (not near a place, a pad or a ramp)
  if (land) for (let k = 0; k < N; k++) {
    if (!land.massif[k]) continue;
    const x = k % w, y = (k - x) / w;
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2 || !far(x, y, 9) || onRamp(x, y) || inPad(x, y, 4)) continue;
    if (tiles[k] === FLOOR) { tiles[k] = ROCK; (massifTiles ??= []).push(k); }
  }

  // 6. ruins: rectangles of destructible wall with gaps
  const ruins = Math.round((10 + randInt(r, 6)) * Math.max(1, N / 15552));
  let built = 0;
  for (let c = 0; c < 300 && built < ruins; c++) {
    const rw = 5 + randInt(r, 6), rh = 4 + randInt(r, 5);
    const x0 = 3 + randInt(r, w - rw - 6), y0 = 3 + randInt(r, h - rh - 6);
    const lvl = height[y0 * w + x0];
    let ok = far(x0 + rw / 2, y0 + rh / 2, 9) && !inPad(x0 + rw / 2, y0 + rh / 2, Math.max(rw, rh) / 2 + 2) && (biome[y0 * w + x0] === 0 || biome[y0 * w + x0] === ashId);
    for (let y = y0; y <= y0 + rh && ok; y++) for (let x = x0; x <= x0 + rw && ok; x++) if (tiles[y * w + x] !== FLOOR || height[y * w + x] !== lvl || onRamp(x, y)) ok = false;
    if (!ok) continue;
    const ring = [];
    for (let x = x0; x <= x0 + rw; x++) { ring.push([x, y0]); ring.push([x, y0 + rh]); }
    for (let y = y0 + 1; y < y0 + rh; y++) { ring.push([x0, y]); ring.push([x0 + rw, y]); }
    const gaps = 2 + randInt(r, 2);
    const skip = new Set();
    for (let g = 0; g < gaps; g++) { const i = randInt(r, ring.length); skip.add(i); skip.add((i + 1) % ring.length); }
    ring.forEach(([x, y], i) => { if (!skip.has(i) && rand(r) < 0.9) tiles[y * w + x] = WALL; });
    built++;
  }

  // 7. border
  for (let x = 0; x < w; x++) { tiles[x] = ROCK; tiles[(h - 1) * w + x] = ROCK; }
  for (let y = 0; y < h; y++) { tiles[y * w] = ROCK; tiles[y * w + w - 1] = ROCK; }

  // 8. clear the special places
  for (const p of places) {
    const ex = p.rect ? p.rect.hw + 1 : 5, ey = p.rect ? p.rect.hh + 1 : 5;
    for (let y = Math.floor(p.y - ey) - 1; y <= Math.ceil(p.y + ey) + 1; y++) for (let x = Math.floor(p.x - ex) - 1; x <= Math.ceil(p.x + ex) + 1; x++) {
      if (x <= 0 || y <= 0 || x >= w - 1 || y >= h - 1) continue;
      if (p.rect ? Math.abs(x + 0.5 - p.x - 0.5) <= ex && Math.abs(y + 0.5 - p.y - 0.5) <= ey : (x - p.x) ** 2 + (y - p.y) ** 2 <= 26) tiles[y * w + x] = FLOOR;
    }
  }


  // 8b. biome set pieces and spawners (their sites were reserved as places, so they are flat and connected)
  const spawners = [], salvage = [], caps = [], mud = new Uint8Array(N);
  const openAt = (x, y) => x > 1 && y > 1 && x < w - 2 && y < h - 2 && tiles[y * w + x] === FLOOR;
  const awayFrom = (x, y, d) => places.every((q) => Math.hypot(q.x - x, q.y - y) >= d) && spawners.every((q) => Math.hypot(q.x - x, q.y - y) >= d * 0.6);
  const scatter = (bid, count, minD, make) => {
    for (let t = 0, n = 0; t < 1500 && n < count; t++) {
      const x = 3 + randInt(rb, w - 6), y = 3 + randInt(rb, h - 6);
      if (biome[y * w + x] !== bid || !openAt(x, y) || !awayFrom(x, y, minD)) continue;
      make(x + 0.5, y + 0.5); n++;
    }
  };
  for (const sp of setPieces) {
    const cx = sp.x, cy = sp.y, bid = BIOME_IDS.indexOf(sp.biome);
    if (sp.biome === 'hive') {
      spawners.push({ type: 'brood_mouth', x: cx + 0.5, y: cy + 0.5, set: true });
      scatter(bid, 4, 14, (x, y) => spawners.push({ type: spawners.filter((q) => q.type === 'hard_pod').length < 1 ? 'hard_pod' : 'brood_pod', x, y }));
    } else if (sp.biome === 'marsh') {
      for (let i = 0; i < 7; i++) { // a ring of giant caps with gaps: solid, but you can walk around them
        const an = (i / 7) * 6.283 + 0.3, x = Math.round(cx + Math.cos(an) * 3.8), y = Math.round(cy + Math.sin(an) * 3.8);
        if (openAt(x, y)) { tiles[y * w + x] = ROCK; caps.push({ x: x + 0.5, y: y + 0.5 }); }
      }
      spawners.push({ type: 'spore_sac', x: cx + 0.5, y: cy + 0.5, set: true });
      scatter(bid, 3, 10, (x, y) => spawners.push({ type: 'spore_sac', x, y }));
      for (let b = 0; b < Math.round(N / 2600); b++) { // mud pools in the marsh
        let x = 3 + randInt(rb, w - 6), y = 3 + randInt(rb, h - 6);
        if (biome[y * w + x] !== bid) continue;
        for (let i = 0; i < 40; i++) {
          if (tiles[y * w + x] === FLOOR && biome[y * w + x] === bid) mud[y * w + x] = 1;
          x = Math.min(w - 2, Math.max(1, x + randInt(rb, 3) - 1)); y = Math.min(h - 2, Math.max(1, y + randInt(rb, 3) - 1));
        }
      }
    } else if (sp.biome === 'ash') {
      for (let y = cy - 1; y <= cy; y++) for (let x = cx - 2; x <= cx + 1; x++) if (openAt(x, y)) tiles[y * w + x] = WALL; // the hull
      salvage.push({ x: cx + 0.5, y: cy + 2.5, r: 0 });
    } else if (sp.biome === 'rift') {
      for (let i = 0; i < 3; i++) {
        const an = (i / 3) * 6.283 + 1.57, x = Math.round(cx + Math.cos(an) * 3.6), y = Math.round(cy + Math.sin(an) * 3.6);
        spawners.push({ type: 'vent', x: x + 0.5, y: y + 0.5, set: true });
      }
    }
  }
  // vent sites must stay open ground
  for (const q of spawners) tiles[Math.floor(q.y) * w + Math.floor(q.x)] = FLOOR;

  // 9. connectivity. Cliffs may only be crossed on designed ramps, never by an accidental gap, so first
  //    seal every open tile that touches lower open ground except the ramps, then join anything left cut
  //    off by cutting one more proper ramp (and only if no cliff borders it, by tunnelling).
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x;
    if (tiles[k] !== FLOOR || rampTiles.has(k)) continue;
    if (DIRS.some(([dx, dy]) => height[(y + dy) * w + x + dx] < height[k] && tiles[(y + dy) * w + x + dx] === FLOOR)) {
      tiles[k] = ROCK; cliff[k] = 1;
    }
  }
  const map = { w, h, tiles, height, cliff, ramps, seed: String(seed), op: true };
  const join = (k0) => {
    // cut a ramp from the area holding tile k0 to the ground the drop zone can reach
    const area = floodFrom(map, k0);
    const reachNow = flood(map, drop);
    for (const t of area) {
      const x = t % w, y = (t - x) / w;
      for (const [dx, dy] of DIRS) {
        const c = (y + dy) * w + x + dx, bb = (y + 2 * dy) * w + x + 2 * dx;
        if (x + 2 * dx < 1 || y + 2 * dy < 1 || x + 2 * dx >= w - 1 || y + 2 * dy >= h - 1) continue;
        if (!cliff[c] || tiles[c] !== ROCK || tiles[bb] !== FLOOR || !reachNow[bb] || height[bb] === height[t]) continue;
        const hi = Math.max(height[t], height[bb]);
        if (height[c] !== hi) continue;
        const down = height[bb] < height[t] ? [dx, dy] : [-dx, -dy];
        openRamp(x + dx + 0.5, y + dy + 0.5, down, hi);
        ramps.push({ x: x + dx + 0.5, y: y + dy + 0.5, lvl: hi, down });
        return true;
      }
    }
    return false;
  };
  for (const p of places.slice(1)) {
    if (!walkable(map, drop, p)) { if (!join(p.y * w + p.x) && !walkable(map, drop, p)) carve(map, r, p.x, p.y, drop.x, drop.y); }
  }
  let reach = flood(map, drop);
  for (let k = 0; k < N; k++) {
    if (tiles[k] !== FLOOR || reach[k]) continue;
    const region = floodFrom(map, k);
    if (region.length >= 40) {
      if (!join(k)) {
        const x = k % w, y = (k - x) / w;
        carve(map, r, x, y, drop.x, drop.y);
      }
      reach = flood(map, drop);
    } else for (const q of region) tiles[q] = ROCK;
    reach = flood(map, drop);
  }

  // a cliff tile that was carved or built over is no longer a cliff
  for (let k = 0; k < N; k++) if (tiles[k] !== ROCK) cliff[k] = 0;
  // any crossing left by a last-resort tunnel through a cliff counts as a ramp too (so what the player sees
  // as a slope is exactly where bugs and squads can change level)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x;
    if (tiles[k] !== FLOOR) continue;
    const dir = DIRS.find(([dx, dy]) => height[(y + dy) * w + x + dx] < height[k] && tiles[(y + dy) * w + x + dx] === FLOOR);
    if (!dir) continue;
    if (ramps.some((q) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) <= 2.6)) continue;
    ramps.push({ x: x + 0.5, y: y + 0.5, lvl: height[k], down: dir });
  }

  // the ramp mask the art and the tests read: every open tile that took the place of a cliff, plus the
  // tiles of any last-resort tunnel, i.e. every place where a level change is possible
  map.ramp = new Array(N).fill(0);
  for (const k of rampTiles) if (tiles[k] === FLOOR) map.ramp[k] = 1;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x;
    if (tiles[k] !== FLOOR) continue;
    // the high side of any step between open tiles is ramp, whatever cut it (so art == where levels change)
    if (DIRS.some(([dx, dy]) => tiles[k + dy * w + dx] === FLOOR && height[k + dy * w + dx] < height[k])) map.ramp[k] = 1;
  }
  // a ramp record with no step anywhere near it leads nowhere: drop it
  for (let i = ramps.length - 1; i >= 0; i--) {
    const q = ramps[i], cx = Math.floor(q.x), cy = Math.floor(q.y);
    let ok = false;
    for (let yy = cy - 4; yy <= cy + 4 && !ok; yy++) for (let xx = cx - 4; xx <= cx + 4 && !ok; xx++) if (map.ramp[yy * w + xx] === 1) ok = true;
    if (ok) { // and it has to join two levels over open tiles within a few tiles (not a stub against a cliff or the border)
      const st = [], seen = new Set();
      for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) if (xx >= 0 && yy >= 0 && xx < w && yy < h && tiles[yy * w + xx] === FLOOR) { st.push(yy * w + xx); seen.add(yy * w + xx); }
      let hi = -1, lo = 99;
      for (let i = 0; i < st.length; i++) {
        const k = st[i], x = k % w, y = (k - x) / w;
        hi = Math.max(hi, height[k]); lo = Math.min(lo, height[k]);
        for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const n = ny * w + nx; if (Math.hypot(nx - cx, ny - cy) > 6 || tiles[n] !== FLOOR || seen.has(n)) continue; seen.add(n); st.push(n); }
      }
      if (hi <= lo) ok = false;
    }
    if (!ok) ramps.splice(i, 1);
  }

  // small spawners scattered before the connectivity pass must still sit on ground the squad can reach
  for (let i = spawners.length - 1; i >= 0; i--) { const q = spawners[i], k = Math.floor(q.y) * w + Math.floor(q.x); if (!q.set && !(tiles[k] === FLOOR && reach[k])) spawners.splice(i, 1); }

  // 10. fuel tanks on open ground
  const tanks = [];
  const tankCount = Math.max(OPS.tank.count, Math.round(N / 700));
  for (let t = 0; t < 800 + tankCount * 20 && tanks.length < tankCount; t++) {
    const x = 2 + randInt(r, w - 4), y = 2 + randInt(r, h - 4);
    if (tiles[y * w + x] !== FLOOR || !reach[y * w + x] || !far(x, y, 8) || inPad(x, y, 2) || tanks.some((q) => Math.hypot(q.x - x, q.y - y) < 4)) continue;
    tanks.push({ x: x + 0.5, y: y + 0.5 });
  }

  // 11. objective details
  const objectives = objSites.map((o, i) => {
    const base = { id: i + 1, type: o.type, x: o.x + 0.5, y: o.y + 0.5 };
    if (o.type === 'nests') {
      base.nests = [];
      for (let t = 0; t < 200 && base.nests.length < OPS.nests; t++) {
        const nx = o.x + randInt(r, 9) - 4, ny = o.y + randInt(r, 9) - 4;
        if (tiles[ny * w + nx] !== FLOOR || base.nests.some((q) => Math.hypot(q.x - nx - 0.5, q.y - ny - 0.5) < 2.5)) continue;
        base.nests.push({ x: nx + 0.5, y: ny + 0.5 });
      }
    }
    return base;
  });

  map.biome = biome; map.biomeNames = centres.map((c) => BIOME_IDS[c.id]); map.setPieces = setPieces; map.spawners = spawners; map.salvage = salvage; map.mud = mud; map.caps = caps;
  map.drop = { x: drop.x + 0.5, y: drop.y + 0.5 };
  map.zone = land ? land.zone : new Uint8Array(N).fill(1);
  map.faction = opts.faction ?? 'bugs';
  map.massifTiles = massifTiles;
  map.band = band; map.fineLvl = Lf; map.corners = findCorners(Lf, FW, FH);
  map.extract = { x: extract.x + 0.5, y: extract.y + 0.5 };
  map.objectives = objectives;
  map.tanks = tanks;
  if (opts.props !== false) placeProps(map, seed, { faction: map.faction, padSites, places });
  else map.props = [];
  buildFine(map);
  choosePads(map);
  return map;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Cut ramps through the cliffs. A plateau is a connected area of one height above the lowest ground.
// Every plateau gets one to three ramps (two or three when it holds a place), spread well apart.
function cutRamps(r, w, h, height, cliff, places, tryRamp) {
  const region = new Int32Array(w * h).fill(-1);
  let id = 0;
  for (let s = 0; s < w * h; s++) {
    if (region[s] >= 0) continue;
    const lvl = height[s];
    const cells = [s];
    region[s] = id;
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i], x = k % w, y = (k - x) / w;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
        const nk = ny * w + nx;
        if (region[nk] < 0 && height[nk] === lvl) { region[nk] = id; cells.push(nk); }
      }
    }
    id++;
    if (lvl === 0 || cells.length < 12) continue;
    const edge = cells.filter((k) => cliff[k] && (k % w) > 2 && (k % w) < w - 3 && Math.floor(k / w) > 2 && Math.floor(k / w) < h - 3);
    if (!edge.length) continue;
    const hasPlace = places.some((p) => region[p.y * w + p.x] === id - 1);
    const want = Math.min(3, 1 + (hasPlace ? 1 : 0) + (cells.length > 500 ? 1 : 0));
    const mine = [];
    for (let t = 0; t < 160 && mine.length < want; t++) {
      const k = edge[randInt(r, edge.length)], x = k % w, y = (k - x) / w;
      if (mine.some((q) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) < 12)) continue;
      if (!cliff[k]) continue; // an earlier ramp already opened it
      const rec = tryRamp(x, y, lvl);
      if (rec) mine.push(rec);
    }
  }
}

function walkable(map, a, b) {
  return !!flood(map, a)[b.y * map.w + b.x];
}

function flood(map, start) {
  const seen = new Uint8Array(map.w * map.h);
  for (const k of floodFrom(map, start.y * map.w + start.x)) seen[k] = 1;
  return seen;
}

function floodFrom(map, k0) {
  // 4-way flood over FLOOR tiles; typed arrays instead of a Set (the same visit order, about 10x faster)
  const { w, h, tiles } = map;
  if (tiles[k0] !== FLOOR) return [];
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h);
  seen[k0] = 1; q[0] = k0;
  let n = 1;
  for (let i = 0; i < n; i++) {
    const k = q[i], x = k % w, y = (k - x) / w;
    if (x + 1 < w && tiles[k + 1] === FLOOR && !seen[k + 1]) { seen[k + 1] = 1; q[n++] = k + 1; }
    if (x > 0 && tiles[k - 1] === FLOOR && !seen[k - 1]) { seen[k - 1] = 1; q[n++] = k - 1; }
    if (y + 1 < h && tiles[k + w] === FLOOR && !seen[k + w]) { seen[k + w] = 1; q[n++] = k + w; }
    if (y > 0 && tiles[k - w] === FLOOR && !seen[k - w]) { seen[k - w] = 1; q[n++] = k - w; }
  }
  return q.subarray(0, n);
}

// ---- Ledge spacing ---------------------------------------------------------------------------------------
// Ledges (the contours between height levels) keep a minimum distance from each other: no plateau, strip or
// gap between two ledges is narrower than LEDGE.minWidth tiles. Done with a morphological opening and closing of
// each level's mask (distance transforms on the fine grid), levels kept nested. Where two ledges would have sat
// close together they now merge into one ledge with rounded corners; findCorners() marks those corners so the
// art can draw a proper outer or inner corner piece.
export const LEDGE = { minWidth: 7, corner: { radius: 1.75, outer: 0.4, inner: 0.66, apart: 5 } };

// distance (in cells, chamfer) from every cell to the nearest cell where src is 1
function distFrom(src, FW, FH) {
  const d = new Float32Array(FW * FH);
  for (let i = 0; i < d.length; i++) d[i] = src[i] ? 0 : 1e6;
  for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
    const i = cy * FW + cx; let v = d[i];
    if (cx > 0) v = Math.min(v, d[i - 1] + 1);
    if (cy > 0) { v = Math.min(v, d[i - FW] + 1); if (cx > 0) v = Math.min(v, d[i - FW - 1] + 1.414); if (cx < FW - 1) v = Math.min(v, d[i - FW + 1] + 1.414); }
    d[i] = v;
  }
  for (let cy = FH - 1; cy >= 0; cy--) for (let cx = FW - 1; cx >= 0; cx--) {
    const i = cy * FW + cx; let v = d[i];
    if (cx < FW - 1) v = Math.min(v, d[i + 1] + 1);
    if (cy < FH - 1) { v = Math.min(v, d[i + FW] + 1); if (cx < FW - 1) v = Math.min(v, d[i + FW + 1] + 1.414); if (cx > 0) v = Math.min(v, d[i + FW - 1] + 1.414); }
    d[i] = v;
  }
  return d;
}
// opening of a 0/1 mask: erode by r then dilate by r (removes parts narrower than 2r)
export function openMask(m, FW, FH, r) {
  const inv = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
  const d0 = distFrom(inv, FW, FH); // distance to the nearest empty cell
  const e = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) e[i] = d0[i] > r ? 1 : 0;
  const d1 = distFrom(e, FW, FH);
  const out = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) out[i] = d1[i] <= r ? 1 : 0;
  return out;
}
// A strip of one level between two ledges (level 1 between the 0|1 and 1|2 ledges, level 2 between 1|2 and 2|3) is
// widened or dropped when it is narrower than the minimum: its thin parts join whichever neighbour level is nearer.
export function cleanBands(Lf, FW, FH, r) {
  for (let l = 1; l <= 2; l++) {
    const band = new Uint8Array(Lf.length);
    for (let i = 0; i < band.length; i++) band[i] = Lf[i] === l ? 1 : 0;
    const open = openMask(band, FW, FH, r);
    const up = new Uint8Array(Lf.length), dn = new Uint8Array(Lf.length);
    for (let i = 0; i < up.length; i++) { up[i] = Lf[i] > l ? 1 : 0; dn[i] = Lf[i] < l ? 1 : 0; }
    const du = distFrom(up, FW, FH), dd = distFrom(dn, FW, FH);
    for (let i = 0; i < band.length; i++) if (band[i] && !open[i]) Lf[i] = du[i] <= dd[i] ? l + 1 : l - 1;
  }
}
export function cleanLedges(Lf, FW, FH, r) {
  let prev = null;
  const cleaned = [];
  for (let l = 1; l <= 3; l++) {
    let m = new Uint8Array(Lf.length);
    for (let i = 0; i < m.length; i++) m[i] = Lf[i] >= l && (!prev || prev[i]) ? 1 : 0;
    m = openMask(m, FW, FH, r); // thin plateaus and strips go
    const inv = new Uint8Array(m.length);
    for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
    const gaps = openMask(inv, FW, FH, r); // thin gaps and holes fill
    for (let i = 0; i < m.length; i++) m[i] = gaps[i] ? 0 : 1;
    if (prev) { for (let i = 0; i < m.length; i++) if (!prev[i]) m[i] = 0; m = openMask(m, FW, FH, r); } // nested inside the level below; trim slivers the cut leaves
    cleaned.push(m); prev = m;
  }
  for (let i = 0; i < Lf.length; i++) Lf[i] = cleaned[0][i] + cleaned[1][i] + cleaned[2][i];
}

// corner ledges: points on a ledge where it turns sharply. outer = a plateau corner sticking out, inner = a notch.
export function findCorners(Lf, FW, FH) {
  const { radius, outer, inner, apart } = LEDGE.corner;
  const rc = Math.round(radius * FS), W1 = FW + 1, out = [];
  for (let l = 1; l <= 3; l++) {
    const pre = new Int32Array(W1 * (FH + 1));
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) pre[(y + 1) * W1 + x + 1] = (Lf[y * FW + x] >= l ? 1 : 0) + pre[y * W1 + x + 1] + pre[(y + 1) * W1 + x] - pre[y * W1 + x];
    const cand = [];
    for (let y = rc; y < FH - rc; y += 2) for (let x = rc; x < FW - rc; x += 2) {
      const i = y * FW + x;
      if (Lf[i] < l || (Lf[i - 1] >= l && Lf[i + 1] >= l && Lf[i - FW] >= l && Lf[i + FW] >= l)) continue; // not on this ledge
      const n = pre[(y + rc + 1) * W1 + x + rc + 1] - pre[(y - rc) * W1 + x + rc + 1] - pre[(y + rc + 1) * W1 + x - rc] + pre[(y - rc) * W1 + x - rc];
      const frac = n / ((2 * rc + 1) ** 2);
      if (frac < outer || frac > inner) cand.push({ x, y, frac, score: Math.abs(frac - 0.53) });
    }
    cand.sort((a, b) => b.score - a.score);
    const kept = [];
    for (const c of cand) {
      if (kept.some((k) => Math.hypot(k.x - c.x, k.y - c.y) < apart * FS)) continue;
      kept.push(c);
      // direction toward the high side: centre of mass of the high cells in the window
      let sx = 0, sy = 0, cnt = 0;
      for (let dy = -rc; dy <= rc; dy += 2) for (let dx = -rc; dx <= rc; dx += 2) if (Lf[(c.y + dy) * FW + c.x + dx] >= l) { sx += dx; sy += dy; cnt++; }
      const len = Math.hypot(sx, sy) || 1;
      out.push({ x: (c.x + 0.5) / FS, y: (c.y + 0.5) / FS, lvl: l, kind: c.frac < outer ? 'outer' : 'inner', dx: sx / len, dy: sy / len });
    }
  }
  return out;
}
