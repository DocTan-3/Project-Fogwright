// The dead. Three states: dormant (standing in a building until something wakes them), wander
// (drifting, by day) and hunt (following the map's flow field toward the colonists, or at night
// toward the camp itself when nobody is home). Walls and doors on the way get smashed.

import { TICK_RATE, ZOMBIE, STRUCTS } from './config.js';
import { rand, randInt } from './rng.js';
import { FLOOR, WALL, DOOR, idx, walkable, inside, clearLine } from './map.js';
import { computeFlowTo, flowStep } from './pathing.js';
import { isNight, visionRadius, hurtColonist, zombieSpeed, moveToward, structAt, log, bumpMap, fogOf } from './core.js';

export function spawnZombie(state, mapId, x, y, opts = {}) {
  const z = {
    id: state.nextId++, map: mapId, x, y, fx: 0, fy: 1,
    hp: opts.hp ?? ZOMBIE.hp, maxHp: opts.hp ?? ZOMBIE.hp,
    state: opts.state ?? 'wander', cd: 0, speed: opts.speed ?? (0.9 + rand(state.rng) * 0.2),
    kind: opts.kind ?? 'walker', name: opts.name, color: opts.color, armor: opts.armor ?? 0,
    wx: x, wy: y, wanderAt: 0,
  };
  state.zombies.push(z);
  return z;
}

function flowFor(state, mapId) {
  const cache = state._flow || (state._flow = {});
  const map = state.maps[mapId];
  const f = cache[mapId];
  if (f && state.tick - f.tick < 30 && f.ver === (map.ver || 0)) return f;
  const src = [];
  for (const c of state.colonists) if (!c.dead && c.map === mapId) src.push(idx(map, Math.floor(c.x), Math.floor(c.y)));
  let target = 'colonists';
  if (!src.length && mapId === 'camp') {
    // nobody home: the dead go for whatever the camp has built
    for (const s of map.structs) if (s.built && !STRUCTS[s.kind].tile && s.kind !== 'stockpile') src.push(idx(map, s.tx, s.ty));
    target = 'camp';
  }
  const dist = src.length ? computeFlowTo(map, src) : null;
  cache[mapId] = { tick: state.tick, ver: map.ver || 0, dist, target };
  return cache[mapId];
}

export function hitWall(state, map, tx, ty, dmg) {
  const k = idx(map, tx, ty);
  const t = map.tiles[k];
  if (t !== WALL && t !== DOOR) return;
  if (map.hp[k] === undefined) map.hp[k] = 120;
  map.hp[k] -= dmg;
  if (map.hp[k] <= 0) {
    map.tiles[k] = FLOOR;
    delete map.hp[k];
    const s = structAt(map, tx, ty);
    // a broken wall stays planned: survivors rebuild it when they can
    if (s && map.id === 'camp') { s.built = false; s.delivered = false; s.progress = 0; s.broken = true; } else if (s) map.structs.splice(map.structs.indexOf(s), 1);
    bumpMap(map);
    state.events.push({ type: 'wallBroken', map: map.id, x: tx + 0.5, y: ty + 0.5 });
    if (map.id === 'camp' && s) log(state, `The dead broke through a ${STRUCTS[s.kind].name.toLowerCase()}!`, 'bad', 'camp');
  }
}

export function updateZombies(state) {
  const night = isNight(state);
  const step = 1 / TICK_RATE;
  const byMap = {};
  for (const z of state.zombies) if (!z.dead) (byMap[z.map] ||= []).push(z);
  for (const [mapId, list] of Object.entries(byMap)) {
    const map = state.maps[mapId];
    const cols = state.colonists.filter((c) => !c.dead && c.map === mapId);
    const noises = state.noises.filter((n) => n.map === mapId);
    const sight = night ? 9 : 6 - fogOf(state) * 2;
    const flow = list.some((z) => z.state === 'hunt') ? flowFor(state, mapId) : null;
    for (const z of list) {
      z.cd = Math.max(0, z.cd - step);
      // nearest colonist
      let near = null, nd = Infinity;
      for (const c of cols) { const d = Math.hypot(c.x - z.x, c.y - z.y); if (d < nd) { nd = d; near = c; } }
      // waking and noticing
      if (z.state !== 'hunt') {
        const wakeR = z.state === 'dormant' ? 3.5 : sight;
        let notice = near && nd < wakeR && clearLine(map, z.x, z.y, near.x, near.y);
        for (const n of noises) if ((n.x - z.x) ** 2 + (n.y - z.y) ** 2 < n.r * n.r) notice = true;
        if (night && z.state === 'wander' && (cols.length || mapId === 'camp')) notice = true;
        if (z.hitAt && state.tick - z.hitAt < 5) notice = true;
        if (notice) z.state = 'hunt';
      } else if (!night && (!near || nd > 16) && rand(state.rng) < 0.002) {
        z.state = 'wander'; // lost interest in daylight
      }
      if (z.state === 'dormant') continue;

      // attack a colonist in reach
      if (near && nd <= ZOMBIE.range) {
        z.fx = (near.x - z.x) / (nd || 1); z.fy = (near.y - z.y) / (nd || 1);
        if (z.cd <= 0) {
          z.cd = ZOMBIE.cd;
          state.events.push({ type: 'swipe', id: z.id, map: mapId, x: z.x, y: z.y });
          if (rand(state.rng) < 0.65) hurtColonist(state, near, z.kind === 'zero' ? 13 : ZOMBIE.dmg * (z.kind === 'turned' ? 1.2 : 1), z);
        }
        continue;
      }
      const speed = zombieSpeed(state, z);
      if (z.state === 'wander') {
        if (state.tick >= z.wanderAt || Math.hypot(z.wx - z.x, z.wy - z.y) < 0.2) {
          const tx = Math.floor(z.x) + randInt(state.rng, 9) - 4, ty = Math.floor(z.y) + randInt(state.rng, 9) - 4;
          if (walkable(map, tx, ty) && clearLine(map, z.x, z.y, tx + 0.5, ty + 0.5)) { z.wx = tx + 0.5; z.wy = ty + 0.5; }
          z.wanderAt = state.tick + TICK_RATE * (3 + randInt(state.rng, 6));
        }
        moveToward(z, z.wx, z.wy, speed);
      } else if (flow && flow.dist) {
        // close enough to see a colonist straight ahead: go for them directly
        if (near && nd < 2.5 && clearLine(map, z.x, z.y, near.x, near.y)) {
          moveToward(z, near.x, near.y, speed);
        } else {
          const s = flowStep(map, flow.dist, z.x, z.y);
          if (s) {
            const t = map.tiles[idx(map, s.tx, s.ty)];
            if (t === WALL || t === DOOR) {
              z.fx = s.x - z.x; z.fy = s.y - z.y;
              const l = Math.hypot(z.fx, z.fy) || 1; z.fx /= l; z.fy /= l;
              if (z.cd <= 0) {
                z.cd = 1;
                hitWall(state, map, s.tx, s.ty, ZOMBIE.wallDps);
                state.events.push({ type: 'bash', map: mapId, x: s.x, y: s.y });
                state.noises.push({ map: mapId, x: s.x, y: s.y, r: 9, until: state.tick + TICK_RATE, bash: true });
              }
            } else moveToward(z, s.x, s.y, speed);
          } else if (flow.target === 'camp') {
            const tx = Math.floor(z.x), ty = Math.floor(z.y);
            const st = map.structs.find((q) => q.built && Math.abs(q.tx - tx) <= 1 && Math.abs(q.ty - ty) <= 1 && !STRUCTS[q.kind].tile && q.kind !== 'stockpile');
            if (st && z.cd <= 0) {
              z.cd = 1; st.hp -= ZOMBIE.wallDps;
              state.events.push({ type: 'bash', map: mapId, x: st.tx + 0.5, y: st.ty + 0.5 });
              if (st.hp <= 0) {
                map.structs.splice(map.structs.indexOf(st), 1); bumpMap(map);
                log(state, `The dead wrecked the ${STRUCTS[st.kind].name.toLowerCase()} while nobody was home.`, 'bad', 'camp');
              }
            }
          } else if (near) moveToward(z, near.x, near.y, speed);
        }
      }
    }
    // keep the crowd from stacking on one spot
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 < 0.36 && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = (0.6 - d) * 0.25;
        const nx = dx / d, ny = dy / d;
        if (walkable(map, Math.floor(a.x - nx * push), Math.floor(a.y - ny * push))) { a.x -= nx * push; a.y -= ny * push; }
        if (walkable(map, Math.floor(b.x + nx * push), Math.floor(b.y + ny * push))) { b.x += nx * push; b.y += ny * push; }
      }
    }
  }
  // corpses fade after a while
  if (state.tick % 200 === 0) state.zombies = state.zombies.filter((z) => !z.dead || state.tick - z.diedAt < TICK_RATE * 120);
}

export function hurtZombie(state, z, dmg, by) {
  if (z.dead) return;
  z.hp -= dmg * (1 - (z.armor || 0));
  z.hitAt = state.tick;
  z.state = 'hunt';
  state.events.push({ type: 'hit', map: z.map, x: z.x, y: z.y });
  if (z.hp <= 0) {
    z.dead = true; z.diedAt = state.tick;
    state.stats.kills++;
    if (by) by.kills = (by.kills || 0) + 1;
    state.events.push({ type: 'zkill', map: z.map, x: z.x, y: z.y });
    if (z.kind === 'zero') {
      const m = state.maps[z.map];
      m.nodes.push({ id: m.nextId++, kind: 'body', tx: Math.floor(z.x), ty: Math.floor(z.y), x: z.x, y: z.y, name: 'Patient zero', loot: [{ story: 'blood' }], searched: false, color: '#d9d4c7' });
      log(state, 'Patient zero is down. Someone needs to get to the body.', 'good', z.map);
    }
  }
}
