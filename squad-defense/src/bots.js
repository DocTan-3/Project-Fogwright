// Bot squadmates. A bot reads the mission state and returns the same input object a human sends,
// so bots can fill any empty slot, locally now and on a server later. Bot memory lives in
// p.brain (plain data inside the state), so bot behaviour is part of the deterministic replay.

import { rand, randInt } from './rng.js';
import { ENEMIES, ITEMS, RULES, WEAPONS } from './config.js';
import { isRock } from './map.js';
import { distanceTo, tracePath } from './pathing.js';
import { baseDist, canPlace, deviceCost, flowField, inBase } from './sim.js';

export function botInput(state, p) {
  if (!p.alive) return {};
  const brain = p.brain || (p.brain = { lane: -1, post: null, build: null, buildUntil: 0, laneKey: '' });
  updateLane(state, p, brain);
  const inp = { mx: 0, my: 0 };
  const g = p.guns[p.slot];
  const w = WEAPONS[g.id];

  const target = pickTarget(state, p, w);
  const near = nearestEnemyDist(state, p);
  const think = (state.tick + p.id) % 10 === 0;

  // --- combat (friendly fire is on: hold fire when a squadmate is in the way)
  let blockedShot = false;
  if (target) {
    inp.ax = target.x; inp.ay = target.y;
    blockedShot = !clearShot(state, p, target, w);
    inp.fire = !blockedShot;
    const wantSwap = chooseWeapon(state, p, target);
    if (wantSwap) inp.swap = true;
  } else if (g.mag < w.mag * 0.5 && g.reloadLeft === 0) {
    inp.reload = true;
  }
  if (!p.guns[0].mag && !p.guns[0].reserve && p.slot === 0) inp.swap = true;
  if (p.slot === 1 && !WEAPONS[p.guns[1].id].infinite && !p.guns[1].mag && !p.guns[1].reserve) inp.swap = true;

  // --- support items and calls (every half second)
  if (think) useSupport(state, p, inp, target);

  // --- building
  if (!target && near > 8) planBuild(state, p, brain);
  let goal = brain.post;
  // end of a wave: hunt down the last few bugs instead of waiting at the post
  const wave = state.waves[state.waveIndex - 1];
  if (!target && state.phase === 'wave' && state.spawnCursor >= wave.spawns.length && state.enemies.length <= 6 && state.enemies.length) {
    let best = null, bd = Infinity;
    for (const e of state.enemies) { const d = dist(e, p); if (d < bd) { bd = d; best = e; } }
    goal = { x: best.x, y: best.y };
  }
  // bugs at the base: fall back and defend it
  const threat = baseThreat(state);
  if (threat && dist(p, threat) > 3) goal = { x: (threat.x + state.base.x) / 2, y: (threat.y + state.base.y) / 2 };
  if (state.phase === 'extract') {
    // everyone heads for the landing zone, spread around its centre
    const ex = state.extract;
    const a = ((p.id * 5) % 8) / 8;
    goal = { x: ex.x + (a < 0.5 ? a * 2 - 0.5 : 0.5 - (a - 0.5) * 2) * 1.6, y: ex.y + ((p.id % 3) - 1) * 0.9 };
    brain.build = null;
  }
  if (brain.build) {
    if (state.tick > brain.buildUntil || canPlaceIgnoringRange(state, p, brain.build) !== null) brain.build = null;
    else {
      const b = brain.build;
      const d = Math.hypot(b.tx + 0.5 - p.x, b.ty + 0.5 - p.y);
      if (d <= RULES.placeRange - 0.3) {
        inp.device = { slot: b.slot, x: b.tx + 0.5, y: b.ty + 0.5 };
        brain.build = null;
      } else goal = { x: b.tx + 0.5, y: b.ty + 0.5 };
    }
  }

  // --- movement
  const close = w.range <= 7;
  if (target && near < 2.4 && !close) {
    // back off toward the base
    const ax = p.x - target.x + (state.base.x - p.x) * 0.3, ay = p.y - target.y + (state.base.y - p.y) * 0.3;
    inp.mx = ax; inp.my = ay;
  } else if (target && close && dist(p, target) > w.range * 0.6) {
    inp.mx = target.x - p.x; inp.my = target.y - p.y;
  } else if (blockedShot) {
    // step sideways to get a clear line
    const s = p.id % 2 ? 1 : -1;
    inp.mx = -(target.y - p.y) * s; inp.my = (target.x - p.x) * s;
  } else if (goal && (state.phase === 'extract' || !(target && dist(p, goal) < 4))) {
    if (dist(p, goal) > 0.6) { const wp = waypoint(state, p, goal); inp.mx = wp.x - p.x; inp.my = wp.y - p.y; }
  }
  // sprint to far goals and when backing off, keeping a stamina reserve
  if (goal && dist(p, goal) > 6 && !target && p.stamina > 40) inp.run = true;
  if (target && near < 2.4 && p.stamina > 10) inp.run = true;
  const l = Math.hypot(inp.mx, inp.my);
  if (l > 1) { inp.mx /= l; inp.my /= l; }
  // nudge sideways when stuck against rock
  if (l > 0 && brain.lastX !== undefined && Math.abs(brain.lastX - p.x) + Math.abs(brain.lastY - p.y) < 0.01) {
    const s = (state.tick >> 4) % 2 ? 1 : -1;
    const mx = inp.mx;
    inp.mx = mx - inp.my * s; inp.my = inp.my + mx * s;
  }
  brain.lastX = p.x; brain.lastY = p.y;
  if (!target && goal) { inp.ax = goal.x; inp.ay = goal.y; }
  return inp;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// Next point to walk to on the way to `goal`, going around rocks, devices and the base.
// Distance fields are cached per flow-field version (a new array whenever devices change).
const navCache = new WeakMap();
const blockMasks = new WeakMap();
function waypoint(state, p, goal) {
  const { map } = state;
  const gx = Math.floor(goal.x), gy = Math.floor(goal.y);
  if (isRock(map, gx, gy) || wideLos(state, p, goal)) return goal;
  const flow = flowField(state);
  let byGoal = navCache.get(flow);
  if (!byGoal) { byGoal = new Map(); navCache.set(flow, byGoal); }
  const key = gy * map.w + gx;
  let field = byGoal.get(key);
  if (!field) {
    let mask = blockMasks.get(flow);
    if (!mask) {
      mask = new Uint8Array(map.w * map.h);
      for (let k = 0; k < mask.length; k++) mask[k] = state._blocked.has(k) || inBase(state, (k % map.w) + 0.5, Math.floor(k / map.w) + 0.5) ? 1 : 0;
      blockMasks.set(flow, mask);
    }
    field = distanceTo(map, gx, gy, (k) => mask[k] === 1);
    byGoal.set(key, field);
  }
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  let best = field[ty * map.w + tx], bx = -1, by = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = tx + dx, ny = ty + dy;
    if (isRock(map, nx, ny) || (dx && dy && (isRock(map, tx + dx, ty) || isRock(map, tx, ty + dy)))) continue;
    const d = field[ny * map.w + nx];
    if (d < best) { best = d; bx = nx; by = ny; }
  }
  return bx < 0 ? goal : { x: bx + 0.5, y: by + 0.5 };
}

function nearestEnemyDist(state, p) {
  let best = Infinity;
  for (const e of state.enemies) best = Math.min(best, dist(e, p));
  return best;
}

// lane = the enemy path this bot guards; follows the spawns of the current or next wave
function updateLane(state, p, brain) {
  const idx = state.phase === 'wave' ? state.waveIndex - 1 : Math.min(state.waveIndex, state.waves.length - 1);
  const active = state.waves[idx].activeSpawns;
  const flow = flowField(state);
  const key = `${idx}:${state.devices.length}`;
  if (brain.laneKey === key && brain.post) return;
  brain.laneKey = key;
  const lane = active[(p.id - 1) % active.length];
  const sp = state.map.spawns[lane];
  const path = tracePath(state.map, flow, sp.x, sp.y);
  brain.lane = lane;
  brain.path = path.map((s) => [s.tx, s.ty]);
  // stand a few tiles up the lane from the base, spread bots on the same lane
  const range = WEAPONS[p.loadout.primary].range;
  const back = 5 + ((p.id - 1) >> 2) % 3 * 2 + (range >= 16 ? -1 : range <= 7 ? 2 : 0);
  const k = Math.max(0, path.length - 1 - back);
  const spot = path[k] || { x: state.base.x + 3, y: state.base.y };
  brain.post = { x: spot.x, y: spot.y };
}

// no squadmate near the line of fire (or, for explosives, near the impact point)
function clearShot(state, p, target, w) {
  for (const q of state.players) {
    if (q === p || !q.alive) continue;
    if (w.splash && dist(q, target) < w.splash + 0.8) return false;
    if (distToSegment(q, p, target) < RULES.playerRadius + 0.25 + w.spread * dist(p, q) * 2 && dist(p, q) < dist(p, target) + 0.5) return false;
  }
  return true;
}

function distToSegment(q, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * vx + (q.y - a.y) * vy) / l2));
  return Math.hypot(a.x + vx * t - q.x, a.y + vy * t - q.y);
}

// straight walk works if both shoulder lines are clear of rock and blocking devices
function wideLos(state, a, b) {
  const d = norm2(b.x - a.x, b.y - a.y);
  const o = RULES.playerRadius + 0.05;
  for (const s of [-o, 0, o]) {
    const ax = a.x - d.y * s, ay = a.y + d.x * s, bx = b.x - d.y * s, by = b.y + d.x * s;
    const n = Math.ceil(d.l / 0.4);
    for (let i = 1; i <= n; i++) {
      const tx = Math.floor(ax + ((bx - ax) * i) / n), ty = Math.floor(ay + ((by - ay) * i) / n);
      if (isRock(state.map, tx, ty) || state._blocked.has(ty * state.map.w + tx) || inBase(state, tx + 0.5, ty + 0.5)) return false;
    }
  }
  return true;
}

function norm2(x, y) {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l, l };
}

function los(state, a, b) {
  const d = dist(a, b);
  const n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (isRock(state.map, Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.y + (b.y - a.y) * t))) return false;
  }
  return true;
}

function pickTarget(state, p, w) {
  let best = null, bs = Infinity;
  const range = w.range + 0.5;
  for (const e of state.enemies) {
    const d = dist(e, p);
    if (d > range) continue;
    const score = d + baseDist(state, e.x, e.y) * 0.4 - (e.type === 'spitter' ? 1.5 : 0);
    if (score < bs && los(state, p, e)) { bs = score; best = e; }
  }
  return best;
}

function baseThreat(state) {
  let best = null, bs = 3.5;
  for (const e of state.enemies) {
    const d = baseDist(state, e.x, e.y) - (ENEMIES[e.type].role === 'heavy' || ENEMIES[e.type].role === 'boss' ? 1 : 0);
    if (d < bs) { bs = d; best = e; }
  }
  return best;
}

function clusterAt(state, x, y, r) {
  let n = 0;
  for (const e of state.enemies) if ((e.x - x) ** 2 + (e.y - y) ** 2 <= r * r) n += ENEMIES[e.type].role === 'heavy' || ENEMIES[e.type].role === 'boss' ? 4 : 1;
  return n;
}

// Returns true when the bot should swap weapons this tick.
function chooseWeapon(state, p, target) {
  const sec = WEAPONS[p.guns[1].id];
  if (!sec.splash) {
    // close-range secondary (e.g. breaching shotgun): use it when something is in your face
    if (sec.range > 6) return false;
    const want = dist(p, target) < 3 && (p.guns[1].mag > 0 || p.guns[1].reserve > 0);
    return want ? p.slot === 0 : p.slot === 1 && p.guns[1].reloadLeft === 0;
  }
  const launcher = p.guns[1];
  const hasLauncherAmmo = launcher.mag > 0 || launcher.reserve > 0;
  const wantLauncher = hasLauncherAmmo && dist(p, target) > 3 && (ENEMIES[target.type].role === 'heavy' || ENEMIES[target.type].role === 'boss' || target.elite || clusterAt(state, target.x, target.y, 1.8) >= 4);
  return wantLauncher ? p.slot === 0 : p.slot === 1;
}

function bestCluster(state, p, maxRange, r) {
  let best = null, bn = 0;
  let checked = 0;
  for (const e of state.enemies) {
    if (dist(e, p) > maxRange) continue;
    if (++checked > 40) break;
    const n = clusterAt(state, e.x, e.y, r);
    if (n > bn) { bn = n; best = e; }
  }
  return best ? { x: best.x, y: best.y, n: bn } : null;
}

function useSupport(state, p, inp, target) {
  // items
  p.items.forEach((it, slot) => {
    if (inp.item !== undefined || it.charges <= 0 || p.itemCd > 0) return;
    if (it.id === 'medkit' && (p.hp < p.maxHp * 0.45 || (p.cls === 'medic' && state.players.some((q) => q.alive && q.hp < q.maxHp * 0.4 && dist(q, p) < ITEMS.medkit.radius)))) inp.item = slot;
    else if (it.id === 'ammo') {
      const g = p.guns[0], w = WEAPONS[g.id];
      if (!w.infinite && g.mag + g.reserve < (w.mag + w.reserve) * 0.25) inp.item = slot;
    } else if (it.id === 'frag' && target) {
      const c = bestCluster(state, p, ITEMS.frag.range, ITEMS.frag.splash);
      if (c && c.n >= 5 && dist(p, c) > 3 && state.players.every((q) => !q.alive || dist(q, c) > ITEMS.frag.splash + 1)) { inp.item = slot; inp.ax = c.x; inp.ay = c.y; inp.fire = false; }
    }
  });
  // stratagems
  p.strats.forEach((s, slot) => {
    if (inp.strat || s.readyAt > state.tick || s.charges === 0) return;
    if (s.id === 'napalm') {
      // limited charges: save them for big groups, bosses and late waves
      const c = bestCluster(state, p, 20, 3);
      if (c && c.n >= (state.waveIndex >= 5 || state.phase === 'extract' ? 7 : 10) && state.players.every((q) => !q.alive || dist(q, c) > 4) && baseDist(state, c.x, c.y) > 2) inp.strat = { slot, x: c.x, y: c.y };
    } else if (s.id === 'resupply') {
      const g = p.guns[0], w = WEAPONS[g.id];
      const lowAmmo = !w.infinite && g.mag + g.reserve < (w.mag + w.reserve) * 0.3;
      const lowItems = p.items.every((it) => it.charges === 0);
      if (lowAmmo || (p.hp < p.maxHp * 0.5 && lowItems)) inp.strat = { slot, x: p.x, y: p.y };
    } else if (s.id === 'repair') {
      if (state.base.hp < state.base.maxHp * 0.7) inp.strat = { slot, x: state.base.x, y: state.base.y };
    } else if (s.id === 'sentry_drop') {
      if ((state.phase === 'wave' || state.phase === 'extract') && state.enemies.length >= (state.waveIndex >= 5 ? 12 : 20) && target) inp.strat = { slot, x: p.x + (target.x - p.x) * 0.3, y: p.y + (target.y - p.y) * 0.3 };
    }
  });
}

function canPlaceIgnoringRange(state, p, b) {
  const type = p.loadout.devices[b.slot];
  const why = canPlace(state, p, type, b.tx + 0.5, b.ty + 0.5);
  return why === 'too far' ? null : why;
}

function planBuild(state, p, brain) {
  if (brain.build || !brain.path || !brain.path.length) return;
  if ((state.tick + p.id * 3) % (p.cls === 'engineer' ? 10 : 20) !== 0) return;
  const affordable = p.loadout.devices.map((t, slot) => ({ t, slot })).filter(({ t }) => deviceCost(p, t) <= p.scrap);
  if (!affordable.length) return;
  // keep a little scrap for turrets if the bot carries them
  const pick = affordable[randInt(state.rng, affordable.length)];
  const path = brain.path;
  const n = path.length;
  for (let attempt = 0; attempt < 8; attempt++) {
    const k = n - 1 - (4 + randInt(state.rng, Math.min(12, Math.max(1, n - 5))));
    if (k < 0) continue;
    let [tx, ty] = path[k];
    if (pick.t === 'turret') {
      // beside the path, not on it
      const side = rand(state.rng) < 0.5 ? 1 : -1;
      const [nx, ny] = path[Math.min(n - 1, k + 1)];
      const dx = nx - tx, dy = ny - ty;
      tx += -dy * side || side; ty += dx * side;
    }
    const b = { slot: pick.slot, tx, ty };
    if (inBase(state, tx + 0.5, ty + 0.5, 0.6)) continue;
    if (canPlaceIgnoringRange(state, p, b) === null) {
      brain.build = b;
      brain.buildUntil = state.tick + 200;
      return;
    }
  }
}

export function makeInputs(state, humanInputs = {}) {
  const inputs = {};
  for (const p of state.players) inputs[p.id] = p.bot ? botInput(state, p) : (humanInputs[p.id] || {});
  return inputs;
}
