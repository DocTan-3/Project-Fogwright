// Biome side objectives on operation maps (the map holds the places, this file makes them live):
//  - Dustlands: outposts (stand in the ring: scrap, a reinforcement, and a turret is dropped in) and derelict
//    turrets to repair. Both reuse src/sides.js.
//  - Hive Scar: a Brood Mouth (big spawner, only blasts close it) and pods (small spawners; hardened ones need
//    armor piercing 3+).
//  - Fungal Marsh: Spore Sacs, small spawners that bullets kill.
//  - Ash Flats: a crash site; hold the ring to salvage it (scrap and alloy).
//  - Basalt Rift: fire vents. Every few seconds each open vent throws a jet that hurts anyone nearby, bugs and
//    squad alike. A vent is a mouth: close it with a blast and its jets stop.

import { BIOME_RULES, BIOME_IDS, ENEMIES, OPS, SIDES_OP } from './config.js';
import { FLOOR } from './map.js';
import { makeRng, randInt } from './rng.js';
import { bfs } from './guards.js';
import { addDevice, dropLoot, dropScrap, explode, spawnEnemy } from './sim.js';
import { SIDES } from './sides.js';

export function setupBiomes(state, level) {
  const { map } = state;
  const r = makeRng(`biomeside:${state.seed}`);
  state.sides = { outposts: [], turrets: [], done: 0, dropIns: [] };
  const bio = { spawners: [], vents: [], salvage: [], total: 0 };
  state.biomes = bio;
  // structures from the map
  for (const sp of map.spawners || []) {
    spawnEnemy(state, sp.type, sp, 1, false);
    const e = state.enemies[state.enemies.length - 1];
    e.x = sp.x; e.y = sp.y; e.broodAt = ENEMIES[sp.type].brood ? randInt(r, ENEMIES[sp.type].brood.every) + 20 : 0; e.biomeSide = true;
    if (sp.type === 'vent') bio.vents.push({ id: e.id, x: sp.x, y: sp.y, next: 40 + randInt(r, BIOME_RULES.ventEvery), warned: false, closed: false });
    else bio.spawners.push({ id: e.id, type: sp.type, x: sp.x, y: sp.y });
    bio.total++;
  }
  for (const s of map.salvage || []) { bio.salvage.push({ x: s.x, y: s.y, r: BIOME_RULES.salvage.radius, progress: 0, done: false }); bio.total++; }
  // Dustlands outposts and derelict turrets, on open ground the squad can reach
  const lv = SIDES_OP[level] || SIDES_OP[1];
  const dist = bfs(map, Math.floor(map.drop.x), Math.floor(map.drop.y));
  const open = [];
  for (let k = 0; k < dist.length; k++) if (dist[k] > 0 && map.biome[k] === 0) open.push(k);
  const clear = (k, rad) => {
    const x = k % map.w, y = (k - x) / map.w;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (map.tiles[(y + dy) * map.w + x + dx] !== FLOOR) return false;
    return true;
  };
  const taken = [map.drop, map.extract, ...map.objectives, ...(map.spawners || []), ...(map.salvage || []), ...(map.setPieces || [])];
  const place = (minD, rad, apart, count, make) => {
    for (let t = 0, n = 0; t < 3000 && n < count && open.length; t++) {
      const k = open[randInt(r, open.length)];
      const x = (k % map.w) + 0.5, y = Math.floor(k / map.w) + 0.5;
      if (Math.hypot(x - map.drop.x, y - map.drop.y) < minD || !clear(k, rad) || taken.some((q) => Math.hypot(q.x - x, q.y - y) < apart)) continue;
      taken.push({ x, y }); make(x, y); n++;
    }
  };
  place(18, 3, 16, lv.outposts, (x, y) => { state.sides.outposts.push({ id: state.nextId++, x, y, r: SIDES.outpostRadius, progress: 0, done: false }); bio.total++; });
  place(10, 1, 10, lv.turrets, (x, y) => {
    addDevice(state, 'turret', Math.floor(x), Math.floor(y), 0);
    const d = state.devices[state.devices.length - 1];
    d.dormant = true; d.hp = Math.round(d.maxHp * 0.5); d.repair = 0; d.repairBy = 0;
    state.sides.turrets.push(d.id); bio.total++;
  });
}

// a spawner structure died
export function onBiomeKill(state, e) {
  const bio = state.biomes;
  if (!bio || !e.biomeSide) return;
  const v = bio.vents.find((q) => q.id === e.id);
  if (v) v.closed = true;
  state.sides.done++;
  state.events.push({ type: 'side_done', what: v ? 'vent' : e.type, x: e.x, y: e.y });
}

export function updateBiomes(state) {
  const bio = state.biomes;
  if (!bio) return;
  const t = state.tick;
  for (const v of bio.vents) {
    if (v.closed) continue;
    if (!v.warned && t >= v.next - BIOME_RULES.ventWarn) { v.warned = true; state.events.push({ type: 'vent_warn', x: v.x, y: v.y }); }
    if (t >= v.next) {
      v.next = t + BIOME_RULES.ventEvery; v.warned = false; v.last = t;
      explode(state, v.x, v.y, BIOME_RULES.ventRadius, BIOME_RULES.ventDmg, 0, 'vent', true, 1);
      state.events.push({ type: 'vent_jet', x: v.x, y: v.y, r: BIOME_RULES.ventRadius });
    }
  }
  for (const s of bio.salvage) {
    if (s.done) continue;
    const inside = state.players.some((p) => p.alive && (p.x - s.x) ** 2 + (p.y - s.y) ** 2 <= s.r * s.r);
    if (inside) s.progress++; else s.progress = Math.max(0, s.progress - 2);
    if (s.progress >= BIOME_RULES.salvage.need) {
      s.done = true;
      dropScrap(state, s.x + 1, s.y - 1, BIOME_RULES.salvage.scrap);
      dropLoot(state, s.x - 1, s.y - 1, 'alloy', 6);
      state.sides.done++;
      state.events.push({ type: 'side_done', what: 'salvage', x: s.x, y: s.y });
    }
  }
}
