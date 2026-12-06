// The ship hub: a full-size vessel you walk through. Nine rooms off a long spine corridor, sliding
// doors, a camera that follows your soldier, a minimap, and a crew. Each station opens its menu.
// Keyboard (WASD/arrows + E), click the deck to walk there (the route goes through the doors),
// click a station to walk up and open it, mouse wheel zooms. All drawn in code on canvas.

import { drawSoldier } from '../art/soldier.js';

const AMBER = '#f2b84b';
// Rooms are [x, y, w, h]. Scale: the soldier is ~54 px, so the spine is two soldiers wide and rooms are 7 to 12 soldiers across.
const SPINE = [360, 700, 2440, 110];
const ROOMS = {
  neural: { r: [420, 280, 440, 380], name: 'Neural Core', tint: '#1c2a3a', door: 'S' },
  rnd: { r: [940, 280, 560, 380], name: 'R&D Lab', tint: '#173129', door: 'S' },
  drop: { r: [1580, 200, 660, 460], name: 'Drop Bay', tint: '#2b2718', door: 'S' },
  comms: { r: [2320, 380, 320, 280], name: 'Comms', tint: '#1f2630', door: 'S' },
  eng: { r: [420, 850, 580, 380], name: 'Engineering', tint: '#2d2016', door: 'N' },
  armory: { r: [1080, 850, 540, 380], name: 'Armory', tint: '#22252a', door: 'N' },
  support: { r: [1700, 850, 460, 380], name: 'Support Bay', tint: '#1d2433', door: 'N' },
  quarters: { r: [2240, 850, 460, 380], name: 'Quarters', tint: '#232620', door: 'N' },
  bridge: { r: [2860, 560, 380, 400], name: 'Bridge', tint: '#142431', door: 'W' },
};
// Silhouette: a long armored hull with a distinct engine block aft, side pods, and a narrowing bow
const HULL = [[430, 250], [440, 140], [2500, 112], [2800, 140], [3100, 310], [3350, 580], [3440, 760], [3350, 940], [3100, 1210], [2800, 1360], [2500, 1388], [440, 1360], [430, 1270]];
const ENGINE = [[110, 300], [440, 250], [440, 1270], [110, 1220]];
const SPONS = [[980, 52, 440, 96], [1840, 64, 400, 80], [1140, 1352, 500, 96], [1940, 1348, 420, 92]];
const TURRETS = [[640, 138, -1], [1540, 118, -1], [2400, 112, -1], [640, 1362, 1], [1540, 1384, 1], [2400, 1390, 1]];
const WORLD = { w: 3500, h: 1500 };

// Doors: the gap in the wall between a room and the spine
const DOORS = Object.values(ROOMS).map((o) => {
  const [x, y, w, h] = o.r, cx = x + w / 2;
  if (o.door === 'S') return { x: cx - 45, y: y + h, w: 90, h: SPINE[1] - (y + h), v: false, open: 0 };
  if (o.door === 'N') return { x: cx - 45, y: SPINE[1] + SPINE[3], w: 90, h: y - (SPINE[1] + SPINE[3]), v: false, open: 0 };
  return { x: SPINE[0] + SPINE[2], y: 710, w: x - (SPINE[0] + SPINE[2]), h: 90, v: true, open: 0 };
});

// Stations: where you stand (x, y), the furniture you use (hit), what it opens, which ship deck lights it
export const STATIONS = [
  { id: 'neural', name: 'Neural Core', hint: 'Skill tree', x: 640, y: 560, go: 'ship:skills', deck: 'neural', hit: [590, 380, 100, 130] },
  { id: 'rnd', name: 'R&D Lab', hint: 'Research gear', x: 1220, y: 548, go: 'ship:rnd', deck: 'rnd', hit: [1090, 470, 260, 56] },
  { id: 'drop', name: 'Hellpods', hint: 'Deploy', x: 1910, y: 470, go: 'deploy', deck: 'drop', hit: [1820, 510, 180, 50] },
  { id: 'comms', name: 'Info Terminal', hint: 'Controls', x: 2480, y: 462, go: 'help', hit: [2340, 396, 280, 36] },
  { id: 'eng', name: 'Ship Modules', hint: 'Upgrade the ship', x: 900, y: 1130, go: 'ship:decks', hit: [820, 1160, 160, 44] },
  { id: 'armory', name: 'Armory', hint: 'Weapons and items', x: 1350, y: 1110, go: 'loadout:weapons', deck: 'armory', hit: [1230, 1000, 240, 70] },
  { id: 'support', name: 'Support Console', hint: 'Support calls', x: 1930, y: 1138, go: 'loadout:support', deck: 'drop', hit: [1860, 990, 140, 100] },
  { id: 'quarters', name: 'Quarters', hint: 'Armor and implants', x: 2470, y: 1140, go: 'loadout:gear', hit: [2260, 1176, 420, 40] },
  { id: 'bridge', name: 'War Table', hint: 'Choose a mission', x: 3050, y: 862, go: 'mission', deck: 'bridge', hit: [3000, 720, 120, 80] },
];
// Furniture you cannot walk through (rects)
const BLOCKS = [
  [590, 380, 100, 130], [440, 292, 400, 32], [436, 420, 40, 170],
  [980, 340, 200, 50], [1240, 340, 220, 50], [1090, 470, 260, 56], [1430, 300, 56, 90],
  [1612, 210, 600, 132], [1596, 520, 110, 110], [2120, 520, 110, 110], [1850, 520, 200, 44],
  [2340, 396, 280, 36], [2410, 500, 140, 50],
  [640, 930, 180, 170], [440, 870, 60, 110], [440, 1090, 60, 110], [820, 1160, 160, 44],
  [1100, 866, 500, 36], [1096, 900, 36, 280], [1230, 1000, 240, 70], [1560, 1100, 50, 110],
  [1716, 870, 40, 330], [2104, 870, 40, 330], [1860, 990, 140, 100],
  [2260, 866, 420, 130], [2260, 1176, 420, 40], [2400, 1040, 140, 70],
  [2900, 640, 40, 240], [3000, 720, 120, 80], [3150, 620, 40, 280],
];
const REACH = 56;

const inR = (r, x, y, m = 0) => x >= r[0] - m && x <= r[0] + r[2] + m && y >= r[1] - m && y <= r[1] + r[3] + m;
const walkRects = [SPINE, ...Object.values(ROOMS).map((o) => o.r), ...DOORS.map((d) => (d.v ? [d.x - 14, d.y, d.w + 28, d.h] : [d.x, d.y - 14, d.w, d.h + 28]))];
const R_BODY = 13;
function pointOK(x, y) { return walkRects.some((r) => inR(r, x, y)) && !BLOCKS.some((b) => inR(b, x, y, 4)); }
function canWalk(x, y) { return pointOK(x, y) && pointOK(x + R_BODY, y) && pointOK(x - R_BODY, y) && pointOK(x, y + R_BODY) && pointOK(x, y - R_BODY); }

// ---- Route finding on a coarse grid (so clicks walk through doors) -----------------------
const CELL = 20, GW = Math.ceil(WORLD.w / CELL), GH = Math.ceil(WORLD.h / CELL);
const grid = new Uint8Array(GW * GH);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j * GW + i] = canWalk(i * CELL + CELL / 2, j * CELL + CELL / 2) ? 1 : 0;
function clearLine(ax, ay, bx, by) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
  for (let i = 1; i <= n; i++) if (!canWalk(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
  return true;
}
function route(ax, ay, bx, by) {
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
const rbox = (c, x, y, w, h, fill, edge = '#59636d', rad = 3) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, rad); c.fill(); c.strokeStyle = edge; c.lineWidth = 1.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.09)'; c.fillRect(x + 2, y + 2, w - 4, Math.min(4, h / 3)); };
const led = (c, x, y, col, t, ph = 0, r = 2.2) => { const on = Math.sin(t * 3 + ph) > -0.3; c.fillStyle = on ? col : '#242a30'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (on) { c.globalAlpha = 0.25; c.beginPath(); c.arc(x, y, r * 2.4, 0, 7); c.fill(); c.globalAlpha = 1; } };
const monitor = (c, x, y, w, h, col, t = 0, seed = 0) => {
  c.fillStyle = '#05080a'; c.fillRect(x, y, w, h); c.strokeStyle = '#3a444d'; c.lineWidth = 1.5; c.strokeRect(x, y, w, h);
  c.fillStyle = col; c.globalAlpha = 0.85;
  for (let i = 4; i < h - 3; i += 5) c.fillRect(x + 3, y + i, (w - 6) * (0.3 + ((i * 13 + seed * 7 + Math.floor(t * 0.7)) % 10) / 14), 1.8);
  c.globalAlpha = 1;
};
const glow = (c, x, y, r, col, a = 0.3) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const pipe = (c, pts, w = 8, col = '#3d4750') => { c.lineCap = 'round'; c.lineJoin = 'round'; for (const [ww, cc] of [[w + 3, '#14181c'], [w, col]]) { c.strokeStyle = cc; c.lineWidth = ww; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 1.5; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y - w * 0.25) : c.moveTo(x, y - w * 0.25))); c.stroke(); };
const crate = (c, x, y, w, h, col = '#4a4630') => { rbox(c, x, y, w, h, col, '#7d7550', 2); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; c.strokeRect(x + 6, y + 6, w - 12, h - 12); c.beginPath(); c.moveTo(x + 6, y + 6); c.lineTo(x + w - 6, y + h - 6); c.stroke(); };

function floor(c, o, t) {
  const [x, y, w, h] = o.r;
  c.fillStyle = o.tint; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1;
  for (let i = x; i < x + w; i += 48) { c.beginPath(); c.moveTo(i, y); c.lineTo(i, y + h); c.stroke(); }
  for (let j = y; j < y + h; j += 48) { c.beginPath(); c.moveTo(x, j); c.lineTo(x + w, j); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.07)'; for (let i = x + 24; i < x + w; i += 48) for (let j = y + 24; j < y + h; j += 48) c.fillRect(i - 1, j - 1, 2, 2);
  // ceiling light pools
  for (let i = 0; i < Math.max(1, Math.round(w / 220)); i++) glow(c, x + (w / (Math.round(w / 220) || 1)) * (i + 0.5), y + h / 2, Math.min(w, h) * 0.55, 'rgba(255,244,214,A)', 0.10);
  // wall shade
  const sh = c.createLinearGradient(x, y, x + 36, y); sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.fillRect(x, y, 36, h);
  const sh2 = c.createLinearGradient(x, y, x, y + 36); sh2.addColorStop(0, 'rgba(0,0,0,0.45)'); sh2.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh2; c.fillRect(x, y, w, 36);
  c.restore();
}
function walls(c, r) { c.strokeStyle = '#11161a'; c.lineWidth = 22; c.strokeRect(r[0], r[1], r[2], r[3]); c.strokeStyle = '#46515b'; c.lineWidth = 8; c.strokeRect(r[0], r[1], r[2], r[3]); c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1.5; c.strokeRect(r[0] - 3, r[1] - 3, r[2] + 6, r[3] + 6); }

// ---- Room dressing: every room gets its own machinery and furniture --------------------------
const DRESS = {
  neural(c, t) {
    const [x, y, w, h] = ROOMS.neural.r, cx = x + w / 2;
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
    const [x, y, w, h] = ROOMS.rnd.r;
    // whiteboard + wall shelves
    c.fillStyle = '#d8dde0'; c.fillRect(960, 292, 200, 30); c.strokeStyle = '#4a5560'; c.lineWidth = 2; c.strokeRect(960, 292, 200, 30);
    c.strokeStyle = '#2a8f6a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(968, 312); c.bezierCurveTo(1010, 296, 1040, 318, 1090, 300); c.stroke(); c.strokeStyle = '#c0392b'; c.beginPath(); c.moveTo(1100, 312); c.lineTo(1150, 300); c.stroke();
    // benches
    for (const [bx, by, bw, bh] of [[980, 340, 200, 50], [1240, 340, 220, 50], [1090, 470, 260, 56]]) {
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
    const [x, y, w, h] = ROOMS.drop.r;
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
    c.fillStyle = 'rgba(224,169,58,0.9)'; c.font = '800 13px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('CAUTION · CORE', 730, 1220);
  },
  armory(c, t) {
    rbox(c, 1100, 866, 500, 36, '#2a2e33');
    for (let i = 0; i < 12; i++) { c.fillStyle = '#101316'; c.fillRect(1108 + i * 41, 871, 34, 26); c.fillStyle = '#8a949e'; c.fillRect(1114 + i * 41, 875, 22, 4); c.fillRect(1114 + i * 41, 884, 22, 3); c.fillStyle = '#3a2f22'; c.fillRect(1128 + i * 41, 879, 8, 14); }
    rbox(c, 1096, 900, 36, 280, '#2a2e33'); for (let j = 0; j < 6; j++) { c.fillStyle = '#101316'; c.fillRect(1101, 906 + j * 45, 26, 38); c.fillStyle = '#8a949e'; c.fillRect(1104, 912 + j * 45, 20, 5); c.fillRect(1104, 924 + j * 45, 20, 5); }
    // workbench table with a stripped rifle
    rbox(c, 1230, 1000, 240, 70, '#3a3d42', '#7a838c'); c.fillStyle = '#15181b'; c.fillRect(1250, 1022, 150, 10); c.fillRect(1258, 1010, 40, 8); c.fillRect(1320, 1040, 60, 8); c.fillStyle = '#9aa3ac'; c.fillRect(1410, 1018, 36, 6); c.fillRect(1412, 1036, 28, 5);
    // armor stand and ammo crates
    for (const [ax, ay] of [[1560, 1100], [1560, 1160]]) { rbox(c, ax, ay, 50, 50, '#2c3036'); c.fillStyle = '#58634a'; c.beginPath(); c.roundRect(ax + 8, ay + 6, 34, 38, 8); c.fill(); c.fillStyle = '#3c4534'; c.fillRect(ax + 14, ay + 16, 22, 4); }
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
    const [x, y, w, h] = ROOMS.bridge.r;
    // nose window with stars and the planet below
    c.save(); c.beginPath(); c.moveTo(3210, 600); c.lineTo(3244, 660); c.lineTo(3244, 860); c.lineTo(3210, 920); c.closePath(); c.clip();
    c.fillStyle = '#04070b'; c.fillRect(3200, 590, 60, 340); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(230,240,255,0.7)'; c.fillRect(3205 + ((i * 17) % 40), 600 + ((i * 37) % 320), 2, 2); } c.restore();
    c.strokeStyle = '#7acbe6'; c.lineWidth = 4; c.beginPath(); c.moveTo(3210, 600); c.lineTo(3244, 660); c.lineTo(3244, 860); c.lineTo(3210, 920); c.stroke();
    for (const [py, ph] of [[640, 0], [880, 2]]) { rbox(c, 2900, py - 20 * (py > 760 ? 0 : 0), 40, py > 760 ? 0 : 0, '#000'); }
    // helm console arc (left) and front console
    rbox(c, 2900, 640, 40, 240, '#25303a'); for (let j = 0; j < 4; j++) monitor(c, 2904, 648 + j * 58, 32, 48, j % 2 ? '#62e0ff' : AMBER, t, j);
    rbox(c, 3150, 620, 40, 280, '#25303a'); for (let j = 0; j < 5; j++) monitor(c, 3154, 628 + j * 54, 32, 44, j % 2 ? '#62e0c0' : '#62e0ff', t, j + 2);
    // holo map table
    rbox(c, 3000, 720, 120, 80, '#1b2d36', '#5ec0d8', 6); c.strokeStyle = 'rgba(120,220,240,0.55)'; c.lineWidth = 1.2; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(3000 + i * 20, 724); c.lineTo(3000 + i * 20, 796); c.stroke(); } for (let j = 1; j < 4; j++) { c.beginPath(); c.moveTo(3004, 720 + j * 20); c.lineTo(3116, 720 + j * 20); c.stroke(); }
    c.fillStyle = AMBER; c.beginPath(); c.arc(3040, 745, 4 + Math.sin(t * 3), 0, 7); c.fill(); c.fillStyle = '#ff6b5a'; c.beginPath(); c.arc(3090, 775, 3.5, 0, 7); c.fill(); glow(c, 3060, 760, 110, 'rgba(100,210,235,A)', 0.2);
    // chairs
    for (const [cx, cy] of [[2970, 700], [2970, 820], [3060, 700 - 0]]) { c.fillStyle = '#2a3036'; c.beginPath(); c.roundRect(cx - 16, cy - 16, 32, 32, 9); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 2; c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.font = '800 24px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('BRIDGE', 3050, 930);
  },
};

const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
function drawHullAndVoid(c, t, name) {
  // side pods
  for (const [x, y, w, hh] of SPONS) { rbox(c, x, y, w, hh, '#2e353c', '#59636d', 8); c.fillStyle = '#12161a'; for (let i = 0; i < Math.floor(w / 40); i++) c.fillRect(x + 14 + i * 40, y + hh / 2 - 6, 24, 12); c.strokeStyle = 'rgba(224,169,58,0.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 10, y + (y < 700 ? hh - 8 : 8)); c.lineTo(x + w - 10, y + (y < 700 ? hh - 8 : 8)); c.stroke(); }
  // engine block with its own plating and three nozzles
  poly(c, ENGINE); c.fillStyle = '#242b32'; c.fill(); c.lineWidth = 12; c.strokeStyle = '#59636d'; c.stroke();
  c.save(); poly(c, ENGINE); c.clip(); c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 2; for (let y = 280; y < 1240; y += 70) { c.beginPath(); c.moveTo(110, y); c.lineTo(440, y); c.stroke(); } c.restore();
  for (const y of [430, 760, 1090]) {
    const fl = 80 + 16 * Math.sin(t * 20 + y);
    const gr = c.createLinearGradient(130, 0, 130 - fl - 90, 0); gr.addColorStop(0, '#fff0c0'); gr.addColorStop(0.25, '#ffb347'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(130, y - 46); c.lineTo(130 - fl - 90, y); c.lineTo(130, y + 46); c.closePath(); c.fill();
    rbox(c, 96, y - 62, 74, 124, '#3a434c', '#69737d', 8); c.fillStyle = '#10141a'; c.fillRect(106, y - 44, 26, 88);
    c.strokeStyle = '#69737d'; c.lineWidth = 3; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(180, y - 40 + k * 26); c.lineTo(430, y - 40 + k * 26); c.stroke(); }
  }
  // main hull
  poly(c, HULL);
  const g = c.createLinearGradient(0, 100, 0, 1400); g.addColorStop(0, '#3b434c'); g.addColorStop(0.5, '#2a3138'); g.addColorStop(1, '#1d2328'); c.fillStyle = g; c.fill(); c.lineWidth = 14; c.strokeStyle = '#59636d'; c.stroke(); c.lineWidth = 3; c.strokeStyle = '#1a1f24'; c.stroke();
  c.save(); poly(c, HULL); c.clip();
  c.fillStyle = '#181d22'; c.fillRect(100, 100, 3400, 1320);
  c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 1; for (let i = 100; i < 3450; i += 60) { c.beginPath(); c.moveTo(i, 100); c.lineTo(i, 1420); c.stroke(); } for (let j = 100; j < 1420; j += 60) { c.beginPath(); c.moveTo(100, j); c.lineTo(3450, j); c.stroke(); }
  pipe(c, [[440, 668], [1000, 668], [1540, 668], [2300, 668], [2800, 668]], 6, '#3a444d'); pipe(c, [[440, 842], [1050, 842], [2200, 842], [2800, 842]], 6, '#403a33');
  pipe(c, [[440, 1290], [2500, 1310], [3000, 1210]], 9, '#2f3841'); pipe(c, [[440, 215], [2500, 190], [3000, 290]], 9, '#2f3841');
  c.fillStyle = '#0a1620'; for (let i = 0; i < 18; i++) { c.fillRect(540 + i * 140, 170 + (i % 2) * 2, 70, 10); c.fillRect(540 + i * 140, 1316 - (i % 2) * 2, 70, 10); }
  // hull plating panels and the ship's name painted on the lower armor
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '800 54px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText((name || 'SES VANGUARD').toUpperCase(), 1780, 1318);
  c.font = '800 30px system-ui, sans-serif'; c.fillText('SD-01', 3050, 1290); c.fillStyle = 'rgba(224,169,58,0.55)'; for (let i = 0; i < 6; i++) c.fillRect(3010 + i * 18, 1330, 10, 22);
  c.restore();
  // turrets, radar and antennas on the outside of the hull
  for (const [x, y, d] of TURRETS) { c.fillStyle = '#12161a'; c.beginPath(); c.arc(x, y, 30, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#3a434c'; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 8; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 40, y + d * 22); c.moveTo(x + 6, y); c.lineTo(x + 52, y + d * 26); c.stroke(); c.strokeStyle = '#7d8790'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 40, y + d * 22); c.moveTo(x + 6, y); c.lineTo(x + 52, y + d * 26); c.stroke(); }
  c.fillStyle = '#2a3138'; c.beginPath(); c.arc(520, 118, 36, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#9fb0a0'; c.lineWidth = 3; const ra = t * 1.2; c.beginPath(); c.moveTo(520 - Math.cos(ra) * 30, 118 - Math.sin(ra) * 30); c.lineTo(520 + Math.cos(ra) * 30, 118 + Math.sin(ra) * 30); c.stroke();
  for (const [x, y] of [[3300, 520], [3300, 1000]]) { c.strokeStyle = '#8a949c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 90, y + (y < 760 ? -50 : 50)); c.stroke(); }
  // navigation lights: red port, green starboard, white strobe aft
  const blink = Math.sin(t * 4) > 0;
  for (const [x, y, col] of [[3270, 440, '#ff4a3a'], [3270, 1080, '#4fe07a'], [118, 300, '#ffffff'], [118, 1220, '#ffffff']]) { c.fillStyle = col; c.globalAlpha = col === '#ffffff' ? (blink ? 1 : 0.15) : 0.9; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.globalAlpha = 0.2; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); c.globalAlpha = 1; }
}

// Crew: a few armed marines and plenty of civilians (technicians, scientists, officers, stewards).
// Civilians wear plain clothes (palette recolors the soldier art) and have a name tag when you walk up.
const SOLDIER_LOOKS = [{ armor: 'bulwark', helmet: 'bulwark' }, { armor: 'strike', helmet: 'strike' }, { armor: 'breacher', helmet: 'breacher' }];
const CIV = {
  technician: { name: 'Deck technician', helmet: 'engineer', pal: { fabric: '#c9742a', fabricDark: '#a35c20', armor: '#c9742a', helmet: '#e6e0c8', strap: '#7a4a1c' } },
  engineer: { name: 'Engineer', helmet: 'engineer', pal: { fabric: '#b8892a', fabricDark: '#8f6a20', armor: '#b8892a', helmet: '#e8c64a', strap: '#6a5018' } },
  scientist: { name: 'Researcher', helmet: 'boonie', pal: { fabric: '#d9dede', fabricDark: '#b4babe', armor: '#d9dede', helmet: '#3a2f28', strap: '#9aa4aa' } },
  officer: { name: 'Fleet officer', helmet: 'boonie', pal: { fabric: '#26405f', fabricDark: '#1b2f48', armor: '#26405f', helmet: '#1a2a40', strap: '#d8b34a' } },
  steward: { name: 'Steward', helmet: 'boonie', pal: { fabric: '#e4e0d4', fabricDark: '#bdb9ab', armor: '#e4e0d4', helmet: '#4a3a2c', strap: '#8a8576' } },
  cleaner: { name: 'Maintenance', helmet: 'engineer', pal: { fabric: '#5a6b78', fabricDark: '#47545f', armor: '#5a6b78', helmet: '#d8c44a', strap: '#323b43' } },
  medic: { name: 'Ship medic', helmet: 'boonie', pal: { fabric: '#2f8f8a', fabricDark: '#236f6b', armor: '#2f8f8a', helmet: '#e8f0ee', strap: '#1c4a47' } },
};
function makeCrew() {
  const civ = (type, x, y, face, extra = {}) => ({ x, y, face, type, civ: true, pose: 'idle', ...extra });
  const walker = (type, path, speed) => civ(type, path[0][0], path[0][1], 0, { pose: 'walk', path, at: 1, speed });
  return [
    civ('scientist', 770, 520, Math.PI), civ('scientist', 1000, 440, 1.3), civ('scientist', 1410, 470, 2.6), civ('medic', 1280, 600, -1.2),
    civ('technician', 1750, 610, -1.5), civ('technician', 2150, 440, 2.8), civ('officer', 2560, 540, Math.PI), civ('officer', 3060, 690, 1.57), civ('technician', 3100, 870, -1.6),
    civ('engineer', 560, 1000, 0), civ('engineer', 940, 1080, 3.1), civ('steward', 1400, 1185, -1.57), civ('technician', 1860, 1195, -0.6),
    civ('steward', 2560, 1010, 1.9), civ('cleaner', 2340, 1120, 0.2), civ('scientist', 880, 395, -1.2),
    walker('scientist', [[700, 750], [1500, 750]], 52), walker('steward', [[2700, 765], [2000, 765]], 44), walker('cleaner', [[900, 775], [2400, 775]], 34), walker('officer', [[1300, 735], [2100, 735]], 46),
    { x: 2740, y: 750, face: Math.PI, soldier: 0, pose: 'idle' }, { x: 3140, y: 640, face: Math.PI * 0.6, soldier: 1, pose: 'idle' },
    { x: 650, y: 760, face: 0, soldier: 2, pose: 'walk', path: [[560, 760], [1000, 760]], at: 1, speed: 60 },
  ];
}

// ---- The live hub ------------------------------------------------------------------------------
export function createHub(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const me = { x: 1000, y: 755, face: 0, walk: 0 };
  const cam = { x: 1000, y: 755, z: 1.25 };
  const crew = makeCrew();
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
    drawHullAndVoid(c, t, opts.getStatus().name);
    // spine
    c.fillStyle = '#20262c'; c.fillRect(...SPINE);
    c.save(); c.beginPath(); c.rect(...SPINE); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1; for (let i = SPINE[0]; i < SPINE[0] + SPINE[2]; i += 48) { c.beginPath(); c.moveTo(i, SPINE[1]); c.lineTo(i, SPINE[1] + SPINE[3]); c.stroke(); }
    c.strokeStyle = 'rgba(242,184,75,0.4)'; c.lineWidth = 3; c.setLineDash([22, 18]); c.beginPath(); c.moveTo(SPINE[0], 755); c.lineTo(SPINE[0] + SPINE[2], 755); c.stroke(); c.setLineDash([]);
    for (let i = SPINE[0] + 80; i < SPINE[0] + SPINE[2]; i += 280) glow(c, i, 755, 120, 'rgba(255,244,214,A)', 0.12);
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(SPINE[0], SPINE[1], SPINE[2], 12); c.fillRect(SPINE[0], SPINE[1] + SPINE[3] - 12, SPINE[2], 12); c.restore();
    walls(c, SPINE);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.font = '700 11px system-ui, sans-serif'; c.textAlign = 'left'; for (let i = SPINE[0] + 40; i < SPINE[0] + SPINE[2]; i += 360) c.fillText('◂ AFT   MAIN SPINE   FORE ▸', i, 806);
    for (const [id, o] of Object.entries(ROOMS)) if (seen(o.r)) { floor(c, o, t); walls(c, o.r); DRESS[id](c, t); }
    // doors cover the wall gaps
    for (const d of DOORS) if (seen([d.x, d.y, d.w, d.h])) {
      c.fillStyle = '#20262c'; c.fillRect(d.x, d.y - 1, d.w, d.h + 2);
      const half = (d.v ? d.h : d.w) / 2, slide = half * (1 - d.open);
      c.fillStyle = '#58626c'; c.strokeStyle = '#161b20'; c.lineWidth = 2;
      if (!d.v) { c.fillRect(d.x, d.y, slide, d.h); c.strokeRect(d.x, d.y, slide, d.h); c.fillRect(d.x + d.w - slide, d.y, slide, d.h); c.strokeRect(d.x + d.w - slide, d.y, slide, d.h); }
      else { c.fillRect(d.x, d.y, d.w, slide); c.strokeRect(d.x, d.y, d.w, slide); c.fillRect(d.x, d.y + d.h - slide, d.w, slide); c.strokeRect(d.x, d.y + d.h - slide, d.w, slide); }
      led(c, d.x + (d.v ? d.w / 2 : 6), d.y + (d.v ? 6 : d.h / 2), d.open > 0.5 ? '#4fe07a' : '#ff6b5a', 0, 0, 2.4);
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
    const actors = [...crew.map((n) => ({ y: n.y, draw: () => {
      if (n.civ) { const k = CIV[n.type]; drawSoldier(c, n.x, n.y, 52, { cls: 'cadet', helmet: k.helmet, armor: 'cadet', backpack: 'none', palette: k.pal, civilian: true, unarmed: true, pose: n.pose, facing: n.face, t: t + n.x * 0.01 }); }
      else { const l = SOLDIER_LOOKS[n.soldier]; drawSoldier(c, n.x, n.y, 54, { cls: 'cadet', helmet: l.helmet, armor: l.armor, backpack: 'none', unarmed: true, pose: n.pose, facing: n.face, t: t + n.x * 0.01 }); }
    } })),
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
    // name tags for crew you walk up to
    for (const n of crew) {
      if (n.civ || Math.hypot(n.x - me.x, n.y - me.y) > 120) continue; // civilians get no name tag
      const tag = 'Marine guard', X = sx(n.x), Y = sy(n.y) - 40 * cam.z;
      c.font = '600 11px system-ui, sans-serif'; const w = c.measureText(tag).width + 12;
      c.fillStyle = 'rgba(8,10,12,0.8)'; c.fillRect(X - w / 2, Y - 11, w, 16); c.fillStyle = n.civ ? '#9fd0e8' : '#e0b070'; c.fillText(tag, X, Y + 1);
    }
    // minimap, top right
    const mw = 290, mh = Math.round(mw * (WORLD.h / WORLD.w)), mx = W - mw - 18, my = 16, k = mw / WORLD.w;
    c.fillStyle = 'rgba(6,8,10,0.88)'; c.fillRect(mx - 8, my - 8, mw + 16, mh + 16); c.strokeStyle = '#39424b'; c.strokeRect(mx - 7.5, my - 7.5, mw + 15, mh + 15);
    c.save(); c.translate(mx, my); c.scale(k, k);
    for (const [x, y, w, hh] of SPONS) { c.fillStyle = '#26303a'; c.fillRect(x, y, w, hh); }
    poly(c, ENGINE); c.fillStyle = '#26303a'; c.fill(); poly(c, HULL); c.fillStyle = '#1e252b'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#6b7783'; c.stroke();
    for (const y of [430, 760, 1090]) { c.fillStyle = '#ffb347'; c.fillRect(40, y - 28, 70, 56); }
    for (const [x, y] of TURRETS) { c.fillStyle = '#9aa5ae'; c.beginPath(); c.arc(x, y, 26, 0, 7); c.fill(); }
    c.fillStyle = '#34414c'; c.fillRect(...SPINE);
    for (const o of Object.values(ROOMS)) { c.fillStyle = '#44525f'; c.fillRect(...o.r); }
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
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    const [x, y] = toWorld(e), s = stationAt(x, y);
    const to = s ? [s.x, s.y] : [x, y];
    autoOpen = s ?? null;
    if (s && Math.hypot(s.x - me.x, s.y - me.y) < REACH) { open(s); return; }
    path = route(me.x, me.y, to[0], to[1]);
    if (!path) autoOpen = null;
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomWant = Math.max(0.55, Math.min(1.6, zoomWant * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); }, { passive: false });
  addEventListener('resize', () => { if (running) resize(); });

  return {
    start() { if (running) { paused = false; return; } running = true; paused = false; resize(); last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
    pause(v) { paused = v; keys.clear(); path = null; autoOpen = null; if (!v) last = performance.now(); },
    refresh() { if (running) resize(); },
    me,
  };
}
