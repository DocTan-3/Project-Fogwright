// Bot squadmates. A bot reads the mission state and returns the same input object a human sends,
// so bots can fill any empty slot, locally now and on a server later. Bot memory lives in
// p.brain (plain data inside the state), so bot behaviour is part of the deterministic replay.

import { hitMult } from './armor.js';
import { rand, randInt } from './rng.js';
import { ENEMIES, ITEMS, PERSONALITIES, RULES, STRATAGEMS, WEAPONS } from './config.js';
import { isRock, fireClear } from './map.js';
import { distanceTo, tracePath } from './pathing.js';
import { baseDist, deploySpots, flowField, inBase, isDowned, needsPod } from './sim.js';
import { visibleEnemyIds } from './vision.js';

export function botInput(state, p) {
  if (!p.alive) return {};
  const brain = p.brain || (p.brain = { lane: -1, post: null, build: null, buildUntil: 0, laneKey: '' });
  const P = traits(p);
  const op = state.mode === 'op';
  if (!op) updateLane(state, p, brain);
  const inp = { mx: 0, my: 0 };
  const g = p.guns[p.slot];
  const w = WEAPONS[g.id];

  const target = pickTarget(state, p, w);
  const near = nearestEnemyDist(state, p);
  const think = (state.tick + p.id) % 10 === 0;
  const hurt = p.hp < p.maxHp * (0.2 + 0.4 * P.caution);

  // --- combat (friendly fire is on: disciplined bots hold fire when a squadmate is in the way)
  let blockedShot = false;
  if (target) {
    inp.ax = target.x; inp.ay = target.y;
    // every bot checks its line of fire; discipline sets how much room it leaves around squadmates
    blockedShot = !clearShot(state, p, target, w, P.discipline);
    inp.fire = !blockedShot;
    const sup = p.guns[2], supAmmo = sup && (sup.mag > 0 || sup.reserve > 0);
    // a support weapon is for big, armored or clustered targets; otherwise back to the primary
    const big = supAmmo && dist(p, target) > 3 && (ENEMIES[target.type].role === 'heavy' || ENEMIES[target.type].role === 'boss' || target.elite || clusterAt(state, target.x, target.y, 1.8) >= 4);
    if (big) { if (p.slot !== 2) inp.slot = 2; }
    else if (p.slot === 2) inp.slot = 0;
    else if (chooseWeapon(state, p, target)) inp.swap = true;
    if (gunMult(p, p.slot, target) === 0 && gunMult(p, p.slot === 0 ? 1 : 0, target) === 0) inp.fire = false; // it would only bounce
  } else if (g.mag < w.mag * 0.5 && g.reloadLeft === 0) {
    inp.reload = true;
  }
  if (!p.guns[0].mag && !p.guns[0].reserve && p.slot === 0) inp.swap = true;
  if (p.slot === 1 && !WEAPONS[p.guns[1].id].infinite && !p.guns[1].mag && !p.guns[1].reserve) inp.swap = true;

  // --- support items and calls (every half second)
  if (think) useSupport(state, p, inp, target, P);

  // --- where to be
  let goal = op ? opGoal(state, p, brain, P) : defenseGoal(state, p, brain, target);
  // loot: pick up nearby scrap and support weapons dropped for this bot, when nothing is close
  if (!target && near > 8 && !hurt && !(op && state.phase === 'extract') && !p.carrying) {
    const loot = nearestPickup(state, p);
    if (loot) goal = { x: loot.x, y: loot.y };
  } else if (!hurt && !p.carrying && !p.guns[2]) {
    const tube = state.pickups.find((k) => k.kind === 'weapon' && WEAPONS[k.weapon].disposable && dist(k, p) < 5);
    if (tube) goal = { x: tube.x, y: tube.y };
  }
  // a downed squadmate: go and revive them unless bugs are right on top of us
  const downedMate = state.players.filter((q) => q !== p && isDowned(state, q) && dist(q, p) < 22).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (downedMate && near > 3 && !(state.phase === 'extract')) {
    goal = { x: downedMate.x, y: downedMate.y };
    if (dist(p, downedMate) < 1.5) { inp.interact = true; inp.mx = 0; inp.my = 0; inp.fire = false; }
    else if (!target) inp.interact = false;
  }
  // a dead squadmate: throw a reinforcement beacon when it is calm, clear of friends
  if (think && !inp.strat && state.reinforcements > 0 && near > 7 && !p.reviving && state.players.some((q) => needsPod(state, q))) {
    for (let k = 0; k < 8; k++) {
      const a = (k + p.id) * Math.PI / 4, bx = p.x + Math.cos(a) * 5, by = p.y + Math.sin(a) * 5;
      if (state.players.every((m) => !m.alive || dist(m, { x: bx, y: by }) > 3.5) && !isRock(state.map, Math.floor(bx), Math.floor(by))) { inp.strat = { slot: 7, x: bx, y: by }; break; }
    }
  }
  // hurt and cautious: fall back to the squad (or the medic) and stay out of melee
  if (hurt && P.caution > 0.4) {
    const medic = state.players.find((q) => q.alive && q !== p && q.squad === p.squad && ((q.mods?.aura ?? 0) > 0 || q.items.some((it) => it.id === 'medkit' && it.charges > 0)));
    const anchor = medic || squadAnchor(state, p);
    if (anchor && anchor !== p) goal = { x: anchor.x, y: anchor.y };
  }

  // --- movement
  const close = w.range <= 7;
  const kiteAt = 0.8 + 2.4 * (1 - P.aggression);
  const holdingZone = op && inHoldZone(state, p);
  if (target && near < kiteAt && !close && !holdingZone) {
    // back off, toward the squad (operations) or the base (defense)
    const home = op ? squadAnchor(state, p) || p : state.base;
    inp.mx = p.x - target.x + (home.x - p.x) * 0.3; inp.my = p.y - target.y + (home.y - p.y) * 0.3;
  } else if (target && !holdingZone && !hurt && Math.max(gunMult(p, 0, target), gunMult(p, 1, target)) === 0) {
    // armor faces us and nothing we carry gets through: circle round toward its softer side or back,
    // keeping some distance
    const ox = p.x - target.x, oy = p.y - target.y;
    const d = Math.hypot(ox, oy) || 1;
    let tx = -oy, ty = ox;
    if (tx * -target.fx + ty * -target.fy < 0) { tx = -tx; ty = -ty; }
    const pull = d < 4 ? 0.6 : d > 7 ? -0.6 : 0;
    inp.mx = tx / d + (ox / d) * pull; inp.my = ty / d + (oy / d) * pull;
  } else if (target && (close || P.aggression > 0.8) && dist(p, target) > w.range * (close ? 0.6 : 0.5) && !hurt && !holdingZone) {
    inp.mx = target.x - p.x; inp.my = target.y - p.y;
  } else if (blockedShot && !holdingZone) {
    // step sideways to get a clear line
    const sd = p.id % 2 ? 1 : -1;
    inp.mx = -(target.y - p.y) * sd; inp.my = (target.x - p.x) * sd;
  } else if (goal && (state.phase === 'extract' || holdingZone || !target || dist(p, goal) > 4 + 6 * (1 - P.cohesion))) {
    if (dist(p, goal) > 0.6) { const wp = waypoint(state, p, goal); inp.mx = wp.x - p.x; inp.my = wp.y - p.y; }
  }
  // sprint to far goals and when backing off, keeping a stamina reserve
  if (goal && dist(p, goal) > 6 && !target && p.stamina > 40) inp.run = true;
  if (target && near < kiteAt && p.stamina > 10) inp.run = true;
  const l = Math.hypot(inp.mx, inp.my);
  if (l > 1) { inp.mx /= l; inp.my /= l; }
  // nudge sideways when stuck against rock
  if (l > 0 && brain.lastX !== undefined && Math.abs(brain.lastX - p.x) + Math.abs(brain.lastY - p.y) < 0.01) {
    const sd = (state.tick >> 4) % 2 ? 1 : -1;
    const mx = inp.mx;
    inp.mx = mx - inp.my * sd; inp.my = inp.my + mx * sd;
  }
  brain.lastX = p.x; brain.lastY = p.y;
  if (brain.interact) inp.interact = true;
  // with nothing to shoot, look where you walk, or scan away from the squad (cones matter now)
  if (!target) {
    if (l > 0.1) { inp.ax = p.x + inp.mx * 6; inp.ay = p.y + inp.my * 6; }
    else {
      const [sx, sy] = SCAN[((state.tick / 40) | 0) + p.id * 3 & 7];
      const anchor = op ? squadAnchor(state, p) : state.base;
      const ox = anchor && anchor !== p ? p.x - anchor.x : 0, oy = anchor && anchor !== p ? p.y - anchor.y : 0;
      inp.ax = p.x + sx * 5 + ox; inp.ay = p.y + sy * 5 + oy;
    }
  }
  return inp;
}

const SCAN = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];

export function traits(p) {
  return PERSONALITIES[p.personality] || PERSONALITIES.steady;
}

function defenseGoal(state, p, brain, target) {
  let goal = brain.post;
  const side = sideGoal(state, p, target);
  if (side) { goal = side.goal; brain.interact = side.interact; } else brain.interact = false;
  // end of a wave: hunt down the last few bugs instead of waiting at the post
  const wave = state.waves[state.waveIndex - 1];
  if (!target && state.phase === 'wave' && state.spawnCursor >= wave.spawns.length && state.enemies.length <= 6 && state.enemies.length) {
    let best = null, bd = Infinity;
    for (const e of state.enemies) { const d = dist(e, p); if (d < bd) { bd = d; best = e; } }
    goal = { x: best.x, y: best.y };
  }
  // bugs at the base: fall back and defend it
  const threat = baseThreat(state);
  if (threat && dist(p, threat) > 3 && !(side && dist(threat, state.base) > 9)) goal = { x: (threat.x + state.base.x) / 2, y: (threat.y + state.base.y) / 2 };
  if (state.phase === 'extract') {
    // everyone heads for the landing zone, spread around its centre
    goal = zoneSpot(state.extract, p, 1.6);
    brain.build = null;
  }
  return goal;
}

// Optional side objectives (Hold the base, difficulty 2 and 3): every second bot repairs the nearest
// derelict turret or takes the nearest outpost, but only while no bug is near the base or the bot.
function sideGoal(state, p, target) {
  const sd = state.sides;
  if (!sd || !p.bot || p.id % 2 || state.phase === 'extract' || target) return null;
  if (state.enemies.some((e) => baseDist(state, e.x, e.y) < 12)) return null;
  let best = null, bd = Infinity;
  for (const id of sd.turrets) {
    const d = state.devices.find((q) => q.id === id);
    if (!d || d.dead || !d.dormant || (d.repairBy && d.repairBy !== p.id)) continue;
    const dd = dist(d, p);
    if (dd < bd) { bd = dd; best = { goal: { x: d.x + 1, y: d.y }, interact: dd < 2.2 }; }
  }
  for (const o of sd.outposts) {
    if (o.done) continue;
    const dd = dist(o, p) + 6; // turrets first: they help defend
    if (dd < bd) { bd = dd; best = { goal: { x: o.x, y: o.y }, interact: false }; }
  }
  return best;
}

function zoneSpot(z, p, spread) {
  const a = ((p.id * 5) % 8) / 8;
  return { x: z.x + (a < 0.5 ? a * 2 - 0.5 : 0.5 - (a - 0.5) * 2) * spread, y: z.y + ((p.id % 3) - 1) * spread * 0.55 };
}

// ---- Operations -------------------------------------------------------------------------------

// The squad follows the human if there is one; otherwise the lowest-numbered living bot leads.
export function squadAnchor(state, p) {
  const mates = state.players.filter((q) => q.alive && q.squad === p.squad);
  return mates.find((q) => !q.bot) || mates[0] || null;
}

// What the squad is working on: the nearest unfinished objective, then extraction.
export function squadObjective(state, from) {
  const op = state.op;
  let best = null, bd = Infinity;
  for (const o of op.objectives) {
    if (o.done) continue;
    const at = o.type === 'sample' ? o.item : o;
    if (o.type === 'sample' && o.carrier) continue; // someone has it: carry it out at the end
    const d = dist(from, at);
    if (d < bd) { bd = d; best = { o, x: at.x, y: at.y }; }
  }
  if (best) return best;
  return { o: null, x: state.extract.x, y: state.extract.y, extract: true };
}

function inHoldZone(state, p) {
  if (state.phase === 'extract') return dist(p, state.extract) <= state.extract.r;
  for (const o of state.op.objectives) {
    if (o.done || !(o.type === 'uplink' || (o.type === 'terminal' && o.status === 'upload'))) continue;
    if (dist(p, o) <= (o.r ?? 2) + 2) return true;
  }
  return false;
}

function opGoal(state, p, brain, P) {
  const anchor = squadAnchor(state, p);
  // carrying the sample: take it to the landing zone
  if (p.carrying) return zoneSpot(state.extract, p, 1.2);
  if (state.phase === 'extract') return zoneSpot(state.extract, p, 1.8);
  const lead = anchor || p;
  const obj = squadObjective(state, lead);
  const o = obj.o;
  const holdZone = o && (o.type === 'uplink' || o.type === 'terminal');
  const leaderAt = dist(lead, obj) < (holdZone ? (o.r ?? 2) + 3 : 8);
  // the leader (a bot leading an all-bot squad) walks to the objective
  if (lead === p && p.bot) return holdZone ? zoneSpot(o, p, 1.2) : obj.extract ? zoneSpot(state.extract, p, 1.6) : { x: obj.x, y: obj.y };
  // followers: help at the objective once the leader is there; otherwise keep formation
  if (leaderAt && (holdZone || obj.extract)) return holdZone ? zoneSpot(o, p, (o.r ?? 2) - 0.6) : zoneSpot(state.extract, p, 1.8);
  if (leaderAt && o && o.type === 'sample' && !o.carrier && P.aggression >= 0.3) return { x: o.item.x, y: o.item.y };
  const keep = 2.5 + 10 * (1 - P.cohesion);
  if (dist(p, lead) <= keep) return null;
  const [fx, fy] = SCAN[(p.id * 3) & 7];
  return { x: lead.x + fx * 2, y: lead.y + fy * 2 };
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// Next point to walk to on the way to `goal`, going around rocks, devices and the base.
// Distance fields are cached per flow-field version (a new array whenever devices change).
const navCache = new WeakMap();
const blockMasks = new WeakMap();
function waypoint(state, p, goal) {
  const { map } = state;
  const gx = Math.floor(goal.x), gy = Math.floor(goal.y);
  flowField(state); // refreshes the blocking caches
  if (isRock(map, gx, gy) || wideLos(state, p, goal)) return goal;
  const bk = state._blockKey;
  let byGoal = navCache.get(bk);
  if (!byGoal) { byGoal = new Map(); navCache.set(bk, byGoal); }
  const key = gy * map.w + gx;
  let field = byGoal.get(key);
  if (!field) {
    let mask = blockMasks.get(bk);
    if (!mask) {
      mask = new Uint8Array(map.w * map.h);
      for (let k = 0; k < mask.length; k++) mask[k] = map.tiles[k] !== 0 || state._blocked.has(k) || inBase(state, (k % map.w) + 0.5, Math.floor(k / map.w) + 0.5) ? 1 : 0;
      blockMasks.set(bk, mask);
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
function clearShot(state, p, target, w, discipline = 1) {
  const pad = 0.4 * discipline - 0.15; // a careless bot shoots past a squadmate's shoulder
  for (const q of state.players) {
    if (q === p || !q.alive) continue;
    if (w.splash && dist(q, target) < w.splash + 0.8 * discipline) return false;
    if (distToSegment(q, p, target) < RULES.playerRadius + pad + w.spread * dist(p, q) * 2 * discipline && dist(p, q) < dist(p, target) + 0.5) return false;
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

// line of fire between two points: cliffs let fire pass from above (see map.fireClear)
function los(state, a, b) {
  return fireClear(state.map, a.x, a.y, b.x, b.y);
}

// Bots only shoot what the squad can see (shared view cones), within range and line of fire.
// damage multiplier of gun slot gi against bug e from where p stands (0 when out of ammo or it bounces)
function gunMult(p, gi, e) {
  const g = p.guns[gi];
  const w = WEAPONS[g.id];
  if (!w.infinite && !g.mag && !g.reserve) return 0;
  return hitMult(e, w.ap, p.x, p.y, !!w.splash);
}

function pickTarget(state, p, w) {
  let best = null, bs = Infinity;
  const range = w.range + 0.5;
  const seen = visibleEnemyIds(state, p.squad);
  for (const e of state.enemies) {
    if (!seen.has(e.id)) continue;
    const d = dist(e, p);
    if (d > range) continue;
    const role = ENEMIES[e.type].role;
    const pen = Math.max(gunMult(p, 0, e), gunMult(p, 1, e));
    const score = d + (state.base ? baseDist(state, e.x, e.y) * 0.4 : 0) - (role === 'ranged' ? 1.5 : 0) + (role === 'structure' ? 8 : 0) + (pen === 0 ? 5 : pen < 1 ? 1.5 : 0);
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
  // armor first: never stay on a gun that bounces when the other one gets through, never swap to one that bounces
  const here = gunMult(p, p.slot, target), other = gunMult(p, 1 - p.slot, target);
  if (here === 0 && other > 0) return true;
  if (other === 0 && here > 0) return false;
  if (other > here * 1.5) return true;
  return other * 1.5 >= here && roleSwap(state, p, target);
}

function roleSwap(state, p, target) {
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

const lowAmmo = (q, f) => { const g = q.guns[0], w = WEAPONS[g.id]; return !w.infinite && g.mag + g.reserve < (w.mag + w.reserve) * f; };

function nearestPickup(state, p) {
  let best = null, bd = 9;
  for (const k of state.pickups) {
    if (k.kind === 'weapon' && ((k.owner && k.owner !== p.id) || p.guns[2]?.id === k.weapon)) continue;
    const d = dist(k, p);
    const reach = k.kind === 'weapon' ? 14 : bd;
    if (d < reach && (!best || d < dist(best, p))) best = k;
  }
  return best;
}

// where to drop a deployable: part of the way toward the fight
function toward(p, t, k) { return { x: p.x + (t.x - p.x) * k, y: p.y + (t.y - p.y) * k }; }

function useSupport(state, p, inp, target, P) {
  const mates = state.players.filter((q) => q.alive && q !== p && q.squad === p.squad);
  // items
  p.items.forEach((it, slot) => {
    if (inp.item !== undefined || it.charges <= 0 || p.itemCd > 0) return;
    const selfHeal = p.hp < p.maxHp * (0.3 + 0.3 * P.caution);
    const helpHeal = ((p.mods?.healDone ?? 0) > 0.1 || P.support > 0.7) && mates.some((q) => q.hp < q.maxHp * 0.4 && dist(q, p) < ITEMS.medkit.radius);
    if (it.id === 'medkit' && (selfHeal || helpHeal)) inp.item = slot;
    else if (it.id === 'ammo') {
      if (lowAmmo(p, 0.25) || (P.support > 0.7 && mates.some((q) => lowAmmo(q, 0.25) && dist(q, p) < ITEMS.ammo.radius))) inp.item = slot;
    } else if (it.id === 'frag' && target) {
      const c = bestCluster(state, p, ITEMS.frag.range, ITEMS.frag.splash);
      const careless = P.discipline < 0.5;
      if (c && c.n >= 5 && dist(p, c) > 3 && (careless || state.players.every((q) => !q.alive || dist(q, c) > ITEMS.frag.splash + 1))) { inp.item = slot; inp.ax = c.x; inp.ay = c.y; inp.fire = false; }
    }
  });
  // stratagems
  p.strats.forEach((s, slot) => {
    if (inp.strat || s.readyAt > state.tick || s.charges === 0) return;
    if (STRATAGEMS[s.id].strike) {
      // limited charges: save them for big groups, bosses and late waves
      const c = bestCluster(state, p, 20, 3);
      const late = state.waveIndex >= 5 || state.phase === 'extract' || (state.op && state.op.heat >= 4);
      const need = Math.round((late ? 7 : 10) * (1.4 - 0.8 * P.calls));
      const safe = c && (STRATAGEMS[s.id].strike.safe || P.discipline < 0.5 || state.players.every((q) => !q.alive || dist(q, c) > 6));
      if (c && c.n >= need && safe && baseDist(state, c.x, c.y) > 2) inp.strat = { slot, x: c.x, y: c.y };
    } else if (s.id === 'resupply') {
      const lowItems = p.items.every((it) => it.charges === 0);
      const squadLow = P.support > 0.6 && mates.filter((q) => dist(q, p) < 4 && (lowAmmo(q, 0.3) || q.hp < q.maxHp * 0.5)).length >= 2;
      if (lowAmmo(p, 0.3) || (p.hp < p.maxHp * 0.5 && lowItems) || squadLow) inp.strat = { slot, x: p.x, y: p.y };
    } else if (s.id === 'repair') {
      if (state.base && state.base.hp < state.base.maxHp * 0.7) inp.strat = { slot, x: state.base.x, y: state.base.y };
      else if (!state.base) {
        const hurtDev = state.devices.find((d) => !d.dead && d.hp < d.maxHp * 0.5 && dist(d, p) < 10 && (d.type === 'terminal' || d.type === 'turret' || d.type === 'heavy_sentry'));
        if (hurtDev) inp.strat = { slot, x: hurtDev.x, y: hurtDev.y };
      }
    } else if (STRATAGEMS[s.id].deploy && s.id !== 'sentry_drop') {
      const spot = deploySpot(state, p, s.id, target, P);
      if (spot) inp.strat = { slot, x: spot.x, y: spot.y };
    } else if (STRATAGEMS[s.id].weapon) {
      const wid = STRATAGEMS[s.id].weapon;
      if (p.guns[2]?.id === wid || p.carrying) return;
      if (WEAPONS[wid].disposable) {
        // tubes are called when something big and armored is coming, dropped a little behind us
        const big = state.enemies.some((e) => dist(e, p) < 16 && (ENEMIES[e.type].armor || [0])[0] >= 2 && ENEMIES[e.type].role !== 'structure');
        if (big && !state.pickups.some((k) => k.weapon === wid && dist(k, p) < 10)) inp.strat = { slot, x: p.x - p.fx, y: p.y - p.fy };
      } else if (!target && nearestEnemyDist(state, p) > 10) inp.strat = { slot, x: p.x + p.fx, y: p.y + p.fy };
    } else if (s.id === 'sentry_drop') {
      const busy = state.phase === 'wave' || state.phase === 'extract' || (state.op && state.enemies.length >= 10);
      const crowd = Math.round((state.waveIndex >= 5 || (state.op && state.op.heat >= 4) ? 12 : 20) * (1.4 - 0.8 * P.calls));
      if (busy && state.enemies.length >= crowd && target) inp.strat = { slot, x: p.x + (target.x - p.x) * 0.3, y: p.y + (target.y - p.y) * 0.3 };
    }
  });
}

// ---- Barricade manners -------------------------------------------------------------------------
// Barricades last until bugs smash them, so a handful of eager bots could wall in a whole site. Bots
// get hard limits: a cap on live barricades, spacing between lines, a clear zone round the base, the
// hold zone and the players, and a route check: the walk from every bug spawn to the base must stay
// open, and may not grow more than a third longer, with every barricade counted as solid.
export const BOT_BARRICADES = { cap: 6, spacing: 9, baseClear: 9, spawnClear: 8, zoneClear: 4, playerClear: 2.5, detour: 1.33 };
const barricadeDef = STRATAGEMS.barricades.deploy;
export function botBarricadeOk(state, p, x, y) {
  const B = BOT_BARRICADES;
  const live = state.devices.filter((d) => !d.dead && d.type === 'barricade');
  const inbound = state.calls.filter((c) => !c.done && c.type === 'barricades'); // beacons still in the air count too
  if (live.length + inbound.length * barricadeDef.count >= B.cap) return false;
  if (live.some((d) => dist(d, { x, y }) < B.spacing) || inbound.some((c) => dist(c, { x, y }) < B.spacing)) return false;
  if (state.players.some((m) => m.alive && dist(m, { x, y }) < B.playerClear)) return false;
  const dir = norm2(x - p.x, y - p.y);
  const spots = deploySpots(state, { x, y, fx: dir.x, fy: dir.y }, barricadeDef);
  if (spots.length < barricadeDef.count) return false;
  if (state.base) {
    if (baseDist(state, x, y) < B.baseClear) return false;
    if (state.map.spawns.some((sp) => dist(sp, { x, y }) < B.spawnClear)) return false;
    // route check with the new line and every barricade already down counted as walls
    const { map } = state;
    const bx = Math.floor(map.base.x), by = Math.floor(map.base.y);
    const solid = new Set(live.map((d) => d.ty * map.w + d.tx));
    for (const sp of spots) solid.add(sp.ty * map.w + sp.tx);
    const open = distanceTo(map, bx, by, (k) => solid.has(k));
    const free = distanceTo(map, bx, by, () => false);
    for (const sp of map.spawns) {
      const k = Math.floor(sp.y) * map.w + Math.floor(sp.x);
      if (!(open[k] < Infinity) || open[k] > free[k] * B.detour + 30) return false;
    }
  } else if (state.op) {
    for (const o of state.op.objectives) if (!o.done && dist(o, { x, y }) < (o.r ?? 2) + B.zoneClear) return false;
    if (state.extract && dist(state.extract, { x, y }) < (state.extract.r ?? 3) + B.zoneClear) return false;
  }
  return true;
}

// Decide whether (and where) to call in a sentry, mines, barricades or tar. Eager "builder" bots
// call earlier. Returns a point or null.
function deploySpot(state, p, id, target, P) {
  const eager = 1.4 - 0.8 * P.builder; // 0.6 (eager) .. 1.4 (reluctant)
  const zone = state.mode === 'op' && inHoldZone(state, p);
  // defense build phase: put mines and barricades on the bugs' path before the wave
  if (!target) {
    if (state.base && (state.phase === 'prep' || state.phase === 'intermission') && (id === 'minefield' || id === 'barricades' || id === 'at_mines')) {
      const path = p.brain && p.brain.path;
      if (path && path.length > 8 && id !== 'barricades') { const [tx, ty] = path[path.length - 7]; return { x: tx + 0.5, y: ty + 0.5 }; }
      if (path && path.length > 8) {
        // walk back along the bugs' route from the base; try spots at least baseClear out, a few steps apart
        let tries = 0;
        for (let i = path.length - 1; i >= 0 && tries < 3; i--) {
          const [tx, ty] = path[i];
          if (baseDist(state, tx + 0.5, ty + 0.5) < BOT_BARRICADES.baseClear + 1) continue;
          tries++;
          if (botBarricadeOk(state, p, tx + 0.5, ty + 0.5)) return { x: tx + 0.5, y: ty + 0.5 };
          i -= 5;
        }
        return null;
      }
    }
    return null;
  }
  const d = dist(p, target);
  const crowd = state.enemies.filter((e) => dist(e, p) < 12).length;
  const big = state.enemies.some((e) => dist(e, p) < 14 && ENEMIES[e.type].role !== 'swarm' && ENEMIES[e.type].role !== 'structure' && (ENEMIES[e.type].armor || [0])[0] >= 2);
  const clear = (q, r) => state.players.every((m) => !m.alive || dist(m, q) > r);
  if (id === 'gun_sentry') return crowd >= Math.round(6 * eager) || (zone && crowd >= 3) ? toward(p, target, 0.25) : null;
  if (id === 'flame_sentry') return state.enemies.filter((e) => dist(e, p) < 7).length >= Math.round(5 * eager) ? toward(p, target, 0.3) : null;
  if (id === 'rocket_sentry') return big ? toward(p, target, 0.2) : null;
  if (id === 'minefield') { const q = toward(p, target, 0.55); return d > 5 && crowd >= Math.round(5 * eager) && clear(q, 2.8) ? q : null; }
  if (id === 'at_mines') { const q = toward(p, target, 0.55); return d > 5 && big && clear(q, 2.2) ? q : null; }
  if (id === 'barricades') {
    if (!((zone || state.base) && d > 5 && crowd >= Math.round(6 * eager))) return null;
    const q = toward(p, target, 0.4);
    return botBarricadeOk(state, p, q.x, q.y) ? q : null;
  }
  if (id === 'tar_pit') { const c = bestCluster(state, p, 12, 1.5); return c && c.n >= Math.round(5 * eager) ? c : null; }
  return null;
}

export function makeInputs(state, humanInputs = {}) {
  const inputs = {};
  for (const p of state.players) inputs[p.id] = p.bot ? botInput(state, p) : (humanInputs[p.id] || {});
  return inputs;
}
