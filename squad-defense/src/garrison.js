// Garrison Drop: the TC-1 troop carrier and its cannon-fodder troopers (Doc, 2026-12-07).
//
// state.carriers: { id, owner, x, y, hx, hy, t0, n, comp[], spawned, w, h }  one per call, from the call until it has flown off.
// state.troopers: { id, owner, kind: 'ar'|'smg'|'medic', x, y, fx, fy, hp, maxHp, born, leaveAt, cd, shots, reload, ... }
//
// The sim only needs three things from this file: canGarrison (can the call go ahead), startCarrier (the call lands) and
// updateGarrison (one tick). Bugs read state.troopers in sim.js (they are targets); nothing here touches the players' guns.

import { ENEMIES, GARRISON, TICK_RATE, WEAPONS } from './config.js';
import { rand } from './rng.js';
import { findLandingZone } from './landing.js';
import { flowStep } from './pathing.js';
import { damageEnemy, healAmount, lineOfSight, mod, moveWithCollision, solidForPlayer, norm, addNoise, shotLevel } from './sim.js';

const F = GARRISON.flight;

export const squadFor = (tier) => GARRISON.comp.slice(0, Math.min(GARRISON.comp.length, 3 + Math.max(1, tier)));
export const troopersAlive = (state) => (state.troopers || []).filter((t) => !t.dead).length + (state.carriers || []).reduce((a, c) => a + (c.n - c.spawned), 0);

// The call needs a free slot on the roster and a flat pad on the map (the nearest one to where the beacon lands).
export function canGarrison(state, p, x, y) {
  const n = squadFor(mod(p, 'barracks')).length;
  if (troopersAlive(state) + n > GARRISON.cap) return false;
  return !!findLandingZone(state.map, x, y);
}

export function startCarrier(state, c, caller) {
  const pad = findLandingZone(state.map, c.x, c.y);
  if (!pad) return false;
  const tier = caller ? mod(caller, 'barracks') : 1;
  const comp = squadFor(tier);
  (state.carriers ||= []).push({
    id: state.nextId++, owner: c.owner, x: pad.x, y: pad.y, hx: pad.heading[0], hy: pad.heading[1], w: pad.w, h: pad.h,
    t0: state.tick, n: comp.length, comp, spawned: 0, tier, done: false,
  });
  state.events.push({ type: 'carrier_inbound', x: pad.x, y: pad.y, hx: pad.heading[0], hy: pad.heading[1] });
  return true;
}

// Where the carrier is, in pad coordinates (0 = on the pad), and how it looks: ramp 0..1, lift 0..1 (1 = flying).
export function carrierPose(cr, tick) {
  const t = tick - cr.t0, A = F.approach, S = F.settle;
  const unload = cr.n * F.unloadGap + 14, L = F.lift, O = F.leave;
  const out = { along: 0, lift: 0, ramp: 0, t };
  if (t < A) { const k = t / A; out.along = -F.speed * (1 - k) ** 2; out.lift = 1; out.stage = 'in'; }
  else if (t < A + S) { out.lift = 1 - (t - A) / S; out.stage = 'land'; }
  else if (t < A + S + unload) { out.ramp = Math.min(1, (t - A - S) / 10); out.stage = 'unload'; }
  else if (t < A + S + unload + L) { const k = (t - A - S - unload) / L; out.ramp = 1 - Math.min(1, k * 3); out.lift = k; out.stage = 'lift'; }
  else if (t < A + S + unload + L + O) { const k = (t - A - S - unload - L) / O; out.lift = 1; out.along = F.speed * k * k; out.stage = 'out'; }
  else out.stage = 'gone';
  return out;
}
export const carrierGroundTicks = (n) => F.settle + n * F.unloadGap + 14 + F.lift;

function spawnTrooper(state, cr, kind, i) {
  const tail = 6; // the ramp is at the tail, 6 tiles behind the centre
  const x = cr.x - cr.hx * tail + (rand(state.rng) - 0.5) * 1.6 - cr.hy * (i % 2 ? 1 : -1) * 0.6;
  const y = cr.y - cr.hy * tail + (rand(state.rng) - 0.5) * 1.6 + cr.hx * (i % 2 ? 1 : -1) * 0.6;
  const maxHp = Math.round(GARRISON.hp * (1 + GARRISON.hpPerMk * Math.max(0, cr.tier - 1)));
  const t = {
    id: state.nextId++, owner: cr.owner, kind, x, y, fx: cr.hx, fy: cr.hy, hp: maxHp, maxHp, dead: false,
    born: state.tick, leaveAt: state.tick + GARRISON.stay, cd: 10 + Math.floor(rand(state.rng) * 10), shots: 0, reload: 0, stuck: 0, lx: x, ly: y,
    slot: i, dx: 0, dy: 0, pose: 'walk',
  };
  (state.troopers ||= []).push(t);
  state.events.push({ type: 'trooper_out', x, y, kind });
}

export function damageTrooper(state, t, dmg) {
  if (t.dead) return;
  t.hp -= dmg;
  state.events.push({ type: 'trooper_hit', x: t.x, y: t.y, dmg });
  if (t.hp <= 0) { t.dead = true; state.events.push({ type: 'trooper_down', x: t.x, y: t.y, kind: t.kind }); }
}

function nearestBug(state, t, range) {
  let best = null, bd = range * range;
  for (const e of state.enemies) {
    if (e.dead || ENEMIES[e.type].role === 'structure') continue;
    const d = (e.x - t.x) ** 2 + (e.y - t.y) ** 2;
    if (d < bd && lineOfSight(state, t, e, true)) { bd = d; best = e; }
  }
  return best;
}

function turnTo(t, tx, ty, k = 0.25) {
  const d = norm(tx - t.x, ty - t.y);
  if (d.l < 1e-6) return;
  const nx = t.fx + (d.x - t.fx) * k, ny = t.fy + (d.y - t.fy) * k, l = Math.hypot(nx, ny);
  if (l < 1e-4) { const o = t.fx; t.fx = -t.fy; t.fy = o; return; }
  t.fx = nx / l; t.fy = ny / l;
}

function stepToward(state, t, gx, gy, speed) {
  const d = norm(gx - t.x, gy - t.y);
  if (d.l < 0.05) return false;
  const sp = Math.min(speed, d.l), ox = t.x, oy = t.y;
  moveWithCollision(state, t, d.x * sp, d.y * sp, GARRISON.radius, solidForPlayer);
  let moved = Math.abs(t.x - ox) + Math.abs(t.y - oy);
  if (moved < sp * 0.3 && state._flow && state.mode === 'op') { // boxed in by rock: use the squad flow field the bugs use
    const s = flowStep(state.map, state._flow, t.x, t.y);
    if (s) { const e = norm(s.x - t.x, s.y - t.y); moveWithCollision(state, t, e.x * sp, e.y * sp, GARRISON.radius, solidForPlayer); moved = Math.abs(t.x - ox) + Math.abs(t.y - oy); }
  }
  return moved;
}

function fire(state, t, target) {
  const w = WEAPONS[GARRISON.guns[t.kind]];
  const aim = norm(target.x - t.x, target.y - t.y);
  const s = (rand(state.rng) - 0.5) * 2 * w.spread * GARRISON.spreadMult;
  const d = norm(aim.x - aim.y * s, aim.y + aim.x * s), v = w.speed / TICK_RATE;
  const { lvl } = shotLevel(state, t.x, t.y, target.x, target.y);
  state.shots.push({
    id: state.nextId++, team: 'p', owner: t.owner, src: 'device', kind: GARRISON.guns[t.kind], // 'device': no friendly fire, like sentries
    x: t.x + aim.x * 0.4, y: t.y + aim.y * 0.4, vx: d.x * v, vy: d.y * v, life: Math.ceil(w.range / v), lvl,
    dmg: w.dmg, ap: w.ap, pierce: 0, splash: 0, hit: [], dead: false,
  });
  addNoise(state, t.x, t.y, w.noise);
  state.events.push({ type: 'trooper_shot', id: t.id, kind: GARRISON.guns[t.kind], x: t.x, y: t.y });
  t.cd = w.rate; t.shots++;
  if (t.shots % GARRISON.burst === 0) { t.reload = GARRISON.reloadTicks; }
}

function medicWork(state, t) {
  const m = GARRISON.medic;
  // heal the most hurt friend in range (troopers and players), weakly: 3 HP a second
  let best = null, bf = 1;
  for (const q of state.players) if (q.alive && q.hp < q.maxHp && (q.x - t.x) ** 2 + (q.y - t.y) ** 2 <= m.range ** 2 && q.hp / q.maxHp < bf) { bf = q.hp / q.maxHp; best = q; }
  for (const q of state.troopers) if (!q.dead && q !== t && q.hp < q.maxHp && (q.x - t.x) ** 2 + (q.y - t.y) ** 2 <= m.range ** 2 && q.hp / q.maxHp < bf) { bf = q.hp / q.maxHp; best = q; }
  t.healing = best ? best.id : 0;
  if (!best) return null;
  const amt = m.hps / TICK_RATE;
  if (best.maxHp !== undefined && best.kind) best.hp = Math.min(best.maxHp, best.hp + amt);
  else best.hp = Math.min(best.maxHp, best.hp + healAmount(null, best, amt));
  t.healX = best.x; t.healY = best.y;
  return best;
}

export function updateGarrison(state) {
  // carriers: spawn the squad down the ramp, then fly off
  if (state.carriers && state.carriers.length) {
    for (const cr of state.carriers) {
      const p = carrierPose(cr, state.tick);
      if (p.stage === 'unload') {
        const due = Math.min(cr.n, Math.floor((p.t - F.approach - F.settle - 10) / F.unloadGap) + 1);
        while (cr.spawned < due) { spawnTrooper(state, cr, cr.comp[cr.spawned], cr.spawned); cr.spawned++; }
      }
      if (p.stage === 'lift' || p.stage === 'out' || p.stage === 'gone') while (cr.spawned < cr.n) { spawnTrooper(state, cr, cr.comp[cr.spawned], cr.spawned); cr.spawned++; }
      if (p.stage === 'gone') cr.done = true;
    }
    state.carriers = state.carriers.filter((c) => !c.done);
  }
  if (!state.troopers || !state.troopers.length) return;
  const sp = GARRISON.speed / TICK_RATE;
  for (const t of state.troopers) {
    if (t.dead) continue;
    if (state.tick >= t.leaveAt) { t.dead = true; state.events.push({ type: 'trooper_leave', x: t.x, y: t.y, kind: t.kind }); continue; }
    if (t.cd > 0) t.cd--;
    if (t.reload > 0) t.reload--;
    const owner = state.players[t.owner - 1];
    const lead = owner && owner.alive ? owner : state.players.find((q) => q.alive);
    const medic = t.kind === 'medic';
    const cfg = GARRISON.guns[t.kind];
    // 1. a target: the nearest bug in sight (medics only fight when cornered)
    const range = medic ? GARRISON.medic.sidearmRange : Math.min(GARRISON.sight, WEAPONS[cfg].range);
    const target = state.tick % 3 === t.id % 3 ? (t.target = nearestBug(state, t, range)) : t.target;
    t.target = target && !target.dead ? target : null;
    let moved = false;
    if (medic) {
      const patient = medicWork(state, t);
      if (!patient && lead) { // keep close to the lead so the heal reaches
        const dd = Math.hypot(lead.x - t.x, lead.y - t.y);
        if (dd > GARRISON.follow) moved = stepToward(state, t, lead.x + t.dx, lead.y + t.dy, sp);
      } else if (patient && Math.hypot(patient.x - t.x, patient.y - t.y) > GARRISON.medic.range * 0.7) moved = stepToward(state, t, patient.x, patient.y, sp);
      if (t.target && t.cd === 0 && t.reload === 0 && lineOfSight(state, t, t.target, true)) { // a pistol, for when a bug is on them
        const aim = norm(t.target.x - t.x, t.target.y - t.y);
        damageEnemy(state, t.target, GARRISON.medic.sidearmDmg, t.owner, 'device', false, { ap: 1, x: t.x - aim.x * 3, y: t.y - aim.y * 3, kind: 'pistol' });
        t.cd = GARRISON.medic.sidearmRate;
        state.events.push({ type: 'trooper_shot', id: t.id, kind: 'pistol', x: t.x, y: t.y });
      }
    } else if (t.target && lineOfSight(state, t, t.target, true)) {
      turnTo(t, t.target.x, t.target.y, 0.3); // stands and shoots, badly
      if (t.cd === 0 && t.reload === 0) fire(state, t, t.target);
      if (lead && Math.hypot(lead.x - t.x, lead.y - t.y) > GARRISON.leash) moved = stepToward(state, t, lead.x, lead.y, sp);
    } else if (lead) {
      // no target: walk to a loose spot around the lead (each trooper has its own offset)
      if (!t.dx && !t.dy) { const a = (t.slot * 2.4) + 0.5, r = 2.2 + (t.slot % 3) * 0.7; t.dx = Math.cos(a) * r; t.dy = Math.sin(a) * r; }
      const gx = lead.x + t.dx, gy = lead.y + t.dy;
      if (Math.hypot(lead.x - t.x, lead.y - t.y) > GARRISON.follow) moved = stepToward(state, t, gx, gy, sp * (Math.hypot(lead.x - t.x, lead.y - t.y) > GARRISON.leash ? 1.25 : 1));
    }
    if (moved) {
      if (!medic || !t.target) turnTo(t, t.x + (t.x - t.lx) * 5, t.y + (t.y - t.ly) * 5, 0.3);
      t.pose = 'walk';
    } else t.pose = t.target ? 'fire' : 'idle';
    if (t.target && medic) turnTo(t, t.target.x, t.target.y, 0.3);
    t.lx = t.x; t.ly = t.y;
  }
  // keep them from stacking on one spot
  const L = state.troopers;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
    if (d2 >= 0.5 * 0.5) continue;
    const d = Math.sqrt(d2) || 0.001, push = (0.5 - d) * 0.25, ux = d2 ? dx / d : 1, uy = d2 ? dy / d : 0;
    moveWithCollision(state, a, -ux * push, -uy * push, GARRISON.radius, solidForPlayer);
    moveWithCollision(state, b, ux * push, uy * push, GARRISON.radius, solidForPlayer);
  }
  state.troopers = state.troopers.filter((t) => !t.dead);
}
