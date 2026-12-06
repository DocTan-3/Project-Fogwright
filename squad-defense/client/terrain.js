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

  // 1. ground: each level has its own tone, drawn as soft blobs
  g.fillStyle = TOP[0];
  g.fillRect(0, 0, c.width, c.height);
  for (let lvl = 1; lvl <= maxLvl; lvl++) {
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (H(x, y) < lvl || isCliff(x, y)) continue;
      blob(x, y, 0.74, TOP[lvl]);
    }
  }
  // each level also gets its own surface pattern, so the height reads without color: low ground is
  // rough, level 1 has stippling, level 2 faint flagstone seams, level 3 tighter paving
  g.save();
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const lv = H(x, y);
    if (lv === 0 || rock(x, y) || lv > 3) continue;
    const X = x * px, Y = y * px;
    if (lv === 1) {
      g.fillStyle = 'rgba(255,235,200,0.10)';
      for (let i = 0; i < 4; i++) g.fillRect(X + hashCell(21 + i, x, y) * px, Y + hashCell(31 + i, x, y) * px, 1.5, 1.5);
    } else {
      g.strokeStyle = lv === 2 ? 'rgba(20,10,5,0.16)' : 'rgba(20,10,5,0.24)';
      g.lineWidth = 1;
      const step = lv === 2 ? px : px / 2;
      g.beginPath();
      for (let o = 0; o < px; o += step) { g.moveTo(X + o + 0.5, Y); g.lineTo(X + o + 0.5, Y + px); g.moveTo(X, Y + o + 0.5); g.lineTo(X + px, Y + o + 0.5); }
      g.stroke();
    }
  }
  g.restore();

  // 2. shadows thrown by every cliff onto the lower ground, longest to the south
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!isCliff(x, y)) continue;
    const d = lowerDir(x, y);
    if (!d) continue;
    const len = (d[1] > 0 ? 1.6 : d[0] > 0 ? 1.1 : 0.9) * px * (0.6 + 0.4 * (H(x, y) - H(x + d[0], y + d[1])));
    const x0 = (x + (d[0] > 0 ? 1 : 0)) * px, y0 = (y + (d[1] > 0 ? 1 : 0)) * px;
    const gr = g.createLinearGradient(x0, y0, x0 + d[0] * len, y0 + d[1] * len);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    const rx = d[0] === 0 ? x * px - 2 : d[0] > 0 ? x0 : x0 - len, ry = d[1] === 0 ? y * px - 2 : d[1] > 0 ? y0 : y0 - len;
    g.fillRect(rx, ry, d[0] === 0 ? px + 4 : len, d[1] === 0 ? px + 4 : len);
  }

  // 3. cliff faces: a lit lip at the top fading to a dark foot, with vertical rock striations
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!isCliff(x, y)) continue;
    const d = lowerDir(x, y) ?? [0, 1];
    const X = x * px - 1, Y = y * px - 1, S = px + 2;
    // the face is lit at the plateau edge (away from the drop) and dark at the foot
    const gx0 = X + (d[0] < 0 ? S : 0) + (d[0] === 0 ? 0 : 0), gy0 = Y + (d[1] < 0 ? S : 0);
    const gr = g.createLinearGradient(d[0] === 0 ? X : (d[0] > 0 ? X : X + S), d[1] === 0 ? Y : (d[1] > 0 ? Y : Y + S), d[0] === 0 ? X : (d[0] > 0 ? X + S : X), d[1] === 0 ? Y : (d[1] > 0 ? Y + S : Y));
    gr.addColorStop(0, FACE_TOP[Math.min(3, H(x, y))]); gr.addColorStop(0.35, '#5a4535'); gr.addColorStop(1, FACE_BOT);
    g.fillStyle = gr; g.fillRect(X, Y, S, S);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const o = (0.15 + 0.3 * hashCell(41 + i, x, y) + i * 0.28) * px;
      if (d[1] !== 0) { g.moveTo(X + 1 + o, Y); g.lineTo(X + 1 + o, Y + S); } else { g.moveTo(X, Y + 1 + o); g.lineTo(X + S, Y + 1 + o); }
    }
    g.stroke();
  }
  // a bright lip along every plateau edge, brightest where the edge faces north (light from the north)
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!isCliff(x, y)) continue;
    const d = lowerDir(x, y);
    if (!d) continue;
    const X = x * px, Y = y * px;
    g.strokeStyle = d[1] < 0 ? 'rgba(255,240,210,0.30)' : 'rgba(255,240,210,0.55)'; g.lineWidth = 2;
    g.beginPath();
    if (d[1] > 0) { g.moveTo(X, Y + 1); g.lineTo(X + px, Y + 1); } else if (d[1] < 0) { g.moveTo(X, Y + px - 1); g.lineTo(X + px, Y + px - 1); }
    else if (d[0] > 0) { g.moveTo(X + 1, Y); g.lineTo(X + 1, Y + px); } else { g.moveTo(X + px - 1, Y); g.lineTo(X + px - 1, Y + px); }
    g.stroke();
  }

  // 4. ramps: a slope that blends the upper tone into the lower one, side rails and chevrons pointing uphill
  for (const q of map.ramps ?? []) {
    const d = q.down, sx = d[1] !== 0 ? 1 : 0, sy = d[0] !== 0 ? 1 : 0;
    const w3 = [-1, 0, 1].filter((o) => inMap(q.x + sx * o, q.y + sy * o) && map.tiles[(q.y + sy * o) * map.w + q.x + sx * o] === 0);
    if (!w3.length) continue;
    const a = Math.min(...w3), b = Math.max(...w3);
    // rectangle covering the opened strip and one tile each way along the slope
    const ux = q.x - d[0], uy = q.y - d[1]; // one tile uphill
    const rx0 = Math.min(q.x + sx * a, q.x + sx * b), ry0 = Math.min(q.y + sy * a, q.y + sy * b);
    const wTiles = b - a + 1;
    const rw = (sx ? wTiles : 2) * px, rh = (sy ? wTiles : 2) * px;
    const rxs = (sx ? rx0 : Math.min(q.x, q.x + d[0])) * px, rys = (sy ? ry0 : Math.min(q.y, q.y + d[1])) * px;
    const gx = d[0] === 0 ? 0 : d[0] > 0 ? rxs : rxs + rw, gy = d[1] === 0 ? 0 : d[1] > 0 ? rys : rys + rh;
    const grad = g.createLinearGradient(gx, gy, gx + d[0] * rw, gy + d[1] * rh);
    grad.addColorStop(0, '#b79a78'); grad.addColorStop(1, '#7a6350');
    g.fillStyle = grad; g.fillRect(rxs, rys, rw, rh);
    // side rails
    g.strokeStyle = 'rgba(255,235,190,0.7)'; g.lineWidth = 2;
    g.beginPath();
    if (sx) { g.moveTo(rxs, rys); g.lineTo(rxs, rys + rh); g.moveTo(rxs + rw, rys); g.lineTo(rxs + rw, rys + rh); } else { g.moveTo(rxs, rys); g.lineTo(rxs + rw, rys); g.moveTo(rxs, rys + rh); g.lineTo(rxs + rw, rys + rh); }
    g.stroke();
    // chevrons pointing uphill (opposite the way down)
    g.strokeStyle = 'rgba(30,15,5,0.55)'; g.lineWidth = 2; g.lineJoin = 'round';
    const cx = rxs + rw / 2, cy = rys + rh / 2;
    for (let n = -1; n <= 1; n++) {
      const px0 = cx + d[0] * n * px * 0.6, py0 = cy + d[1] * n * px * 0.6, k = px * 0.42;
      g.beginPath();
      if (d[1] !== 0) { g.moveTo(px0 - k, py0 + d[1] * k * 0.6); g.lineTo(px0, py0 - d[1] * k * 0.3); g.lineTo(px0 + k, py0 + d[1] * k * 0.6); }
      else { g.moveTo(px0 + d[0] * k * 0.6, py0 - k); g.lineTo(px0 - d[0] * k * 0.3, py0); g.lineTo(px0 + d[0] * k * 0.6, py0 + k); }
      g.stroke();
    }
  }

  // outcrops (rock that is not a cliff edge) and the map border: one merged mass per pass, so the
  // inside reads as a single lump and only the north rim catches the light
  const outcrop = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (rock(x, y) && !lower(x, y)) outcrop.push([x, y, hashCell(7, x, y)]);
  for (const [x, y, j] of outcrop) blob(x, y, 0.72 + j * 0.1, '#1a130f', 0.06, 0.2);
  for (const [x, y, j] of outcrop) blob(x, y, 0.66 + j * 0.08, '#4d4038');
  for (const [x, y] of outcrop) {
    if (y > 0 && rock(x, y - 1)) continue;
    blob(x, y, 0.42, '#6f5d50', 0, -0.22);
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
