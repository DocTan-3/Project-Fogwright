// Static guard packs and slow patrols (operations). Placed once when the mission is made, from the
// seed alone, so the same map always holds the same hives. Bugs that have not noticed the squad
// stay put (guards) or walk a loop (patrols). They notice a player who comes close in plain sight,
// or any noise within hearing range: shots, blasts and footsteps (see addNoise in sim.js). When one
// wakes, its pack wakes with it and hunts the squad like any other bug. Quiet play and light armor
// can slip past; loud play wakes the whole neighbourhood.

import { ENEMIES, OPS, TICK_RATE, swapForLevel } from './config.js';
import { FLOOR, solidAt, walkClear } from './map.js';
import { makeRng, rand, randInt, randWeighted } from './rng.js';

export const GUARDS = {
  packs: 16, // default; the difficulty level sets the real number. static packs scattered over the map (more near objectives, on top of this)
  objectivePacks: 1, // an extra pack around every objective
  patrols: 5,
  minFromDrop: 24, // no pack closer than this to the drop
  sight: 8, // tiles; plain sight
  sightNear: 3, // tiles; noticed even without a clear line (footsteps behind a corner)
  patrolSpeed: 0.45, // fraction of the bug's own speed
  hearing: 0.8, // share of a noise's radius a sleeping bug can hear
  mix: (level = 2) => [['skitter', 4], ['warrior', 4], ['spitter', 1.5], ...(level >= 2 ? [['ravager', 0.5]] : []), ...(level >= 3 ? [['stalker', 1]] : []), ...(level >= 4 ? [['bulwark', 0.3 + 0.2 * (level - 4)]] : [])],
};

export function bfs(map, sx, sy) {
  const { w, h, tiles } = map;
  const dist = new Int32Array(w * h).fill(-1);
  const q = [sy * w + sx]; dist[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % w, y = (k - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
      const nk = ny * w + nx;
      if (dist[nk] >= 0 || tiles[nk] !== FLOOR) continue;
      dist[nk] = dist[k] + 1; q.push(nk);
    }
  }
  return dist;
}

export function placeGuards(state, spawnFn, scale) {
  const { map } = state;
  const r = makeRng(`guards:${state.seed}`);
  const dist = bfs(map, Math.floor(map.drop.x), Math.floor(map.drop.y));
  const open = [];
  for (let k = 0; k < dist.length; k++) if (dist[k] > 0) open.push(k);
  const toXY = (k) => ({ x: (k % map.w) + 0.5, y: Math.floor(k / map.w) + 0.5 });
  const clear = (k, rad) => {
    const x = k % map.w, y = (k - x) / map.w;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (map.tiles[(y + dy) * map.w + x + dx] !== FLOOR) return false;
    return true;
  };
  const offRamp = (p) => !(map.ramps || []).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 4);
  const taken = [];
  const farFromPacks = (p, d) => taken.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= d);
  const awayFromKey = (p) => Math.hypot(p.x - map.drop.x, p.y - map.drop.y) >= GUARDS.minFromDrop && Math.hypot(p.x - map.extract.x, p.y - map.extract.y) >= 9;
  const packs = [], patrols = [];
  let nextPack = 1;

  const spawnPack = (p, size, patrol) => {
    const id = nextPack++;
    const pack = { id, x: p.x, y: p.y, size, patrol: !!patrol };
    for (let i = 0; i < size; i++) {
      const type = swapForLevel(randWeighted(r, GUARDS.mix(state.level)), state.level, () => rand(r));
      spawnFn(state, type, p, 1, false);
      const e = state.enemies[state.enemies.length - 1];
      e.ai = { mode: patrol ? 'patrol' : 'idle', pack: id, hx: p.x, hy: p.y, route: patrol ? patrol : null, ri: 0 };
    }
    packs.push(pack);
    return pack;
  };
  const sizeFor = () => Math.max(2, Math.round((3 + randInt(r, 4)) * Math.sqrt(Math.max(0.6, scale))));

  // objective packs: close to each objective, never on top of it
  for (const o of map.objectives) {
    for (let n = 0; n < GUARDS.objectivePacks; n++) {
      for (let t = 0; t < 80; t++) {
        const k = open[randInt(r, open.length)], p = toXY(k);
        const d = Math.hypot(p.x - o.x, p.y - o.y);
        if (d < 6 || d > 11 || !clear(k, 1) || !offRamp(p) || !farFromPacks(p, 6)) continue;
        taken.push(p); spawnPack(p, sizeFor() + 1); break;
      }
    }
  }
  // scattered packs
  for (let t = 0, n = 0; t < 1500 && n < OPS.levels[state.level].packs; t++) {
    const k = open[randInt(r, open.length)], p = toXY(k);
    if (!awayFromKey(p) || !clear(k, 1) || !offRamp(p) || !farFromPacks(p, 12)) continue;
    taken.push(p); spawnPack(p, sizeFor()); n++;
  }
  // patrols: a loop of three or four waypoints within about 18 tiles of the start
  for (let t = 0, n = 0; t < 800 && n < OPS.levels[state.level].patrols; t++) {
    const k = open[randInt(r, open.length)], p = toXY(k);
    if (!awayFromKey(p) || !clear(k, 1) || !offRamp(p)) continue;
    const route = [p];
    for (let g = 0; g < 60 && route.length < 4; g++) {
      const q = toXY(open[randInt(r, open.length)]);
      const dd = Math.hypot(q.x - p.x, q.y - p.y);
      if (dd < 8 || dd > 18 || !walkClear(map, route[route.length - 1].x, route[route.length - 1].y, q.x, q.y) || !offRamp(q) || !clear(Math.floor(q.y) * map.w + Math.floor(q.x), 1)) continue;
      route.push(q);
    }
    // every leg (including the closing one) must be walkable, not cut across cliffs
    if (route.length < 3 || !route.every((q, i) => walkClear(map, q.x, q.y, route[(i + 1) % route.length].x, route[(i + 1) % route.length].y))) continue;
    spawnPack(p, 2 + randInt(r, 3), route); n++;
  }
  state.op.packs = packs;
}

// A hunting guard that has lost the squad (nobody within 24 tiles for 12 s) walks back to guard its spot.
export function maybeStandDown(state, e) {
  const ai = e.ai;
  if (!ai || ai.mode !== 'hunt') return false;
  const near = state.players.some((p) => p.alive && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 <= 24 * 24);
  if (near) { ai.lostAt = 0; return false; }
  if (!ai.lostAt) ai.lostAt = state.tick;
  if (state.tick - ai.lostAt < TICK_RATE * 12) return false;
  ai.mode = ai.route ? 'patrol' : 'idle'; ai.lostAt = 0;
  e.x = ai.hx; e.y = ai.hy; // simplest return trip: it was never seen leaving
  e.hp = e.maxHp; e.lastHit = 0;
  return true;
}

// Called for every bug that has not noticed the squad. Returns true while it stays unaware.
export function updateUnaware(state, e, def, speed, ctx) {
  const ai = e.ai;
  const hear = (() => {
    if (!state.noises) return false;
    for (const n of state.noises) { const dx = n.x - e.x, dy = n.y - e.y; if (dx * dx + dy * dy <= (n.r * GUARDS.hearing) ** 2) return true; }
    return false;
  })();
  let saw = false;
  for (const p of state.players) {
    if (!p.alive) continue;
    const d2 = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (d2 <= GUARDS.sightNear ** 2 || (d2 <= GUARDS.sight ** 2 && ctx.los(state, e, p))) { saw = true; break; }
  }
  if (hear || saw || e.lastHit > 0 || e.hp < e.maxHp) { wakePack(state, e, hear && !saw ? 'noise' : 'sight'); return false; }
  if (ai.mode === 'patrol') {
    const wp = ai.route[ai.ri];
    const dx = wp.x - e.x, dy = wp.y - e.y, l = Math.hypot(dx, dy);
    if (l < 0.8) { ai.ri = (ai.ri + 1) % ai.route.length; return true; }
    ctx.move(state, e, (dx / l) * speed * GUARDS.patrolSpeed, (dy / l) * speed * GUARDS.patrolSpeed);
    if (state.tick - (e.chkT ?? 0) < 2 && e.calmUntil > state.tick) ai.ri = (ai.ri + 1) % ai.route.length;
  }
  return true;
}

export function wakePack(state, e, why) {
  const ai = e.ai;
  if (!ai) return;
  ai.mode = 'hunt';
  let woke = 1;
  for (const q of state.enemies) {
    if (q === e || q.dead || !q.ai || q.ai.mode === 'hunt') continue;
    if (q.ai.pack === ai.pack) { q.ai.mode = 'hunt'; woke++; }
  }
  state.events.push({ type: 'alert', x: e.x, y: e.y, why, n: woke });
}
