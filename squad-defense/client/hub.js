// The ship hub: a carrier you walk through. Rooms sit either side of a narrow main passage, with four
// cross passages, a north-south muster hall by the landing bay, sliding doors, a following camera and a
// minimap. Bow is on the right. Each station opens its menu.
// Keyboard (WASD/arrows + E), click the deck to walk there (the route goes through the doors),
// click a station to walk up and open it, mouse wheel zooms. All drawn in code on canvas.

import { drawSoldier, drawGunIcon } from '../art/soldier.js';
import { PRIMARIES } from '../src/config.js';
import { drawTank, drawBuggy, drawMech } from '../art/vehicle.js';
import { drawTrooper } from '../art/trooper.js';
import { rbox, led, monitor, crate, hazard, drawJet, drawCarrier, drawBunk, drawPad, drawTurret, BUNK_COLS } from '../art/props.js';

const AMBER = '#f2b84b';
const WORLD = { w: 6700, h: 2000 };
// Soldier is ~54 px tall, so rooms are 9 to 28 soldiers across and corridors are two soldiers wide.
// Rooms are [x, y, w, h]. `src` names an older hand-drawn layout that is scaled into the new room.
export const ROOMS = {
  engine: { r: [160, 300, 600, 1420], name: 'Engine Room', tint: '#2a2118', src: 'eng' },
  quarters: { r: [860, 300, 470, 660], name: 'Crew Quarters', tint: '#232620', src: 'quarters', deck: null },
  barracks: { r: [1330, 300, 470, 660], name: 'Barracks', tint: '#2a2220' },
  mess: { r: [1800, 300, 470, 660], name: 'Mess Hall', tint: '#262a26' },
  cargo: { r: [860, 1060, 470, 660], name: 'Cargo Hold', tint: '#26241c' },
  medbay: { r: [1330, 1060, 470, 660], name: 'Medbay and Workshop', tint: '#1d2b2b' },
  cyber: { r: [1800, 1060, 470, 660], name: 'Cybernetics Bay', tint: '#241d30', src: 'neural', deck: 'neural' },
  rnd: { r: [2370, 300, 570, 660], name: 'R&D Lab', tint: '#173129', src: 'rnd', deck: 'rnd' },
  vehicle: { r: [2940, 300, 960, 660], name: 'Vehicle and Mech Bay', tint: '#2a2819' },
  hangar: { r: [2370, 1060, 1530, 660], name: 'Hangar', tint: '#1c2733' },
  drop: { r: [4000, 300, 660, 580], name: 'Drop Bay', tint: '#2b2718', src: 'drop', deck: 'drop' },
  support: { r: [4660, 300, 460, 580], name: 'Support Bay', tint: '#1d2433', src: 'support', deck: 'drop' },
  landing: { r: [4000, 1140, 1120, 580], name: 'Landing Bay', tint: '#17222e' },
  armory: { r: [5220, 300, 540, 660], name: 'Armory', tint: '#22252a', src: 'armory', deck: 'armory' },
  obs: { r: [5220, 1060, 540, 660], name: 'Observation Deck', tint: '#1f2630', src: 'comms' },
  bridge: { r: [5900, 700, 500, 620], name: 'Bridge', tint: '#142431', src: 'bridge', deck: 'bridge' },
};
// Open floor that is not a closed room: the passages and the muster hall
const SPINE_A = [760, 960, 3240, 100], SPINE_B = [5120, 960, 780, 100];
const CROSS = [[760, 300, 100, 1420], [2270, 300, 100, 1420], [3900, 300, 100, 1420], [5120, 300, 100, 1420]];
export const MUSTER = [4000, 880, 1120, 260];
const CORRIDORS = [SPINE_A, SPINE_B, ...CROSS];
// Doors in the room walls: ['h' (in a horizontal wall) or 'v', wall coordinate, centre along the wall]
const DOOR_DEFS = [
  ['v', 760, 1010],
  ['h', 960, 1095], ['h', 960, 1565], ['h', 960, 2035], ['h', 960, 2655], ['h', 960, 3420], ['h', 960, 5490],
  ['h', 1060, 1095], ['h', 1060, 1565], ['h', 1060, 2035], ['h', 1060, 2700], ['h', 1060, 3500], ['h', 1060, 5490],
  ['v', 860, 700], ['v', 860, 1400], ['v', 2270, 620], ['v', 2270, 1400], ['v', 2370, 620], ['v', 2370, 1400],
  ['v', 3900, 620], ['v', 3900, 1400], ['v', 4000, 620], ['v', 4000, 1400], ['v', 5120, 820], ['v', 5120, 1400],
  ['v', 5220, 820], ['v', 5220, 1400],
  ['h', 880, 4330], ['h', 880, 4890], ['h', 1140, 4560], ['v', 5900, 1010],
];
export const DOORS = DOOR_DEFS.map(([k, w, c]) => (k === 'h' ? { x: c - 45, y: w - 12, w: 90, h: 24, v: false, open: 0 } : { x: w - 12, y: c - 45, w: 24, h: 90, v: true, open: 0 }));
// Hull: a broad armored carrier, stern flat with three engine blocks, blunt chamfered bow
const HULL = [[120, 300], [300, 232], [5200, 215], [5750, 240], [6250, 420], [6560, 760], [6560, 1260], [6250, 1600], [5750, 1780], [5200, 1790], [300, 1800], [120, 1730]];
const TURRETS = [[800, 224, -1], [1700, 220, -1], [2600, 220, -1], [3800, 220, -1], [4500, 218, -1], [5400, 226, -1], [800, 1796, 1], [1700, 1798, 1], [3900, 1798, 1], [4200, 1792, 1], [5400, 1788, 1]];

// Old hand-drawn layouts, kept and scaled into the new rooms (uniform scale, centred)
const OLD = { neural: [420, 280, 440, 380], rnd: [940, 280, 560, 380], drop: [1580, 200, 660, 460], comms: [2320, 380, 320, 280], eng: [420, 850, 580, 380], armory: [1080, 850, 540, 380], support: [1700, 850, 460, 380], quarters: [2240, 850, 460, 380], bridge: [2860, 560, 380, 400] };
const XF = {};
for (const [id, o] of Object.entries(ROOMS)) if (o.src) { const [ox, oy, ow, oh] = OLD[o.src], [x, y, w, h] = o.r, s = Math.min(1.25, w / ow, h / oh); XF[id] = { s, nx: x + (w - ow * s) / 2, ny: y + (h - oh * s) / 2, ox, oy }; }
const tfPt = (id, x, y) => { const f = XF[id]; return [f.nx + (x - f.ox) * f.s, f.ny + (y - f.oy) * f.s]; };
const tfRect = (id, [x, y, w, h]) => { const f = XF[id], [nx, ny] = tfPt(id, x, y); return [nx, ny, w * f.s, h * f.s]; };
const pt = (id, fx, fy) => { const [x, y, w, h] = ROOMS[id].r; return [x + fx * w, y + fy * h]; };

// Stations: where you stand (x, y), the furniture you use (hit), what it opens, which ship deck lights it
const OLD_STATIONS = [
  { id: 'neural', room: 'cyber', name: 'Neural Link', hint: 'Skill tree', x: 640, y: 560, go: 'ship:skills', deck: 'neural', hit: [590, 380, 100, 130] },
  { id: 'rnd', room: 'rnd', name: 'R&D Lab', hint: 'Research gear', x: 1220, y: 548, go: 'ship:rnd', deck: 'rnd', hit: [1090, 470, 260, 56] },
  { id: 'drop', room: 'drop', name: 'Drop Pods', hint: 'Deploy or play online', x: 1910, y: 470, go: 'deploy', deck: 'drop', hit: [1820, 510, 180, 50] },
  { id: 'comms', room: 'obs', name: 'Info Terminal', hint: 'Controls', x: 2480, y: 462, go: 'help', hit: [2340, 396, 280, 36] },
  { id: 'eng', room: 'engine', name: 'Engineering', hint: 'Upgrade the ship', x: 900, y: 1130, go: 'ship:decks', hit: [820, 1160, 160, 44] },
  { id: 'armory', room: 'armory', name: 'Armory', hint: 'Weapons and items', x: 1350, y: 1110, go: 'loadout:weapons', deck: 'armory', hit: [1230, 1000, 240, 70] },
  { id: 'support', room: 'support', name: 'Support Console', hint: 'Support calls', x: 1930, y: 1138, go: 'loadout:support', deck: 'drop', hit: [1860, 990, 140, 100] },
  { id: 'quarters', room: 'quarters', name: 'Quarters', hint: 'Armor and implants', x: 2470, y: 1140, go: 'loadout:gear', hit: [2260, 1176, 420, 40] },
  { id: 'bridge', room: 'bridge', name: 'Mission Table', hint: 'Pick a galaxy and planet', x: 3050, y: 862, go: 'map', deck: 'bridge', hit: [3000, 720, 120, 80] },
];
export const STATIONS = OLD_STATIONS.map((s) => { const [x, y] = tfPt(s.room, s.x, s.y); return { ...s, x, y, hit: tfRect(s.room, s.hit) }; });
// Furniture you cannot walk through (rects). Old ones are carried into the new rooms; new rooms list their own below.
const OLD_BLOCKS = [
  ['neural', [590, 380, 100, 130]], ['neural', [440, 292, 400, 32]], ['neural', [436, 420, 40, 170]],
  ['rnd', [980, 340, 200, 50]], ['rnd', [1240, 340, 180, 50]], ['rnd', [1090, 470, 260, 56]], ['rnd', [1430, 300, 56, 90]],
  ['drop', [1612, 210, 600, 132]], ['drop', [1596, 520, 110, 110]], ['drop', [2120, 520, 110, 110]], ['drop', [1850, 520, 200, 44]],
  ['comms', [2340, 396, 280, 36]], ['comms', [2410, 500, 140, 50]],
  ['eng', [640, 930, 180, 170]], ['eng', [440, 870, 60, 110]], ['eng', [440, 1090, 60, 110]], ['eng', [820, 1160, 160, 44]],
  ['armory', [1100, 866, 500, 54]], ['armory', [1096, 924, 40, 256]], ['armory', [1230, 1000, 240, 70]], ['armory', [1560, 1100, 50, 110]],
  ['support', [1716, 870, 40, 330]], ['support', [2104, 870, 40, 330]], ['support', [1860, 990, 140, 100]],
  ['quarters', [2260, 866, 420, 130]], ['quarters', [2260, 1176, 420, 40]], ['quarters', [2400, 1040, 140, 70]],
  ['bridge', [2900, 640, 40, 70]], ['bridge', [2900, 810, 40, 70]], ['bridge', [3000, 720, 120, 80]], ['bridge', [3150, 620, 40, 280]],
];
// New rooms: furniture and floor marks are drawn in local coordinates (room top-left is 0,0)
const NEW_BLOCKS = {
  barracks: [[16, 60, 130, 100], [16, 180, 130, 100], [16, 300, 130, 100], [16, 420, 130, 100], [324, 60, 130, 100], [324, 180, 130, 100], [324, 300, 130, 100], [324, 420, 130, 100], [170, 250, 130, 70], [90, 14, 290, 32]],
  mess: [[14, 14, 442, 70], [70, 150, 250, 60], [70, 300, 250, 60], [70, 450, 250, 60]],
  cargo: [[20, 30, 120, 110], [20, 150, 120, 110], [20, 450, 120, 100], [330, 30, 120, 110], [330, 150, 120, 110], [330, 450, 120, 100]],
  medbay: [[16, 40, 120, 86], [16, 150, 120, 86], [16, 260, 120, 86], [340, 40, 110, 140], [190, 470, 270, 60], [20, 500, 120, 110]],
  vehicle: [[60, 136, 238, 222], [360, 150, 250, 210], [630, 150, 190, 200], [20, 560, 140, 70], [820, 560, 120, 70]],
  hangar: [[150, 140, 370, 270], [850, 150, 540, 250], [40, 560, 150, 80], [1340, 560, 150, 80]],
    engine: [[40, 40, 180, 180], [250, 40, 180, 180], [470, 50, 110, 90], [40, 1010, 240, 70], [330, 1010, 240, 70], [40, 1290, 150, 80], [420, 1290, 150, 80]],
  muster: [[480, 40, 160, 70]],
};
export const BLOCKS = [
  ...OLD_BLOCKS.map(([id, r]) => tfRect(Object.keys(ROOMS).find((k) => ROOMS[k].src === id), r)),
  ...Object.entries(NEW_BLOCKS).flatMap(([id, list]) => { const [ox, oy] = id === 'muster' ? MUSTER : ROOMS[id].r; return list.map(([x, y, w, h]) => [ox + x, oy + y, w, h]); }),
];
const REACH = 56;

const inR = (r, x, y, m = 0) => x >= r[0] - m && x <= r[0] + r[2] + m && y >= r[1] - m && y <= r[1] + r[3] + m;
const inset = (r, k = 12) => [r[0] + k, r[1] + k, r[2] - 2 * k, r[3] - 2 * k];
const walkRects = [
  ...Object.values(ROOMS).map((o) => inset(o.r)),
  ...CORRIDORS.map((r) => inset(r)), [3980, 892, 1160, 236],
  ...DOORS.map((d) => (d.v ? [d.x - 14, d.y, d.w + 28, d.h] : [d.x, d.y - 14, d.w, d.h + 28])),
];
export const SPAWN = [4170, 1370];
const R_BODY = 13;
function pointOK(x, y) { return walkRects.some((r) => inR(r, x, y)) && !BLOCKS.some((b) => inR(b, x, y, 4)); }
export function canWalk(x, y) { return pointOK(x, y) && pointOK(x + R_BODY, y) && pointOK(x - R_BODY, y) && pointOK(x, y + R_BODY) && pointOK(x, y - R_BODY); }


// ---- Route finding on a coarse grid (so clicks walk through doors) -----------------------
const CELL = 20, GW = Math.ceil(WORLD.w / CELL), GH = Math.ceil(WORLD.h / CELL);
const grid = new Uint8Array(GW * GH);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j * GW + i] = canWalk(i * CELL + CELL / 2, j * CELL + CELL / 2) ? 1 : 0;
function clearLine(ax, ay, bx, by) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
  for (let i = 1; i <= n; i++) if (!canWalk(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
  return true;
}
export function route(ax, ay, bx, by) {
  const cell = (x, y) => [Math.max(0, Math.min(GW - 1, Math.floor(x / CELL))), Math.max(0, Math.min(GH - 1, Math.floor(y / CELL)))];
  let [si, sj] = cell(ax, ay), [ti, tj] = cell(bx, by);
  if (!grid[tj * GW + ti]) { // nearest walkable cell to the target
    let best = null, bd = 1e9;
    for (let j = Math.max(0, tj - 12); j < Math.min(GH, tj + 12); j++) for (let i = Math.max(0, ti - 12); i < Math.min(GW, ti + 12); i++) if (grid[j * GW + i]) { const d = (i - ti) ** 2 + (j - tj) ** 2; if (d < bd) { bd = d; best = [i, j]; } }
    if (!best) return null; [ti, tj] = best;
  }
  const prev = new Int32Array(GW * GH).fill(-1); const q = [sj * GW + si]; prev[q[0]] = q[0];
  const goal = tj * GW + ti;
  for (let h = 0; h < q.length && prev[goal] < 0; h++) {
    const cur = q[h], ci = cur % GW, cj = (cur / GW) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || !grid[nj * GW + ni] || prev[nj * GW + ni] >= 0) continue;
      if (di && dj && (!grid[cj * GW + ni] || !grid[nj * GW + ci])) continue;
      prev[nj * GW + ni] = cur; q.push(nj * GW + ni);
    }
  }
  if (prev[goal] < 0) return null;
  const cells = []; for (let c = goal; c !== q[0]; c = prev[c]) cells.push([(c % GW) * CELL + CELL / 2, ((c / GW) | 0) * CELL + CELL / 2]);
  cells.reverse();
  // string-pull: skip to the farthest point we can see
  const out = []; let [px, py] = [ax, ay], i = 0;
  while (i < cells.length) {
    let far = i;
    for (let k = cells.length - 1; k > i; k--) if (clearLine(px, py, cells[k][0], cells[k][1])) { far = k; break; }
    out.push(cells[far]); [px, py] = cells[far]; i = far + 1;
  }
  if (grid[(cell(bx, by)[1]) * GW + cell(bx, by)[0]]) out.push([bx, by]);
  return out;
}

// ---- Drawing helpers ------------------------------------------------------------------------
const glow = (c, x, y, r, col, a = 0.3) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const pipe = (c, pts, w = 8, col = '#3d4750') => { c.lineCap = 'round'; c.lineJoin = 'round'; for (const [ww, cc] of [[w + 3, '#14181c'], [w, col]]) { c.strokeStyle = cc; c.lineWidth = ww; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 1.5; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y - w * 0.25) : c.moveTo(x, y - w * 0.25))); c.stroke(); };
// ---- Floors, bulkheads and door frames ---------------------------------------------------------------
// Floor materials are small tiles painted once and repeated: deck plate, grating, ceramic tile, carpet, hangar slab.
const PAT = {};
function pattern(c, kind) {
  if (PAT[kind]) return PAT[kind];
  const S = { deck: 96, grate: 32, tile: 64, carpet: 48, slab: 192 }[kind], cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  let sd = 7 + S; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const rivet = (x, y) => { g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(x + 0.8, y + 1, 2.2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); };
  const scratch = (n, a) => { g.lineWidth = 1; for (let i = 0; i < n; i++) { g.strokeStyle = `rgba(255,255,255,${a * rnd()})`; const x = rnd() * S, y = rnd() * S, l = 6 + rnd() * 22, an = rnd() * 6.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); } };
  if (kind === 'deck') {
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, S, S);
    for (const [x, y] of [[0, 0], [48, 0], [0, 48], [48, 48]]) { g.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.04})`; g.fillRect(x + 1, y + 1, 46, 46); g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(x, y, 48, 1.5); g.fillRect(x, y, 1.5, 48); g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(x, y + 46.5, 48, 1.5); g.fillRect(x + 46.5, y, 1.5, 48); rivet(x + 6, y + 6); rivet(x + 42, y + 42); }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(10 + (i % 3) * 16, 14 + Math.floor(i / 3) * 48); g.lineTo(18 + (i % 3) * 16, 14 + Math.floor(i / 3) * 48 - 6); g.stroke(); } scratch(10, 0.06);
  } else if (kind === 'grate') {
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(190,200,210,0.13)'; g.lineWidth = 2; for (let i = -S; i < S * 2; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke(); g.beginPath(); g.moveTo(i, S); g.lineTo(i + S, 0); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(0, 0, S, 1.5); g.fillRect(0, 0, 1.5, S);
  } else if (kind === 'tile') {
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(2, 2, S - 2, 1.5); g.fillRect(2, 2, 1.5, S - 2);
    const gg = g.createLinearGradient(0, 0, S, S); gg.addColorStop(0, 'rgba(255,255,255,0.1)'); gg.addColorStop(0.5, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = gg; g.fillRect(2, 2, S - 2, S - 2); scratch(3, 0.08);
  } else if (kind === 'carpet') {
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, S, S); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); }
    g.strokeStyle = 'rgba(0,0,0,0.1)'; g.lineWidth = 1; for (let i = 0; i < S; i += 4) { g.beginPath(); g.moveTo(0, i + 0.5); g.lineTo(S, i + 0.5); g.stroke(); }
  } else { // slab
    g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, S, 2.5); g.fillRect(0, 0, 2.5, S); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(2.5, 2.5, S, 1.5); g.fillRect(2.5, 2.5, 1.5, S);
    for (const [x, y] of [[14, 14], [S - 14, 14], [14, S - 14], [S - 14, S - 14]]) { g.fillStyle = 'rgba(0,0,0,0.42)'; g.beginPath(); g.arc(x + 1, y + 1.5, 4.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.stroke(); }
    for (let i = 0; i < 3; i++) { const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 22, rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(0,0,0,0.22)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    scratch(14, 0.07);
  }
  return (PAT[kind] = c.createPattern(cv, 'repeat'));
}
const MATERIAL = { engine: 'grate', quarters: 'carpet', barracks: 'deck', mess: 'tile', cargo: 'slab', medbay: 'tile', cyber: 'deck', rnd: 'tile', vehicle: 'slab', hangar: 'slab', drop: 'slab', support: 'deck', landing: 'slab', armory: 'deck', obs: 'carpet', bridge: 'carpet' };
const roomId = (o) => Object.keys(ROOMS).find((k) => ROOMS[k] === o);
function floor(c, o, t) {
  const [x, y, w, h] = o.r, id = roomId(o);
  c.fillStyle = o.tint; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.translate(x, y); c.fillStyle = pattern(c, MATERIAL[id] || 'deck'); c.fillRect(0, 0, w, h); c.translate(-x, -y);
  // ceiling light pools: strip lights give each room several soft pools and a bright core under every fixture
  const n = Math.max(1, Math.round(w / 220));
  for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(1, Math.round(h / 330)); j++) { const lx = x + (w / n) * (i + 0.5), ly = y + (h / Math.max(1, Math.round(h / 330))) * (j + 0.5); glow(c, lx, ly, Math.min(w, h) * 0.5, 'rgba(255,244,214,A)', 0.12); }
  // wall shade and corner occlusion
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[x, y, x + 40, y, x, y, 40, h], [x + w, y, x + w - 40, y, x + w - 40, y, 40, h], [x, y, x, y + 40, x, y, w, 40], [x, y + h, x, y + h - 40, x, y + h - 40, w, 40]]) { const sh = c.createLinearGradient(x0, y0, x1, y1); sh.addColorStop(0, 'rgba(0,0,0,0.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.fillRect(rx, ry, rw, rh); }
  c.restore();
}
// A bulkhead: thick layered steel with seams, rivets, a conduit run and wall lamps
function walls(c, r, t = 0) {
  const [x, y, w, h] = r;
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 30; c.strokeRect(x, y, w, h);
  c.strokeStyle = '#161b20'; c.lineWidth = 22; c.strokeRect(x, y, w, h);
  c.strokeStyle = '#38424b'; c.lineWidth = 15; c.strokeRect(x, y, w, h);
  c.strokeStyle = '#59636d'; c.lineWidth = 9; c.strokeRect(x, y, w, h);
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.5; c.strokeRect(x - 5, y - 5, w + 10, h + 10);
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.5; c.strokeRect(x + 5, y + 5, w - 10, h - 10);
  // seams and rivets
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 2; c.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 90; i < w; i += 90) { for (const yy of [y, y + h]) { c.beginPath(); c.moveTo(x + i, yy - 7); c.lineTo(x + i, yy + 7); c.stroke(); c.fillRect(x + i - 14, yy - 1, 2, 2); c.fillRect(x + i + 12, yy - 1, 2, 2); } }
  for (let j = 90; j < h; j += 90) { for (const xx of [x, x + w]) { c.beginPath(); c.moveTo(xx - 7, y + j); c.lineTo(xx + 7, y + j); c.stroke(); c.fillRect(xx - 1, y + j - 14, 2, 2); c.fillRect(xx - 1, y + j + 12, 2, 2); } }
  // conduit run along the inside of the north wall, with junction boxes, and wall lamps
  const col = ['#3a6a8a', '#8a5a2a', '#4a5a4a', '#6a3a3a'][(Math.floor(x / 7) + Math.floor(y / 11)) % 4];
  c.lineCap = 'round'; c.strokeStyle = '#0c1014'; c.lineWidth = 8; c.beginPath(); c.moveTo(x + 14, y + 17); c.lineTo(x + w - 14, y + 17); c.stroke(); c.strokeStyle = col; c.lineWidth = 5; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + 14, y + 15.5); c.lineTo(x + w - 14, y + 15.5); c.stroke();
  for (let i = 140; i < w - 40; i += 270) { c.fillStyle = '#2a3138'; c.fillRect(x + i, y + 11, 18, 14); c.strokeStyle = '#6a7682'; c.lineWidth = 1.5; c.strokeRect(x + i, y + 11, 18, 14); c.fillStyle = '#4fe07a'; c.fillRect(x + i + 12, y + 14, 3, 3); }
  for (let i = 120; i < w - 60; i += 220) { const lx = x + i, flick = Math.sin(t * 2.3 + lx) > -0.97 ? 1 : 0.55; c.fillStyle = '#10151a'; c.fillRect(lx - 16, y + 23, 32, 9); c.fillStyle = `rgba(255,246,222,${0.85 * flick})`; c.fillRect(lx - 13, y + 25, 26, 5); glow(c, lx, y + 40, 60, 'rgba(255,240,200,A)', 0.18 * flick); }
  for (let j = 150; j < h - 60; j += 260) { for (const [lx, side] of [[x + 21, 1], [x + w - 21, -1]]) { c.fillStyle = '#10151a'; c.fillRect(lx - 4 * side - (side < 0 ? 5 : 0), y + j - 14, 9, 28); c.fillStyle = 'rgba(255,246,222,0.7)'; c.fillRect(lx - 2 * side - (side < 0 ? 2 : 0), y + j - 11, 3, 22); } }
}
// A door frame: posts, threshold plate and a status lamp, drawn over the sliding leaves
function doorFrame(c, d, t) {
  const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
  c.save(); c.translate(cx, cy); if (d.v) c.rotate(Math.PI / 2);
  const hw = (d.v ? d.h : d.w) / 2; // half of the opening
  for (const s of [-1, 1]) { const px = s * (hw + 6); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(px - 8 + 3, -20 + 4, 16, 40); const g = c.createLinearGradient(px - 8, 0, px + 8, 0); g.addColorStop(0, '#59636d'); g.addColorStop(1, '#2c353d'); c.fillStyle = g; c.fillRect(px - 8, -20, 16, 40); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.strokeRect(px - 8, -20, 16, 40); hazard(c, px - 6, -18, 12, 8, 0.85); hazard(c, px - 6, 10, 12, 8, 0.85); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(px - 7, -3, 14, 2); }
  c.fillStyle = 'rgba(224,169,58,0.28)'; c.fillRect(-hw, -3, hw * 2, 2); c.fillRect(-hw, 1, hw * 2, 2);
  c.restore();
}

// ---- Room dressing: every room gets its own machinery and furniture --------------------------
const DRESS = {
  neural(c, t) {
    const [x, y, w, h] = OLD.neural, cx = x + w / 2;
    c.strokeStyle = 'rgba(120,190,255,0.22)'; c.lineWidth = 2; for (const r of [130, 100, 70]) { c.beginPath(); c.arc(cx, 560, r, 0, 7); c.stroke(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 7; c.beginPath(); c.moveTo(cx, 560); c.lineTo(cx + Math.cos(a) * 140, 560 + Math.sin(a) * 140); c.stroke(); }
    // server racks along the top wall
    rbox(c, 440, 292, 400, 32, '#262e36');
    for (let i = 0; i < 10; i++) { c.fillStyle = '#0c1014'; c.fillRect(448 + i * 39, 297, 34, 22); for (let k = 0; k < 4; k++) led(c, 456 + i * 39 + k * 7, 303 + (k % 2) * 8, k % 3 ? '#62e0ff' : '#9cff57', t, i * 2 + k); }
    // side console wall
    rbox(c, 436, 420, 40, 170, '#2a323a'); for (let j = 0; j < 4; j++) monitor(c, 440, 428 + j * 40, 30, 30, '#62d6ff', t, j);
    // the neural pod
    c.strokeStyle = '#5b6670'; c.lineWidth = 6; for (const dx of [-30, 0, 30]) { c.beginPath(); c.moveTo(cx + dx, 380); c.bezierCurveTo(cx + dx * 2, 350, cx + dx * 3, 345, cx + dx * 3.5, 325); c.stroke(); }
    rbox(c, 590, 380, 100, 130, '#2a333c', '#6a7682', 8);
    const g = c.createLinearGradient(0, 390, 0, 500); g.addColorStop(0, '#74c4f0'); g.addColorStop(1, '#1c4a68'); c.fillStyle = g; c.beginPath(); c.roundRect(600, 392, 80, 106, 26); c.fill(); c.strokeStyle = '#bfe8ff'; c.lineWidth = 2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.roundRect(608, 400, 14, 90, 7); c.fill();
    c.fillStyle = '#1d2a33'; c.beginPath(); c.roundRect(622, 420, 36, 60, 14); c.fill();
    glow(c, cx, 445, 80, 'rgba(120,200,255,A)', 0.25 + 0.1 * Math.sin(t * 2));
    for (let i = 0; i < 4; i++) { c.fillStyle = '#2d363e'; c.fillRect(470 + i * 90, 610, 40, 30); led(c, 490 + i * 90, 625, AMBER, t, i); }
  },
  rnd(c, t) {
    const [x, y, w, h] = OLD.rnd;
    // whiteboard + wall shelves
    c.fillStyle = '#d8dde0'; c.fillRect(960, 292, 200, 30); c.strokeStyle = '#4a5560'; c.lineWidth = 2; c.strokeRect(960, 292, 200, 30);
    c.strokeStyle = '#2a8f6a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(968, 312); c.bezierCurveTo(1010, 296, 1040, 318, 1090, 300); c.stroke(); c.strokeStyle = '#c0392b'; c.beginPath(); c.moveTo(1100, 312); c.lineTo(1150, 300); c.stroke();
    // benches
    for (const [bx, by, bw, bh] of [[980, 340, 200, 50], [1240, 340, 180, 50], [1090, 470, 260, 56]]) {
      rbox(c, bx, by, bw, bh, '#31403f', '#5d7774');
      for (let i = 0; i < Math.floor(bw / 70); i++) { monitor(c, bx + 8 + i * 66, by + 6, 52, 26, '#62e0c0', t, i + bx); }
      c.fillStyle = '#9cff57'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(bx + 20 + i * 60, by + bh + 9, 6, 0, 7); c.fill(); c.fillStyle = '#6fc23a'; c.fillRect(bx + 17 + i * 60, by + bh + 1, 6, 6); c.fillStyle = '#9cff57'; }
    }
    c.fillStyle = '#1c2220'; c.beginPath(); c.arc(1150, 495, 14, 0, 7); c.fill(); c.strokeStyle = '#8fa09c'; c.lineWidth = 3; c.stroke(); // microscope stand
    // specimen tank with a bug
    rbox(c, 1430, 300, 56, 90, '#27343a', '#6f8c92', 10);
    const sg = c.createLinearGradient(0, 306, 0, 384); sg.addColorStop(0, '#5cd69a'); sg.addColorStop(1, '#1d6f52'); c.fillStyle = sg; c.beginPath(); c.roundRect(1437, 308, 42, 74, 8); c.fill();
    c.fillStyle = '#0d2a20'; c.beginPath(); c.ellipse(1458, 346, 11, 17, 0, 0, 7); c.fill(); c.strokeStyle = '#0d2a20'; c.lineWidth = 2; for (const s of [-1, 1]) for (const dy of [-8, 0, 8]) { c.beginPath(); c.moveTo(1458 + s * 8, 346 + dy); c.lineTo(1458 + s * 19, 346 + dy + 6); c.stroke(); }
    glow(c, 1458, 346, 60, 'rgba(90,230,160,A)', 0.2);
    for (let i = 0; i < 6; i++) { c.fillStyle = '#3a4650'; c.fillRect(960 + i * 80, 610, 54, 30); c.fillStyle = ['#4fe07a', '#ff4a3a', '#ffd23a', '#b46cff', '#4fb2ff', '#4fe07a'][i]; c.fillRect(966 + i * 80, 616, 42, 6); }
  },
  drop(c, t) {
    const [x, y, w, h] = OLD.drop;
    // launch hatch in the floor with hazard border
    c.fillStyle = '#12151a'; c.fillRect(1700, 380, 440, 130); c.save(); c.beginPath(); c.rect(1690, 370, 460, 150); c.rect(1700, 380, 440, 130); c.clip('evenodd');
    for (let i = -20; i < 60; i++) { c.fillStyle = i % 2 ? '#e0a93a' : '#1a1c1f'; c.beginPath(); c.moveTo(1690 + i * 16, 520); c.lineTo(1706 + i * 16, 520); c.lineTo(1706 + i * 16 + 150, 370); c.lineTo(1690 + i * 16 + 150, 370); c.fill(); } c.restore();
    c.strokeStyle = '#5a636c'; c.lineWidth = 3; c.beginPath(); c.moveTo(1920, 380); c.lineTo(1920, 510); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '800 38px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('DROP', 1810, 462); c.fillText('BAY', 2030, 462);
    // pods in their launch tubes
    rbox(c, 1612, 210, 600, 132, '#232a31', '#4d5963');
    for (let i = 0; i < 4; i++) {
      const px = 1630 + i * 148;
      c.fillStyle = '#0d1014'; c.beginPath(); c.roundRect(px, 218, 110, 118, 6); c.fill();
      const g = c.createLinearGradient(px, 0, px + 110, 0); g.addColorStop(0, '#59636d'); g.addColorStop(0.45, '#b4bfc8'); g.addColorStop(1, '#525c66');
      c.fillStyle = g; c.beginPath(); c.roundRect(px + 22, 224, 66, 106, [30, 30, 12, 12]); c.fill(); c.strokeStyle = '#1b2025'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#e0a93a'; c.fillRect(px + 22, 282, 66, 10); c.strokeStyle = '#1a1c1f'; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 36, 282); c.lineTo(px + 44, 292); c.moveTo(px + 52, 282); c.lineTo(px + 60, 292); c.moveTo(px + 68, 282); c.lineTo(px + 76, 292); c.stroke();
      c.fillStyle = '#3a8ad8'; c.beginPath(); c.arc(px + 55, 262, 10, 0, 7); c.fill(); c.strokeStyle = '#d7ecff'; c.lineWidth = 2; c.stroke();
      led(c, px + 12, 232, i === 1 ? '#ffd23a' : '#4fe07a', t, i);
    }
    // gantry rails and cargo
    pipe(c, [[1600, 360], [2230, 360]], 5, '#4a545e'); crate(c, 1596, 520, 110, 110); crate(c, 2120, 520, 110, 110, '#3d4658'); crate(c, 1610, 440, 70, 60, '#55503a');
    // deploy console
    rbox(c, 1850, 520, 200, 44, '#2a323a', '#6a7682'); monitor(c, 1862, 528, 70, 24, AMBER, t, 3); monitor(c, 1940, 528, 70, 24, '#62e0c0', t, 5);
    for (let i = 0; i < 4; i++) led(c, 2020 + 0, 532 + i * 8, i % 2 ? '#ff6b5a' : '#4fe07a', t, i);
  },
  comms(c, t) {
    rbox(c, 2340, 396, 280, 36, '#262e36'); for (let i = 0; i < 4; i++) monitor(c, 2348 + i * 68, 400, 60, 26, i % 2 ? '#9fb0a0' : AMBER, t, i);
    rbox(c, 2410, 500, 140, 50, '#303a42'); c.strokeStyle = 'rgba(120,200,230,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(2480, 525, 18, 0, 7); c.stroke(); c.beginPath(); c.moveTo(2462, 525); c.lineTo(2498, 525); c.moveTo(2480, 507); c.lineTo(2480, 543); c.stroke();
    c.fillStyle = '#1c2228'; for (const px of [2380, 2570]) { c.beginPath(); c.arc(px, 590, 16, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.stroke(); }
    pipe(c, [[2330, 640], [2630, 640]], 6); c.strokeStyle = '#5b6670'; c.lineWidth = 3; c.beginPath(); c.moveTo(2600, 392); c.lineTo(2600, 340); c.moveTo(2570, 340); c.lineTo(2630, 340); c.stroke();
  },
  eng(c, t) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
    pipe(c, [[500, 880], [740, 880], [740, 930]], 10); pipe(c, [[820, 1010], [960, 1010], [960, 870]], 10); pipe(c, [[640, 1100], [600, 1180], [440, 1190]], 8);
    rbox(c, 640, 930, 180, 170, '#262a2f', '#69727c', 10);
    for (const [r, col] of [[70, '#3b2214'], [52, '#7a3a18'], [34, '#d86a1f'], [16, '#ffd9a0']]) { c.fillStyle = col; c.beginPath(); c.arc(730, 1015, r, 0, 7); c.fill(); }
    glow(c, 730, 1015, 160, 'rgba(255,150,60,A)', 0.28 * pulse);
    c.strokeStyle = '#161a1e'; c.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i * 0.785 + t * 0.4; c.beginPath(); c.moveTo(730 + Math.cos(a) * 36, 1015 + Math.sin(a) * 36); c.lineTo(730 + Math.cos(a) * 66, 1015 + Math.sin(a) * 66); c.stroke(); }
    for (const ty of [870, 1090]) { rbox(c, 440, ty, 60, 110, '#2e3a3f', '#6f8c92', 12); const g = c.createLinearGradient(0, ty, 0, ty + 110); g.addColorStop(0, '#3a9fd8'); g.addColorStop(1, '#16506f'); c.fillStyle = g; c.fillRect(448, ty + 40, 44, 62); }
    rbox(c, 820, 1160, 160, 44, '#2a323a', '#6a7682'); monitor(c, 830, 1168, 56, 28, AMBER, t, 2); monitor(c, 894, 1168, 56, 28, '#ff6b5a', t, 4);
    crate(c, 900, 880, 70, 60, '#4a3d2b'); crate(c, 900, 950, 70, 60, '#4a3d2b');
    // coolant flowing through the pipes, a turning containment ring and steam venting from the junction
    c.lineCap = 'butt'; c.lineWidth = 3; c.setLineDash([8, 22]); c.lineDashOffset = -t * 42;
    for (const [pts, col] of [[[[500, 880], [740, 880], [740, 930]], 'rgba(120,220,255,0.8)'], [[[820, 1010], [960, 1010], [960, 870]], 'rgba(255,170,80,0.8)'], [[[640, 1100], [600, 1180], [440, 1190]], 'rgba(120,220,255,0.8)']]) { c.strokeStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
    c.setLineDash([14, 10]); c.lineDashOffset = t * 24; c.strokeStyle = 'rgba(255,190,110,0.55)'; c.lineWidth = 4; c.beginPath(); c.arc(730, 1015, 80, 0, 7); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
    for (let k = 0; k < 5; k++) { const ph = (t * 0.7 + k * 0.2) % 1; c.fillStyle = `rgba(220,230,235,${0.28 * (1 - ph)})`; c.beginPath(); c.arc(752 + ph * 14 + k * 3, 930 - ph * 46, 5 + ph * 12, 0, 7); c.fill(); }
    for (const [gx, gy] of [[470, 1200], [510, 1200]]) { c.fillStyle = '#10151a'; c.beginPath(); c.arc(gx, gy, 15, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = '#e0f0ff'; c.lineWidth = 2; const na = -2.3 + (Math.sin(t * 1.3 + gx) * 0.5 + 0.5) * 2.6; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + Math.cos(na) * 11, gy + Math.sin(na) * 11); c.stroke(); c.fillStyle = '#e0553a'; c.beginPath(); c.arc(gx, gy, 2, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(224,169,58,0.9)'; c.font = '800 13px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('CAUTION · CORE', 730, 1220);
  },
  armory(c, t) {
    rbox(c, 1100, 866, 500, 54, '#2a2e33');
    // north wall: six real rifles on brackets, each lit by its own strip
    for (let i = 0; i < 6; i++) { const gx = 1106 + i * 82; c.fillStyle = '#0c0f12'; c.fillRect(gx, 872, 76, 42); c.fillStyle = '#3a434c'; c.fillRect(gx + 5, 870, 4, 46); c.fillRect(gx + 67, 870, 4, 46); c.fillStyle = 'rgba(255,240,200,0.2)'; c.fillRect(gx, 872, 76, 3); drawGunIcon(c, gx + 38, 894, 84, PRIMARIES[i]); }
    rbox(c, 1096, 924, 40, 256, '#2a2e33'); for (let j = 0; j < 5; j++) { c.fillStyle = '#0c0f12'; c.fillRect(1101, 930 + j * 49, 30, 44); c.save(); c.translate(1116, 952 + j * 49); c.rotate(-Math.PI / 2); drawGunIcon(c, 0, 0, 46, PRIMARIES[(j + 2) % PRIMARIES.length]); c.restore(); }
    // workbench table with a stripped rifle
    rbox(c, 1230, 1000, 240, 70, '#3a3d42', '#7a838c'); c.fillStyle = '#15181b'; c.fillRect(1250, 1022, 150, 10); c.fillRect(1258, 1010, 40, 8); c.fillRect(1320, 1040, 60, 8); c.fillStyle = '#9aa3ac'; c.fillRect(1410, 1018, 36, 6); c.fillRect(1412, 1036, 28, 5);
    // armor stand and ammo crates
    for (const [ax, ay, k] of [[1560, 1100, 'bulwark'], [1560, 1160, 'strike']]) { rbox(c, ax, ay, 50, 50, '#2c3036'); drawSoldier(c, ax + 25, ay + 27, 46, { cls: 'cadet', helmet: k, armor: k, backpack: 'none', unarmed: true, pose: 'idle', facing: Math.PI / 2, t: 0 }); }
    crate(c, 1150, 1180, 64, 40, '#46422c'); crate(c, 1230, 1170, 64, 50, '#46422c'); crate(c, 1300, 1186, 50, 34, '#3d4658');
    c.fillStyle = 'rgba(255,255,255,0.09)'; c.font = '800 28px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('ARMORY', 1350, 940);
  },
  support(c, t) {
    for (const sx of [1716, 2104]) { rbox(c, sx, 870, 40, 330, '#272d35'); for (let j = 0; j < 5; j++) { const col = ['#4fe07a', '#ff4a3a', '#ffd23a', '#b46cff', '#4fb2ff'][j]; c.fillStyle = '#15191e'; c.fillRect(sx + 4, 876 + j * 64, 32, 56); c.fillStyle = col; c.beginPath(); c.roundRect(sx + 9, 884 + j * 64, 22, 34, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(sx + 12, 887 + j * 64, 4, 28); } }
    // the holo table
    rbox(c, 1860, 990, 140, 100, '#242c36', '#6a7a8a', 6); c.fillStyle = '#0a1620'; c.fillRect(1870, 1000, 120, 80);
    c.strokeStyle = 'rgba(100,190,255,0.6)'; c.lineWidth = 1.2; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(1870 + i * 24, 1000); c.lineTo(1870 + i * 24, 1080); c.moveTo(1870, 1000 + i * 16); c.lineTo(1990, 1000 + i * 16); c.stroke(); }
    c.fillStyle = AMBER; c.beginPath(); c.arc(1910 + 12 * Math.sin(t), 1040, 4, 0, 7); c.fill(); c.fillStyle = '#ff6b5a'; c.beginPath(); c.arc(1960, 1058, 3.5, 0, 7); c.fill(); glow(c, 1930, 1040, 90, 'rgba(100,190,255,A)', 0.22);
    for (let i = 0; i < 5; i++) { c.fillStyle = ['#4fe07a', '#ff4a3a', '#ffd23a', '#b46cff', '#4fb2ff'][i]; c.fillRect(1850 + i * 34, 1125, 26, 12); led(c, 1863 + i * 34, 1152, '#ffffff', t, i, 1.6); }
    crate(c, 1790, 1160, 70, 44, '#3d4658'); crate(c, 2010, 1160, 70, 44, '#3d4658');
  },
  quarters(c, t) {
    for (let i = 0; i < 4; i++) { const bx = 2260 + i * 105; if (i >= 2) { rbox(c, bx, 866, 88, 130, '#25303a', '#6a8aa0', 10); const cg = c.createLinearGradient(0, 874, 0, 990); cg.addColorStop(0, '#9fd8f0'); cg.addColorStop(1, '#3a7fa0'); c.fillStyle = cg; c.beginPath(); c.roundRect(bx + 12, 876, 64, 112, 26); c.fill(); c.fillStyle = 'rgba(255,255,255,0.5)'; for (let f = 0; f < 6; f++) c.fillRect(bx + 18 + f * 9, 882 + (f % 3) * 6, 5, 2); c.fillStyle = '#1d2a33'; c.beginPath(); c.roundRect(bx + 32, 905, 24, 62, 10); c.fill(); led(c, bx + 44, 872, '#62d6ff', t, i); continue; } rbox(c, bx, 866, 88, 130, '#2c322c', '#5d6a5d'); c.fillStyle = ['#3d5a47', '#4a5668', '#5a4a3d', '#4a4a52'][i]; c.beginPath(); c.roundRect(bx + 8, 904, 72, 84, 8); c.fill(); c.fillStyle = '#d8d6cc'; c.beginPath(); c.roundRect(bx + 10, 872, 36, 24, 8); c.fill(); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(bx + 8, 950, 72, 3); }
    rbox(c, 2260, 1176, 420, 40, '#2c3238'); for (let i = 0; i < 10; i++) { c.strokeStyle = '#13171a'; c.lineWidth = 2; c.strokeRect(2266 + i * 41, 1181, 36, 30); c.fillStyle = '#8a949c'; c.fillRect(2296 + i * 41, 1192, 3, 8); c.fillStyle = '#3a444c'; c.fillRect(2270 + i * 41, 1186, 28, 4); }
    rbox(c, 2400, 1040, 140, 70, '#4a3f33', '#7d6e5a'); for (const [cx, cy] of [[2420, 1026], [2520, 1026], [2420, 1124], [2520, 1124]]) { c.fillStyle = '#2a2f35'; c.beginPath(); c.arc(cx, cy, 14, 0, 7); c.fill(); }
    c.fillStyle = '#e6e2d6'; c.fillRect(2440, 1058, 22, 16); c.fillStyle = '#b84a3a'; c.beginPath(); c.arc(2500, 1070, 7, 0, 7); c.fill();
    c.fillStyle = 'rgba(180,120,70,0.35)'; c.beginPath(); c.ellipse(2330, 1090, 70, 44, 0, 0, 7); c.fill();
  },
  bridge(c, t) {
    const [x, y, w, h] = OLD.bridge;
    // nose window with stars and the planet below
    c.save(); c.beginPath(); c.moveTo(3210, 600); c.lineTo(3244, 660); c.lineTo(3244, 860); c.lineTo(3210, 920); c.closePath(); c.clip();
    c.fillStyle = '#04070b'; c.fillRect(3200, 590, 60, 340); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(230,240,255,0.7)'; c.fillRect(3205 + ((i * 17) % 40), 600 + ((i * 37) % 320), 2, 2); } c.restore();
    c.strokeStyle = '#7acbe6'; c.lineWidth = 4; c.beginPath(); c.moveTo(3210, 600); c.lineTo(3244, 660); c.lineTo(3244, 860); c.lineTo(3210, 920); c.stroke();
    // helm console arc (left) and front console
    // the west console wall is split so the passage from the main corridor opens straight into the bridge
    for (const [cy, k] of [[640, 0], [810, 2]]) { rbox(c, 2900, cy, 40, 70, '#25303a'); for (let j = 0; j < 2; j++) monitor(c, 2904, cy + 6 + j * 32, 32, 26, (j + k) % 2 ? '#62e0ff' : AMBER, t, j + k); }
    rbox(c, 3150, 620, 40, 280, '#25303a'); for (let j = 0; j < 5; j++) monitor(c, 3154, 628 + j * 54, 32, 44, j % 2 ? '#62e0c0' : '#62e0ff', t, j + 2);
    // holo map table
    rbox(c, 3000, 720, 120, 80, '#1b2d36', '#5ec0d8', 6); c.strokeStyle = 'rgba(120,220,240,0.55)'; c.lineWidth = 1.2; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(3000 + i * 20, 724); c.lineTo(3000 + i * 20, 796); c.stroke(); } for (let j = 1; j < 4; j++) { c.beginPath(); c.moveTo(3004, 720 + j * 20); c.lineTo(3116, 720 + j * 20); c.stroke(); }
    c.fillStyle = AMBER; c.beginPath(); c.arc(3040, 745, 4 + Math.sin(t * 3), 0, 7); c.fill(); c.fillStyle = '#ff6b5a'; c.beginPath(); c.arc(3090, 775, 3.5, 0, 7); c.fill(); glow(c, 3060, 760, 110, 'rgba(100,210,235,A)', 0.2);
    // chairs
    for (const [cx, cy] of [[2970, 700], [2970, 820], [3060, 700 - 0]]) { // command chairs: base, cushion, backrest, armrests
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(cx + 3, cy + 5, 20, 18, 0, 0, 7); c.fill();
      c.fillStyle = '#1a1f24'; c.beginPath(); c.roundRect(cx - 20, cy - 16, 8, 32, 4); c.fill(); c.beginPath(); c.roundRect(cx - 4, cy - 20, 24, 8, 3); c.fill(); c.beginPath(); c.roundRect(cx - 4, cy + 12, 24, 8, 3); c.fill();
      const cg = c.createLinearGradient(cx - 12, cy - 14, cx + 14, cy + 14); cg.addColorStop(0, '#46525e'); cg.addColorStop(1, '#232a31'); c.fillStyle = cg; c.beginPath(); c.roundRect(cx - 12, cy - 14, 26, 28, 8); c.fill(); c.strokeStyle = '#6a7682'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#2a3138'; c.beginPath(); c.roundRect(cx - 22, cy - 11, 10, 22, 5); c.fill(); c.strokeStyle = '#6a7682'; c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.font = '800 24px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('BRIDGE', 3050, 930);
  },
};

function corridor(c, r, t) {
  c.fillStyle = '#20262c'; c.fillRect(...r);
  c.save(); c.beginPath(); c.rect(...r); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1;
  for (let i = r[0]; i < r[0] + r[2]; i += 48) { c.beginPath(); c.moveTo(i, r[1]); c.lineTo(i, r[1] + r[3]); c.stroke(); }
  for (let j = r[1]; j < r[1] + r[3]; j += 48) { c.beginPath(); c.moveTo(r[0], j); c.lineTo(r[0] + r[2], j); c.stroke(); }
  c.strokeStyle = 'rgba(242,184,75,0.35)'; c.lineWidth = 3; c.setLineDash([22, 18]); c.beginPath();
  if (r[2] > r[3]) { c.moveTo(r[0], r[1] + r[3] / 2); c.lineTo(r[0] + r[2], r[1] + r[3] / 2); } else { c.moveTo(r[0] + r[2] / 2, r[1]); c.lineTo(r[0] + r[2] / 2, r[1] + r[3]); }
  c.stroke(); c.setLineDash([]);
  const n = Math.round(Math.max(r[2], r[3]) / 300);
  for (let i = 0; i < n; i++) glow(c, r[2] > r[3] ? r[0] + (r[2] / n) * (i + 0.5) : r[0] + r[2] / 2, r[2] > r[3] ? r[1] + r[3] / 2 : r[1] + (r[3] / n) * (i + 0.5), 110, 'rgba(255,244,214,A)', 0.13);
  c.restore();
}

// ---- Dressing for the newer rooms, drawn in room-local coordinates ---------------------------------
const DRESS2 = {
  engine(c, t, w, h) { // extra machinery above and below the reactor: turbines, tanks, capacitor banks and the thruster feeds
    for (const x of [40, 250]) { // turbine generators: housing, spinning rotor, steam stack
      rbox(c, x, 40, 180, 180, '#2a3036', '#6a7682', 10); const cx = x + 90, cy = 130; c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(cx, cy, 66, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 4; c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(t * 3.2 + x); for (let i = 0; i < 9; i++) { c.rotate(0.698); c.fillStyle = '#59636d'; c.beginPath(); c.moveTo(6, -3); c.lineTo(58, -10); c.lineTo(58, 5); c.closePath(); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 1; c.stroke(); } c.restore();
      c.fillStyle = '#7d8790'; c.beginPath(); c.arc(cx, cy, 10, 0, 7); c.fill(); glow(c, cx, cy, 70, 'rgba(255,150,60,A)', 0.14 + 0.06 * Math.sin(t * 3 + x));
      for (const [bx, by] of [[x + 12, 52], [x + 156, 52], [x + 12, 192], [x + 156, 192]]) { c.fillStyle = '#10151a'; c.beginPath(); c.arc(bx + 4, by + 4, 5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.arc(bx + 3, by + 3, 2, 0, 7); c.fill(); }
      pipe(c, [[cx, 220], [cx, 262]], 10, '#3d4750'); led(c, x + 16, 230, '#4fe07a', t, x, 3);
    }
    rbox(c, 470, 50, 110, 90, '#26303a', '#6a7682'); monitor(c, 480, 60, 40, 30, AMBER, t, 4); monitor(c, 528, 60, 40, 30, '#ff6b5a', t, 6); monitor(c, 480, 98, 88, 30, '#62e0ff', t, 9);
    for (const y of [260, 300]) { pipe(c, [[20, y], [580, y]], 8, y === 260 ? '#3a5a70' : '#6a4a30'); }
    c.lineCap = 'butt'; c.setLineDash([8, 22]); c.lineDashOffset = -t * 50; c.lineWidth = 3; for (const [y, col] of [[260, 'rgba(120,220,255,0.8)'], [300, 'rgba(255,170,80,0.8)']]) { c.strokeStyle = col; c.beginPath(); c.moveTo(20, y); c.lineTo(580, y); c.stroke(); } c.setLineDash([]); c.lineDashOffset = 0;
    for (const x of [90, 300, 500]) { c.fillStyle = '#1a2026'; c.beginPath(); c.arc(x, 280, 16, 0, 7); c.fill(); c.strokeStyle = '#c9a84f'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#c9a84f'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 10, 280); c.lineTo(x + 10, 280); c.moveTo(x, 270); c.lineTo(x, 290); c.stroke(); }
    // thruster feeds: three heavy lines run to the nozzles on the stern wall
    for (const y of [220, 710, 1200]) { pipe(c, [[0, y], [110, y]], 22, '#4a3a2a'); c.setLineDash([10, 16]); c.lineDashOffset = -t * 60; c.strokeStyle = 'rgba(255,170,70,0.9)'; c.lineWidth = 5; c.lineCap = 'butt'; c.beginPath(); c.moveTo(0, y); c.lineTo(110, y); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0; c.fillStyle = '#6a3a18'; c.beginPath(); c.arc(112, y, 18, 0, 7); c.fill(); c.strokeStyle = '#ffb347'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(112, y, 6, 0, 7); c.fill(); }
    // capacitor banks and power cabinets below
    for (const x of [40, 330]) { rbox(c, x, 1010, 240, 70, '#262d34', '#6a7682', 6); for (let i = 0; i < 5; i++) { const cx = x + 26 + i * 47; c.fillStyle = '#10151a'; c.beginPath(); c.arc(cx, 1045, 18, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 2.5; c.stroke(); const p = 0.5 + 0.5 * Math.sin(t * 2 + i + x); c.fillStyle = `rgba(98,214,255,${0.35 + 0.5 * p})`; c.beginPath(); c.arc(cx, 1045, 9, 0, 7); c.fill(); } }
    for (const x of [40, 420]) { rbox(c, x, 1290, 150, 80, '#303840', '#6a7682', 4); for (let i = 0; i < 4; i++) { c.fillStyle = '#0c0f12'; c.fillRect(x + 8 + i * 35, 1298, 28, 64); for (let k = 0; k < 4; k++) led(c, x + 22 + i * 35, 1310 + k * 13, k === i ? '#ff6b5a' : '#4fe07a', t, i * 4 + k, 1.8); } }
    pipe(c, [[300, 1100], [300, 1290]], 8, '#3a444d'); pipe(c, [[20, 1120], [580, 1120]], 8, '#3a444d'); c.setLineDash([8, 22]); c.lineDashOffset = -t * 50; c.strokeStyle = 'rgba(120,220,255,0.8)'; c.lineWidth = 3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(20, 1120); c.lineTo(580, 1120); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
    hazard(c, 60, 940, 480, 8, 0.5); hazard(c, 60, 1410, 480, 8, 0.5);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.font = '800 34px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('ENGINE ROOM', 300, 1260); c.font = '700 13px system-ui, sans-serif'; c.fillText('REACTOR · THRUSTER FEEDS', 300, 1282);
  },
  barracks(c, t, w, h) {
    for (let i = 0; i < 4; i++) { drawBunk(c, 16, 60 + i * 120, 130, 100, BUNK_COLS[i], t, i); drawBunk(c, 324, 60 + i * 120, 130, 100, BUNK_COLS[(i + 2) % 4], t, i + 4); }
    // drill mat and briefing table
    c.fillStyle = 'rgba(224,122,95,0.12)'; c.fillRect(160, 350, 150, 250); c.strokeStyle = 'rgba(224,122,95,0.55)'; c.lineWidth = 2; c.setLineDash([10, 8]); c.strokeRect(160, 350, 150, 250); c.setLineDash([]);
    rbox(c, 170, 250, 130, 70, '#2a323a', '#6a7682'); monitor(c, 180, 260, 50, 46, '#e07a5f', t, 1); monitor(c, 240, 260, 50, 46, AMBER, t, 2);
    rbox(c, 90, 14, 290, 32, '#2a2e33'); for (let i = 0; i < 8; i++) { c.fillStyle = '#101316'; c.fillRect(96 + i * 35, 19, 30, 22); c.fillStyle = '#8a949e'; c.fillRect(102 + i * 35, 24, 18, 3); c.fillRect(102 + i * 35, 31, 18, 3); }
    for (let i = 0; i < 4; i++) { c.fillStyle = '#1c2228'; c.fillRect(150 + i * 36, 620, 30, 24); led(c, 165 + i * 36, 632, '#e07a5f', t, i); }
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.font = '800 26px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('BARRACKS', 235, 640); c.font = '700 12px system-ui, sans-serif'; c.fillText('GARRISON TROOPERS', 235, 658);
  },
  mess(c, t) {
    rbox(c, 14, 14, 442, 70, '#2a3138', '#6a7682'); c.fillStyle = '#1b2025'; c.fillRect(24, 22, 422, 24);
    for (let i = 0; i < 4; i++) { c.fillStyle = '#9aa5ad'; c.beginPath(); c.arc(70 + i * 110, 34, 12, 0, 7); c.fill(); c.fillStyle = '#4a3d2b'; c.beginPath(); c.arc(70 + i * 110, 34, 8, 0, 7); c.fill(); }
    for (let i = 0; i < 5; i++) { c.fillStyle = '#7d8790'; c.fillRect(24 + i * 84, 56, 70, 20); led(c, 30 + i * 84, 66, '#ffd23a', t, i); }
    for (const ty of [150, 300, 450]) {
      rbox(c, 70, ty, 250, 60, '#4a4439', '#8b8068', 4);
      for (let k = 0; k < 5; k++) { c.fillStyle = '#e4e0d4'; c.beginPath(); c.arc(98 + k * 48, ty + 22, 11, 0, 7); c.fill(); c.fillStyle = '#b4905a'; c.beginPath(); c.arc(98 + k * 48, ty + 22, 7, 0, 7); c.fill(); }
      for (const by of [ty - 22, ty + 66]) { c.fillStyle = '#2c3238'; c.fillRect(80, by, 230, 14); }
    }
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.font = '800 28px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('MESS', 195, 620);
  },
  cargo(c, t) {
    const cols = ['#4a4630', '#3d4658', '#55503a', '#46422c'];
    for (const [x, y, h, k] of [[20, 30, 110, 0], [20, 150, 110, 1], [20, 450, 100, 2], [330, 30, 110, 3], [330, 150, 110, 0], [330, 450, 100, 1]]) { crate(c, x, y, 120, h, cols[k]); crate(c, x + 14, y + 12, 52, 40, cols[(k + 2) % 4]); }
    // the cargo lift sits in the middle aisle; the aisle at the west door stays clear
    hazard(c, 160, 540, 150, 100, 0.55); c.fillStyle = '#15191e'; c.fillRect(172, 552, 126, 76); c.strokeStyle = '#5a636c'; c.lineWidth = 2; c.strokeRect(172, 552, 126, 76);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '800 16px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('CARGO LIFT', 235, 596);
    c.strokeStyle = 'rgba(224,169,58,0.4)'; c.lineWidth = 3; c.setLineDash([14, 10]); c.beginPath(); c.moveTo(0, 340); c.lineTo(235, 340); c.lineTo(235, 280); c.stroke(); c.setLineDash([]);
    pipe(c, [[170, 20], [300, 20], [300, 8]], 6); for (let i = 0; i < 3; i++) led(c, 190 + i * 40, 66 + i * 4, '#4fe07a', t, i);
  },
  medbay(c, t) {
    for (let i = 0; i < 3; i++) { const by = 40 + i * 110; rbox(c, 16, by, 120, 86, '#d6dcdc', '#8a959a', 8); c.fillStyle = '#9fd0d4'; c.fillRect(24, by + 30, 104, 48); c.fillStyle = '#eef2f2'; c.beginPath(); c.roundRect(26, by + 8, 36, 20, 8); c.fill(); monitor(c, 100, by - 2, 34, 26, '#62e0c0', t, i); }
    rbox(c, 340, 40, 110, 140, '#25303a', '#6a8aa0', 10); c.fillStyle = '#16384a'; c.beginPath(); c.roundRect(352, 54, 86, 112, 20); c.fill(); glow(c, 395, 110, 70, 'rgba(100,220,230,A)', 0.25); c.strokeStyle = '#9fe0ea'; c.lineWidth = 2; c.beginPath(); c.arc(395, 110, 30 + 2 * Math.sin(t * 2), 0, 7); c.stroke();
    c.fillStyle = '#c0392b'; c.fillRect(398, 196, 8, 24); c.fillRect(390, 204, 24, 8);
    // workshop bench and tool wall
    rbox(c, 190, 470, 270, 60, '#3a3d42', '#7a838c'); c.fillStyle = '#15181b'; c.fillRect(210, 484, 120, 10); c.fillStyle = '#9aa3ac'; for (let i = 0; i < 4; i++) c.fillRect(350 + i * 26, 484, 16, 6);
    rbox(c, 20, 500, 120, 110, '#2a323a', '#6a7682'); c.fillStyle = '#3a8ad8'; c.beginPath(); c.arc(80, 555, 30, 0, 7); c.fill(); c.strokeStyle = '#cfe8ff'; c.lineWidth = 2; c.stroke(); led(c, 124, 512, '#4fe07a', t, 3);
    for (let i = 0; i < 6; i++) { c.fillStyle = '#9aa3ac'; c.fillRect(200 + i * 40, 560, 6, 32 - (i % 3) * 6); }
    c.fillStyle = 'rgba(255,255,255,0.07)'; c.font = '800 22px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('WORKSHOP', 330, 640); c.fillText('MEDBAY', 235, 300);
  },
  vehicle(c, t, w, h) {
    hazard(c, 40, 410, 880, 20, 0.5); hazard(c, 40, 640, 880, 8, 0.4);
    // launch ramp door in the top wall
    c.fillStyle = '#0d1014'; c.fillRect(320, 0, 320, 28); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.strokeRect(320, 0, 320, 28); for (let i = 0; i < 4; i++) { c.fillStyle = '#2a3138'; c.fillRect(326 + i * 78, 4, 70, 20); }
    c.save(); c.translate(62, 140); drawMech(c, t); c.restore(); c.save(); c.translate(360, 150); drawTank(c, t); c.restore(); c.save(); c.translate(630, 150); drawBuggy(c, t); c.restore();
    // fuel and tool carts, gantry
    crate(c, 20, 560, 140, 70, '#3d4658'); crate(c, 820, 560, 120, 70, '#55503a'); pipe(c, [[20, 20], [320, 20]], 6); pipe(c, [[640, 20], [940, 20]], 6);
    for (let i = 0; i < 3; i++) led(c, 300 + i * 12, 40, '#ffd23a', t, i); c.fillStyle = 'rgba(255,255,255,0.1)'; c.font = '800 26px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('VEHICLE AND MECH BAY', 480, 500);
  },
  hangar(c, t, w, h) {
    // runway lines and launch doors in the south wall
    c.strokeStyle = 'rgba(242,184,75,0.35)'; c.lineWidth = 4; c.setLineDash([26, 20]); c.beginPath(); c.moveTo(60, 450); c.lineTo(w - 60, 450); c.stroke(); c.setLineDash([]);
    for (const dx of [250, 1050]) { c.fillStyle = '#0d1014'; c.fillRect(dx, h - 28, 360, 28); hazard(c, dx, h - 34, 360, 8, 0.8); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.strokeRect(dx, h - 28, 360, 28); }
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.font = '800 26px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('HANGAR', 770, 500);
    c.save(); c.translate(150, 140); drawJet(c, t); c.restore();
    c.fillStyle = '#9aa5ad'; c.font = '700 12px system-ui, sans-serif'; c.fillText('GROUND SUPPORT JET', 335, 440);
    c.save(); c.translate(850, 150); drawCarrier(c, t); c.restore();
    c.fillStyle = '#9aa5ad'; c.font = '700 12px system-ui, sans-serif'; c.fillText('TROOP CARRIER', 1120, 428);
    crate(c, 40, 560, 150, 80, '#3d4658'); crate(c, 1340, 560, 150, 80, '#55503a'); pipe(c, [[500, 540], [900, 540]], 6);
    for (let i = 0; i < 5; i++) led(c, 540 + i * 80, 560, i % 2 ? '#ff6b5a' : '#4fe07a', t, i);
  },
  landing(c, t, w, h) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) drawPad(c, 110 + i * 170, 170 + j * 190, j * 6 + i + 1, t);
    c.fillStyle = AMBER; c.font = '800 12px system-ui, sans-serif'; c.fillText('ARRIVALS', 170, 160);
    // airlock door label and docking bay in the south wall
    c.fillStyle = '#e5534b'; c.fillRect(480, 8, 160, 8); c.fillStyle = '#e5534b'; c.font = '700 11px system-ui, sans-serif'; c.fillText('AIRLOCK', 560, 32);
    c.fillStyle = '#04070b'; c.fillRect(300, h - 30, 520, 30); hazard(c, 300, h - 40, 520, 10, 0.9); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.strokeRect(300, h - 30, 520, 30);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.font = '800 24px system-ui, sans-serif'; c.fillText('LANDING BAY', 560, 530);
    pipe(c, [[40, 30], [40, 520]], 6); pipe(c, [[1080, 30], [1080, 520]], 6);
  },
  muster(c, t, w, h) {
    c.fillStyle = '#15191e'; c.fillRect(0, 0, w, h);
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1; for (let i = 0; i < w; i += 48) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); } c.restore();
    c.strokeStyle = 'rgba(242,184,75,0.5)'; c.lineWidth = 3; c.setLineDash([14, 10]); c.strokeRect(6, 6, w - 12, h - 12); c.setLineDash([]);
    // squad board and twelve ready markers around it
    rbox(c, 480, 40, 160, 70, '#1b2d36', '#5ec0d8', 6); monitor(c, 490, 47, 66, 50, '#62e0ff', t, 1); monitor(c, 564, 47, 66, 50, AMBER, t, 2); glow(c, 560, 75, 160, 'rgba(100,210,235,A)', 0.18);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = 560 + Math.cos(a) * 250, y = 78 + Math.sin(a) * 62; c.strokeStyle = 'rgba(242,184,75,0.75)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 14, 0, 7); c.stroke(); c.fillStyle = 'rgba(242,184,75,0.8)'; c.font = '700 10px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), x, y + 3.5); }
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '800 20px system-ui, sans-serif'; c.fillText('MUSTER HALL', 120, 90); c.fillText('SQUAD GATHERS', 1000, 90);
  },
};

const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
// Exterior armor: a run of plates, vents, hatches, lamps and cable clips along the hull edge
function hullBand(c, x0, x1, y0, t, side) {
  let sd = side > 0 ? 11 : 29; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let x = x0, i = 0; x < x1; i++) {
    const kind = Math.floor(rnd() * 6), w = 70 + Math.floor(rnd() * 5) * 20, h = 40, y = y0;
    if (side < 0 && x > 2450 && x < 3350) { x += w; continue; } // the ship's name is painted here
    if (kind === 0 || kind === 1 || kind === 5) { // armor plate with a bevel, seam and bolts
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 2, y + 3, w - 4, h); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, kind === 5 ? '#4a5560' : '#3e4852'); g.addColorStop(1, '#262d34'); c.fillStyle = g; c.fillRect(x, y, w - 4, h); c.strokeStyle = '#12161a'; c.lineWidth = 1.5; c.strokeRect(x, y, w - 4, h); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x + 1, y + 1, w - 6, 2);
      c.fillStyle = 'rgba(0,0,0,0.5)'; for (const [bx, by] of [[x + 5, y + 5], [x + w - 11, y + 5], [x + 5, y + h - 7], [x + w - 11, y + h - 7]]) c.fillRect(bx, by, 3, 3); if (kind === 5) { hazard(c, x + 8, y + 15, w - 20, 10, 0.55); } else { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.moveTo(x + w / 2, y + 3); c.lineTo(x + w / 2, y + h - 3); c.stroke(); }
    } else if (kind === 2) { // vent grille
      rbox(c, x, y, w - 4, h, '#2f373e', '#59636d', 2); c.fillStyle = '#080b0e'; for (let k = 0; k < 6; k++) c.fillRect(x + 8, y + 7 + k * 5, w - 20, 3); c.fillStyle = `rgba(255,150,60,${0.12 + 0.1 * Math.sin(t * 2 + i)})`; c.fillRect(x + 8, y + 7, w - 20, 30);
    } else if (kind === 3) { // round access hatch with a wheel and a lamp
      rbox(c, x, y, w - 4, h, '#38424b', '#5f6a75', 2); const hx = x + (w - 4) / 2, hy = y + h / 2; c.fillStyle = '#1a2026'; c.beginPath(); c.arc(hx, hy, 14, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.beginPath(); c.moveTo(hx - 9, hy); c.lineTo(hx + 9, hy); c.moveTo(hx, hy - 9); c.lineTo(hx, hy + 9); c.stroke(); led(c, x + 8, y + 8, Math.sin(t * 1.5 + i) > 0 ? '#ff6b5a' : '#4a1a14', 0, 0, 2.4);
    } else { // sensor mast base with cable clips
      rbox(c, x, y, w - 4, h, '#2c343b', '#59636d', 2); c.strokeStyle = '#8a959f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 12, y + h - 6); c.lineTo(x + w - 18, y + 6); c.stroke(); c.fillStyle = '#c9d0d6'; c.beginPath(); c.arc(x + w - 18, y + 6, 3.5, 0, 7); c.fill(); c.strokeStyle = '#6a3a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 6, y + 30); c.lineTo(x + w - 10, y + 30); c.stroke();
    }
    x += w;
  }
}
// the bow: wedge plates, forward lights and sensor blisters
function hullBow(c, t) {
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3; c.fillStyle = 'rgba(255,255,255,0.05)';
  for (const [x0, y0, x1, y1] of [[6420, 560, 6540, 760], [6420, 1460, 6540, 1260], [6400, 760, 6540, 800], [6400, 1260, 6540, 1220]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  for (const y of [740, 1280]) { rbox(c, 6430, y - 24, 70, 48, '#303a42', '#6a7682', 6); c.fillStyle = `rgba(255,210,120,${0.5 + 0.3 * Math.sin(t * 2 + y)})`; c.fillRect(6440, y - 8, 50, 16); }
  for (const y of [900, 1120]) { c.fillStyle = '#12161a'; c.beginPath(); c.arc(6490, y, 20, 0, 7); c.fill(); c.strokeStyle = '#7d8790'; c.lineWidth = 3; c.stroke(); glow(c, 6490, y, 36, 'rgba(120,200,255,A)', 0.2 + 0.1 * Math.sin(t * 3 + y)); }
}
function drawHullAndVoid(c, t, name, armament = 0) {
  // launch ramp (vehicles and mechs, top) and hangar door (aircraft, bottom) stick out of the hull
  for (const [x, y, w, d] of [[3080, 150, 640, -1], [2560, 1796, 960, 1]]) { c.fillStyle = '#1d2328'; c.strokeStyle = '#59636d'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40, y + d * 70); c.lineTo(x + w - 40, y + d * 70); c.lineTo(x + w, y); c.closePath(); c.fill(); c.stroke(); hazard(c, x + 40, y + d * 70 - (d > 0 ? 0 : -4), w - 80, 6, 0.8); }
  // docking collar under the landing bay, with the visitors' shuttle clamped on
  c.fillStyle = '#1d2328'; c.strokeStyle = '#59636d'; c.lineWidth = 6; c.beginPath(); c.moveTo(4290, 1790); c.lineTo(4310, 1860); c.lineTo(4810, 1860); c.lineTo(4830, 1790); c.closePath(); c.fill(); c.stroke();
  c.save(); c.translate(4300, 1870); const sg = c.createLinearGradient(0, 0, 0, 90); sg.addColorStop(0, '#8a949e'); sg.addColorStop(1, '#4a545e'); c.fillStyle = sg; c.strokeStyle = '#1b2025'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, 46); c.lineTo(40, 6); c.lineTo(470, 0); c.lineTo(560, 40); c.lineTo(470, 80); c.lineTo(40, 86); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#2a4a63'; c.fillRect(150, 18, 190, 50); c.strokeStyle = '#9fd8f0'; c.lineWidth = 2; c.strokeRect(150, 18, 190, 50); c.fillStyle = '#cfe9f5'; c.font = '700 14px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText("VISITORS' SHUTTLE", 245, 48);
  c.fillStyle = '#2b3239'; for (const ey of [14, 56]) c.fillRect(480, ey, 70, 18); c.restore();
  // engine blocks aft, three nozzles with flames
  for (const y of [520, 1010, 1500]) {
    const fl = 90 + 18 * Math.sin(t * 20 + y);
    const gr = c.createLinearGradient(100, 0, 100 - fl - 110, 0); gr.addColorStop(0, '#fff0c0'); gr.addColorStop(0.25, '#ffb347'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(110, y - 58); c.lineTo(100 - fl - 110, y); c.lineTo(110, y + 58); c.closePath(); c.fill();
    rbox(c, 36, y - 76, 120, 152, '#3a434c', '#69737d', 8); c.fillStyle = '#10141a'; c.fillRect(48, y - 54, 36, 108);
    c.strokeStyle = '#69737d'; c.lineWidth = 3; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(156, y - 48 + k * 32); c.lineTo(170, y - 48 + k * 32); c.stroke(); }
  }
  // main hull
  poly(c, HULL);
  const g = c.createLinearGradient(0, 200, 0, 1800); g.addColorStop(0, '#3b434c'); g.addColorStop(0.5, '#2a3138'); g.addColorStop(1, '#1d2328'); c.fillStyle = g; c.fill(); c.lineWidth = 16; c.strokeStyle = '#59636d'; c.stroke(); c.lineWidth = 3; c.strokeStyle = '#1a1f24'; c.stroke();
  c.save(); poly(c, HULL); c.clip();
  c.fillStyle = '#181d22'; c.fillRect(100, 200, 6500, 1620);
  c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 1; for (let i = 100; i < 6600; i += 60) { c.beginPath(); c.moveTo(i, 200); c.lineTo(i, 1820); c.stroke(); } for (let j = 200; j < 1820; j += 60) { c.beginPath(); c.moveTo(100, j); c.lineTo(6600, j); c.stroke(); }
  hullBand(c, 330, 5760, 244, t, 1); hullBand(c, 330, 5700, 1748, t, -1);
  hullBow(c, t);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '800 38px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText((name || 'SES VANGUARD').toUpperCase(), 2900, 1766); c.font = '800 26px system-ui, sans-serif'; c.fillText('SD-01', 6200, 1020);
  // wall caps at the ends of the cross passages
  c.strokeStyle = '#46515b'; c.lineWidth = 8; for (const [x, y, w] of CROSS) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.moveTo(x, y + 1420); c.lineTo(x + w, y + 1420); c.stroke(); }
  c.restore();
  // the Armament deck brings hull turrets online: Mk 0 one, then two more per mark; offline ones sit parked and dark
  const online = Math.min(TURRETS.length, 1 + 2 * armament);
  TURRETS.forEach(([x, y, d], i) => { const on = i < online, out = d < 0 ? -Math.PI / 2 : Math.PI / 2; drawTurret(c, x, y, on ? out + Math.sin(t * 0.35 + i * 1.7) * 0.9 : out, t, { fire: on && ((t * 0.11 + i * 0.37) % 1) < 0.03 && Math.sin(t * 40) > 0, offline: !on }); });
  c.fillStyle = '#2a3138'; c.beginPath(); c.arc(1000, 200, 34, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#9fb0a0'; c.lineWidth = 3; const ra = t * 1.2; c.beginPath(); c.moveTo(1000 - Math.cos(ra) * 28, 200 - Math.sin(ra) * 28); c.lineTo(1000 + Math.cos(ra) * 28, 200 + Math.sin(ra) * 28); c.stroke();
  const blink = Math.sin(t * 4) > 0;
  for (const [x, y, col] of [[6380, 600, '#ff4a3a'], [6380, 1420, '#4fe07a'], [130, 330, '#ffffff'], [130, 1700, '#ffffff']]) { c.fillStyle = col; c.globalAlpha = col === '#ffffff' ? (blink ? 1 : 0.15) : 0.9; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.globalAlpha = 0.2; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); c.globalAlpha = 1; }
}

// Crew: ship staff in their own colours and garrison troopers, all small (see drawCrew).
const CIV = {
  technician: { helmet: 'engineer', pal: { fabric: '#c9742a', fabricDark: '#a35c20', armor: '#c9742a', helmet: '#e6e0c8', strap: '#7a4a1c' } },
  engineer: { helmet: 'engineer', pal: { fabric: '#b8892a', fabricDark: '#8f6a20', armor: '#b8892a', helmet: '#e8c64a', strap: '#6a5018' } },
  scientist: { helmet: 'boonie', pal: { fabric: '#d9dede', fabricDark: '#b4babe', armor: '#d9dede', helmet: '#3a2f28', strap: '#9aa4aa' } },
  officer: { helmet: 'boonie', pal: { fabric: '#26405f', fabricDark: '#1b2f48', armor: '#26405f', helmet: '#1a2a40', strap: '#d8b34a' } },
  steward: { helmet: 'boonie', pal: { fabric: '#e4e0d4', fabricDark: '#bdb9ab', armor: '#e4e0d4', helmet: '#4a3a2c', strap: '#8a8576' } },
  cleaner: { helmet: 'engineer', pal: { fabric: '#5a6b78', fabricDark: '#47545f', armor: '#5a6b78', helmet: '#d8c44a', strap: '#323b43' } },
  medic: { helmet: 'boonie', pal: { fabric: '#2f8f8a', fabricDark: '#236f6b', armor: '#2f8f8a', helmet: '#e8f0ee', strap: '#1c4a47' } },
};
function makeCrew() {
  const civ = (type, [x, y], face, extra = {}) => ({ x, y, face, type, civ: true, pose: 'idle', ...extra });
  const walker = (type, path, speed) => civ(type, path[0], 0, { pose: 'walk', path, at: 1, speed });
  const O = tfPt;
  const sold = (n, [x, y], face, extra = {}) => ({ x, y, face, soldier: n, pose: 'idle', ...extra });
  return [
    civ('scientist', O('cyber', 770, 520), Math.PI), civ('scientist', O('cyber', 800, 600), 0.4), civ('scientist', O('rnd', 1000, 440), 1.3), civ('scientist', O('rnd', 1410, 470), 2.6), civ('medic', O('rnd', 1280, 600), -1.2),
    civ('technician', O('drop', 1750, 610), -1.5), civ('technician', O('drop', 2150, 440), 2.8), civ('officer', O('obs', 2560, 540), Math.PI), civ('officer', O('bridge', 3060, 690), 1.57), civ('technician', O('bridge', 3100, 870), -1.6),
    civ('engineer', O('engine', 560, 1000), 0), civ('engineer', O('engine', 940, 1080), 3.1), civ('steward', O('armory', 1400, 1185), -1.57), civ('technician', O('support', 1860, 1195), -0.6),
    civ('steward', O('quarters', 2560, 1010), 1.9), civ('cleaner', O('quarters', 2340, 1120), 0.2),
    civ('medic', pt('medbay', 0.52, 0.2), 1.2), civ('technician', pt('medbay', 0.75, 0.9), Math.PI), civ('steward', pt('mess', 0.5, 0.65), 0.5), civ('cleaner', pt('mess', 0.2, 0.55), 1.5), civ('technician', pt('cargo', 0.5, 0.5), 2.2),
    civ('engineer', pt('vehicle', 0.2, 0.8), 0.6), civ('technician', pt('vehicle', 0.62, 0.78), -2), civ('technician', pt('hangar', 0.18, 0.82), 0.3), civ('engineer', pt('hangar', 0.78, 0.78), 3), civ('technician', pt('hangar', 0.52, 0.55), 1),
    walker('scientist', [[880, 1010], [2200, 1010]], 52), walker('steward', [[3800, 1010], [2500, 1010]], 44), walker('cleaner', [[810, 420], [810, 1600]], 34), walker('officer', [[2320, 1600], [2320, 420]], 40), walker('technician', [[3950, 440], [3950, 1560]], 38),
    // garrison troopers drilling and standing ready in the barracks, marines on watch
    sold(1, pt('barracks', 0.5, 0.64), -1.57), sold(2, pt('barracks', 0.4, 0.78), -1.2), sold(0, pt('barracks', 0.62, 0.78), -1.9),
    sold(0, [5600, 1010], Math.PI), sold(1, O('bridge', 3140, 640), Math.PI * 0.6), sold(2, [4600, 1010], 0, { pose: 'walk', path: [[4200, 1010], [5000, 1010]], at: 1, speed: 52 }),
  ];
}


// Ship crew are the small Garrison troopers (art/trooper.js): staff in ship colours, drilling troopers in the barracks. Only the
// player and other players are the big armored soldiers aboard. Each look is baked once into a sprite so ~40 crew stay cheap.
const CREW_PAL = {
  technician: { cloth: '#c9742a', clothD: '#a35c20', helm: '#e6e0c8', helmD: '#b9b39b', pack: '#7a4a1c' },
  engineer: { cloth: '#b8892a', clothD: '#8f6a20', helm: '#e8c64a', helmD: '#b99a30', pack: '#6a5018' },
  scientist: { cloth: '#d9dede', clothD: '#b4babe', helm: '#3a2f28', helmD: '#2a221c', pack: '#9aa4aa' },
  officer: { cloth: '#26405f', clothD: '#1b2f48', helm: '#1a2a40', helmD: '#101c2c', pack: '#4a5a70' },
  steward: { cloth: '#e4e0d4', clothD: '#bdb9ab', helm: '#4a3a2c', helmD: '#32261c', pack: '#8a8576' },
  cleaner: { cloth: '#5a6b78', clothD: '#47545f', helm: '#d8c44a', helmD: '#a89a38', pack: '#323b43' },
  medic: { cloth: '#2f8f8a', clothD: '#236f6b', helm: '#e8f0ee', helmD: '#b8c4c0', pack: '#1c4a47' },
};
const crewSprites = new Map();
function crewSprite(key, role, pal, unarmed) {
  let s = crewSprites.get(key);
  if (!s) {
    s = document.createElement('canvas'); s.width = s.height = 128;
    drawTrooper(s.getContext('2d'), 64, 64, 72, { role, facing: 0, pal, unarmed, webbing: !unarmed, noShadow: true });
    crewSprites.set(key, s);
  }
  return s;
}
const CREW_SIZE = 44; // hub px: clearly smaller than the 54 px armored player
function drawCrew(c, n, t) {
  const key = n.civ ? n.type : 'trooper';
  const sp = n.civ ? crewSprite(key, n.type === 'medic' ? 'medic' : 'ar', CREW_PAL[n.type], true) : crewSprite(key + n.soldier, ['ar', 'smg', 'ar'][n.soldier] ?? 'ar', null, false);
  const k = CREW_SIZE / 72, bob = n.pose === 'walk' ? Math.sin(t * 9 + n.x * 0.05) * 0.8 : 0;
  c.save(); c.translate(n.x, n.y + bob);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(1.5, 3, 12, 10, 0, 0, 7); c.fill();
  c.rotate(n.face); c.scale(k, k); c.drawImage(sp, -64, -64);
  c.restore();
}

// ---- The live hub ------------------------------------------------------------------------------
export function createHub(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const me = { x: SPAWN[0], y: SPAWN[1], face: -Math.PI / 2, walk: 0 }; // starts on landing pad 1
  const cam = { x: SPAWN[0], y: SPAWN[1], z: 1.25 };
  const crew = makeCrew();
  globalThis.SD_HUB = { me, cam, crew }; // debug hook: lets a test teleport the player
  const keys = new Set();
  let path = null, autoOpen = null, near = null, running = false, paused = false, last = 0, clock = 0, zoomWant = 1.25;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  const toWorld = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - W / 2) / cam.z + cam.x, (e.clientY - r.top - H / 2) / cam.z + cam.y]; };
  const stationAt = (x, y) => STATIONS.find((s) => inR(s.hit, x, y, 22));
  const nearest = () => { let best = null, bd = REACH; for (const s of STATIONS) { const d = Math.hypot(s.x - me.x, s.y - me.y); if (d < bd) { best = s; bd = d; } } return best; };
  const open = (s) => { path = null; autoOpen = null; opts.onOpen(s.go, s); };

  function update(dt) {
    let vx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let vy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (vx || vy) { path = null; autoOpen = null; }
    else if (path && path.length) {
      const [tx, ty] = path[0], d = Math.hypot(tx - me.x, ty - me.y);
      if (d < 6) path.shift(); else { vx = (tx - me.x) / d; vy = (ty - me.y) / d; }
      if (!path.length) path = null;
    }
    const len = Math.hypot(vx, vy);
    me.walk = len > 0 ? 1 : 0;
    opts.onWalk?.(me.walk === 1, keys.has('shift'));
    if (len > 0) {
      vx /= len; vy /= len;
      const sp = (keys.has('shift') ? 260 : 180) * dt;
      const nx = me.x + vx * sp, ny = me.y + vy * sp;
      let moved = false;
      if (canWalk(nx, me.y)) { me.x = nx; moved = true; }
      if (canWalk(me.x, ny)) { me.y = ny; moved = true; }
      if (!moved) path = null;
      let da = Math.atan2(vy, vx) - me.face; da = Math.atan2(Math.sin(da), Math.cos(da)); me.face += da * Math.min(1, dt * 12);
    }
    near = nearest();
    if (autoOpen && near === autoOpen) open(autoOpen);
    opts.onNear(near);
    for (const d of DOORS) { const cx = d.x + d.w / 2, cy = d.y + d.h / 2; const dist = Math.min(Math.hypot(cx - me.x, cy - me.y), ...crew.map((n) => Math.hypot(cx - n.x, cy - n.y))); d.open += ((dist < 130 ? 1 : 0) - d.open) * Math.min(1, dt * 7); }
    for (const n of crew) if (n.path) { const [tx, ty] = n.path[n.at]; const d = Math.hypot(tx - n.x, ty - n.y); if (d < 4) n.at = (n.at + 1) % n.path.length; else { n.x += ((tx - n.x) / d) * n.speed * dt; n.y += ((ty - n.y) / d) * n.speed * dt; let da = Math.atan2(ty - n.y, tx - n.x) - n.face; da = Math.atan2(Math.sin(da), Math.cos(da)); n.face += da * Math.min(1, dt * 6); } }
    // camera
    cam.z += (zoomWant - cam.z) * Math.min(1, dt * 8);
    cam.x += (me.x - cam.x) * Math.min(1, dt * 5); cam.y += (me.y - cam.y) * Math.min(1, dt * 5);
    const hw = W / 2 / cam.z, hh = H / 2 / cam.z;
    cam.x = hw * 2 >= WORLD.w ? WORLD.w / 2 : Math.max(hw, Math.min(WORLD.w - hw, cam.x));
    cam.y = hh * 2 >= WORLD.h ? WORLD.h / 2 : Math.max(hh, Math.min(WORLD.h - hh, cam.y));
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    if (!paused) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function draw() {
    const c = ctx, t = clock;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#05070a'; c.fillRect(0, 0, W, H);
    // stars drift slowly against the camera
    let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) { const px = (((rnd() * 2400 - cam.x * 0.12) % W) + W) % W, py = (((rnd() * 1400 - cam.y * 0.12) % H) + H) % H; c.fillStyle = `rgba(220,230,255,${0.2 + rnd() * 0.6})`; c.fillRect(px, py, rnd() < 0.08 ? 2 : 1, 1.5); }
    const pg = c.createRadialGradient(W * 0.18 - cam.x * 0.05, H * 1.15, 40, W * 0.18 - cam.x * 0.05, H * 1.15, H * 0.7); pg.addColorStop(0, '#6b3b2a'); pg.addColorStop(0.85, '#2a1812'); pg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = pg; c.fillRect(0, 0, W, H);
    c.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z));
    const vx0 = cam.x - W / 2 / cam.z - 40, vx1 = cam.x + W / 2 / cam.z + 40, vy0 = cam.y - H / 2 / cam.z - 40, vy1 = cam.y + H / 2 / cam.z + 40;
    const seen = (r) => r[0] < vx1 && r[0] + r[2] > vx0 && r[1] < vy1 && r[1] + r[3] > vy0;
    drawHullAndVoid(c, t, opts.getStatus().name, opts.getStatus().decks.find((d) => d.id === 'armament')?.tier ?? 0);
    const st0 = opts.getStatus();
    for (const r of CORRIDORS) if (seen(r)) corridor(c, r, t);
    if (seen(MUSTER)) { c.save(); c.translate(MUSTER[0], MUSTER[1]); DRESS2.muster(c, t, MUSTER[2], MUSTER[3]); c.restore(); }
    c.fillStyle = 'rgba(255,255,255,0.16)'; c.font = '700 12px system-ui, sans-serif'; c.textAlign = 'center'; for (let i = 1100; i < 3900; i += 520) c.fillText('◂ AFT   MAIN PASSAGE   FORE ▸', i, 1015);
    for (const [id, o] of Object.entries(ROOMS)) if (seen(o.r)) {
      floor(c, o, t); walls(c, o.r, t);
      c.save(); c.beginPath(); c.rect(...o.r); c.clip();
      if (XF[id]) { const f = XF[id]; c.translate(f.nx, f.ny); c.scale(f.s, f.s); c.translate(-f.ox, -f.oy); DRESS[o.src](c, t); }
      else { c.translate(o.r[0], o.r[1]); DRESS2[id](c, t, o.r[2], o.r[3]); }
      c.restore();
      if (XF[id] && DRESS2[id]) { c.save(); c.beginPath(); c.rect(...o.r); c.clip(); c.translate(o.r[0], o.r[1]); DRESS2[id](c, t, o.r[2], o.r[3]); c.restore(); }
      if (o.deck) { // a deck at Mk I is dim and bare; each tier lights it up and adds trim
        const tier = st0.decks.find((d) => d.id === o.deck)?.tier ?? 0, a = [0.42, 0.3, 0.2, 0.11, 0.04, 0][Math.min(5, tier)];
        if (a) { c.fillStyle = `rgba(4,6,9,${a})`; c.fillRect(...o.r); }
        if (tier >= 3) { c.strokeStyle = `rgba(242,184,75,${0.12 * (tier - 2)})`; c.lineWidth = 5; c.strokeRect(o.r[0] + 12, o.r[1] + 12, o.r[2] - 24, o.r[3] - 24); }
      }
    }
    // doors cover the wall gaps
    for (const d of DOORS) if (seen([d.x, d.y, d.w, d.h])) {
      c.fillStyle = '#20262c'; c.fillRect(d.x, d.y - 1, d.w, d.h + 2);
      const half = (d.v ? d.h : d.w) / 2, slide = half * (1 - d.open);
      c.fillStyle = '#58626c'; c.strokeStyle = '#161b20'; c.lineWidth = 2;
      if (!d.v) { c.fillRect(d.x, d.y, slide, d.h); c.strokeRect(d.x, d.y, slide, d.h); c.fillRect(d.x + d.w - slide, d.y, slide, d.h); c.strokeRect(d.x + d.w - slide, d.y, slide, d.h); }
      else { c.fillRect(d.x, d.y, d.w, slide); c.strokeRect(d.x, d.y, d.w, slide); c.fillRect(d.x, d.y + d.h - slide, d.w, slide); c.strokeRect(d.x, d.y + d.h - slide, d.w, slide); }
      doorFrame(c, d, t); led(c, d.x + (d.v ? d.w / 2 : 6), d.y + (d.v ? 6 : d.h / 2), d.open > 0.5 ? '#4fe07a' : '#ff6b5a', 0, 0, 2.4);
    }
    // station glow, ring and floor marks
    for (const s of STATIONS) {
      if (!seen([s.x - 70, s.y - 70, 140, 140])) continue;
      const hot = near === s || autoOpen === s;
      glow(c, s.x, s.y, 80, 'rgba(242,184,75,A)', hot ? 0.38 : 0.12);
      c.strokeStyle = hot ? AMBER : 'rgba(255,255,255,0.3)'; c.lineWidth = hot ? 3 : 2; c.setLineDash(hot ? [] : [6, 6]);
      c.beginPath(); c.arc(s.x, s.y, 22 + (hot ? Math.sin(t * 6) * 2 : 0), 0, 7); c.stroke(); c.setLineDash([]);
    }
    // crew then the player, sorted by y
    const look = opts.getLook();
    const actors = [...crew.map((n) => ({ y: n.y, draw: () => drawCrew(c, n, t) })),
      { y: me.y, draw: () => drawSoldier(c, me.x, me.y, 54, { cls: 'cadet', helmet: look.helmet, armor: look.armor, backpack: 'none', unarmed: true, weapon: look.weapon, pose: me.walk ? 'walk' : 'idle', facing: me.face, t, loadout: look.loadout }) }];
    actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());
    if (path && path.length) { c.strokeStyle = 'rgba(242,184,75,0.55)'; c.lineWidth = 2; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(me.x, me.y); path.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); c.setLineDash([]); }

    // ---- screen-space overlay: labels and minimap ----
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = (x) => (x - cam.x) * cam.z + W / 2, sy = (y) => (y - cam.y) * cam.z + H / 2;
    const st = opts.getStatus();
    c.textAlign = 'center';
    for (const s of STATIONS) {
      const X = sx(s.hit[0] + s.hit[2] / 2), Y = sy(s.hit[1]);
      if (X < -80 || X > W + 80 || Y < -40 || Y > H + 40) continue;
      const hot = near === s || autoOpen === s, ti = s.deck ? st.decks.find((d) => d.id === s.deck)?.tier ?? 0 : null;
      c.font = '700 12px system-ui, sans-serif'; const lw = c.measureText(s.name.toUpperCase()).width + 16;
      const ly = Y < 40 ? sy(s.hit[1] + s.hit[3]) + 22 : Y - 18;
      c.fillStyle = 'rgba(8,10,12,0.82)'; c.fillRect(X - lw / 2, ly - 13, lw, 20); c.strokeStyle = hot ? AMBER : '#3a444d'; c.lineWidth = 1; c.strokeRect(X - lw / 2 + 0.5, ly - 12.5, lw - 1, 19);
      c.fillStyle = hot ? '#fff' : ti === 0 ? '#8b959d' : '#dfe4e8'; c.fillText(s.name.toUpperCase(), X, ly + 2);
      if (ti !== null) for (let i = 0; i < 5; i++) { c.fillStyle = i < ti ? AMBER : '#2c343b'; c.fillRect(X - 17 + i * 7, ly + 9, 5, 3); }
    }
    // minimap, top right
    const mw = 380, mh = Math.round(mw * (WORLD.h / WORLD.w)), mx = W - mw - 18, my = 16, k = mw / WORLD.w;
    c.fillStyle = 'rgba(6,8,10,0.88)'; c.fillRect(mx - 8, my - 8, mw + 16, mh + 16); c.strokeStyle = '#39424b'; c.strokeRect(mx - 7.5, my - 7.5, mw + 15, mh + 15);
    c.save(); c.translate(mx, my); c.scale(k, k);
    poly(c, HULL); c.fillStyle = '#1e252b'; c.fill(); c.lineWidth = 12; c.strokeStyle = '#6b7783'; c.stroke();
    for (const y of [520, 1010, 1500]) { c.fillStyle = '#ffb347'; c.fillRect(30, y - 50, 90, 100); }
    for (const [x, y] of TURRETS) { c.fillStyle = '#9aa5ae'; c.beginPath(); c.arc(x, y, 30, 0, 7); c.fill(); }
    c.fillStyle = '#34414c'; for (const r of CORRIDORS) c.fillRect(...r); c.fillRect(...MUSTER);
    for (const o of Object.values(ROOMS)) { c.fillStyle = '#44525f'; c.fillRect(...inset(o.r, 6)); }
    c.restore();
    for (const s of STATIONS) { c.fillStyle = near === s ? '#fff' : AMBER; c.fillRect(mx + s.x * k - 1.5, my + s.y * k - 1.5, 3, 3); }
    c.fillStyle = '#4fe07a'; c.beginPath(); c.arc(mx + me.x * k, my + me.y * k, 3.4, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.strokeRect(mx + (cam.x - W / 2 / cam.z) * k, my + (cam.y - H / 2 / cam.z) * k, (W / cam.z) * k, (H / cam.z) * k);
  }

  const onKey = (e) => {
    if (!running || paused || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) { keys.add(key); if (key !== 'shift') e.preventDefault(); }
    else if ((key === 'e' || key === 'enter' || key === ' ') && near) { e.preventDefault(); open(near); }
  };
  addEventListener('keydown', onKey);
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  // two fingers pinch the zoom; a single tap or touch walks as before
  const fingers = new Map(); let pinch = null;
  canvas.addEventListener('pointerup', (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; });
  canvas.addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); pinch = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomWant = Math.max(0.55, Math.min(1.6, zoomWant * (d / pinch)));
      pinch = d;
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) { path = null; autoOpen = null; return; }
    const [x, y] = toWorld(e), s = stationAt(x, y);
    const to = s ? [s.x, s.y] : [x, y];
    autoOpen = s ?? null;
    if (s && Math.hypot(s.x - me.x, s.y - me.y) < REACH) { open(s); return; }
    path = route(me.x, me.y, to[0], to[1]);
    if (!path) autoOpen = null;
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomWant = Math.max(0.55, Math.min(1.6, zoomWant * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); }, { passive: false });
  addEventListener('resize', () => { if (running) resize(); });

  const api = {
    start() { if (running) { paused = false; return; } running = true; paused = false; resize(); last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
    pause(v) { paused = v; keys.clear(); path = null; autoOpen = null; if (!v) last = performance.now(); },
    refresh() { if (running) resize(); },
    me,
  };
  canvas.hubApi = api; // handy for tests and screenshots
  return api;
}
