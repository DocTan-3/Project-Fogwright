// Draws the tile grid as organic terrain into an offscreen canvas, once per map: height levels as
// soft-edged plateaus with a dark ledge face on their south side (light from the north), rock
// outcrops as lit blobs, and a scatter of small tufts. Shapes only, no textures. The grid under it
// is what the game rules use; this is only its look.

import { ROCK, hashCell } from '../src/map.js';
import { drawGround } from '../art/base.js';

// rusty alien rock, matching art/base.js GROUNDS.rust
const TOP = ['#5a4438', '#6a5042', '#7a5d4c', '#8a6a56'];
const FACE = ['#241b15', '#2c2119', '#34281e', '#3a2d24'];

export function buildTerrain(map, px = 16) {
  const c = document.createElement('canvas');
  c.width = map.w * px; c.height = map.h * px;
  const g = c.getContext('2d');
  const H = (x, y) => (map.height ? map.height[y * map.w + x] : 0);
  const rock = (x, y) => map.tiles[y * map.w + x] === ROCK;
  const lower = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const nx = x + dx, ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < map.w && ny < map.h && H(nx, ny) < H(x, y);
  });
  const blob = (x, y, r, color, ox = 0, oy = 0) => {
    g.fillStyle = color;
    g.beginPath(); g.arc((x + 0.5 + ox) * px, (y + 0.5 + oy) * px, r * px, 0, Math.PI * 2); g.fill();
  };

  g.fillStyle = TOP[0];
  g.fillRect(0, 0, c.width, c.height);
  const maxLvl = map.height ? Math.max(...map.height) : 0;
  for (let lvl = 1; lvl <= maxLvl; lvl++) {
    // ledge faces: the whole plateau, dropped a little south
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (H(x, y) >= lvl) blob(x, y, 0.78, FACE[lvl], 0, 0.28);
    // plateau tops, pulled in from the cliff edge so the face shows
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (H(x, y) < lvl) continue;
      if (rock(x, y) && lower(x, y)) continue; // the cliff tile itself is the face
      blob(x, y, 0.74, TOP[lvl], 0, -0.06);
    }
  }
  // a soft highlight on north-facing rims
  g.globalAlpha = 0.25;
  for (let y = 1; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (rock(x, y) && lower(x, y) && H(x, y - 1) >= H(x, y) && !rock(x, y - 1)) blob(x, y, 0.5, '#c4a88a', 0, -0.35);
  }
  g.globalAlpha = 1;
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
  const lv = [[90, 68, 56], [106, 80, 66], [122, 93, 76], [138, 106, 86]];
  for (let k = 0; k < map.w * map.h; k++) {
    const t = map.tiles[k];
    const col = t === ROCK ? [26, 19, 15] : t === 2 ? [90, 76, 60] : lv[map.height ? map.height[k] : 0];
    img.data.set([...col, 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}
