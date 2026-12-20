// Procedural maps from a seed: the camp (a forest clearing with a road out) and the scavenging
// places (a house, a gas station, a pharmacy, a police station, a farm). Follows the Squad Defense
// generator's approach: seeded streams per map, noise for natural ground, carved guaranteed paths
// and spawn points along every edge that can reach the middle.

import { makeRng, rand, randInt, randRange, randPick, randWeighted } from './rng.js';
import { FLOOR, ROCK, WALL, TREE, DOOR, makeMap, idx, inside, vnoise, hashCell, reachable, carve, walkable } from './map.js';
import { LOOT, STRUCTS, GEAR, PLACES } from './config.js';

// floor looks (render only)
export const GROUND = { grass: 0, dirt: 1, indoor: 2, asphalt: 3, soil: 4, tile: 5 };

export function addStruct(map, kind, tx, ty, built = true) {
  const def = STRUCTS[kind];
  const s = { id: map.nextId++, kind, tx, ty, built, progress: 0, hp: def.hp, delivered: built };
  if (kind === 'campfire') s.fuel = built ? 0.6 : 0;
  if (kind === 'workbench') { s.bills = []; s.billWork = 0; }
  if (kind === 'salvage') { s.queue = []; s.auto = true; }
  map.structs.push(s);
  if (built && def.tile) map.tiles[idx(map, tx, ty)] = def.tile === 'wall' ? WALL : DOOR;
  return s;
}

function addNode(map, kind, tx, ty, extra = {}) {
  const n = { id: map.nextId++, kind, tx, ty, ...extra };
  map.nodes.push(n);
  return n;
}

function edgeSpawns(map, cx, cy, sides = ['top', 'bottom', 'left', 'right'], gap = 8) {
  const { w, h } = map;
  const spawns = [];
  for (const side of sides) {
    const len = side === 'top' || side === 'bottom' ? w : h;
    for (let c = gap / 2; c < len - 1; c += gap) {
      const t = Math.round(c);
      const tx = side === 'left' ? 0 : side === 'right' ? w - 1 : t, ty = side === 'top' ? 0 : side === 'bottom' ? h - 1 : t;
      if (!walkable(map, tx, ty)) continue;
      if (!reachable(map, tx, ty, cx, cy)) continue;
      spawns.push({ x: tx + 0.5, y: ty + 0.5, side });
    }
    // trees can wall off the spots on the grid: then look along the whole side for a way in
    if (!spawns.some((p) => p.side === side)) {
      const open = [];
      for (let t = 1; t < len - 1; t++) {
        const tx = side === 'left' ? 0 : side === 'right' ? w - 1 : t, ty = side === 'top' ? 0 : side === 'bottom' ? h - 1 : t;
        if (walkable(map, tx, ty) && reachable(map, tx, ty, cx, cy)) open.push({ x: tx + 0.5, y: ty + 0.5, side });
      }
      if (open.length) { spawns.push(open[Math.floor(open.length / 2)]); if (open.length > 6) spawns.push(open[0], open[open.length - 1]); }
    }
  }
  return spawns;
}

// ---- Camp ----------------------------------------------------------------------------------

export function generateCamp(seed) {
  const r = makeRng(`camp:${seed}`);
  const sd = (r.s ^ 0x9e3779b9) >>> 0;
  const map = makeMap('camp', 40, 60);
  map.name = 'Camp';
  const cx = 20, cy = 36;
  const { w, h } = map;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = idx(map, x, y);
    const d = Math.hypot(x - cx, (y - cy) * 0.9);
    const n = vnoise(sd, x, y, 7) * 0.7 + vnoise(sd + 7, x, y, 3) * 0.3;
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
    let tree = n > 0.5 - Math.max(0, 6 - edge) * 0.02 && hashCell(sd + 3, x, y) < 0.72;
    if (d < 8.5) tree = false;
    if (tree) map.tiles[k] = TREE;
    if (n > 0.485 && n < 0.5 && hashCell(sd + 11, x, y) < 0.25) map.floor[k] = GROUND.dirt;
  }
  // a few boulders
  for (let c = 0; c < 6; c++) {
    let x = 3 + randInt(r, w - 6), y = 3 + randInt(r, h - 6);
    if (Math.hypot(x - cx, y - cy) < 10) continue;
    for (let i = 0; i < 2 + randInt(r, 4); i++) {
      map.tiles[idx(map, x, y)] = ROCK;
      x = Math.max(1, Math.min(w - 2, x + randInt(r, 3) - 1)); y = Math.max(1, Math.min(h - 2, y + randInt(r, 3) - 1));
    }
  }
  // the road north out of camp
  let rx = cx;
  for (let y = cy; y >= 0; y--) {
    if (y < cy - 6 && rand(r) < 0.25) rx = Math.max(6, Math.min(w - 7, rx + (rand(r) < 0.5 ? -1 : 1)));
    for (let dx = -1; dx <= 1; dx++) { const k = idx(map, rx + dx, y); map.tiles[k] = FLOOR; map.floor[k] = GROUND.dirt; }
  }
  map.exit = { tx: rx, ty: 0 };
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) if (Math.hypot(x - cx, y - cy) < 2.6 && hashCell(sd + 5, x, y) < 0.45) map.floor[idx(map, x, y)] = GROUND.dirt;

  // salvage: car wrecks and junk; food: berry bushes
  const free = (x, y) => inside(map, x, y) && map.tiles[idx(map, x, y)] === FLOOR && !map.nodes.some((n) => Math.abs(n.tx - x) < 2 && Math.abs(n.ty - y) < 2);
  const place = (kind, n, dmin, dmax, extra) => {
    for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
      const a = rand(r) * Math.PI * 2, d = randRange(r, dmin, dmax);
      const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
      if (!free(x, y) || Math.abs(x - rx) < 2 && y < cy) continue;
      addNode(map, kind, x, y, extra()); i++;
    }
  };
  place('wreck', 3, 9, 18, () => ({ amt: 9 + randInt(r, 4), rot: rand(r) * Math.PI }));
  place('junk', 4, 7, 15, () => ({ amt: 3 + randInt(r, 2) }));
  place('bush', 5, 6, 14, () => ({ amt: 2, regrowAt: 0 }));

  // starting camp: stockpile, a burning campfire, three bedrolls on the ground
  addStruct(map, 'stockpile', cx + 2, cy);
  addStruct(map, 'campfire', cx - 1, cy - 1);
  map.camp = { x: cx + 0.5, y: cy + 0.5 };
  map.spawns = edgeSpawns(map, cx, cy, ['left', 'right', 'bottom', 'top']);
  if (!map.spawns.length) map.spawns.push({ x: map.exit.tx + 0.5, y: 0.5, side: 'top' }); // the road always leads in
  // lived-in clutter (visual only; anything built on top hides it)
  map.props = [
    { k: 'car', x: cx - 5.5, y: cy + 4.8, rot: 0.25 },
    { k: 'tarp', x: cx + 3.2, y: cy - 5.2 },
    { k: 'crate', x: cx + 3.6, y: cy + 1.2, rot: 0.1 }, { k: 'crate', x: cx + 4.3, y: cy + 1.6, rot: -0.3 }, { k: 'crate', x: cx + 3.9, y: cy - 0.6, rot: 0.5 },
    { k: 'line', x: cx - 6, y: cy - 4, x2: cx - 2.5, y2: cy - 5.2 },
    { k: 'jerry', x: cx - 4.2, y: cy + 3.6 }, { k: 'jerry', x: cx - 3.8, y: cy + 3.3 },
    { k: 'tyres', x: cx + 7, y: cy + 3.5 },
    { k: 'log', x: cx - 2.6, y: cy - 0.2, rot: 1.4 }, { k: 'log', x: cx + 0.6, y: cy - 2.6, rot: 0.1 },
  ];
  map.start = [{ x: cx - 2.5, y: cy + 1.5 }, { x: cx + 0.5, y: cy + 2.5 }, { x: cx - 0.5, y: cy - 2.5 }, { x: cx + 2.5, y: cy + 2.5 }];
  return map;
}

// ---- Scavenging places ----------------------------------------------------------------------

function rollLoot(r, table, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const e = randWeighted(r, table.map((t) => [t, t[1]]));
    if (GEAR[e[0]]) out.push({ gear: e[0] });
    else out.push({ res: e[0], n: e[2] + randInt(r, e[3] - e[2] + 1) });
  }
  return out;
}

// A rectangle of breakable walls with an indoor floor, split into rooms with doorways.
function building(map, r, x0, y0, bw, bh, opts = {}) {
  const floorKind = opts.floor ?? GROUND.indoor;
  for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) {
    const k = idx(map, x, y);
    const edge = x === x0 || y === y0 || x === x0 + bw - 1 || y === y0 + bh - 1;
    map.tiles[k] = edge ? WALL : FLOOR;
    map.floor[k] = floorKind;
    if (edge) map.hp[k] = 140;
  }
  const rooms = [{ x0: x0 + 1, y0: y0 + 1, x1: x0 + bw - 2, y1: y0 + bh - 2 }];
  for (let s = 0; s < (opts.splits ?? 2); s++) {
    rooms.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
    const a = rooms.shift();
    const rw = a.x1 - a.x0 + 1, rh = a.y1 - a.y0 + 1;
    if (rw < 7 && rh < 7) { rooms.push(a); break; }
    if (rw >= rh) {
      const sx = a.x0 + 3 + randInt(r, rw - 6);
      const door = a.y0 + 1 + randInt(r, rh - 2);
      for (let y = a.y0; y <= a.y1; y++) if (y !== door) { map.tiles[idx(map, sx, y)] = WALL; map.hp[idx(map, sx, y)] = 100; }
      rooms.push({ x0: a.x0, y0: a.y0, x1: sx - 1, y1: a.y1 }, { x0: sx + 1, y0: a.y0, x1: a.x1, y1: a.y1 });
    } else {
      const sy = a.y0 + 3 + randInt(r, rh - 6);
      const door = a.x0 + 1 + randInt(r, rw - 2);
      for (let x = a.x0; x <= a.x1; x++) if (x !== door) { map.tiles[idx(map, x, sy)] = WALL; map.hp[idx(map, x, sy)] = 100; }
      rooms.push({ x0: a.x0, y0: a.y0, x1: a.x1, y1: sy - 1 }, { x0: a.x0, y0: sy + 1, x1: a.x1, y1: a.y1 });
    }
  }
  // front doors on the bottom wall (towards the road), plus a back door sometimes
  const fronts = opts.doors ?? 1;
  for (let i = 0; i < fronts; i++) {
    const dx = x0 + Math.round(((i + 1) * bw) / (fronts + 1));
    map.tiles[idx(map, dx, y0 + bh - 1)] = opts.openDoors ? FLOOR : DOOR;
    if (!opts.openDoors) map.hp[idx(map, dx, y0 + bh - 1)] = 90;
    map.tiles[idx(map, dx, y0 + bh - 2)] = FLOOR; // never opens onto a partition wall
  }
  if (rand(r) < 0.5) { const dx = x0 + 2 + randInt(r, bw - 4); map.tiles[idx(map, dx, y0)] = DOOR; map.hp[idx(map, dx, y0)] = 90; map.tiles[idx(map, dx, y0 + 1)] = FLOOR; }
  return rooms;
}

// containers against room walls
function furnish(map, r, rooms, names, table, perRoom = [1, 3], lootN = [1, 2]) {
  const out = [];
  for (const room of rooms) {
    const n = perRoom[0] + randInt(r, perRoom[1] - perRoom[0] + 1);
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const side = randInt(r, 4);
      const x = side === 0 ? room.x0 : side === 1 ? room.x1 : room.x0 + randInt(r, room.x1 - room.x0 + 1);
      const y = side === 2 ? room.y0 : side === 3 ? room.y1 : room.y0 + randInt(r, room.y1 - room.y0 + 1);
      if (map.tiles[idx(map, x, y)] !== FLOOR) continue;
      if (map.nodes.some((q) => q.tx === x && q.ty === y)) continue;
      // keep doorways clear: no container right next to a door
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.tiles[idx(map, x + dx, y + dy)] === DOOR)) continue;
      out.push(addNode(map, 'container', x, y, { name: randPick(r, names), loot: rollLoot(r, table, lootN[0] + randInt(r, lootN[1] - lootN[0] + 1)), searched: false }));
      i++;
    }
  }
  return out;
}

function roadUp(map, x, yFrom, yTo, width = 3, kind = GROUND.asphalt) {
  for (let y = yTo; y <= yFrom; y++) for (let dx = 0; dx < width; dx++) {
    const k = idx(map, x + dx - (width >> 1), y);
    if (map.tiles[k] === TREE || map.tiles[k] === ROCK) map.tiles[k] = FLOOR;
    map.floor[k] = kind;
  }
}

function scatterTrees(map, r, sd, density, keep) {
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const k = idx(map, x, y);
    if (map.tiles[k] !== FLOOR || map.floor[k] !== GROUND.grass || keep(x, y)) continue;
    if (vnoise(sd, x, y, 6) > 1 - density && hashCell(sd + 1, x, y) < 0.7) map.tiles[k] = TREE;
  }
}

export function generateSite(seed, type) {
  const r = makeRng(`site:${type}:${seed}`);
  const sd = (r.s ^ 0x85ebca6b) >>> 0;
  const W = 34, H = 48;
  const map = makeMap(type, W, H);
  const P = PLACES[type];
  map.name = P.name;
  map.site = type;
  const cx = W >> 1;
  map.exit = { tx: cx, ty: H - 1 };
  roadUp(map, cx, H - 1, 30, 3);
  const zs = []; // zombie start points
  const inRect = (x, y, x0, y0, w, h, pad = 2) => x >= x0 - pad && y >= y0 - pad && x < x0 + w + pad && y < y0 + h + pad;
  let rects = [];
  const table = LOOT[type];

  if (type === 'house') {
    const bx = cx - 8, by = 12, bw = 16, bh = 13;
    building(map, r, bx, by, bw, bh, { splits: 3, doors: 1 });
    rects.push([bx, by, bw, bh]);
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Fridge', 'Kitchen cupboard', 'Wardrobe', 'Dresser', 'Bathroom cabinet', 'Desk'], table, [1, 3]);
    // backyard shed
    building(map, r, bx + bw + 2, by + 2, 5, 5, { splits: 0, doors: 1 });
    rects.push([bx + bw + 2, by + 2, 5, 5]);
    furnish(map, r, roomsOf(map, bx + bw + 2, by + 2, 5, 5), ['Tool shelf'], [['wood', 3, 2, 4], ['scrap', 3, 1, 3], ['bat', 0.5], ['pipe', 0.5]], [1, 2]);
    roadUp(map, cx, 29, by + bh, 1, GROUND.dirt);
    addNode(map, 'wreck', cx + 5, 33, { amt: 8, rot: 0.2 });
    for (const room of rooms) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true });
  } else if (type === 'gas') {
    for (let y = 18; y < 34; y++) for (let x = 4; x < W - 4; x++) map.floor[idx(map, x, y)] = GROUND.asphalt;
    const bx = cx - 7, by = 6, bw = 14, bh = 9;
    building(map, r, bx, by, bw, bh, { splits: 1, doors: 2, floor: GROUND.tile });
    rects.push([bx, by, bw, bh]);
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Snack shelf', 'Drinks cooler', 'Counter', 'Back shelf', 'Storage rack'], table, [2, 4]);
    for (const px of [cx - 6, cx - 2, cx + 2, cx + 6]) map.tiles[idx(map, px, 24)] = ROCK; // pumps
    roadUp(map, cx, 29, by + bh, 3);
    addNode(map, 'wreck', cx - 9, 27, { amt: 10, rot: 1.4 });
    addNode(map, 'wreck', cx + 9, 21, { amt: 10, rot: 0.1 });
    zs.push({ x: cx - 4, y: 22, dormant: true }, { x: cx + 7, y: 28, dormant: true }, { x: cx + 3, y: 10, dormant: true });
    for (const room of rooms) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true });
  } else if (type === 'pharmacy') {
    for (let y = 22; y < 30; y++) for (let x = 3; x < W - 3; x++) map.floor[idx(map, x, y)] = GROUND.asphalt;
    const bx = cx - 9, by = 6, bw = 18, bh = 15;
    building(map, r, bx, by, bw, bh, { splits: 1, doors: 1, floor: GROUND.tile });
    rects.push([bx, by, bw, bh]);
    // shelving rows in the shop
    for (let row = 0; row < 3; row++) for (let x = bx + 3; x < bx + bw - 3; x++) {
      const y = by + 8 + row * 2;
      if (y >= by + bh - 2) continue;
      if (x === cx || x === cx + 1) continue;
      map.tiles[idx(map, x, y)] = ROCK;
    }
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Shelf', 'Pharmacy counter', 'Back room cabinet', 'Medicine drawer'], table, [2, 4]);
    roadUp(map, cx, 29, by + bh, 3);
    for (const room of rooms) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true });
    zs.push({ x: cx - 6, y: 25, dormant: true }, { x: cx + 6, y: 26, dormant: true });
  } else if (type === 'police') {
    const bx = cx - 10, by = 5, bw = 20, bh = 17;
    building(map, r, bx, by, bw, bh, { splits: 4, doors: 1, floor: GROUND.tile });
    rects.push([bx, by, bw, bh]);
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Locker', 'Desk', 'Evidence shelf', 'Filing cabinet'], table, [1, 3]);
    // the armory: always a pistol and ammo in the deepest room
    const deep = rooms.slice().sort((a, b) => a.y0 - b.y0)[0];
    const ax = deep.x0, ay = deep.y0;
    if (map.tiles[idx(map, ax, ay)] === FLOOR && !map.nodes.some((q) => q.tx === ax && q.ty === ay)) addNode(map, 'container', ax, ay, { name: 'Armory cabinet', loot: [{ gear: 'pistol' }, { res: 'ammo', n: 10 }, { gear: rand(r) < 0.5 ? 'vest' : 'helmet' }], searched: false });
    for (let y = 26; y < 32; y++) for (let x = 4; x < W - 4; x++) map.floor[idx(map, x, y)] = GROUND.asphalt;
    roadUp(map, cx, 29, by + bh, 3);
    addNode(map, 'wreck', cx - 8, 28, { amt: 9, rot: 0 });
    addNode(map, 'wreck', cx + 8, 28, { amt: 9, rot: 0 });
    for (const room of rooms) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true, cop: true });
    zs.push({ x: cx - 5, y: 27, dormant: true, cop: true }, { x: cx + 4, y: 29, dormant: true, cop: true });
  } else if (type === 'farm') {
    const hx = 3, hy = 6, hw = 11, hh = 9;
    building(map, r, hx, hy, hw, hh, { splits: 2, doors: 1 });
    const bx = 19, by = 5, bw = 12, bh = 11;
    building(map, r, bx, by, bw, bh, { splits: 0, doors: 2, floor: GROUND.dirt, openDoors: true });
    rects.push([hx, hy, hw, hh], [bx, by, bw, bh]);
    furnish(map, r, roomsOf(map, hx, hy, hw, hh), ['Pantry', 'Wardrobe', 'Kitchen cupboard', 'Gun cabinet'], table, [1, 3]);
    furnish(map, r, roomsOf(map, bx, by, bw, bh), ['Tool rack', 'Feed bin', 'Barn crate'], [['wood', 4, 3, 5], ['scrap', 3, 1, 3], ['axe', 0.8], ['overalls', 0.6], ['veg', 3, 2, 4]], [3, 4]);
    // the crop field: harvestable vegetables
    for (let y = 19; y < 28; y++) for (let x = 4; x < 14; x++) {
      map.floor[idx(map, x, y)] = GROUND.soil;
      if (y % 2 === 0 && x % 2 === 0) addNode(map, 'crop', x, y, { amt: 2 });
    }
    roadUp(map, cx, 29, 16, 1, GROUND.dirt);
    zs.push({ x: 8, y: 22 }, { x: 11, y: 25 }, { x: 25, y: 10, dormant: true }, { x: 8, y: 10, dormant: true }, { x: 27, y: 22 });
  }
  else if (type === 'hospital') {
    for (let y = 28; y < 34; y++) for (let x = 3; x < W - 3; x++) map.floor[idx(map, x, y)] = GROUND.asphalt;
    const bx = cx - 13, by = 4, bw = 26, bh = 22;
    building(map, r, bx, by, bw, bh, { splits: 0, doors: 1, floor: GROUND.tile });
    // a central corridor from the front door, two wards each side with doors off it
    const wl = cx - 2, wr = cx + 2, mid = by + 10;
    const wallAt = (x, y) => { const k = idx(map, x, y); map.tiles[k] = WALL; map.hp[k] = 100; };
    for (let y = by + 1; y < by + bh - 1; y++) { wallAt(wl, y); wallAt(wr, y); }
    for (let x = bx + 1; x < wl; x++) wallAt(x, mid);
    for (let x = wr + 1; x < bx + bw - 1; x++) wallAt(x, mid);
    for (const [x, y] of [[wl, by + 5], [wr, by + 5], [wl, mid + 5], [wr, mid + 5]]) { map.tiles[idx(map, x, y)] = DOOR; map.hp[idx(map, x, y)] = 60; }
    map.tiles[idx(map, cx, by + bh - 1)] = DOOR;
    rects.push([bx, by, bw, bh]);
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Supply cabinet', 'Ward locker', 'Nurse station', 'Medicine cart', 'Bedside table'], table, [1, 3]);
    const deep = rooms.slice().sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)[0];
    const fx = deep.x1, fy = deep.y0;
    if (map.tiles[idx(map, fx, fy)] === FLOOR && !map.nodes.some((q) => q.tx === fx && q.ty === fy)) addNode(map, 'container', fx, fy, { name: 'Records cabinet', loot: [{ story: 'file' }, { res: 'medicine', n: 1 }], searched: false });
    hospitalProps(map, rooms);
    roadUp(map, cx, 29, by + bh, 3);
    addNode(map, 'wreck', cx - 9, 30, { amt: 9, rot: 0.1, color: '#e9e4d8' });
    for (const room of rooms) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true });
  } else if (type === 'quarantine') {
    // a fenced compound: the lab at the back holds patient zero
    for (let x = 3; x < W - 3; x++) { if (Math.abs(x - cx) > 1) { map.tiles[idx(map, x, 30)] = WALL; map.hp[idx(map, x, 30)] = 200; } }
    for (let y = 3; y < 31; y++) for (const x of [3, W - 4]) { map.tiles[idx(map, x, y)] = WALL; map.hp[idx(map, x, y)] = 200; }
    for (let y = 18; y < 30; y++) for (let x = 4; x < W - 4; x++) map.floor[idx(map, x, y)] = GROUND.asphalt;
    const bx = cx - 9, by = 5, bw = 18, bh = 12;
    building(map, r, bx, by, bw, bh, { splits: 3, doors: 1, floor: GROUND.tile });
    rects.push([3, 3, W - 6, 28]);
    const rooms = roomsOf(map, bx, by, bw, bh);
    furnish(map, r, rooms, ['Lab fridge', 'Equipment locker', 'Field desk'], table, [1, 2]);
    const deep = rooms.slice().sort((a, b) => a.y0 - b.y0)[0];
    map.zeroAt = { x: (deep.x0 + deep.x1) / 2 + 0.5, y: (deep.y0 + deep.y1) / 2 + 0.5 };
    roadUp(map, cx, 31, by + bh, 3);
    addNode(map, 'wreck', cx - 8, 22, { amt: 10, rot: 0, color: '#56603f' });
    addNode(map, 'wreck', cx + 8, 25, { amt: 10, rot: 0.2, color: '#56603f' });
    for (const room of rooms) if (room !== deep) zs.push({ x: (room.x0 + room.x1) / 2 + 0.5, y: (room.y0 + room.y1) / 2 + 0.5, dormant: true, cop: true });
    for (let i = 0; i < 4; i++) zs.push({ x: 6 + i * 6 + 0.5, y: 24.5, dormant: true, cop: true });
  } else if (type === 'relay') {
    // Varga's radio room at the foot of a mast: one room, chained from inside
    const bx = cx - 5, by = 9, bw = 10, bh = 8;
    building(map, r, bx, by, bw, bh, { splits: 0, doors: 1, floor: GROUND.tile });
    rects.push([bx, by, bw, bh]);
    furnish(map, r, roomsOf(map, bx, by, bw, bh), ['Supply locker', 'Medicine box'], table, [1, 2]);
    map.props = map.props || [];
    const dx = bx + bw / 2, dy = by + 1.6;
    map.props.push({ k: 'desk', x: dx, y: dy }, { k: 'monitor', x: dx + 0.6, y: dy - 0.3, side: 1 }, { k: 'chair', x: dx, y: dy + 0.9 }, { k: 'light', x: dx, y: by + bh / 2, r: 3.4 });
    map.indoorLights = true;
    map.vargaAt = { x: dx, y: dy + 0.95 };
    for (let y = by + 1; y < by + 4; y++) for (let x = bx + bw + 2; x < bx + bw + 4; x++) map.tiles[idx(map, x, y)] = ROCK; // the mast's footing
    roadUp(map, cx, 29, by + bh, 1, GROUND.dirt);
    addNode(map, 'wreck', cx - 6, 24, { amt: 7, rot: 0.6 });
  } else if (type === 'checkpoint') {
    for (let y = 14; y < 30; y++) for (let x = 4; x < W - 4; x++) map.floor[idx(map, x, y)] = GROUND.dirt;
    const tents = [[5, 6], [cx - 3, 4], [W - 12, 6], [6, 18]];
    tents.forEach(([tx, ty], i) => { building(map, r, tx, ty, 7, 6, { splits: 0, doors: 1, floor: GROUND.dirt }); rects.push([tx, ty, 7, 6]); furnish(map, r, roomsOf(map, tx, ty, 7, 6), i === 1 ? ['Officer\'s locker'] : ['Ammo crate', 'Footlocker'], table, [1, 2]); });
    const off = map.nodes.find((q) => q.kind === 'container' && q.name === 'Officer\'s locker');
    if (off) off.loot.unshift({ story: 'keycard' });
    for (let x = 6; x < W - 6; x += 3) if (Math.abs(x - cx) > 2) map.tiles[idx(map, x, 13)] = ROCK; // sandbags
    roadUp(map, cx, 29, 12, 3);
    addNode(map, 'wreck', cx + 7, 22, { amt: 10, rot: 1.5, color: '#56603f' });
    for (let i = 0; i < 6; i++) zs.push({ x: 6 + randInt(r, W - 12) + 0.5, y: 15 + randInt(r, 12) + 0.5, cop: true });
  }
  scatterTrees(map, r, sd, type === 'farm' ? 0.3 : 0.38, (x, y) => rects.some((q) => inRect(x, y, ...q)) || Math.abs(x - cx) < 3 || y > H - 4);
  // guarantee the doors can be reached from the road
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.tiles[idx(map, x, y)] === DOOR && !reachable(map, x, y + 1, cx, H - 2) && walkable(map, x, y + 1)) carve(map, r, x, y + 1, cx, H - 2);
  connectRooms(map);
  // top up to the place's zombie count with wanderers outside
  while (zs.length < P.zombies) zs.push({ x: 3 + randInt(r, W - 6) + 0.5, y: 4 + randInt(r, 26) + 0.5 });
  map.zstart = zs.slice(0, P.zombies + 2).filter((z) => walkable(map, Math.floor(z.x), Math.floor(z.y)));
  map.spawns = edgeSpawns(map, cx, H - 2, ['left', 'right', 'top'], 7);
  map.camp = { x: cx + 0.5, y: H - 2.5 };
  return map;
}

// rooms of a building: flood fill its open interior into regions split by walls
function roomsOf(map, x0, y0, bw, bh) {
  const seen = new Set();
  const rooms = [];
  for (let y = y0 + 1; y < y0 + bh - 1; y++) for (let x = x0 + 1; x < x0 + bw - 1; x++) {
    const k = idx(map, x, y);
    if (seen.has(k) || map.tiles[k] !== FLOOR) continue;
    const q = [[x, y]]; seen.add(k);
    let rx0 = x, ry0 = y, rx1 = x, ry1 = y;
    for (let i = 0; i < q.length; i++) {
      const [qx, qy] = q[i];
      rx0 = Math.min(rx0, qx); ry0 = Math.min(ry0, qy); rx1 = Math.max(rx1, qx); ry1 = Math.max(ry1, qy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = qx + dx, ny = qy + dy;
        if (nx <= x0 || ny <= y0 || nx >= x0 + bw - 1 || ny >= y0 + bh - 1) continue;
        const nk = idx(map, nx, ny);
        if (seen.has(nk) || map.tiles[nk] !== FLOOR) continue;
        seen.add(nk); q.push([nx, ny]);
      }
    }
    if (q.length >= 4) rooms.push({ x0: rx0, y0: ry0, x1: rx1, y1: ry1 });
  }
  return rooms;
}

// Hospital dressing (visual only, nothing blocks): wards get rows of beds along the side walls with
// IV stands and curtains; small rooms become offices. Beds are remembered for the cold open.
function hospitalProps(map, rooms) {
  map.props = map.props || []; map.wards = [];
  const T = (x, y) => (inside(map, x, y) ? map.tiles[idx(map, x, y)] : ROCK);
  const nearDoor = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => T(x + dx, y + dy) === DOOR);
  const used = (x, y) => map.nodes.some((n) => n.tx === x && n.ty === y);
  for (const rm of rooms) {
    const w = rm.x1 - rm.x0 + 1, h = rm.y1 - rm.y0 + 1;
    if (w <= 3 && h >= 6) {
      // the corridor: a nurses' station, a gurney or two, ceiling lights
      const mx = (rm.x0 + rm.x1) / 2 + 0.5;
      map.props.push({ k: 'station', x: mx, y: rm.y0 + 3 });
      map.props.push({ k: 'gurney', x: mx + 0.4, y: rm.y0 + 8, rot: 0.2 });
      for (let y = rm.y0 + 1; y <= rm.y1; y += 4) map.props.push({ k: 'light', x: mx, y: y + 0.5, r: 2.6 });
      continue;
    }
    if (w >= 5 && h >= 4) {
      map.props.push({ k: 'light', x: (rm.x0 + rm.x1) / 2 + 0.5, y: (rm.y0 + rm.y1) / 2 + 0.5, r: Math.max(w, h) * 0.55 });
      const beds = [];
      for (let y = rm.y0; y <= rm.y1; y++) for (const [x, side] of [[rm.x0, -1], [rm.x1, 1]]) {
        if ((y - rm.y0) % 2 || T(x + side, y) !== WALL || T(x, y) === DOOR || nearDoor(x, y) || used(x, y) || T(x, y) !== FLOOR) continue;
        map.props.push({ k: 'hbed', x: x + 0.5, y: y + 0.5, side, mess: hashCell(201, x, y) });
        beds.push([x, y]);
        if (hashCell(202, x, y) < 0.6 && y + 1 <= rm.y1) map.props.push({ k: 'iv', x: x + 0.5 - side * 0.05, y: y + 1.05, side });
        if (y - 1 >= rm.y0) map.props.push({ k: 'curtain', x: x + 0.5 - side * 0.1, y: y - 0.02, side, open: hashCell(203, x, y) });
        if (hashCell(204, x, y) < 0.3) map.props.push({ k: 'monitor', x: x + 0.5 + side * 0.15, y: y - 0.25 + 0.5, side });
      }
      if (beds.length) map.wards.push({ room: rm, beds });
      if (w >= 5 && hashCell(205, rm.x0, rm.y0) < 0.5) map.props.push({ k: 'cart', x: (rm.x0 + rm.x1) / 2 + 0.5, y: rm.y0 + 1.2 });
    } else {
      // office or store room: a desk and a chair, a fallen cabinet sometimes
      const x = rm.x0, y = rm.y0;
      if (!used(x, y)) { map.props.push({ k: 'desk', x: x + 0.9, y: y + 0.55 }); map.props.push({ k: 'chair', x: x + 0.9, y: y + 1.15, rot: hashCell(206, x, y) * 6 }); }
    }
  }
  // the car park: a few painted bays and an ambulance
  for (let x = 6; x < map.w - 6; x += 3) map.props.push({ k: 'bay', x, y: 31 });
  map.props.push({ k: 'ambulance', x: Math.floor(map.w / 2) + 7, y: 31.2 });
  map.indoorLights = true;
}

// Any sealed room with something in it gets a door into a room the road can reach.
function flood(map, sx, sy) {
  const seen = new Uint8Array(map.w * map.h);
  const q = [idx(map, sx, sy)]; seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % map.w, y = (k - x) / map.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!walkable(map, nx, ny)) continue;
      const nk = idx(map, nx, ny);
      if (!seen[nk]) { seen[nk] = 1; q.push(nk); }
    }
  }
  return seen;
}
function connectRooms(map) {
  for (let guard = 0; guard < 12; guard++) {
    const out = flood(map, map.exit.tx, map.exit.ty);
    const lost = map.nodes.find((n) => n.kind === 'container' && !out[idx(map, n.tx, n.ty)]);
    if (!lost) return;
    const room = flood(map, lost.tx, lost.ty);
    let done = false;
    for (let k = 0; k < room.length && !done; k++) {
      if (!room[k]) continue;
      const x = k % map.w, y = (k - x) / map.w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const wx = x + dx, wy = y + dy, ox = x + 2 * dx, oy = y + 2 * dy;
        if (!inside(map, ox, oy) || map.tiles[idx(map, wx, wy)] !== WALL) continue;
        if (!out[idx(map, ox, oy)]) continue;
        map.tiles[idx(map, wx, wy)] = DOOR; map.hp[idx(map, wx, wy)] = 90;
        done = true; break;
      }
    }
    if (!done) { lost.kind = 'junk'; lost.amt = 2; } // nowhere to put a door: leave it as scrap
  }
}
