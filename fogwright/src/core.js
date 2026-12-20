// Shared simulation helpers: time of day, the Fog, light and vision, noise, logging, walking along
// flow fields, and damage. Pure functions of the state (seeded RNG inside it, no clocks).

import { TICK_RATE, HOUR, DAY, START_HOUR, FOG, NIGHT, VISION, STRUCTS, GEAR, UNARMED, COMBAT, TRAITS, ZOMBIE, PLACES, CAMP_POS, PARTS as BODY, ILLS } from './config.js';
import { rand, randWeighted } from './rng.js';
import { FLOOR, WALL, DOOR, idx, walkable, clearLine, inside } from './map.js';
import { distanceToMany, flowStep } from './pathing.js';

// ---- Time and the Fog ----------------------------------------------------------------------

export const hourOf = (state) => ((START_HOUR + state.tick / HOUR) % 24);
export const dayOf = (state) => Math.floor((START_HOUR * HOUR + state.tick) / DAY) + 1;
export function isNight(state) { const h = hourOf(state); return h >= NIGHT.start || h < NIGHT.end; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function fogAt(hour) {
  const up = smooth(FOG.rollIn[0], FOG.rollIn[1], hour);
  const down = 1 - smooth(FOG.rollOut[0], FOG.rollOut[1], hour);
  const f = hour >= 12 ? up : down;
  return FOG.day + (FOG.night - FOG.day) * f;
}
export const fogOf = (state) => fogAt(hourOf(state));
export function darkness(hour) { // 0 day .. 1 deep night, for drawing
  const dusk = smooth(18, 21, hour), dawn = 1 - smooth(4.5, 7, hour);
  return hour >= 12 ? dusk : dawn;
}

// ---- Logging and events ----------------------------------------------------------------------

export function log(state, text, kind = 'info', map = null) {
  state.log.push({ t: state.tick, text, kind, map });
  if (state.log.length > 60) state.log.shift();
  state.events.push({ type: 'log', text, kind, map });
}

export function addNoise(state, mapId, x, y, r) {
  state.noises.push({ map: mapId, x, y, r, until: state.tick + TICK_RATE * 2 });
}

// ---- Maps and structures ----------------------------------------------------------------------

export function structAt(map, tx, ty) {
  for (const s of map.structs) if (s.tx === tx && s.ty === ty) return s;
  return null;
}
export function nodeAt(map, tx, ty) {
  for (const n of map.nodes) if (n.tx === tx && n.ty === ty) return n;
  return null;
}
export function stockpile(map) { return map.structs.find((s) => s.kind === 'stockpile'); }
export function lights(map) {
  const out = [];
  for (const s of map.structs) {
    if (!s.built) continue;
    if (s.kind === 'campfire' && s.fuel > 0) out.push({ x: s.tx + 0.5, y: s.ty + 0.5, r: VISION.fireLight * (0.75 + 0.25 * Math.min(1, s.fuel * 2)), fire: true });
    if (s.kind === 'torch') out.push({ x: s.tx + 0.5, y: s.ty + 0.5, r: VISION.torchLight });
  }
  return out;
}
export function litAt(map, x, y) {
  for (const l of lights(map)) if ((l.x - x) ** 2 + (l.y - y) ** 2 <= l.r * l.r) return true;
  return false;
}
export function placeHours(from, to) {
  const a = from === 'camp' ? CAMP_POS : PLACES[from], b = to === 'camp' ? CAMP_POS : PLACES[to];
  if (from === 'camp') return PLACES[to].hours;
  if (to === 'camp') return PLACES[from].hours;
  return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 18));
}
export function bumpMap(map) { map.ver = (map.ver || 0) + 1; }

// ---- Vision (after Squad Defense's vision.js: a circle around each colonist, blocked by walls) ---

export function visionRadius(state) {
  const f = fogOf(state);
  return VISION.day + (VISION.night - VISION.day) * f;
}

export function colonistSees(state, c, x, y, r = visionRadius(state)) {
  if (c.dead || c.asleep) return false;
  const d2 = (x - c.x) ** 2 + (y - c.y) ** 2;
  if (d2 > r * r) return false;
  return clearLine(state.maps[c.map], c.x, c.y, x, y);
}

// Can the camp (anyone on this map, or a light) see this point? Shared vision on a map.
export function mapSees(state, mapId, x, y) {
  const map = state.maps[mapId];
  const r = visionRadius(state);
  for (const c of state.colonists) if (c.map === mapId && colonistSees(state, c, x, y, r)) return true;
  if (litAt(map, x, y)) return true;
  return false;
}

export function visibleZombies(state, mapId) {
  const c = state._vis || (state._vis = {});
  if (c[mapId] && c[mapId].tick === state.tick) return c[mapId].ids;
  const ids = new Set();
  for (const z of state.zombies) if (!z.dead && z.map === mapId && mapSees(state, mapId, z.x, z.y)) ids.add(z.id);
  c[mapId] = { tick: state.tick, ids };
  return ids;
}

// ---- Walking --------------------------------------------------------------------------------

export const colonistBlocked = (map) => (k) => !walkable(map, k % map.w, (k - (k % map.w)) / map.w);

// walk ent toward the nearest of goal tiles on its map. Returns true once standing in a goal tile.
export function walkTo(state, ent, goals, speed) {
  const map = state.maps[ent.map];
  const key = ent.map + ':' + (map.ver || 0) + ':' + goals.map((g) => g.tx + ',' + g.ty).join(';');
  if (ent._pathKey !== key || !ent._dist) {
    const src = goals.filter((g) => walkable(map, g.tx, g.ty)).map((g) => idx(map, g.tx, g.ty));
    if (!src.length) return null; // nowhere to stand
    ent._dist = distanceToMany(map, src, colonistBlocked(map));
    ent._pathKey = key;
  }
  const tx = Math.floor(ent.x), ty = Math.floor(ent.y);
  const here = inside(map, tx, ty) ? ent._dist[idx(map, tx, ty)] : Infinity;
  if (here === 0) {
    // settle to the tile centre
    moveToward(ent, tx + 0.5, ty + 0.5, speed);
    return true;
  }
  if (!(here < Infinity) && walkable(map, tx, ty)) return null; // unreachable
  const s = flowStep(map, ent._dist, ent.x, ent.y);
  if (!s) return null;
  moveToward(ent, s.x, s.y, speed);
  return false;
}

export function moveToward(ent, x, y, speed) {
  const dx = x - ent.x, dy = y - ent.y;
  const d = Math.hypot(dx, dy);
  const step = speed / TICK_RATE;
  if (d > 0.001) { ent.fx = dx / d; ent.fy = dy / d; }
  if (d <= step) { ent.x = x; ent.y = y; return true; }
  ent.x += (dx / d) * step; ent.y += (dy / d) * step;
  return false;
}

// walkable tiles around a tile (where you stand to work on it)
export function around(map, tx, ty, self = false) {
  const out = [];
  if (self && walkable(map, tx, ty)) out.push({ tx, ty });
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (walkable(map, tx + dx, ty + dy)) out.push({ tx: tx + dx, ty: ty + dy });
  return out;
}

// ---- Colonist numbers ----------------------------------------------------------------------

export const trait = (c) => TRAITS[c.trait] || {};
export function weaponOf(c) { return c.gear.weapon ? GEAR[c.gear.weapon.kind] : UNARMED; }
export function armorOf(c) { let a = 0; for (const s of ['body', 'head']) if (c.gear[s]) a += GEAR[c.gear[s].kind].armor || 0; return Math.min(0.6, a); }
export function warmthOf(c) { let a = 0; for (const s of ['body', 'head']) if (c.gear[s]) a += GEAR[c.gear[s].kind].warmth || 0; return a; }
// how well a part works, 0..1 (missing = 0)
export function partOk(c, p) {
  if (c.missing.includes(p)) return 0;
  return Math.max(0, 1 - (c.parts[p] || 0) / BODY[p].hp);
}
export const armsOk = (c) => (partOk(c, 'larm') + partOk(c, 'rarm')) / 2;
export const legsOk = (c) => (partOk(c, 'lleg') + partOk(c, 'rleg')) / 2;
export function speedOf(state, c) {
  let s = COMBAT.speed * (0.8 + c.stats.agi * 0.04) * (trait(c).speed || 1);
  s *= 0.55 + 0.45 * legsOk(c);
  if (c.illness) s *= 0.85;
  if (c.rest < 0.1) s *= 0.85;
  if (c.hp < c.maxHp * 0.3) s *= 0.8;
  return s;
}
export function workMult(c, stat) {
  let m = (0.6 + c.stats[stat] * 0.08) * (trait(c).work || 1);
  if (c.mood < 30) m *= 0.8;
  m *= 0.6 + 0.4 * armsOk(c);
  if (c.illness) m *= ILLS[c.illness.kind].work;
  if (c.grief) m *= 0.75; // grief makes everything slow
  if (c.gear.body && GEAR[c.gear.body.kind].work) m *= GEAR[c.gear.body.kind].work;
  return m;
}
export const packCap = (c) => 8 + c.stats.str;
export function packUsed(c) { let n = 0; for (const v of Object.values(c.pack.res)) n += v; return n + c.pack.gear.length * 2; }

// ---- Damage --------------------------------------------------------------------------------


export function hurtColonist(state, c, dmg, zombie) {
  if (c.dead) return;
  if (rand(state.rng) < c.stats.agi * 0.025) return; // dodged
  const armor = armorOf(c);
  // the hit lands on one body part
  const part = randWeighted(state.rng, Object.keys(BODY).filter((p) => !c.missing.includes(p)).map((p) => [p, BODY[p].w]));
  const headArmor = c.gear.head ? GEAR[c.gear.head.kind].armor || 0 : 0;
  const bodyArmor = c.gear.body ? GEAR[c.gear.body.kind].armor || 0 : 0;
  const a = part === 'head' ? headArmor * 2 : part === 'torso' ? bodyArmor * 1.4 : bodyArmor * 0.6;
  const d = dmg * (1 - Math.min(0.7, a));
  c.parts[part] = Math.min(BODY[part].hp, (c.parts[part] || 0) + d);
  c.hp -= d;
  c.asleep = false;
  c.lastHurt = state.tick;
  state.events.push({ type: 'hurt', id: c.id, map: c.map, x: c.x, y: c.y });
  if (zombie && !c.infected && rand(state.rng) < COMBAT.biteChance * (trait(c).bite || 1) * (1 - armor)) {
    c.infected = { part, at: state.tick, turnAt: state.tick + COMBAT.infectHours * HOUR };
    const where = part === 'head' ? 'neck' : part === 'torso' ? 'side' : BODY[part].name.toLowerCase();
    log(state, `${c.name} was bitten on the ${where}! ${BODY[part].limb ? 'Amputate soon or they will turn.' : 'There is no saving them.'}`, 'bad', c.map);
    if (state.dec) state.dec.raised.push({ id: 'bitten', p: { cid: c.id, name: c.name.split(' ')[0], where, limb: !!BODY[part].limb } });
  }
  if (c.hp <= 0) killColonist(state, c, 'was killed by the dead');
  else if (part === 'head' && c.parts.head >= BODY.head.hp) killColonist(state, c, 'took a fatal blow to the head');
}

export function killColonist(state, c, why, turned = false) {
  if (c.dead) return;
  c.dead = true; c.hp = 0; c.job = null; c.asleep = false;
  c.diedAt = state.tick;
  c.fate = `${why} on day ${dayOf(state)}${c.map && c.map !== 'camp' && PLACES[c.map] ? ' at ' + PLACES[c.map].at : ''}`;
  const map = c.map ? state.maps[c.map] : null;
  if (map) {
    // the body keeps whatever they carried: anyone can search it
    const loot = [];
    for (const s of ['weapon', 'body', 'head']) if (c.gear[s]) loot.push({ gear: c.gear[s].kind });
    for (const [res, n] of Object.entries(c.pack.res)) if (n > 0) loot.push({ res, n });
    for (const g of c.pack.gear) loot.push({ gear: g.kind });
    if (c.ammo > 0) loot.push({ res: 'ammo', n: c.ammo });
    if (!turned) map.nodes.push({ id: map.nextId++, kind: 'body', tx: Math.floor(c.x), ty: Math.floor(c.y), x: c.x, y: c.y, name: `${c.name}'s body`, loot, searched: loot.length === 0, color: c.shirt });
  }
  log(state, `${c.name} ${why}.`, 'dead', c.map);
  for (const o of state.colonists) if (!o.dead && o !== c) addThought(o, 'friendDied', -18, 48, `${c.name} died`, state);
  state.events.push({ type: 'death', id: c.id });
}

export function addThought(c, key, val, hours, label, state) {
  c.thoughts = c.thoughts.filter((t) => t.key !== key);
  c.thoughts.push({ key, val, until: state.tick + hours * HOUR, label });
}

export function zombieSpeed(state, z) {
  const base = isNight(state) ? ZOMBIE.speedNight : ZOMBIE.speedDay;
  return base * (z.speed || 1) * (z.state === 'wander' ? 0.55 : 1);
}
