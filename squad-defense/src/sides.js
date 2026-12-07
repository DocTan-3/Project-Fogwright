// Hold the base: optional side objectives on the larger defence maps (difficulty 2 and 3).
//  - Outposts: stand in the ring for a while to take it. Reward: scrap, a reinforcement, XP.
//  - Derelict turrets: old Picket Guns that stay dark until someone repairs them (press E beside one
//    and stay put for a few seconds). Once repaired they shoot bugs like any turret and keep helping
//    defend the base. Reward: XP, and the gun itself.
// Placement queries the map after generation (open ground reachable from the base, away from rock).

import { OPS, TICK_RATE } from './config.js';
import { FLOOR } from './map.js';
import { makeRng, randInt } from './rng.js';
import { bfs } from './guards.js';
import { addDevice, dropScrap } from './sim.js';

export const SIDES = {
  outpostRadius: 3.2,
  outpostTicks: 12 * TICK_RATE, // total standing time to take one
  outpostDecay: 2, // progress lost per tick when nobody stands in it
  repairTicks: 3 * TICK_RATE,
  repairReach: 2.4,
  outpostScrap: 60,
};

export function setupSides(state, lv) {
  state.sides = { outposts: [], turrets: [], done: 0 };
  const { map } = state;
  const r = makeRng(`sides:${state.seed}`);
  const dist = bfs(map, Math.floor(map.base.x), Math.floor(map.base.y));
  const open = [];
  for (let k = 0; k < dist.length; k++) if (dist[k] > 0) open.push(k);
  const clear = (k, rad) => {
    const x = k % map.w, y = (k - x) / map.w;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (map.tiles[(y + dy) * map.w + x + dx] !== FLOOR) return false;
    return true;
  };
  const taken = [map.extract, ...map.spawns, map.base];
  const place = (minD, maxD, rad, apart, count, make) => {
    for (let t = 0, n = 0; t < 3000 && n < count; t++) {
      const k = open[randInt(r, open.length)];
      const x = (k % map.w) + 0.5, y = Math.floor(k / map.w) + 0.5;
      const d = Math.hypot(x - map.base.x, y - map.base.y);
      if (d < minD || d > maxD || !clear(k, rad) || taken.some((q) => Math.hypot(q.x - x, q.y - y) < apart)) continue;
      if (map.spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 10)) continue;
      taken.push({ x, y }); make(x, y); n++;
    }
  };
  // old emplacements that still work, close to the base (they come with the easier difficulties)
  place(4.5, 8, 1, 4, lv.ready ?? 0, (x, y) => {
    addDevice(state, 'turret', Math.floor(x), Math.floor(y), 0);
  });
  const reach = Math.min(map.w, map.h) / 2 - 4;
  place(14, reach + 8, 3, 14, lv.outposts, (x, y) => state.sides.outposts.push({ id: state.nextId++, x, y, r: SIDES.outpostRadius, progress: 0, done: false }));
  place(7, reach, 1, 8, lv.turrets, (x, y) => {
    addDevice(state, 'turret', Math.floor(x), Math.floor(y), 0);
    const d = state.devices[state.devices.length - 1];
    d.dormant = true; d.hp = Math.round(d.maxHp * 0.5); d.repair = 0; d.repairBy = 0;
    state.sides.turrets.push(d.id);
  });
}

// A taken outpost gets an outpost turret dropped in at its centre. Later the ship's Barracks will also
// drop a few soldiers in here: that is what state.sides.dropIns is for (a list the carrier fills; empty now).
export function deployOutpost(state, o) {
  const spots = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (const [dx, dy] of spots) {
    const tx = Math.floor(o.x) + dx, ty = Math.floor(o.y) + dy;
    if (state.map.tiles[ty * state.map.w + tx] !== FLOOR) continue;
    if (state.devices.some((d) => !d.dead && d.tx === tx && d.ty === ty)) continue;
    addDevice(state, 'turret', tx, ty, 0);
    o.turretId = state.devices[state.devices.length - 1].id;
    state.events.push({ type: 'drop', x: tx + 0.5, y: ty + 0.5 });
    break;
  }
  (state.sides.dropIns ||= []).push({ outpost: o.id, soldiers: 0 }); // hook: Barracks troopers, none yet
}

export function startRepair(state, p) {
  if (!state.sides) return false;
  for (const id of state.sides.turrets) {
    const d = state.devices.find((q) => q.id === id);
    if (!d || d.dead || !d.dormant || d.repairBy) continue;
    if ((d.x - p.x) ** 2 + (d.y - p.y) ** 2 <= SIDES.repairReach ** 2) {
      d.repairBy = p.id; d.repair = 0;
      state.events.push({ type: 'repair_start', id: p.id, x: d.x, y: d.y });
      return true;
    }
  }
  return false;
}

function finish(state, x, y, what) {
  state.sides.done++;
  state.events.push({ type: 'side_done', what, x, y });
}

export function updateSides(state) {
  const s = state.sides;
  if (!s) return;
  for (const o of s.outposts) {
    if (o.done) continue;
    const inside = state.players.some((p) => p.alive && (p.x - o.x) ** 2 + (p.y - o.y) ** 2 <= o.r * o.r);
    if (inside) o.progress++; else o.progress = Math.max(0, o.progress - SIDES.outpostDecay);
    if (o.progress >= SIDES.outpostTicks) {
      o.done = true; o.progress = SIDES.outpostTicks;
      state.reinforcements += 1;
      dropScrap(state, o.x + 1, o.y - 1, SIDES.outpostScrap);
      deployOutpost(state, o);
      finish(state, o.x, o.y, 'outpost');
    }
  }
  for (const id of s.turrets) {
    const d = state.devices.find((q) => q.id === id);
    if (!d || d.dead || !d.dormant || !d.repairBy) continue;
    const p = state.players[d.repairBy - 1];
    if (!p || !p.alive || (d.x - p.x) ** 2 + (d.y - p.y) ** 2 > (SIDES.repairReach + 0.6) ** 2) { d.repairBy = 0; d.repair = 0; continue; }
    d.repair++;
    if (d.repair >= SIDES.repairTicks) {
      d.dormant = false; d.repairBy = 0; d.hp = d.maxHp;
      finish(state, d.x, d.y, 'turret');
    }
  }
}
