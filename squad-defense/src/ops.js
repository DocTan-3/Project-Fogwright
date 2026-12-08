// Operations: objectives, extraction and the spawn director on big maps. Called from sim.js;
// deterministic like the rest of the simulation (seeded RNG in the state, no clocks).
//
// The director keeps the odds impossible: roaming bugs drift in around the squad, "breaches" burst
// out of the ground near the squad every so often (with a short warning), and everything escalates
// with "heat", which rises over time and with every objective the squad touches or completes.

import { ELITE, ENEMIES, LOOT, OPS, SCRAP, TICK_RATE, headcountScale } from './config.js';
import { rand, randInt, randWeighted } from './rng.js';
import { FLOOR } from './map.js';
import { setupBiomes, updateBiomes, onBiomeKill } from './biomes.js';
import { updateSides } from './sides.js';
import { placeGuards } from './guards.js';
import { addDevice, bank, dropLoot, dropScrap, endMission, spawnEnemy } from './sim.js';

// bugs per squad size
export function opScale(n) {
  // a bit faster than headcount: every player brings support calls of their own
  return n <= 4 ? n / 4 : n <= 8 ? n / 4 : 2 * (n / 8) ** 0.9;
}

export function setupOperation(state, opts) {
  const n = opts.players.length;
  const scale = opScale(n) * (state.tierBudget ?? 1) * OPS.levels[state.level].scale;
  state.op = {
    heat: 1,
    nextHeatAt: OPS.levels[state.level].heatEvery,
    nextAmbient: TICK_RATE * 15, // a short quiet moment after the drop
    nextBreach: TICK_RATE * 50,
    breaches: [],
    scale,
    hpMult: headcountScale(n).enemyHp,
    objectives: [],
  };
  for (const t of state.map.tanks) state.props.push({ id: state.nextId++, type: 'tank', x: t.x, y: t.y, hp: OPS.tank.hp, r: OPS.tank.radius, dead: false });
  setupBiomes(state, state.level);
  for (const o of state.map.objectives) {
    const obj = { id: o.id, type: o.type, x: o.x, y: o.y, done: false, touched: false, progress: 0, need: 0 };
    if (o.type === 'nests') {
      obj.nestIds = [];
      for (const nest of o.nests) {
        spawnEnemy(state, 'nest', nest, Math.sqrt(scale), false);
        const e = state.enemies[state.enemies.length - 1];
        e.x = nest.x; e.y = nest.y;
        e.broodAt = 0;
        obj.nestIds.push(e.id);
      }
      obj.need = obj.nestIds.length;
    } else if (o.type === 'uplink') {
      obj.need = OPS.uplink.need; obj.r = OPS.uplink.radius;
    } else if (o.type === 'terminal') {
      obj.need = OPS.terminal.need; obj.r = OPS.terminal.radius; obj.status = 'idle';
      addDevice(state, 'terminal', Math.floor(o.x), Math.floor(o.y), 0);
      obj.deviceId = state.devices[state.devices.length - 1].id;
    } else if (o.type === 'sample') {
      obj.item = { x: o.x, y: o.y }; obj.carrier = 0; obj.need = 1;
    }
    state.op.objectives.push(obj);
  }
  placeGuards(state, spawnEnemy, scale);
}

const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

function heatUp(state, amount, why) {
  const op = state.op;
  const before = op.heat;
  op.heat = Math.min(OPS.heatMax, op.heat + amount);
  if (op.heat !== before) state.events.push({ type: 'heat', heat: op.heat, why });
}

export function allObjectivesDone(state) {
  return state.op.objectives.every((o) => o.done);
}

// Where breaches aim right now: the point the squad must hold, if any.
export function defendPoint(state) {
  if (state.phase === 'extract') return state.extract;
  for (const o of state.op.objectives) {
    if (o.done) continue;
    if (o.type === 'terminal' && o.status === 'upload') return o;
    if (o.type === 'uplink' && o.active) return o;
  }
  return null;
}

export function updateOperation(state) {
  const t = state.tick;
  const op = state.op;
  const alive = state.players.filter((p) => p.alive);
  updateSides(state); updateBiomes(state);
  if (t >= op.nextHeatAt) { op.nextHeatAt += OPS.levels[state.level].heatEvery; heatUp(state, 1, 'time'); }

  for (const o of op.objectives) {
    if (o.done) continue;
    const near = (r) => alive.filter((p) => d2(p, o) <= r * r);
    if (!o.touched && near(20).length) { o.touched = true; state.events.push({ type: 'objective_found', id: o.id }); }
    if (o.type === 'nests') {
      o.progress = o.need - o.nestIds.length;
      if (!o.nestIds.length) complete(state, o);
    } else if (o.type === 'uplink') {
      o.active = near(o.r).length > 0;
      if (o.active) { o.progress++; if (o.progress >= o.need) complete(state, o); }
    } else if (o.type === 'terminal') {
      if (o.status === 'idle' && near(o.r).length) { o.status = 'upload'; state.events.push({ type: 'upload_start', id: o.id }); }
      if (o.status === 'upload') { o.progress++; if (o.progress >= o.need) { o.status = 'done'; complete(state, o); } }
    } else if (o.type === 'sample') {
      const carrier = o.carrier ? state.players[o.carrier - 1] : null;
      if (carrier && !carrier.alive) {
        carrier.carrying = false; o.carrier = 0;
        state.events.push({ type: 'sample_dropped', x: o.item.x, y: o.item.y });
      } else if (carrier) {
        o.item.x = carrier.x; o.item.y = carrier.y;
      } else {
        const p = alive.find((q) => !q.carrying && d2(q, o.item) <= 0.9 * 0.9);
        if (p) { o.carrier = p.id; p.carrying = true; state.events.push({ type: 'sample_taken', id: p.id }); }
      }
      if (d2(o.item, state.extract) <= state.extract.r ** 2) {
        if (o.carrier) state.players[o.carrier - 1].carrying = false;
        o.carrier = 0;
        complete(state, o);
      }
    }
  }

  // extraction: once every objective is done, step into the zone to call the dropship
  const ex = state.extract;
  if (!ex.calledAt && allObjectivesDone(state) && alive.some((p) => d2(p, ex) <= ex.r * ex.r)) {
    ex.calledAt = t; ex.arriveAt = t + OPS.levels[state.level].extractTicks;
    state.phase = 'extract';
    heatUp(state, 1, 'extract');
    state.events.push({ type: 'extract_called', at: ex.arriveAt });
  }
  if (ex.calledAt && t >= ex.arriveAt) {
    for (const p of state.players) if (p.alive && d2(p, ex) <= ex.r * ex.r) { p.extracted = true; state.extracted++; bank(state, p); }
    endMission(state, state.extracted > 0 ? 'win' : 'lose', state.extracted > 0 ? `${state.extracted} extracted` : 'nobody made the dropship');
    return;
  }
  if (t >= state.timeLimit) { endMission(state, 'lose', 'out of time'); return; }

  director(state, alive);
}

function complete(state, o) {
  o.done = true;
  o.progress = o.need;
  o.active = false;
  heatUp(state, 1, 'objective');
  state.reinforcements += OPS.reinforcePerObjective;
  dropScrap(state, o.x + 1, o.y + 1, SCRAP.objectiveBonus);
  for (const [res, v] of Object.entries(LOOT.objective[o.type] ?? {})) dropLoot(state, o.x - 1, o.y + 1, res, v);
  state.events.push({ type: 'objective_done', id: o.id, kind: o.type });
}

export function opFlowSources(state) {
  const { map } = state;
  const src = [];
  for (const p of state.players) if (p.alive) src.push(Math.floor(p.y) * map.w + Math.floor(p.x));
  for (const o of state.op.objectives) {
    if (o.type !== 'terminal' || o.status !== 'upload') continue;
    const tx = Math.floor(o.x), ty = Math.floor(o.y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (map.tiles[(ty + dy) * map.w + tx + dx] === FLOOR) src.push((ty + dy) * map.w + tx + dx);
  }
  if (!src.length) src.push(Math.floor(map.drop.y) * map.w + Math.floor(map.drop.x));
  return src;
}

export function onDeviceLost(state, d) {
  if (d.type !== 'terminal') return;
  const o = state.op.objectives.find((q) => q.type === 'terminal' && q.deviceId === d.id);
  if (!o || o.done) return;
  // the terminal is wrecked: the upload restarts once someone reboots it (stands next to it)
  o.status = 'idle'; o.progress = 0;
  addDevice(state, 'terminal', d.tx, d.ty, 0);
  const nd = state.devices[state.devices.length - 1];
  nd.hp = Math.round(nd.maxHp * OPS.terminal.resetHpPct);
  o.deviceId = nd.id;
  state.events.push({ type: 'terminal_down', x: d.x, y: d.y });
}

export function onEnemyKilled(state, e) {
  onBiomeKill(state, e);
  if (e.type !== 'nest') return;
  for (const o of state.op.objectives) {
    if (o.type === 'nests' && o.nestIds.includes(e.id)) o.nestIds = o.nestIds.filter((id) => id !== e.id);
  }
}

// ---- Director --------------------------------------------------------------------------------

// Players bunched together (within OPS.blob.radius of one another): past 6 of them, +5% bugs per extra player.
export function blobMult(alive) {
  const { from, perExtra, radius } = OPS.blob;
  let best = 0;
  for (const p of alive) best = Math.max(best, alive.filter((q) => d2(p, q) <= radius * radius).length);
  return 1 + perExtra * Math.max(0, best - from);
}

function director(state, alive) {
  const t = state.tick;
  const op = state.op;
  if (!alive.length) return;
  const blob = blobMult(alive);

  // despawn stragglers far from everyone (not nests or bosses)
  for (const e of state.enemies) {
    const role = ENEMIES[e.type].role;
    if (role === 'structure' || role === 'boss' || (e.ai && e.ai.mode !== 'hunt')) continue;
    if (alive.every((p) => d2(p, e) > OPS.despawnDist * OPS.despawnDist)) e.dead = true;
  }

  // roaming bugs drift in from out of sight
  if (t >= op.nextAmbient) {
    op.nextAmbient = t + OPS.ambientEvery;
    const roaming = state.enemies.filter((e) => !e.dead && ENEMIES[e.type].role !== 'structure').length;
    if (roaming < OPS.ambientCap(op.heat) * op.scale) {
      const who = alive[randInt(state.rng, alive.length)];
      const spot = findSpot(state, who, 20, 28, 15);
      if (spot) for (let i = 0; i < Math.round(OPS.ambientGroup(op.heat) * Math.sqrt(Math.max(1, op.scale)) * blob); i++) spawnEnemy(state, pickType(state, false), spot, hpMult(op), eliteRoll(state));
    }
  }

  // breaches: a warning, then a burst of bugs out of the ground
  const target = defendPoint(state);
  if (t >= op.nextBreach) {
    op.nextBreach = t + (target ? OPS.defendBreachEvery : OPS.breachEvery(op.heat));
    const at = target || alive[randInt(state.rng, alive.length)];
    const spot = findSpot(state, at, 8, 13, 6);
    if (spot) {
      op.breaches.push({ x: spot.x, y: spot.y, at: t + OPS.breachWarn, budget: Math.round(OPS.breachBudget(op.heat) * op.scale * blob) });
      state.events.push({ type: 'breach_warn', x: spot.x, y: spot.y });
    }
  }
  for (const b of op.breaches) {
    if (b.at > t) continue;
    b.done = true;
    let left = b.budget;
    while (left > 0) {
      const type = pickType(state, true);
      left -= ENEMIES[type].cost;
      spawnEnemy(state, type, b, hpMult(op), eliteRoll(state));
    }
    const bossAlive = state.enemies.some((e) => e.type === 'broodmother');
    if (op.heat >= 6 && !bossAlive && rand(state.rng) < 0.12) spawnEnemy(state, 'broodmother', b, hpMult(op), false);
    state.events.push({ type: 'breach', x: b.x, y: b.y });
  }
  op.breaches = op.breaches.filter((b) => !b.done);
}

function hpMult(op) {
  return op.hpMult * (1 + 0.03 * (op.heat - 1));
}

function eliteRoll(state) {
  return rand(state.rng) < ELITE.chancePerWave * 1.6 * (state.op.heat - 1);
}

function pickType(state, breach) {
  const h = state.op.heat;
  const w = [['skitter', breach ? 3 : 5], ['warrior', 4]];
  if (h >= 2) w.push(['spitter', 2 + h * 0.2]);
  if (h >= 3) w.push(['ravager', 0.8 + h * 0.15]);
  return randWeighted(state.rng, w);
}

// open ground between dMin and dMax tiles from `from`, reachable by bugs, not right next to a player
function findSpot(state, from, dMin, dMax, clear) {
  const { map } = state;
  for (let i = 0; i < 30; i++) {
    let dx = rand(state.rng) * 2 - 1, dy = rand(state.rng) * 2 - 1;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l < 0.1 || l > 1) continue;
    const d = dMin + rand(state.rng) * (dMax - dMin);
    dx = (dx / l) * d; dy = (dy / l) * d;
    const x = from.x + dx, y = from.y + dy;
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 1 || ty < 1 || tx >= map.w - 1 || ty >= map.h - 1) continue;
    const k = ty * map.w + tx;
    if (map.tiles[k] !== FLOOR || !(state._flow && state._flow[k] < Infinity)) continue;
    if (state.players.some((p) => p.alive && d2(p, { x, y }) < clear * clear)) continue;
    return { x: tx + 0.5, y: ty + 0.5 };
  }
  return null;
}
