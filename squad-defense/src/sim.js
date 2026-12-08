// The mission simulation. Pure and deterministic: step(state, inputs) advances one fixed tick
// using only the state, the inputs and the seeded RNG stored in the state. No rendering, no DOM,
// no clocks, no Math.random. Every player (human or bot) acts only through the same input object,
// so the same code can later run on an authoritative server that receives inputs over the network.
//
// Input (all fields optional):
//   { mx, my,            move direction, each -1..1
//     run,               hold to sprint (uses stamina)
//     ax, ay,            aim point in world tiles
//     fire,              hold to shoot
//     swap, reload,      edge-triggered buttons
//     ready,             skip the rest of the build/intermission timer
//     item,              backup item slot to use (0 or 1)
//     device: { slot, x, y },  place a device from loadout slot at a world point
//     strat:  { slot, x, y } } call a stratagem from loadout slot at a world point

import { hitMult, hitSide, armorOf, SIDE } from './armor.js';
import { makeRng, rand, randInt, randPick } from './rng.js';
import {
  BACKPACKS, BACKPACK_IDS, PACK_DIVS, PACKS, packKey, zeroLoot, DEFAULT_MODS, DEVICES, ELITE, LOOT, LOOT_TYPES, MOD_CAPS, PRIMARIES, SECONDARIES, SUPPORT_WEAPONS, TIERS, DEFENSE_LEVELS, ENEMIES, ITEMS, ITEM_IDS, LOADOUT_SLOTS, OPS, POD_DROP, RULES, SCRAP, STRATAGEMS,
  STRATAGEM_IDS, TICK_RATE, WEAPONS, IMPACT, IMPACT_MASS, PLATE, BIOME_RULES, BIOMES, headcountScale, ATTACHMENTS, PERKS, weaponFor, difficultyLevel, leadOf, JET_STRIKES,
} from './config.js';
import { FLOOR, WALL, generateMap, isRock, heightAt, blocksShotAt, solidAt, fireClear, walkClear } from './map.js';
import { generateOpMap } from './opmap.js';
import { choosePads } from './landing.js';
import { generateWaves } from './waves.js';
import { computeFlow, computeFlowTo, distanceTo, flowStep } from './pathing.js';
import { setupSides, startRepair, updateSides } from './sides.js';
import { maybeStandDown, updateUnaware } from './guards.js';
import { canGarrison, damageTrooper, startCarrier, updateGarrison } from './garrison.js';
import { opFlowSources, setupOperation, updateOperation, onDeviceLost, onEnemyKilled } from './ops.js';

const MAX_TICKS = TICK_RATE * 60 * 30;

// ---- Setup -------------------------------------------------------------------

// Loadouts are checked against the slots the player's modifiers allow; which gear a player owns
// is the profile's business (src/progression.js), not the simulation's.
export function validateLoadout(lo, mods = DEFAULT_MODS) {
  const out = {
    primary: lo?.primary ?? 'assault_rifle',
    secondary: lo?.secondary ?? 'sidearm',
    backpack: lo?.backpack ?? 'none',
    perk: lo?.perk ?? null, teamPerk: lo?.teamPerk ?? null,
    attach: { primary: (lo?.attach?.primary ?? []).slice(), secondary: (lo?.attach?.secondary ?? []).slice() },
    support: lo?.support ?? null, // third slot: rocket launcher, railgun or disposable tube (starts empty)
    items: (lo?.items ?? ITEM_IDS.slice(0, mods.itemSlots ?? 2)).slice(),
    stratagems: (lo?.stratagems ?? ['resupply', 'gun_sentry', 'minefield', 'napalm'].slice(0, mods.supportSlots ?? 4)).slice(),
  };
  if (!PRIMARIES.includes(out.primary)) throw new Error(`${out.primary} is not a main weapon`);
  if (out.primary === 'shield' && WEAPONS[out.secondary].hands !== 1) throw new Error('a shield pairs with a one-handed weapon only');
  if (!SECONDARIES.includes(out.secondary)) throw new Error(`${out.secondary} is not a secondary`);
  if (!BACKPACK_IDS.includes(out.backpack)) throw new Error(`${out.backpack} is not a backpack`);
  if (out.support && !SUPPORT_WEAPONS.includes(out.support)) throw new Error(`${out.support} is not a support weapon`);
  if (out.perk && PERKS[out.perk]?.kind !== 'personal') throw new Error(`${out.perk} is not a personal perk`);
  if (out.teamPerk && PERKS[out.teamPerk]?.kind !== 'team') throw new Error(`${out.teamPerk} is not a team perk`);
  for (const slot of ['primary', 'secondary']) {
    const slots = new Set();
    for (const id of out.attach[slot]) {
      const a = ATTACHMENTS[id];
      if (!a || !a.types.includes(WEAPONS[out[slot]].type) || slots.has(a.slot)) throw new Error(`bad attachment ${id} on ${slot}`);
      slots.add(a.slot);
    }
  }
  const check = (list, ids, n, what) => {
    if (list.length > n || new Set(list).size !== list.length || !list.every((x) => ids.includes(x))) throw new Error(`bad ${what}: ${list}`);
  };
  check(out.items, ITEM_IDS, mods.itemSlots ?? LOADOUT_SLOTS.items, 'items');
  check(out.stratagems, STRATAGEM_IDS, mods.supportSlots ?? LOADOUT_SLOTS.stratagems, 'stratagems');
  return out;
}

function pickN(r, ids, n) {
  const pool = ids.slice();
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool.splice(randInt(r, pool.length), 1)[0]);
  return out;
}

export function randomLoadout(r) {
  return {
    primary: randPick(r, PRIMARIES.filter((w) => w !== 'shield')),
    secondary: randPick(r, SECONDARIES),
    items: pickN(r, ITEM_IDS, LOADOUT_SLOTS.items),
    stratagems: pickN(r, STRATAGEM_IDS, LOADOUT_SLOTS.stratagems),
  };
}

// opts: { seed, mode?: 'defense' | 'op', tier?: 0..9,
//         players: [{ loadout?, mods?, look?, level?, bot?, name?, personality?, squad? }], difficulty?, waves? }
// 'defense' is milestone 1 (hold the base through waves, then extract). 'op' is an operation on a
// big map: objectives, a spawn director, then extraction.
export function createMission(opts) {
  const seed = String(opts.seed ?? 1);
  const mode = opts.mode ?? 'defense';
  const op = mode === 'op';
  const level = opts.difficulty == null ? (op ? 2 : 1) : difficultyLevel(opts.difficulty);
  const lv = OPS.levels[level];
  const dl = DEFENSE_LEVELS[level];
  const map = op ? generateOpMap(seed, { w: opts.mapW ?? lv.w, h: opts.mapH ?? lv.h, objectives: lv.objectives, biomes: opts.biomes ?? lv.biomes, only: opts.biomeOnly }) : generateMap(seed, { w: opts.mapW ?? dl.w, h: opts.mapH ?? dl.h });
  if (!op) choosePads(map);
  const n = opts.players.length;
  if (n < 1 || n > RULES.maxPlayerCap) throw new Error(`player count ${n} out of range`);
  const scale = headcountScale(n);
  const tier = opts.tier != null ? TIERS[opts.tier] : null;
  const waves = op ? [] : generateWaves(seed, n, map.spawns.length, { difficulty: (opts.difficulty == null ? 1 : dl.budget * (n > 6 ? 0.4 : 1)) * (tier ? tier.budget : 1), waves: opts.waves ?? dl.waves, bossHp: opts.difficulty == null ? 1 : dl.boss });
  const baseHp = Math.round(RULES.baseHp * scale.baseHp * (op || opts.difficulty == null ? 1 : dl.baseHp));
  const state = {
    version: 2,
    level,
    timeLimit: lv.time,
    mode,
    seed,
    tick: 0,
    rng: makeRng(`sim:${seed}`),
    map,
    waves,
    base: op ? null : { x: map.base.x, y: map.base.y, hp: baseHp, maxHp: baseHp },
    props: [], // fuel tanks and other breakables
    wallHp: {}, // damage taken by destructible wall tiles, by tile index
    players: [],
    enemies: [],
    shots: [],
    devices: [],
    calls: [],
    zones: [], // thrown items working on the ground: fuses, cloud, decoy
    pickups: [], // loot (scrap and R&D resources) and dropped support weapons
    banked: zeroLoot(), // loot carried onto the dropship
    tier: opts.tier ?? null,
    tierHp: tier ? tier.hp : 1,
    tierBudget: tier ? tier.budget : 1,
    events: [],
    phase: op ? 'op' : 'prep', // defense: prep -> wave -> intermission -> ... -> extract; op: op -> extract
    phaseEndsAt: op ? 0 : RULES.prepTicks,
    reinforcements: op ? OPS.reinforcements : RULES.reinforcements(n),
    beacons: [],
    troopers: [], // Garrison Drop: cannon-fodder allies
    carriers: [], // TC-1 troop carriers, from the call until they fly off
    extract: { x: map.extract.x, y: map.extract.y, r: op ? OPS.extract.radius : RULES.extractRadius, calledAt: 0, arriveAt: 0, nextTrickle: 0 },
    extracted: 0,
    waveIndex: 0,
    waveStart: 0,
    spawnCursor: 0,
    result: null,
    nextId: 1,
    _flow: null,
    _blocked: null,
    _dirty: true,
  };
  if (op) setupOperation(state, opts); else setupSides(state, opts.difficulty == null ? {} : dl);
  scatterScrap(state, op);
  scatterPacks(state, op, level);
  opts.players.forEach((p, i) => {
    const mods = { ...DEFAULT_MODS, ...(p.mods || {}) };
    const lo = validateLoadout(p.loadout, mods);
    const pos = op ? dropPoint(state, i) : spawnPoint(state, i);
    const maxHp = Math.max(40, Math.round(RULES.playerHp + (mods.hp ?? 0)));
    state.players.push({
      id: i + 1,
      name: p.name ?? `P${i + 1}`,
      level: p.level ?? null,
      mods,
      look: p.look ?? null,
      bot: !!p.bot,
      squad: p.squad ?? 1, // two squads on one map is a later option; everything keys on this
      personality: p.personality ?? null,
      carrying: false,
      loadout: lo,
      x: pos.x, y: pos.y, fx: 1, fy: 0,
      hp: maxHp, maxHp, alive: true, downAt: 0, gibbed: false, reviving: 0, reviveWork: 0, extracted: false,
      stamina: maxStamina(mods), restAt: 0, exhausted: false, running: false,
      slot: lo.primary === 'shield' ? 1 : 0, // with a shield in the off hand you fight with the secondary
      shield: lo.primary === 'shield' ? { hp: WEAPONS.shield.shieldDef.hp, until: 0 } : null,
      perk: lo.perk, teamPerk: lo.teamPerk, stillTicks: 0, hasteUntil: 0, hasteMult: 0, manning: 0,
      guns: [lo.primary, lo.secondary, lo.support].map((id, i) => (id ? newGun(id, i < 2 ? lo.attach[i ? 'secondary' : 'primary'] : null) : null)), // [primary, secondary, support or null]
      backpack: lo.backpack, boostUntil: 0, boostReadyAt: 0, boostDx: 0, boostDy: 0,
      items: lo.items.map((id) => { const n = itemMax(mods, id) + (lo.backpack === 'triage' && ['medkit', 'mend'].includes(id) ? 1 : 0); return { id, charges: n, max: n }; }), // Triage Pack: healing items +1 charge
      strats: lo.stratagems.map((id) => ({ id, readyAt: 0, charges: STRATAGEMS[id].kind === 'charge' ? STRATAGEMS[id].charges + (mods.charges ?? 0) : null })),
      itemCd: 0,
      loot: zeroLoot(), // carried: dropped on death, banked on extraction
      stats: { kills: 0, damage: 0, deviceDamage: 0, teamDamage: 0, deaths: 0, devicesPlaced: 0, itemsUsed: 0, stratsUsed: 0, shots: 0 },
    });
  });
  for (const p of state.players) rigGun(p, p.guns[2]);
  if (opts.pods !== false) planPods(state);
  if (state.players.some((q) => q.teamPerk === 'aerial_survey')) { const q = state.players[0]; state.survey = { x: Math.round(q.x), y: Math.round(q.y), r: 45 }; }
  return state;
}

// ---- Mission-start drop pods -----------------------------------------------------------------
// Each soldier gets a landing spot near the start: open ground on the same height level, reachable from
// the start, clear of ramps, mud, cliffs and the base, and at least POD_DROP.spacing from the other pods.
// Chosen without the rng, so it never shifts the mission's random stream.
function podSpot(state, from, placed) {
  const m = state.map, D = POD_DROP, lvl = heightAt(m, from.x, from.y), R = Math.ceil(D.reach);
  const cand = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= D.reach * D.reach) cand.push([dx, dy]);
  cand.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
  for (const [dx, dy] of cand) {
    const x = from.x + dx, y = from.y + dy, tx = Math.floor(x), ty = Math.floor(y), k = ty * m.w + tx;
    if (tx < 1 || ty < 1 || tx >= m.w - 1 || ty >= m.h - 1) continue;
    if (heightAt(m, x, y) !== lvl) continue;
    if ((m.ramp && m.ramp[k]) || (m.mud && m.mud[k]) || (m.cliff && m.cliff[k])) continue;
    if (inBase(state, x, y, 1.2)) continue;
    let bad = false;
    for (const [ox, oy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) if (solidAt(m, x + ox, y + oy) || heightAt(m, x + ox, y + oy) !== lvl) { bad = true; break; }
    if (bad || placed.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < D.spacing * D.spacing)) continue;
    if (!walkClear(m, from.x, from.y, x, y, 0.4)) continue;
    return { x, y };
  }
  return { x: from.x, y: from.y };
}

function planPods(state) {
  const D = POD_DROP, n = state.players.length, gap = n > 1 ? Math.min(D.gap, Math.floor(D.maxSpread / (n - 1))) : 0, placed = [];
  state.players.forEach((p, i) => {
    const spot = podSpot(state, { x: p.x, y: p.y }, placed);
    placed.push(spot); p.x = spot.x; p.y = spot.y;
    const fallAt = D.lead + i * gap, dropAt = fallAt + D.fall, openAt = dropAt + D.hatch;
    p.pod = { fallAt, dropAt, openAt, readyAt: openAt + D.step, x: spot.x, y: spot.y };
  });
}

export const inPod = (state, p) => !!p.pod && state.tick < p.pod.readyAt;

// Events for the three beats (the client draws from the state; these are for sound), and the skip: a
// player who skips has their own pod land at once. The others carry on.
function updatePods(state, inputs) {
  const t = state.tick;
  for (const p of state.players) {
    const q = p.pod;
    if (!q || t > q.readyAt) continue;
    if (inputs[p.id]?.skip && t < q.readyAt) { q.fallAt = Math.min(q.fallAt, t - 40); q.dropAt = Math.min(q.dropAt, t - 20); q.openAt = Math.min(q.openAt, t); q.readyAt = t + 1; q.skipped = true; }
    if (t === q.fallAt) state.events.push({ type: 'pod_fall', id: p.id, x: q.x, y: q.y, ticks: q.dropAt - q.fallAt });
    if (t === q.dropAt) {
      state.events.push({ type: 'pod_land', id: p.id, x: q.x, y: q.y, noise: POD_DROP.noise });
      // crush: the same blow as a reinforcement pod (500 damage, armor pierce 5, 2 tiles) on bugs only; squadmates and deployables are never hit by a start landing
      const P = RULES.pod, hit = { ap: P.ap, x: q.x, y: q.y, kind: 'blast' };
      for (const e of state.enemies) {
        if (e.dead || ENEMIES[e.type]?.role === 'structure') continue;
        const rr = P.radius + e.r;
        if ((e.x - q.x) ** 2 + (e.y - q.y) ** 2 <= rr * rr) damageEnemy(state, e, P.dmg, p.id, 'pod', true, hit);
      }
    }
    if (t === q.openAt) state.events.push({ type: 'pod_open', id: p.id, x: q.x, y: q.y });
    if (t === q.readyAt) state.events.push({ type: 'pod_out', id: p.id, x: q.x, y: q.y });
  }
}

// Start and respawn spots: the 16 tiles in the ring two tiles out from the base edge (no trig).
const RING = [];
for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 3) RING.push([dx, dy]);

// a player's modifier (0 when absent); see DEFAULT_MODS and src/progression.js
export function mod(p, k) { return p.mods?.[k] ?? 0; }
// Team perks count once per squad: one squadmate bringing it is enough.
const squadHas = (state, perk, squad = 1) => state.players.some((q) => q.squad === squad && q.teamPerk === perk);
function haste(state, p, mult, secs) {
  if (p.perk !== 'adrenaline_link') return;
  p.hasteUntil = state.tick + secs * TICK_RATE; p.hasteMult = mult;
}
// A noise bugs can hear (operations): where, how far, for how long.
export function addNoise(state, x, y, r, secs = 3) {
  if (!(r > 0)) return;
  (state.noises ||= []).push({ x, y, r, until: state.tick + Math.round(secs * TICK_RATE) });
}
function maxStamina(mods) { return RULES.stamina * (1 + (mods.stamina ?? 0)); }
function itemMax(mods, id) {
  return ITEMS[id].charges + (mods.itemCharges ?? 0) + (id === 'frag' ? (mods.frag ?? 0) : 0);
}
// cooldown multiplier for a call: the tree's per-role cooldown cut, capped
function cdMult(p, def) { return 1 - Math.min(MOD_CAPS.cd, mod(p, `cd_${def.role}`) + mod(p, 'cd_all')); }
export function healAmount(giver, taker, amount) {
  return Math.round(amount * (1 + (giver ? mod(giver, 'healDone') : 0)) * (1 + mod(taker, 'healRecv')) * (mod(taker, 'berserk') ? 0.5 : 1));
}


// Drop spots in operations: a loose cluster around the drop zone (no trig).
export function dropPoint(state, i) {
  const [dx, dy] = RING[(i * 7) % RING.length];
  const c = state.map.drop;
  const x = c.x + dx * 0.8, y = c.y + dy * 0.8;
  return isRock(state.map, Math.floor(x), Math.floor(y)) ? { x: c.x, y: c.y } : { x, y };
}

function spawnPoint(state, i) {
  const [dx, dy] = RING[(i * 7) % RING.length];
  return { x: state.base.x + dx, y: state.base.y + dy };
}

// ---- Derived caches (not part of the serialized state) --------------------------

// Operations re-aim the bugs' flow field at the squad every half second.
const OP_FLOW_EVERY = 10;

function refreshCaches(state) {
  // In an operation the bugs path toward the squad, so the field is rebuilt every OP_FLOW_EVERY
  // ticks from the squad's positions. Those source tiles live in the state (flowSrc, flowAt), so a
  // resumed state rebuilds exactly the same field.
  const opStale = state.mode === 'op' && state.tick - (state.flowAt ?? -99) >= OP_FLOW_EVERY;
  if (!state._dirty && state._flow && !opStale) return;
  if (state._dirty || !state._blocked) {
    const blocked = new Map();
    for (const d of state.devices) if (DEVICES[d.type].blocks) blocked.set(d.ty * state.map.w + d.tx, d);
    state._blocked = blocked;
    state._blockKey = {}; // new identity whenever blocking changes (bots cache navigation on it)
  }
  if (state.mode === 'op') {
    if (opStale || !state.flowSrc) { state.flowSrc = opFlowSources(state); state.flowAt = state.tick; }
    state._flow = computeFlowTo(state.map, state.flowSrc, state._blocked);
  } else state._flow = computeFlow(state.map, state._blocked);
  state._dirty = false;
}

export function flowField(state) {
  refreshCaches(state);
  return state._flow;
}

export function inBase(state, x, y, pad = 0) {
  if (!state.base) return false;
  const h = RULES.baseHalf + pad;
  return Math.abs(x - state.base.x) < h && Math.abs(y - state.base.y) < h;
}

export function baseDist(state, x, y) {
  if (!state.base) return Infinity;
  const dx = Math.max(Math.abs(x - state.base.x) - RULES.baseHalf, 0);
  const dy = Math.max(Math.abs(y - state.base.y) - RULES.baseHalf, 0);
  return Math.sqrt(dx * dx + dy * dy);
}

export function solidForPlayer(state, x, y, r) {
  for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0], [-r, 0], [r, 0], [0, -r], [0, r]]) { // corners, edge middles and centre: a small rock cannot hide inside the box
    const px = x + ox, py = y + oy;
    const tx = Math.floor(px), ty = Math.floor(py);
    if (solidAt(state.map, px, py)) return true;
    if (state._blocked.has(ty * state.map.w + tx)) return true;
    if (inBase(state, px, py)) return true;
  }
  return false;
}

export function moveWithCollision(state, ent, dx, dy, r, solid) {
  if (dx && !solid(state, ent.x + dx, ent.y, r)) ent.x += dx;
  if (dy && !solid(state, ent.x, ent.y + dy, r)) ent.y += dy;
}

function solidForEnemy(state, x, y, r) {
  const rr = Math.min(r, 0.3);
  for (const [ox, oy] of [[-rr, -rr], [rr, -rr], [-rr, rr], [rr, rr], [0, 0], [-rr, 0], [rr, 0], [0, -rr], [0, rr]]) {
    if (solidAt(state.map, x + ox, y + oy)) return true;
  }
  return false;
}

// true when no rock tile lies on the straight line between a and b (sampled every half tile).
// With fire = true the check is for shooting and seeing: cliffs let fire pass from above (ledge fire).
// Walkers (melee bugs) use the plain check, so they never push into a cliff they can see over.
export function lineOfSight(state, a, b, fire = false) {
  if (fire) return fireClear(state.map, a.x, a.y, b.x, b.y);
  const dx = b.x - a.x, dy = b.y - a.y;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.25);
  for (let i = 1; i < n; i++) {
    if (solidAt(state.map, a.x + (dx * i) / n, a.y + (dy * i) / n)) return false;
  }
  return true;
}

export function norm(x, y) {
  const l = Math.sqrt(x * x + y * y);
  return l > 1e-9 ? { x: x / l, y: y / l, l } : { x: 0, y: 0, l: 0 };
}

// ---- Step -------------------------------------------------------------------------

export function step(state, inputs = {}) {
  if (state.result) return state;
  state.events = [];
  state.tick++;
  refreshCaches(state);
  updateWaves(state);
  updatePods(state, inputs);
  for (const p of state.players) if (!inPod(state, p)) updatePlayer(state, p, inputs[p.id] || {});
  if (state.tick % TICK_RATE === 0) medicAura(state);
  updateDrones(state);
  updateCalls(state);
  updateGarrison(state);
  updateBeacons(state);
  for (const ev of state.events) if (ev.noise && ev.x !== undefined && ev.item !== 'decoy') addNoise(state, ev.x, ev.y, ev.noise, 3);
  if (state.noises) state.noises = state.noises.filter((n) => n.until > state.tick);
  updateZones(state);
  updatePickups(state);
  refreshCaches(state);
  updateDevices(state);
  for (const e of state.enemies) updateEnemy(state, e);
  updateShots(state);
  cleanup(state);
  if (state.result) return state;
  if (state.base && state.base.hp <= 0) { state.base.hp = 0; endMission(state, 'lose', 'base destroyed'); }
  else if (state.players.every((p) => !p.alive && !p.extracted) && !state.beacons.length) endMission(state, 'lose', 'squad wiped out');
  else if (state.tick >= MAX_TICKS) endMission(state, 'lose', 'timeout');
  return state;
}

export function endMission(state, result, reason) {
  state.result = result;
  state.endReason = reason;
  state.events.push({ type: 'end', result, reason });
}

function updateWaves(state) {
  if (state.mode === 'op') { updateOperation(state); return; }
  updateSides(state);
  const t = state.tick;
  if ((state.phase === 'prep' || state.phase === 'intermission') && t >= state.phaseEndsAt) {
    state.waveIndex++;
    state.phase = 'wave';
    state.waveStart = t;
    state.spawnCursor = 0;
    state.events.push({ type: 'wave', wave: state.waveIndex });
  }
  if (state.phase === 'extract') { updateExtraction(state); return; }
  if (state.phase !== 'wave') return;
  const wave = state.waves[state.waveIndex - 1];
  while (state.spawnCursor < wave.spawns.length && wave.spawns[state.spawnCursor].at <= t - state.waveStart) {
    const s = wave.spawns[state.spawnCursor++];
    spawnEnemy(state, s.type, state.map.spawns[s.spawn], wave.hpMult * (s.hp ?? 1), s.elite);
  }
  if (state.spawnCursor >= wave.spawns.length && state.enemies.length === 0) {
    state.reinforcements += RULES.reinforceWaveBonus;
    state.events.push({ type: 'cleared', wave: state.waveIndex });
    if (state.waveIndex >= state.waves.length) {
      state.phase = 'extract';
      state.events.push({ type: 'extract_open', x: state.extract.x, y: state.extract.y });
    } else {
      state.phase = 'intermission';
      state.phaseEndsAt = t + RULES.intermissionTicks;
      state.base.hp = Math.min(state.base.maxHp, state.base.hp + Math.round(state.base.maxHp * 0.12)); // crews patch the base
      // the base restocks the squad between waves: spare magazines back to full
      for (const p of state.players) for (const g of p.guns.slice(0, 2)) if (g) g.reserve = Math.max(g.reserve, wOf(g).reserve);
      state.events.push({ type: 'restock' });
    }
  }
}

// Extraction: someone steps into the landing zone to call the dropship; bugs keep coming until
// it lands. Everyone alive inside the zone when it lands is extracted; one is enough to win.
function updateExtraction(state) {
  const ex = state.extract;
  const t = state.tick;
  const inZone = (p) => p.alive && dist2(p, ex) <= ex.r * ex.r;
  if (!ex.calledAt && state.players.some(inZone)) {
    ex.calledAt = t; ex.arriveAt = t + RULES.extractTicks;
    state.events.push({ type: 'extract_called', at: ex.arriveAt });
  }
  // endless trickle from every spawn, scaled to headcount
  const every = Math.max(2, Math.round(RULES.extractTrickle * 4 / state.players.length));
  if (t >= ex.nextTrickle) {
    ex.nextTrickle = t + every;
    const wave = state.waves[state.waves.length - 1];
    const type = rand(state.rng) < 0.6 ? 'skitter' : rand(state.rng) < 0.7 ? 'warrior' : 'spitter';
    spawnEnemy(state, type, state.map.spawns[randInt(state.rng, state.map.spawns.length)], wave.hpMult, false);
  }
  if (ex.calledAt && t >= ex.arriveAt) {
    for (const p of state.players) if (inZone(p)) { p.extracted = true; state.extracted++; bank(state, p); }
    endMission(state, state.extracted > 0 ? 'win' : 'lose', state.extracted > 0 ? `${state.extracted} extracted` : 'nobody made the dropship');
  }
}

export function bank(state, p) { for (const res of LOOT_TYPES) state.banked[res] += p.loot[res]; }

export function enemyRadius(e) { return e.r; }

export function spawnEnemy(state, type, at, hpMult, elite = false) {
  const def = ENEMIES[type];
  const r = state.rng;
  const hp = Math.round(def.hp * hpMult * (state.tierHp ?? 1) * (elite ? ELITE.hp : 1));
  let x = at.x + (rand(r) - 0.5) * 1.4, y = at.y + (rand(r) - 0.5) * 1.4;
  // the jitter must not drop a bug on a cliff tile whose fine cells happen to be open: the flow field is per tile
  if (solidForEnemy(state, x, y, def.radius) || state.map.tiles[Math.floor(y) * state.map.w + Math.floor(x)] !== FLOOR) { x = at.x; y = at.y; }
  state.enemies.push({
    id: state.nextId++, type, x, y, elite,
    r: def.radius * (elite ? ELITE.radius : 1),
    dmg: Math.round(def.dmg * (elite ? ELITE.dmg : 1)),
    broodAt: def.brood ? state.tick + def.brood.every : 0,
    heading: 0, // bugs walking to the squad; set by the director for groups sent at an objective
    fx: 0, fy: 1, // facing (unit vector); armor plates depend on it
    ox: (rand(r) - 0.5) * 0.5, oy: (rand(r) - 0.5) * 0.5,
    hp, maxHp: hp, cd: randInt(r, def.rate), dead: false,
  });
  const ne = state.enemies[state.enemies.length - 1];
  if (def.armor && def.role !== 'structure' && def.armor.some((v) => v > 0)) { ne.lost = [0, 0, 0]; ne.armHp = [PLATE.hp, PLATE.hp, PLATE.hp]; }
}

// ---- Players -------------------------------------------------------------------------

function updatePlayer(state, p, inp) {
  const t = state.tick;
  if (!p.alive) {
    p.manning = 0;
    return;
  }
  if (inp.interact && !p.manning && !p.reviving) { const q = reviveTarget(state, p); if (q) { p.reviving = q.id; p.reviveWork = 0; } }
  if (p.reviving) tickRevive(state, p);
  if (p.itemCd > 0) p.itemCd--;
  // Picket Gun manning: E at your own gun takes the controls; it then fires where you aim.
  if (inp.interact && !p.manning && startRepair(state, p)) { /* repairing a derelict turret */ } else if (inp.interact && !p.manning) {
    const d = state.devices.find((q) => !q.dead && q.type === 'turret' && q.owner === p.id && !q.manned && dist2(q, p) <= 2.2 ** 2);
    if (d) { d.manned = p.id; p.manning = d.id; state.events.push({ type: 'man', id: p.id, device: d.id }); }
  } else if (inp.interact && p.manning) releaseTurret(state, p);
  if (p.manning) {
    const d = state.devices.find((q) => q.id === p.manning);
    if (!d || d.dead) { p.manning = 0; } else {
      const a = norm((inp.ax ?? p.x + p.fx) - d.x, (inp.ay ?? p.y + p.fy) - d.y);
      if (a.l > 0.01) { d.fx = a.x; d.fy = a.y; p.fx = a.x; p.fy = a.y; }
      p.x = d.x - d.fx * 0.7; p.y = d.y - d.fy * 0.7;
      if (d.cd > 0) d.cd--;
      const def = DEVICES.turret;
      if (inp.fire && d.cd === 0) {
        const s = (rand(state.rng) - 0.5) * 2 * def.spread * 0.6, dir = norm(d.fx - d.fy * s, d.fy + d.fx * s), v = def.speed / TICK_RATE;
        state.shots.push({
          id: state.nextId++, team: 'p', owner: p.id, src: 'device', kind: 'turret',
          x: d.x + dir.x * 0.5, y: d.y + dir.y * 0.5, vx: dir.x * v, vy: dir.y * v,
          life: Math.ceil((def.range + 4) / v), lvl: shotLevel(state, d.x, d.y, d.x + dir.x * 8, d.y + dir.y * 8).lvl, dmg: def.dmg * 1.25, ap: def.ap, pierce: 0, splash: 0, hit: [], dead: false,
        });
        d.cd = def.rate;
        addNoise(state, d.x, d.y, 16, 2);
        state.events.push({ type: 'shot', id: p.id, kind: 'turret' });
      }
      return; // hands full: no walking, no other gun
    }
  }
  // move
  const m = norm(clamp(inp.mx ?? 0, -1, 1), clamp(inp.my ?? 0, -1, 1));
  if (p.exhausted && p.stamina >= RULES.exhaustedUntil) p.exhausted = false;
  p.running = !!inp.run && m.l > 0 && !p.exhausted && p.stamina > 0 && !p.carrying;
  // perks and attachments that change speed
  let extra = 0;
  if (p.shield && shieldUp(state, p)) extra += WEAPONS.shield.shieldDef.move;
  if (p.shield && p.shield.hp <= 0 && t >= p.shield.until) p.shield.hp = WEAPONS.shield.shieldDef.hp; // back up after the recharge
  if (p.perk === 'clear_head' && t % 5 === 0) p.clearHead = !state.enemies.some((e) => !e.dead && dist2(e, p) <= 64);
  if (p.perk === 'clear_head' && p.clearHead) extra += 0.06;
  if (p.hasteUntil > t) extra += p.hasteMult;
  { const cw = wOf(p.guns[p.slot]); if (cw.carry) extra -= cw.carry; if (cw.aim && inp.fire) extra -= cw.aim; } // the scope slows you only while you are aiming (firing)
  p.stillTicks = m.l > 0 ? 0 : p.stillTicks + 1;
  const sp = (RULES.playerSpeed / TICK_RATE) * (1 + mod(p, 'move') + extra) * (p.running ? RULES.runSpeedMult * (1 + mod(p, 'run')) : 1) * (p.carrying ? Math.min(1, OPS.sample.speedMult + mod(p, 'carry')) : 1) * (state.map.mud && state.map.mud[Math.floor(p.y) * state.map.w + Math.floor(p.x)] ? 1 - BIOMES.marsh.mudSlow : 1);
  if (m.l > 0) {
    moveWithCollision(state, p, m.x * sp, m.y * sp, RULES.playerRadius, solidForPlayer);
    // every step makes noise: light armor 4 tiles, medium 8, heavy 14; sprinting is louder
    if (t % 10 === 0) addNoise(state, p.x, p.y, (p.mods?.footstep ?? 8) * (p.running ? 1.5 : 1), 1);
  }
  // Wing Pack: boost 6 tiles forward in 0.6 s (12 ticks), 8 s recharge, ground only (walls stop it, no flying)
  if (inp.boost && p.backpack === 'wing' && t >= p.boostReadyAt) {
    const d = m.l > 0 ? m : { x: p.fx, y: p.fy };
    p.boostUntil = t + 12; p.boostReadyAt = t + 12 + 160; p.boostDx = d.x; p.boostDy = d.y;
    for (const g of p.guns) if (g) g.reloadLeft = 0;
    state.events.push({ type: 'boost', id: p.id, x: p.x, y: p.y, noise: 10 });
  }
  if (inp.pack && p.backpack === 'heron') { // Heron: launch or recall the drone
    p.drone = p.drone ? null : { x: p.x, y: p.y, work: 0 };
    state.events.push({ type: 'drone', id: p.id, on: !!p.drone, x: p.x, y: p.y });
  }
  if (p.boostUntil > t) moveWithCollision(state, p, p.boostDx * 0.5, p.boostDy * 0.5, RULES.playerRadius, solidForPlayer);
  if (p.running) exert(state, p, RULES.runDrain / TICK_RATE);
  else if (state.tick >= p.restAt) p.stamina = Math.min(maxStamina(p.mods), p.stamina + (RULES.staminaRegen * (1 + mod(p, 'regen'))) / TICK_RATE);
  // aim
  if (inp.ax !== undefined && inp.ay !== undefined) {
    const a = norm(inp.ax - p.x, inp.ay - p.y);
    if (a.l > 0.05) {
      if (!p.bot) { p.fx = a.x; p.fy = a.y; } else {
        // bots swing their aim round at a limited speed instead of snapping to the target
        const cur = Math.atan2(p.fy, p.fx);
        let da = Math.atan2(a.y, a.x) - cur;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const step = Math.max(-RULES.botTurn, Math.min(RULES.botTurn, da));
        p.fx = Math.cos(cur + step); p.fy = Math.sin(cur + step);
      }
    }
  }
  // weapons
  if (inp.swap || inp.slot !== undefined) {
    // swap toggles primary and secondary (a support weapon goes back to the primary); slot picks one directly
    let to = inp.slot !== undefined ? inp.slot : p.slot === 0 ? 1 : 0;
    if (p.shield && to === 0) to = 1; // the shield is not a gun you switch to
    if (p.guns[to] && to !== p.slot) { p.guns[p.slot].reloadLeft = 0; p.slot = to; }
  }
  const g = p.guns[p.slot];
  const w = wOf(g);
  if (g.cd > 0) g.cd--;
  if (inp.reload && !(p.boostUntil > t)) { const was = g.reloadLeft; startReload(p, g, w); if (!was && g.reloadLeft) state.events.push({ type: 'reload_start', id: p.id, kind: g.id }); }
  if (g.reloadLeft > 0 && w.roundReload && inp.fire && g.mag > 0 && g.cd === 0) g.reloadLeft = 0; // shell-by-shell reloads can be cut short by firing
  if (g.reloadLeft > 0) {
    g.reloadLeft--;
    if (g.reloadLeft === 0) {
      finishReload(g, w, p);
      state.events.push({ type: 'reloaded', id: p.id, kind: g.id, done: g.reloadLeft === 0 }); // shell-by-shell guns send one per round
    }
  } else if (g.burstLeft > 0 && g.cd === 0 && g.mag > 0) {
    fireWeapon(state, p, g, w, inp);
  } else if (inp.fire && g.cd === 0) {
    if (g.mag > 0) fireWeapon(state, p, g, w, inp);
    else { startReload(p, g, w); if (g.reloadLeft) state.events.push({ type: 'reload_start', id: p.id, kind: g.id }); }
  }
  if (inp.ready && (state.phase === 'prep' || state.phase === 'intermission')) state.phaseEndsAt = Math.min(state.phaseEndsAt, t + 1);
  if (inp.item === 0 || inp.item === 1) useItem(state, p, inp.item, inp);
  if (inp.strat) { if (inp.strat.slot === 7) throwBeacon(state, p, inp.strat.x, inp.strat.y); else callStratagem(state, p, inp.strat.slot, inp.strat.x, inp.strat.y); }
}

// Healing aura (Lifeline notables, nano-heart): once a second, squadmates near a living source
// regain health. The strongest source counts; auras don't stack.
function medicAura(state) {
  for (const q of state.players) {
    if (!q.alive || q.hp >= q.maxHp) continue;
    let regen = 0;
    for (const m of state.players) {
      const a = mod(m, 'aura');
      if (m.alive && a && dist2(m, q) <= RULES.auraRadius ** 2) regen = Math.max(regen, a);
    }
    if (regen) q.hp = Math.min(q.maxHp, q.hp + healAmount(null, q, regen));
  }
}

// Heron drone: small flier, ignores terrain. Follows its owner; heals the most hurt squadmate in
// 6 tiles (4 HP/s), and revives a downed squadmate it hovers by after 3 s (no reinforcement spent).
function updateDrones(state) {
  for (const p of state.players) {
    const d = p.drone;
    if (!d) continue;
    if (!p.alive) { p.drone = null; continue; }
    const dx = p.x + 0.8 - d.x, dy = p.y - 0.8 - d.y, L = Math.hypot(dx, dy);
    if (L > 0.3) { const sp = Math.min(L, 0.3); d.x += dx / L * sp; d.y += dy / L * sp; }
    const downed = state.players.find((q) => isDowned(state, q) && dist2(q, d) <= 36);
    if (downed) {
      d.work++; d.target = downed.id;
      const sc = squadHas(state, 'second_chance', p.squad);
      if (d.work >= Math.round((sc && !state.revived ? 30 : 60) * (p.backpack === 'triage' ? 0.75 : 1))) {
        reviveNow(state, downed, sc ? 0.6 : RULES.reviveHp); d.work = 0;
        haste(state, p, 0.3, 8);
      }
      continue;
    }
    d.work = 0; d.target = 0;
    if (state.tick % 5 === 0) {
      let best = null;
      for (const q of state.players) if (q.alive && q.hp < q.maxHp && dist2(q, d) <= 36 && (!best || q.hp / q.maxHp < best.hp / best.maxHp)) best = q;
      if (best) { best.hp = Math.min(best.maxHp, best.hp + 1); d.target = best.id; if (best !== p) haste(state, p, 0.2, 5); }
    }
  }
}

// ---- Down, revive, reinforcement beacon and drop pod -------------------------------------
// Hit to 0 HP: downed for RULES.downTime ticks. A teammate holds E beside them to revive. Time out
// and they are dead; only a reinforcement beacon brings them back. A hit past 150% overkill gibs.
export const isDowned = (state, p) => !p.alive && !p.extracted && !p.gibbed && state.tick < p.downAt + RULES.downTime;
export const needsPod = (state, p) => !p.alive && !p.extracted && !isDowned(state, p) && !state.beacons.some((b) => b.target === p.id);

function reviveTarget(state, p) {
  let best = null, bd = RULES.reviveRange ** 2;
  for (const q of state.players) {
    if (q === p || !isDowned(state, q) || state.players.some((m) => m !== p && m.reviving === q.id)) continue;
    const d = dist2(p, q); if (d <= bd) { bd = d; best = q; }
  }
  return best;
}
function tickRevive(state, p) {
  const q = state.players.find((m) => m.id === p.reviving);
  if (!q || !isDowned(state, q) || dist2(p, q) > (RULES.reviveRange + 0.4) ** 2) { p.reviving = 0; return; }
  p.reviveWork++;
  const sc = squadHas(state, 'second_chance', p.squad);
  if (p.reviveWork >= RULES.reviveHold * (sc && !state.revived ? 0.5 : 1)) {
    reviveNow(state, q, sc ? 0.6 : RULES.reviveHp); p.reviving = 0; p.stats.revives = (p.stats.revives || 0) + 1;
  }
}
function reviveNow(state, q, frac) {
  q.alive = true; q.hp = Math.ceil(q.maxHp * frac); q.reviving = 0; q.gibbed = false;
  state.revived = (state.revived || 0) + 1;
  state.events.push({ type: 'revive', id: q.id, x: q.x, y: q.y });
}

// The Reinforce call (always available): throw a beacon at x,y; it lands, locks on, then the pod falls
// for the longest-dead player. One squad reinforcement is spent when the pod lands.
function throwBeacon(state, p, x, y) {
  if (!p.alive || state.reinforcements <= 0) return;
  const target = state.players.filter((q) => needsPod(state, q)).sort((a, b) => a.downAt - b.downAt)[0];
  if (!target) return;
  const d = norm(x - p.x, y - p.y), reach = Math.min(d.l, RULES.pod.range);
  let bx = p.x + d.x * reach, by = p.y + d.y * reach;
  if (solidForPlayer(state, bx, by, 0.3)) { const s = freeTileNear(state, bx, by); if (s) { bx = s.tx + 0.5; by = s.ty + 0.5; } else { bx = p.x; by = p.y; } }
  const P = RULES.pod, t = state.tick;
  state.beacons.push({ id: state.nextId++, target: target.id, owner: p.id, x: bx, y: by, fromX: p.x, fromY: p.y, landAt: t + P.flight, podAt: t + P.flight + P.lock, hitAt: t + P.flight + P.lock + P.warn, warned: false, landed: false });
  state.events.push({ type: 'beacon_throw', id: p.id, x: p.x, y: p.y, tx: bx, ty: by });
}

function updateBeacons(state) {
  for (const b of state.beacons) {
    const t = state.tick;
    if (!b.landed && t >= b.landAt) { b.landed = true; addNoise(state, b.x, b.y, 10, 2); state.events.push({ type: 'beacon_land', x: b.x, y: b.y }); }
    if (!b.warned && t >= b.podAt) { b.warned = true; state.events.push({ type: 'pod_warn', x: b.x, y: b.y, r: RULES.pod.radius, ticks: RULES.pod.warn }); }
    if (t >= b.hitAt) { b.done = true; podImpact(state, b); }
  }
  state.beacons = state.beacons.filter((b) => !b.done);
}

// Impact first (500 damage, armor pierce 5, 2 tiles, hurts everything), THEN whatever the pod carries
// appears, so it can never be hit by its own landing.
export function podImpact(state, b, deliver = null) {
  const P = RULES.pod, { x, y } = b;
  const hit = { ap: P.ap, x, y, kind: 'blast' };
  for (const e of state.enemies) {
    if (e.dead) continue;
    const rr = P.radius + e.r;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 <= rr * rr) damageEnemy(state, e, P.dmg, b.owner || 0, 'pod', true, hit);
  }
  for (const q of state.players) if (q.alive && (q.x - x) ** 2 + (q.y - y) ** 2 <= (P.radius + RULES.playerRadius) ** 2) damagePlayer(state, q, P.dmg);
  for (const d of state.devices) if (!d.dead && (d.x - x) ** 2 + (d.y - y) ** 2 <= (P.radius + 0.5) ** 2) d.hp -= P.dmg, d.hp <= 0 && (d.dead = true, state._dirty = true);
  addNoise(state, x, y, P.noise, 4);
  state.events.push({ type: 'pod_impact', x, y, r: P.radius });
  if (deliver) deliver(); else landPlayer(state, b);
}

function landPlayer(state, b) {
  const p = state.players.find((q) => q.id === b.target);
  if (!p || p.alive || state.reinforcements <= 0) return;
  state.reinforcements--;
  const s = freeTileNear(state, b.x, b.y);
  p.x = s ? s.tx + 0.5 : b.x; p.y = s ? s.ty + 0.5 : b.y;
  p.hp = p.maxHp; p.alive = true; p.gibbed = false; p.reviving = 0;
  for (const g of p.guns) if (g) { g.reloadLeft = 0; refillGun(g); rigGun(p, g); }
  state.events.push({ type: 'reinforce', id: p.id, x: p.x, y: p.y });
}

function refillGun(g) {
  const w = wOf(g);
  g.mag = w.mag;
  if (!w.infinite) g.reserve = Math.max(g.reserve, Math.floor(w.reserve / 2));
}

function exert(state, p, amount) {
  p.stamina = Math.max(0, p.stamina - amount);
  p.restAt = state.tick + RULES.staminaRegenDelay;
  if (p.stamina === 0) p.exhausted = true;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// Healing dart (PS18 Syringe): heals a squadmate, at most `perTarget` per `window` from one shooter.
function healByDart(state, q, s) {
  const def = WEAPONS.syringe.healDart;
  const log = (q.healLog ||= {});
  const rec = log[s.owner];
  const fresh = !rec || state.tick - rec.at >= def.window;
  const taken = fresh ? 0 : rec.sum;
  const amount = Math.min(s.heal, def.perTarget - taken, q.maxHp - q.hp);
  if (amount <= 0) return;
  q.hp += amount;
  log[s.owner] = { at: fresh ? state.tick : rec.at, sum: taken + amount };
  const owner = state.players.find((x) => x.id === s.owner);
  if (owner) { owner.stats.healed = (owner.stats.healed ?? 0) + amount; if (owner !== q) haste(state, owner, 0.2, 5); }
  state.events.push({ type: 'heal', x: q.x, y: q.y, id: q.id });
}

function startReload(p, g, w) {
  if (g.reloadLeft > 0 || g.mag >= w.mag) return;
  if (!w.infinite && g.reserve <= 0) return;
  g.reloadLeft = Math.max(1, Math.round((w.roundReload ?? w.reload) / (1 + mod(p, 'reload'))));
}

function newGun(id, att) {
  const w = weaponFor(id, att);
  const g = { id, mag: w.mag, reserve: w.reserve, cd: 0, reloadLeft: 0, burstLeft: 0 };
  if (att && att.length) g.att = att.slice();
  return g;
}
const wOf = (g) => weaponFor(g.id, g.att);
// The Pike only has spare rockets while its owner wears a Reload Rig (support weapons that need a rig)
function rigGun(p, g) { if (g && g.id === 'rocket' && p.backpack !== 'reload_rig') g.reserve = 0; }

function finishReload(g, w, p) {
  if (w.roundReload) {
    // one round at a time; carries on until the magazine is full or the reserve is empty
    if (w.infinite || g.reserve > 0) { g.mag++; if (!w.infinite) g.reserve--; }
    if (g.mag < w.mag && (w.infinite || g.reserve > 0)) g.reloadLeft = Math.max(1, Math.round(w.roundReload / (1 + (p ? mod(p, 'reload') : 0))));
    return;
  }
  if (w.infinite) { g.mag = w.mag; return; }
  const need = w.mag - g.mag;
  const take = Math.min(need, g.reserve);
  g.mag += take; g.reserve -= take;
}

// Height level a shot flies at: the shooter's own, or the target's when it stands higher and the
// line is fire-clear (shooting up). `up` is true for that case, which costs range and accuracy.
const UP_FIRE = { range: 0.6, spread: 1.8 };
export function shotLevel(state, x, y, tx, ty) {
  const h0 = heightAt(state.map, x, y), h1 = heightAt(state.map, tx, ty);
  if (h1 > h0 && fireClear(state.map, x, y, tx, ty)) return { lvl: h1, up: true };
  return { lvl: h0, up: false };
}

function meleeSwing(state, p, g, w) {
  g.cd = w.rate;
  p.stats.shots++;
  addNoise(state, p.x, p.y, w.noise);
  const m = w.melee;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > m.range + e.r) continue;
    if (d > 0.01 && (dx * p.fx + dy * p.fy) / d < m.cos) continue;
    damageEnemy(state, e, w.dmg, p.id, 'gun', false, { ap: w.ap, x: p.x, y: p.y, kind: 'melee', breaker: w.tags?.includes('plate-breaker') });
    if (m.stagger && armorFront(e) < 4) e.stunUntil = Math.max(e.stunUntil ?? 0, state.tick + m.stagger);
  }
  state.events.push({ type: 'shot', id: p.id, kind: g.id });
}

function fireWeapon(state, p, g, w, inp) {
  if (w.melee) { meleeSwing(state, p, g, w); return; }
  g.mag--;
  addNoise(state, p.x, p.y, w.noise);
  if (w.disposable && g.mag <= 0) { p.guns[2] = null; p.slot = 0; } // the spent tube is dropped
  let rate = w.rate;
  if (p.perk === 'smooth_bolt') rate = Math.max(1, Math.round(w.bolt ? rate * 0.65 : w.type === 'marksman' ? rate * 0.92 : rate));
  if (w.burst) {
    // a burst fires its rounds a tick apart, then waits out the full cycle
    g.burstLeft = g.burstLeft > 0 ? g.burstLeft - 1 : w.burst - 1;
    g.cd = g.burstLeft > 0 ? (w.burstGap ?? 1) : rate;
  } else g.cd = rate;
  p.stats.shots++;
  // launchers detonate at the aim point (or at max range)
  const aimX = inp.ax ?? p.x + p.fx * Math.min(w.range, 6), aimY = inp.ay ?? p.y + p.fy * Math.min(w.range, 6);
  const { lvl, up } = shotLevel(state, p.x, p.y, aimX, aimY);
  let life = Math.ceil(w.range / (w.speed / TICK_RATE)) * (up ? UP_FIRE.range : 1);
  life = Math.max(1, Math.round(life));
  if (w.splash && inp.ax !== undefined) {
    const d = Math.sqrt((inp.ax - p.x) ** 2 + (inp.ay - p.y) ** 2);
    life = Math.max(1, Math.min(life, Math.ceil(d / (w.speed / TICK_RATE))));
  }
  for (let i = 0; i < w.pellets; i++) {
    const s = (rand(state.rng) - 0.5) * 2 * w.spread * (w.still && p.stillTicks >= TICK_RATE ? 1 - w.still : 1) * (p.backpack === 'lookout' && p.stillTicks >= TICK_RATE ? 0.8 : 1) * (up ? UP_FIRE.spread : 1) * (1 - Math.min(MOD_CAPS.spread, mod(p, 'spread')));
    const d = norm(p.fx - p.fy * s, p.fy + p.fx * s);
    const v = w.speed / TICK_RATE;
    state.shots.push({
      id: state.nextId++, team: 'p', owner: p.id, src: 'gun', kind: g.id,
      x: p.x + p.fx * 0.4, y: p.y + p.fy * 0.4, vx: d.x * v, vy: d.y * v,
      life, lvl, dmg: w.dmg, ap: w.ap, pierce: w.pierce, splash: w.splash, hit: [], dead: false, heal: w.healDart ? w.healDart.heal : 0,
    });
  }
  state.events.push({ type: 'shot', id: p.id, kind: g.id });
}

function useItem(state, p, slot, inp) {
  const it = p.items[slot];
  if (!it || it.charges <= 0 || p.itemCd > 0) return;
  const def = ITEMS[it.id];
  if (it.id === 'frag') {
    const tx = inp.ax ?? p.x + p.fx * 5, ty = inp.ay ?? p.y + p.fy * 5;
    const d = norm(tx - p.x, ty - p.y);
    const dist = Math.min(d.l, def.range);
    const v = 12 / TICK_RATE;
    state.shots.push({
      id: state.nextId++, team: 'p', owner: p.id, src: 'item', kind: 'frag',
      x: p.x, y: p.y, vx: d.x * v, vy: d.y * v, life: Math.max(1, Math.ceil(dist / v)), lvl: shotLevel(state, p.x, p.y, tx, ty).lvl,
      dmg: def.dmg, ap: def.ap, pierce: 0, splash: def.splash, hit: [], dead: false, noHit: true,
    });
    exert(state, p, RULES.exertion.throw);
  } else if (def.throw) {
    const tx = inp.ax ?? p.x + p.fx * 5, ty = inp.ay ?? p.y + p.fy * 5;
    const d = norm(tx - p.x, ty - p.y);
    const dist = Math.min(d.l, def.range);
    const v = 12 / TICK_RATE;
    state.shots.push({
      id: state.nextId++, team: 'p', owner: p.id, src: 'item', kind: it.id, land: it.id,
      x: p.x, y: p.y, vx: d.x * v, vy: d.y * v, life: Math.max(1, Math.ceil(dist / v)), lvl: shotLevel(state, p.x, p.y, tx, ty).lvl,
      dmg: 0, ap: 0, pierce: 0, splash: 0, hit: [], dead: false, noHit: true,
    });
    exert(state, p, RULES.exertion.throw);
  } else if (it.id === 'medkit') {
    for (const q of state.players) {
      if (q.alive && dist2(q, p) <= def.radius ** 2) q.hp = Math.min(q.maxHp, q.hp + healAmount(p, q, def.heal));
    }
    state.events.push({ type: 'heal', x: p.x, y: p.y, r: def.radius });
  } else if (it.id === 'ammo') {
    for (const q of state.players) if (q.alive && dist2(q, p) <= def.radius ** 2) refillAmmo(q);
    state.events.push({ type: 'ammo', x: p.x, y: p.y, r: def.radius });
  }
  it.charges--;
  p.itemCd = TICK_RATE;
  p.stats.itemsUsed++;
  if (it.id === 'frag' || def.throw) state.events.push({ type: 'item_used', id: p.id, item: it.id }); // a grenade is out (voice callout)
}

function refillAmmo(q) {
  for (const g of q.guns) {
    if (!g) continue;
    const w = wOf(g);
    if (!w.infinite) g.reserve = g.id === 'rocket' && q.backpack !== 'reload_rig' ? 0 : w.reserve;
  }
}

export function dist2(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }

export function addDevice(state, type, tx, ty, owner, expiresAt = 0) {
  const def = DEVICES[type];
  const o = state.players[owner - 1];
  const fw = o && squadHas(state, 'fieldworks', o.squad);
  const hp = Math.round(def.hp * (type === 'tar' || !o ? 1 : 1 + mod(o, 'deviceHp') + (fw ? 0.2 : 0)));
  if (fw && expiresAt) expiresAt = state.tick + Math.round((expiresAt - state.tick) * 1.15);
  const range = def.range ?? 0;
  state.devices.push({ id: state.nextId++, type, tx, ty, x: tx + 0.5, y: ty + 0.5, hp, maxHp: hp, range, owner, cd: 0, fx: 1, fy: 0, expiresAt, dead: false });
  if (def.blocks) state._dirty = true;
  state.events.push({ type: 'place', device: type, x: tx + 0.5, y: ty + 0.5 });
}

function callStratagem(state, p, slot, x, y) {
  const s = p.strats[slot];
  if (!s || s.readyAt > state.tick || s.charges === 0) return;
  const def = STRATAGEMS[s.id];
  const d = norm(x - p.x, y - p.y);
  const reach = Math.min(d.l, def.range);
  const tx = p.x + d.x * reach, ty = p.y + d.y * reach;
  if (def.garrison && !canGarrison(state, p, tx, ty)) { state.events.push({ type: 'call_refused', id: p.id, strat: s.id }); return; } // roster full or no landing pad: nothing spent
  if (s.charges !== null) s.charges--;
  s.readyAt = state.tick + Math.round(def.cooldown * cdMult(p, def));
  state.calls.push({ id: state.nextId++, type: s.id, at: state.tick + Math.round(def.delay * (p.perk === 'quick_hands' ? 0.7 : 1)), x: tx, y: ty, fx: d.l > 0.01 ? d.x : p.fx, fy: d.l > 0.01 ? d.y : p.fy, owner: p.id, done: false });
  p.stats.stratsUsed++;
  state.events.push({ type: 'call', strat: s.id, x: tx, y: ty });
}

function updateCalls(state) {
  for (const c of state.calls) {
    const def0 = STRATAGEMS[c.type];
    // strike calls resolve STRIKE_LEAD ticks early so the shell can be seen falling; the hit itself still lands at c.at
    if (c.done || c.at - (def0.strike ? leadOf(c.type) : 0) > state.tick) continue;
    c.done = true;
    const def = def0;
    const caller = state.players[c.owner - 1];
    if (def.strike) runStrike(state, c, def, caller, Math.max(0, c.at - state.tick));
    else if (def.garrison) { if (!startCarrier(state, c, caller) && caller) { const st = caller.strats.find((q) => q.id === c.type); if (st) st.readyAt = state.tick; } }
    else if (def.crate) {
      state.zones.push({ id: state.nextId++, kind: 'crate', x: c.x, y: c.y, until: state.tick + def.crate.life, takes: {}, hp: def.crate.hp, def: def.crate });
      state.events.push({ type: 'drop', x: c.x, y: c.y });
    } else if (c.type === 'resupply') {
      for (const q of state.players) {
        if (!q.alive || dist2(q, c) > def.radius ** 2) continue;
        q.hp = Math.min(q.maxHp, q.hp + healAmount(state.players[c.owner - 1], q, def.heal));
        refillAmmo(q);
        for (const it of q.items) it.charges = Math.min(it.max, it.charges + 1);
      }
      state.events.push({ type: 'resupply', x: c.x, y: c.y, r: def.radius });
    } else if (c.type === 'repair') {
      if (state.base) {
        state.base.hp = Math.min(state.base.maxHp, state.base.hp + Math.round(state.base.maxHp * def.healPct));
        state.events.push({ type: 'repair', x: state.base.x, y: state.base.y });
      } else {
        // operations: patch devices (terminal included) near the call
        for (const d of state.devices) if (!d.dead && dist2(d, c) <= 25) d.hp = Math.min(d.maxHp, d.hp + Math.round(d.maxHp * 0.4));
        state.events.push({ type: 'repair', x: c.x, y: c.y });
      }
    } else if (def.deploy) {
      deploy(state, c, def.deploy);
    } else if (def.pack && !def.weapon) {
      const spot = freeTileNear(state, c.x, c.y);
      if (spot) state.pickups.push({ id: state.nextId++, kind: 'pack', pack: def.pack, x: spot.tx + 0.5, y: spot.ty + 0.5, owner: c.owner, ownerUntil: state.tick + TICK_RATE * 10 }); // the caller's for 10 s, like a support weapon
      state.events.push({ type: 'drop', x: c.x, y: c.y });
    } else if (def.weapon) {
      // disposable tubes are free for anyone; other support weapons are the caller's for 10 s
      const shared = WEAPONS[def.weapon].disposable;
      for (let i = 0; i < (def.count ?? 1); i++) {
        const spot = freeTileNear(state, c.x + i * 0.9, c.y);
        if (spot) state.pickups.push({ id: state.nextId++, kind: 'weapon', weapon: def.weapon, x: spot.tx + 0.5, y: spot.ty + 0.5, owner: shared ? 0 : c.owner, ownerUntil: shared ? 0 : state.tick + TICK_RATE * 10 });
      }
      if (def.pack) { // the Pike arrives with the backpack it needs
        const spot = freeTileNear(state, c.x + 1.8, c.y);
        if (spot) state.pickups.push({ id: state.nextId++, kind: 'pack', pack: def.pack, x: spot.tx + 0.5, y: spot.ty + 0.5, owner: c.owner, ownerUntil: state.tick + TICK_RATE * 10 });
      }
      state.events.push({ type: 'drop', x: c.x, y: c.y });
    }
  }
  state.calls = state.calls.filter((c) => !c.done);
}

// Drops devices around the call point: one on the spot, a scattered field, or a line across the
// direction the caller threw the beacon.
const FIELD = [[0, 0], [1.6, 0.4], [-1.4, 1.0], [0.5, -1.6], [-0.9, -1.2], [1.2, 1.7], [-1.9, -0.3]];
// The tiles a drop would land on. Exported so bots can check a barricade line before they call it in.
// c = { x, y, fx, fy }: the drop point and the (unit) direction the beacon was thrown.
export function deploySpots(state, c, dep, count = dep.count) {
  const out = [];
  const taken = new Set();
  for (let i = 0; i < count; i++) {
    let x = c.x, y = c.y;
    if (dep.pattern === 'field') { x += FIELD[i % FIELD.length][0]; y += FIELD[i % FIELD.length][1]; }
    else if (dep.pattern === 'line') { const k = i - (dep.count - 1) / 2; x += -c.fy * k * 1.05; y += c.fx * k * 1.05; }
    const spot = freeTileNear(state, x, y, taken);
    if (spot) { taken.add(spot.ty * state.map.w + spot.tx); out.push(spot); }
  }
  return out;
}
function deploy(state, c, dep) {
  const o = state.players[c.owner - 1];
  const expires = dep.life ? state.tick + Math.round(dep.life * (1 + (o ? mod(o, 'deviceLife') : 0))) : 0;
  const count = dep.count + (dep.type === 'mine' && o ? mod(o, 'mines') : 0);
  for (const spot of deploySpots(state, c, dep, count)) {
    addDevice(state, dep.type, spot.tx, spot.ty, c.owner, expires);
    // a barricade keeps the direction it was thrown: its long side runs across that direction
    if (dep.type === 'barricade') { const d = state.devices[state.devices.length - 1]; d.fx = c.fx; d.fy = c.fy; }
  }
}

// ---- Scrap and pickups ----------------------------------------------------------------

// Scrap caches on open, reachable ground away from the start.
function scatterScrap(state, op) {
  const { map } = state;
  const from = op ? map.drop : map.base;
  const reach = distanceTo(map, Math.floor(from.x), Math.floor(from.y), () => false);
  const n = op ? SCRAP.opCaches : SCRAP.defenseCaches;
  const [lo, hi] = op ? SCRAP.opCacheAmount : SCRAP.defenseCacheAmount;
  const minFrom = op ? 15 : 6;
  for (let tries = 0, placed = 0; placed < n && tries < 400; tries++) {
    const tx = randInt(state.rng, map.w), ty = randInt(state.rng, map.h);
    const k = ty * map.w + tx;
    if (map.tiles[k] !== FLOOR || !(reach[k] < Infinity) || reach[k] < minFrom) continue;
    if (state.pickups.some((q) => Math.abs(q.x - tx) + Math.abs(q.y - ty) < 10)) continue;
    const amount = lo + randInt(state.rng, hi - lo + 1);
    if (op && rand(state.rng) < LOOT.alloyCacheShare) dropLoot(state, tx + 0.5, ty + 0.5, 'alloy', Math.ceil(amount / 2));
    else dropScrap(state, tx + 0.5, ty + 0.5, amount);
    placed++;
  }
}

// Optional data packs (Doc, 2026-12-07): a few per mission, each for a random R&D division, off the beaten path.
function scatterPacks(state, op, level) {
  const { map } = state;
  const from = op ? map.drop : map.base;
  const reach = distanceTo(map, Math.floor(from.x), Math.floor(from.y), () => false);
  const n = (op ? PACKS.opPerMission : PACKS.perMission)[Math.max(0, Math.min(2, level - 1))];
  for (let tries = 0, placed = 0; placed < n && tries < 600; tries++) {
    const tx = randInt(state.rng, map.w), ty = randInt(state.rng, map.h);
    const k = ty * map.w + tx;
    if (map.tiles[k] !== FLOOR || !(reach[k] < Infinity) || reach[k] < (op ? 12 : 8)) continue;
    if (state.pickups.some((q) => Math.abs(q.x - tx) + Math.abs(q.y - ty) < 6)) continue;
    dropLoot(state, tx + 0.5, ty + 0.5, packKey(PACK_DIVS[randInt(state.rng, PACK_DIVS.length)]), PACKS.pickupAmount);
    placed++;
  }
}

export function dropScrap(state, x, y, amount) { dropLoot(state, x, y, 'scrap', amount); }
export function dropLoot(state, x, y, res, amount) {
  if (amount > 0) state.pickups.push({ id: state.nextId++, kind: 'loot', res, amount, x, y });
}

// Put a called-in backpack on: its modifiers come on with it, the old pack's go away (Doc, 2026-12-07).
function packMods(p, id, sign) {
  const m = BACKPACKS[id]?.mods; if (!m) return;
  p.mods = { ...p.mods };
  for (const [k, v] of Object.entries(m)) p.mods[k] = (p.mods[k] ?? 0) + sign * v;
}
function wearPack(p, id) {
  packMods(p, p.backpack, -1);
  if (p.backpack === 'triage') for (const it of p.items) if (['medkit', 'mend'].includes(it.id)) { it.max--; it.charges = Math.min(it.charges, it.max); }
  p.backpack = id;
  packMods(p, id, 1);
  if (id === 'triage') for (const it of p.items) if (['medkit', 'mend'].includes(it.id)) { it.max++; it.charges++; }
  p.look = { ...(p.look ?? {}), backpack: id };
}

function updatePickups(state) {
  const r2 = SCRAP.pickupRadius ** 2;
  for (const k of state.pickups) {
    if (k.taken) continue;
    for (const p of state.players) {
      if (!p.alive || dist2(p, k) > r2) continue;
      if (k.kind === 'loot') {
        p.loot[k.res] += k.amount;
        k.taken = true;
        state.events.push({ type: 'scrap', id: p.id, res: k.res, amount: k.amount, x: k.x, y: k.y });
      } else if (k.kind === 'pack') {
        if (p.backpack === k.pack || (k.owner && k.owner !== p.id && state.tick < k.ownerUntil)) continue;
        wearPack(p, k.pack);
        k.taken = true;
        state.events.push({ type: 'pickup', id: p.id, pack: k.pack, x: k.x, y: k.y });
      } else if (k.kind === 'weapon') {
        if (p.guns[2]?.id === k.weapon || (k.owner && k.owner !== p.id && state.tick < k.ownerUntil)) continue;
        // support weapons go in the third slot (it replaces whatever was there)
        p.guns[2] = newGun(k.weapon); rigGun(p, p.guns[2]);
        k.taken = true;
        state.events.push({ type: 'pickup', id: p.id, weapon: k.weapon, x: k.x, y: k.y });
      }
      break;
    }
  }
  if (state.pickups.some((k) => k.taken)) state.pickups = state.pickups.filter((k) => !k.taken);
}

function freeTileNear(state, x, y, taken = null) {
  const fx = Math.floor(x), fy = Math.floor(y);
  for (let r = 0; r < 4; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = fx + dx, ty = fy + dy;
      if (isRock(state.map, tx, ty) || inBase(state, tx + 0.5, ty + 0.5, 0.6)) continue;
      if (state.devices.some((d) => !d.dead && d.tx === tx && d.ty === ty) || (taken && taken.has(ty * state.map.w + tx))) continue;
      if (state.players.some((q) => q.alive && Math.abs(q.x - tx - 0.5) < 0.9 && Math.abs(q.y - ty - 0.5) < 0.9)) continue;
      return { tx, ty };
    }
  }
  return null;
}

// ---- Devices --------------------------------------------------------------------------

function releaseTurret(state, p) {
  const d = state.devices.find((q) => q.id === p.manning);
  if (d) d.manned = 0;
  p.manning = 0;
}

function updateDevices(state) {
  for (const d of state.devices) {
    if (d.dead || d.dormant) continue;
    if (d.manned) { const o = state.players[d.manned - 1]; if (!o || !o.alive || o.manning !== d.id) d.manned = 0; else continue; }
    const def = DEVICES[d.type];
    if (d.expiresAt && state.tick >= d.expiresAt) { killDevice(state, d); continue; }
    if (def.dmg && !def.trigger) {
      if (d.cd > 0) { d.cd--; continue; }
      const target = (def.prefersArmor && nearestEnemy(state, d.x, d.y, d.range, true)) || nearestEnemy(state, d.x, d.y, d.range);
      if (!target) continue;
      const a = norm(target.x - d.x, target.y - d.y);
      d.fx = a.x; d.fy = a.y;
      const s = (rand(state.rng) - 0.5) * 2 * def.spread;
      const dir = norm(a.x - a.y * s, a.y + a.x * s);
      const v = def.speed / TICK_RATE;
      state.shots.push({
        id: state.nextId++, team: 'p', owner: d.owner, src: 'device', kind: d.type,
        x: d.x + dir.x * 0.5, y: d.y + dir.y * 0.5, vx: dir.x * v, vy: dir.y * v,
        life: Math.ceil((d.range + 1) / v), lvl: shotLevel(state, d.x, d.y, target.x, target.y).lvl, dmg: def.dmg, ap: def.ap, pierce: 0, splash: def.splash || 0, hit: [], dead: false,
      });
      d.cd = def.rate;
    } else if (def.trigger) {
      const e = nearestEnemy(state, d.x, d.y, def.trigger + 0.7, def.ignoreSwarm);
      if (e && Math.sqrt(dist2(e, d)) <= def.trigger + e.r) {
        explode(state, d.x, d.y, def.splash, def.dmg, d.owner, 'device', true, def.ap);
        killDevice(state, d);
      }
    }
  }
}

// bigOnly: skip the swarm (rocket sentries and anti-tank mines save themselves for bigger bugs)
function nearestEnemy(state, x, y, range, bigOnly = false) {
  let best = null, bd = range * range;
  for (const e of state.enemies) {
    if (e.dead || (bigOnly && ENEMIES[e.type].role === 'swarm')) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d <= bd) { bd = d; best = e; }
  }
  return best;
}

function killDevice(state, d) {
  if (d.dead) return;
  d.dead = true;
  if (DEVICES[d.type].blocks) state._dirty = true;
  state.events.push({ type: 'device_lost', device: d.type, x: d.x, y: d.y });
  if (state.mode === 'op') onDeviceLost(state, d);
}

function damageDevice(state, d, dmg) {
  if (d.dead || d.type === 'tar') return;
  d.hp -= dmg;
  if (d.hp <= 0) killDevice(state, d);
}

// ---- Enemies ---------------------------------------------------------------------------

// Bugs turn toward where they walk, or toward what they attack, at their own turn rate.
let faceHint = null;
function updateEnemy(state, e) {
  if (e.dead) return;
  const ox = e.x, oy = e.y;
  faceHint = null;
  actEnemy(state, e);
  const turn = ENEMIES[e.type].turn;
  if (!turn) return;
  let wx = e.x - ox, wy = e.y - oy;
  if (faceHint) { wx = faceHint.x - e.x; wy = faceHint.y - e.y; }
  const wl = Math.sqrt(wx * wx + wy * wy);
  if (wl < 1e-4) return;
  const nx = e.fx + (wx / wl - e.fx) * turn, ny = e.fy + (wy / wl - e.fy) * turn;
  const nl = Math.sqrt(nx * nx + ny * ny);
  if (nl < 1e-4) { const t = e.fx; e.fx = -e.fy; e.fy = t; return; } // turning straight round: go via the side
  e.fx = nx / nl; e.fy = ny / nl;
}


// ---- Plate wear -----------------------------------------------------------------------------------
// The plate a hit lands on loses plate points; at zero it breaks off (one armor level, at most one per hit), its
// plate points reset for the next level, and a 'plate' event lets the client spray debris. Called before the hit's
// damage is worked out, so the hit that breaks a plate still meets that plate.
function wearPlate(state, e, dmg, hit, explosive) {
  const side = explosive || hit.kind === 'blast' ? SIDE : hitSide(e, hit.x, hit.y);
  const lv = armorOf(e, side);
  if (lv <= 0) return;
  let w = hit.ap >= lv ? PLATE.chip : PLATE.bounce;
  if (explosive || hit.kind === 'blast') w *= PLATE.blast;
  else if (WEAPONS[hit.kind]?.tags?.includes('plate-breaker') || hit.kind === 'melee' && hit.breaker) w *= PLATE.breaker;
  e.armHp[side] -= dmg * w;
  if (e.armHp[side] > 0) return;
  e.lost[side]++; e.armHp[side] = PLATE.hp;
  const dx = e.x - hit.x, dy = e.y - hit.y, l = Math.hypot(dx, dy) || 1;
  state.events.push({ type: 'plate', id: e.id, x: e.x, y: e.y, side, lv: lv - 1, dx: dx / l, dy: dy / l, enemy: e.type });
}

// ---- Impact: shove and flinch -------------------------------------------------------------------
// A hit queues a slide (e.kvx/e.kvy, tiles per tick, decaying) and maybe a flinch (stun). Weapon type sets the base,
// bug weight scales it, armor 3+ ignores it. The slide is applied by slideEnemy and never leaves the bug's height level.
function applyImpact(state, e, hit, explosive, dmg) {
  const def = ENEMIES[e.type];
  if (def.role === 'structure' || armorFront(e) >= 3) return;
  const mass = IMPACT_MASS[e.type] ?? 1;
  if (!mass) return;
  const kind = explosive || hit.kind === 'blast' ? 'blast' : hit.kind === 'melee' ? 'melee' : WEAPONS[hit.kind]?.type;
  const im = IMPACT[kind];
  if (!im) return;
  let dx = e.x - hit.x, dy = e.y - hit.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-4) { dx = e.fx; dy = e.fy; } else { dx /= l; dy /= l; }
  if (kind !== 'blast' && kind !== 'melee') { const t = Math.hypot(dx, dy) || 1; dx /= t; dy /= t; }
  // a blast pushes less the further out the bug sits
  const fall = kind === 'blast' && hit.radius ? Math.max(0.3, 1 - l / (hit.radius + e.r + 0.01) * 0.7) : 1;
  const dist = im.push * mass * fall;
  const k = dist * (1 - IMPACT.decay);
  const nx = (e.kvx ?? 0) + dx * k, ny = (e.kvy ?? 0) + dy * k;
  const cap = IMPACT.maxSlide * (1 - IMPACT.decay), sp = Math.hypot(nx, ny);
  const m = sp > cap ? cap / sp : 1;
  e.kvx = nx * m; e.kvy = ny * m;
  if (im.stagger && dmg >= im.min && mass >= 0.5) e.stunUntil = Math.max(e.stunUntil ?? 0, state.tick + Math.round(im.stagger * Math.min(1, mass)));
  e.flinchAt = state.tick;
}

// One tick of sliding: small steps so a bug never skips through a cliff or a wall, and a step that would change
// height level (off a ledge, up a cliff) or enter solid ground just stops the slide.
export const __slide = (s, e) => slideEnemy(s, e);
function slideEnemy(state, e) {
  const vx = e.kvx, vy = e.kvy, sp = Math.hypot(vx, vy);
  if (sp < 0.004) { e.kvx = e.kvy = 0; return; }
  const n = Math.ceil(sp / 0.12), sx = vx / n, sy = vy / n;
  for (let i = 0; i < n; i++) {
    const h0 = heightAt(state.map, e.x, e.y), nx = e.x + sx, ny = e.y + sy;
    if (solidForEnemy(state, nx, ny, e.r) || Math.abs(heightAt(state.map, nx, ny) - h0) > 0.3 || state.map.tiles[Math.floor(ny) * state.map.w + Math.floor(nx)] !== FLOOR) { e.kvx = e.kvy = 0; return; }
    e.x = nx; e.y = ny;
  }
  e.kvx *= IMPACT.decay; e.kvy *= IMPACT.decay;
}

function actEnemy(state, e) {
  const def = ENEMIES[e.type];
  if (e.cd > 0) e.cd--;
  if (def.role === 'structure') { updateNest(state, e, def); return; }
  if (e.kvx || e.kvy) slideEnemy(state, e);
  if (e.stunUntil > state.tick) return; // stunned
  if (e.ai && maybeStandDown(state, e)) return;
  if (e.ai && e.ai.mode !== 'hunt' && updateUnaware(state, e, def, def.speed / TICK_RATE, { los: (st, a, b) => lineOfSight(st, a, b), move: (st, a, dx, dy) => moveWithCollision(st, a, dx, dy, a.r, solidForEnemy) })) return;
  let speed = def.speed / TICK_RATE;
  if (e.hazeUntil > state.tick) speed *= 0.5; // Haze Canister: dazed (the bugs-fight-each-other part is not built yet)
  for (const d of state.devices) {
    if (d.type === 'tar' && !d.dead && dist2(d, e) <= DEVICES.tar.radius ** 2) { speed *= 1 - DEVICES.tar.slow; break; }
  }
  const reach = e.r + 0.45;
  // Haze Canister: a dazed bug turns on the nearest other bug and ignores the squad
  if (e.hazeUntil > state.tick) {
    let o = null, bd = 64;
    for (const q of state.enemies) { if (q === e || q.dead || ENEMIES[q.type].role === 'structure') continue; const dd = dist2(q, e); if (dd < bd) { bd = dd; o = q; } }
    if (o) {
      const d = norm(o.x - e.x, o.y - e.y);
      if (d.l <= reach + o.r) { if (e.cd === 0) { e.cd = def.rate; damageEnemy(state, o, e.dmg, 0, 'bug', false, null); } } else moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
      return;
    }
  }
  // watchdog: a bug that neither moved nor attacked for 2 seconds is stuck on a corner;
  // it ignores targets for a few seconds and just follows the flow field
  if (state.tick - (e.chkT ?? 0) >= TICK_RATE * 2) {
    if (e.chkT !== undefined && (e.lastHit ?? -1) < e.chkT && Math.abs(e.x - e.chkX) + Math.abs(e.y - e.chkY) < 0.3) e.calmUntil = state.tick + TICK_RATE * 4;
    e.chkT = state.tick; e.chkX = e.x; e.chkY = e.y;
  }
  if (def.brood && state.tick >= e.broodAt) {
    e.broodAt = state.tick + def.brood.every;
    for (let i = 0; i < def.brood.count; i++) spawnEnemy(state, def.brood.type, e, 1, false);
  }

  // 1. base in reach: attack it
  if (state.base && baseDist(state, e.x, e.y) <= reach) {
    e.lastHit = state.tick;
    faceHint = state.base;
    if (e.cd === 0) { state.base.hp -= e.dmg; e.cd = def.rate; state.events.push({ type: 'base_hit', x: e.x, y: e.y }); }
    return;
  }

  // 2. pick a target other than the base
  let target = null; // { kind: 'player'|'device', ref }
  const focused = !(e.calmUntil > state.tick); // stuck enemies ignore targets for a while and just walk
  if (!focused) { /* follow the flow field below */ } else if (def.role === 'ranged') {
    let bd = def.range ** 2;
    for (const p of state.players) if (p.alive && !inPod(state, p)) { const d = dist2(p, e); if (d < bd && lineOfSight(state, e, p, true)) { bd = d; target = { kind: 'player', ref: p }; } }
    for (const q of state.troopers) if (!q.dead) { const d = dist2(q, e); if (d < bd && lineOfSight(state, e, q, true)) { bd = d; target = { kind: 'trooper', ref: q }; } }
    for (const d of state.devices) if (!d.dead && d.type !== 'tar' && d.type !== 'mine') { const dd = dist2(d, e); if (dd < bd && lineOfSight(state, e, d, true)) { bd = dd; target = { kind: 'device', ref: d }; } }
    const toBase = baseDist(state, e.x, e.y);
    if (toBase <= def.range - 1 && (!target || toBase ** 2 < bd) && lineOfSight(state, e, state.base, true)) target = { kind: 'base', ref: state.base };
    if (target) {
      faceHint = target.ref;
      if (e.cd === 0) spit(state, e, def, target.ref);
      return; // stands and shoots
    }
  } else if (def.role === 'heavy' || def.role === 'boss') {
    let bd = (def.role === 'boss' ? 5 : 4) ** 2;
    for (const d of state.devices) if (!d.dead && d.type !== 'tar') { const dd = dist2(d, e); if (dd < bd && lineOfSight(state, e, d)) { bd = dd; target = { kind: 'device', ref: d }; } }
  } else {
    const aggro = def.role === 'melee' ? 3 : 1.4;
    let bd = aggro * aggro;
    for (const p of state.players) if (p.alive && !inPod(state, p)) { const d = dist2(p, e); if (d < bd && lineOfSight(state, e, p)) { bd = d; target = { kind: 'player', ref: p }; } }
    for (const q of state.troopers) if (!q.dead) { const d = dist2(q, e); if (d < bd && lineOfSight(state, e, q)) { bd = d; target = { kind: 'trooper', ref: q }; } }
  }

  if (target) {
    const d = norm(target.ref.x - e.x, target.ref.y - e.y);
    const hitReach = reach + (target.kind === 'device' ? 0.3 : 0);
    if (d.l <= hitReach) { melee(state, e, def, target); return; }
    const ox = e.x, oy = e.y;
    moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
    if (Math.abs(e.x - ox) + Math.abs(e.y - oy) < speed * 0.3) frustrate(state, e, 1);
    return;
  }

  // Noise (operations): a bug that has nothing to attack walks toward the loudest thing it can hear
  if (state.mode === 'op' && state.noises && state.noises.length) {
    let best = null, bs = 0;
    for (const n of state.noises) { const dd = dist2(n, e); if (dd <= n.r * n.r && dd > 4) { const sc = n.r / (1 + Math.sqrt(dd)); if (sc > bs) { bs = sc; best = n; } } }
    if (best) { const d = norm(best.x - e.x, best.y - e.y); moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy); return; }
  }
  // Echo Decoy: bugs within its range head for the noise and mill around it while it lasts
  for (const z of state.zones) {
    if (z.item !== 'decoy' || !z.armed || z.until <= state.tick) continue;
    const dd = dist2(z, e);
    if (dd > ITEMS.decoy.radius ** 2) continue;
    if (dd > 1.5) { const d = norm(z.x - e.x, z.y - e.y); moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy); }
    return;
  }

  // 3. follow the flow field; smash blocking devices in the way
  const s = flowStep(state.map, state._flow, e.x, e.y);
  if (!s) {
    // at the end of the flow: walk straight at the base, or at the nearest player in operations
    let goal = state.base;
    if (!goal) { let bd = Infinity; for (const p of state.players) if (p.alive && dist2(p, e) < bd) { bd = dist2(p, e); goal = p; } }
    if (!goal) return;
    const d = norm(goal.x - e.x, goal.y - e.y);
    moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
    return;
  }
  if (state.map.tiles[s.ty * state.map.w + s.tx] === WALL) {
    // a ruin wall is in the way: tear through it
    const d = norm(s.x - e.x, s.y - e.y);
    if (d.l <= reach + 0.6) {
      e.lastHit = state.tick;
      if (e.cd === 0) { e.cd = def.rate; damageWall(state, s.ty * state.map.w + s.tx, e.dmg * (def.deviceMult ?? 1)); }
      return;
    }
    moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
    return;
  }
  const blocker = state._blocked.get(s.ty * state.map.w + s.tx);
  if (blocker && !blocker.dead) {
    const d = norm(blocker.x - e.x, blocker.y - e.y);
    if (d.l <= reach + 0.55) { melee(state, e, def, { kind: 'device', ref: blocker }); return; }
    moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
    return;
  }
  const ox = e.x, oy = e.y;
  const d = norm(s.x + e.ox - e.x, s.y + e.oy - e.y);
  moveWithCollision(state, e, d.x * speed, d.y * speed, e.r, solidForEnemy);
  if (Math.abs(e.x - ox) + Math.abs(e.y - oy) < speed * 0.5) {
    // the lane offset pushed us into a rock corner: head for the tile centre instead
    const c = norm(s.x - e.x, s.y - e.y);
    moveWithCollision(state, e, c.x * speed, c.y * speed, e.r, solidForEnemy);
  }
}

// Nests never move; while a squad member is near they keep spawning bugs.
function updateNest(state, e, def) {
  const b = def.brood;
  if (!b) return;
  if (state.tick < e.broodAt) return;
  e.broodAt = state.tick + b.every;
  if (!state.players.some((p) => p.alive && dist2(p, e) <= b.range * b.range)) return;
  for (let i = 0; i < b.count; i++) spawnEnemy(state, b.types[randInt(state.rng, b.types.length)], e, 1, false);
  state.events.push({ type: 'brood', x: e.x, y: e.y });
}

// Destructible wall tiles: damage accumulates; at zero the tile becomes open ground.
export function damageWall(state, k, dmg) {
  if (state.map.tiles[k] !== WALL) return;
  const hp = (state.wallHp[k] ?? OPS.wallHp) - dmg;
  if (hp > 0) { state.wallHp[k] = hp; return; }
  delete state.wallHp[k];
  state.map.tiles[k] = FLOOR;
  state._dirty = true;
  const x = k % state.map.w, y = (k - x) / state.map.w;
  state.events.push({ type: 'wall_down', x: x + 0.5, y: y + 0.5 });
  dropLoot(state, x + 0.5, y + 0.5, 'alloy', LOOT.wall.alloy);
}

function frustrate(state, e, amount) {
  e.stuck = (e.stuck || 0) + amount;
  if (e.stuck >= 40) { e.stuck = 0; e.calmUntil = state.tick + TICK_RATE * 4; }
}

function melee(state, e, def, target) {
  e.lastHit = state.tick;
  faceHint = target.ref;
  if (e.cd > 0) return;
  e.cd = def.rate;
  state.events.push({ type: 'bug_attack', x: e.x, y: e.y, bug: e.type });
  if (target.kind === 'player') damagePlayer(state, target.ref, e.dmg, e);
  else if (target.kind === 'trooper') damageTrooper(state, target.ref, e.dmg);
  else if (target.kind === 'device') damageDevice(state, target.ref, e.dmg * (def.deviceMult ?? 1));
}

function spit(state, e, def, ref) {
  e.lastHit = state.tick;
  e.cd = def.rate;
  state.events.push({ type: 'bug_attack', x: e.x, y: e.y, bug: e.type });
  const d = norm(ref.x - e.x, ref.y - e.y);
  const v = def.shotSpeed / TICK_RATE;
  state.shots.push({
    id: state.nextId++, team: 'e', owner: e.id, src: 'enemy', kind: 'spit',
    x: e.x, y: e.y, vx: d.x * v, vy: d.y * v, life: Math.ceil((def.range + 1.5) / v), lvl: shotLevel(state, e.x, e.y, ref.x, ref.y).lvl,
    dmg: e.dmg, pierce: 0, splash: 0, hit: [], dead: false,
  });
}

// Fuel tanks: shoot or blast them and they explode, hurting bugs, squadmates and walls alike.
function damageProp(state, t, dmg, ownerId) {
  if (t.dead) return;
  t.hp -= dmg;
  if (t.hp > 0) return;
  t.dead = true;
  state.events.push({ type: 'tank_boom', x: t.x, y: t.y });
  dropLoot(state, t.x, t.y, 'alloy', LOOT.tank.alloy);
  explode(state, t.x, t.y, OPS.tank.splash, OPS.tank.dmg, ownerId, 'prop', true, 4);
}

function friendlyHit(state, p, dmg, ownerId) {
  const owner = state.players[ownerId - 1];
  if (owner && owner !== p) owner.stats.teamDamage += Math.min(dmg, p.hp);
  damagePlayer(state, p, dmg);
}

const shieldUp = (state, p) => p.shield && p.shield.hp > 0;
// A raised shield soaks hits that come from the front 120 degrees; sides, rear, blasts and friendly fire go through.
export function damagePlayer(state, p, dmg, src = null) {
  if (!p.alive || inPod(state, p)) return;
  if (src && p.shield && shieldUp(state, p)) {
    const d = norm(src.x - p.x, src.y - p.y);
    if (d.l > 0 && d.x * p.fx + d.y * p.fy >= WEAPONS.shield.shieldDef.arc) {
      p.shield.hp -= dmg;
      addNoise(state, p.x, p.y, WEAPONS.shield.noise, 1.5);
      state.events.push({ type: 'shield_hit', id: p.id, x: p.x, y: p.y, hp: Math.max(0, p.shield.hp) });
      if (p.shield.hp <= 0) { p.shield.hp = 0; p.shield.until = state.tick + WEAPONS.shield.shieldDef.recharge; state.events.push({ type: 'shield_break', id: p.id, x: p.x, y: p.y }); }
      return;
    }
  }
  const taken = dmg * (1 - Math.min(MOD_CAPS.armor, mod(p, 'armor')));
  p.hp -= taken;
  state.events.push({ type: 'player_hit', x: p.x, y: p.y, dmg: taken, max: p.maxHp }); // look-only (client blood)
  if (p.hp <= 0) {
    const gib = -p.hp > p.maxHp * RULES.gibOverkill;
    p.hp = 0; p.alive = false; p.downAt = state.tick; p.gibbed = gib; p.reviving = 0;
    p.stats.deaths++;
    if (gib) state.events.push({ type: 'player_gib', id: p.id, x: p.x, y: p.y, dmg: taken, max: p.maxHp });
    for (const res of LOOT_TYPES) dropLoot(state, p.x, p.y, res, p.loot[res]); // like samples: the squad has to go back for it
    if (p.guns[2]?.id && WEAPONS[p.guns[2].id].disposable) { p.guns[2] = null; if (p.slot === 2) p.slot = 0; } // an unfired tube is lost
    p.loot = zeroLoot();
    state.events.push({ type: 'player_down', id: p.id, x: p.x, y: p.y });
  }
}

// hit: { ap, x, y } says how hard the hit penetrates and where it comes from (armor facing);
// returns false when the hit bounced off the armor
export function damageEnemy(state, e, dmg, ownerId, src, explosive = false, hit = null) {
  if (e.dead) return true;
  if (ENEMIES[e.type].mouth) {
    // a mouth shrugs off bullets, fire and weak shells; a grenade-sized blast has to land inside it
    const reach = e.r + 0.4;
    if (!explosive || dmg < BIOME_RULES.mouthMinDmg || (hit && src !== 'strat' && hit.radius < BIOME_RULES.mouthBlastMin && dist2(e, hit) > reach * reach)) {
      if (!explosive) state.events.push({ type: 'deflect', x: e.x, y: e.y });
      return false;
    }
  }
  if (hit) {
    if (e.lost && src !== 'bug') wearPlate(state, e, dmg, hit, explosive);
    const m = hitMult(e, hit.ap, hit.x, hit.y, explosive);
    if (m === 0) {
      if (!explosive) state.events.push({ type: 'deflect', x: e.x + (hit.x - e.x) * 0.15, y: e.y + (hit.y - e.y) * 0.15 });
      return false;
    }
    dmg *= m;
    const shooter = state.players[ownerId - 1];
    if (shooter && m > 1) dmg *= 1 + mod(shooter, 'rear'); // weak-spot hit
  }
  { const sh = state.players[ownerId - 1];
    if (sh && src !== 'device') {
      if (sh.perk === 'close_quarters' && dist2(sh, e) <= 16) dmg *= 1.2;
      if (squadHas(state, 'pack_tactics', sh.squad) && state.players.some((q) => q !== sh && q.alive && q.squad === sh.squad && dist2(q, sh) <= 36)) dmg *= 1.1;
    } }
  { const shooter = state.players[ownerId - 1]; if (shooter && mod(shooter, 'berserk') && src !== 'device') dmg *= 1 + 0.4 * (1 - shooter.hp / shooter.maxHp); }
  if (explosive && ENEMIES[e.type].explosiveMult) dmg *= ENEMIES[e.type].explosiveMult;
  const dealt = Math.min(e.hp, dmg);
  e.hp -= dmg;
  // look-only data for the client's gore effects (direction of the hit, how hard, what hit): never read by the sim
  const ddx = hit ? e.x - hit.x : e.fx || 0, ddy = hit ? e.y - hit.y : e.fy || 0, dl = Math.hypot(ddx, ddy) || 1;
  const fxHit = { enemy: e.type, id: e.id, x: e.x, y: e.y, dx: ddx / dl, dy: ddy / dl, fx: e.fx || 1, fy: e.fy || 0, dmg, max: e.maxHp, kind: explosive ? 'blast' : hit?.kind || 'bullet' };
  const owner = state.players[ownerId - 1];
  if (owner) {
    if (src === 'device') owner.stats.deviceDamage += dealt; else owner.stats.damage += dealt;
  }
  if (e.hp <= 0) {
    e.dead = true;
    if (owner) owner.stats.kills++;
    const role = ENEMIES[e.type].role;
    dropScrap(state, e.x, e.y, role === 'boss' ? SCRAP.dropOnKill.boss : role === 'structure' ? SCRAP.dropOnKill.structure : e.elite ? SCRAP.dropOnKill.elite : 0);
    if (role === 'structure') dropLoot(state, e.x + 0.4, e.y, 'bio', LOOT.nest.bio);
    if (role === 'boss') dropLoot(state, e.x + 0.4, e.y, 'bio', LOOT.boss.bio);
    state.events.push({ type: 'kill', ...fxHit, bug: e.type });
    if (state.mode === 'op') onEnemyKilled(state, e);
  } else { state.events.push({ type: 'hit', ...fxHit, bug: e.type }); if (hit && src !== 'bug') applyImpact(state, e, hit, explosive, dmg); }
  return true;
}

// Explosions hurt every bug in range, and (friendly fire) every player in range too.
export function explode(state, x, y, radius, dmg, ownerId, src, hurtsPlayers = true, ap = 3) {
  const own = state.players[ownerId - 1];
  if (own && own.perk === 'safe_fuse' && src !== 'strat') radius *= 1.2;
  const hit = { ap, x, y, kind: 'blast', radius };
  for (const e of state.enemies) {
    if (e.dead) continue;
    const rr = radius + e.r;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 <= rr * rr) damageEnemy(state, e, dmg, ownerId, src, true, hit);
  }
  // blasts break walls and set off fuel tanks
  if (state.mode === 'op') {
    const { map } = state;
    for (let ty = Math.floor(y - radius); ty <= Math.floor(y + radius); ty++) for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
      if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) continue;
      if ((tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 <= radius * radius) damageWall(state, ty * map.w + tx, dmg);
    }
    for (const t of state.props) if (!t.dead && (t.x - x) ** 2 + (t.y - y) ** 2 <= (radius + t.r) ** 2) damageProp(state, t, dmg, ownerId);
  }
  const ff = RULES.friendlyFire.explosions;
  if (hurtsPlayers && ff > 0) {
    const rr = radius + RULES.playerRadius;
    for (const p of state.players) {
      if (p.alive && (p.x - x) ** 2 + (p.y - y) ** 2 <= rr * rr) friendlyHit(state, p, Math.round(dmg * ff * (own && own === p && own.perk === 'safe_fuse' ? 0.5 : 1) * (own && own !== p && squadHas(state, 'clear_zone', p.squad) ? 0.75 : 1)), ownerId);
    }
  }
  state.events.push({ type: 'boom', x, y, r: radius });
}

// ---- Shots ------------------------------------------------------------------------------

function updateShots(state) {
  for (const s of state.shots) {
    if (s.dead) continue;
    const x0 = s.x, y0 = s.y, x1 = x0 + s.vx, y1 = y0 + s.vy;
    // rocks stop shots (sampled every half tile)
    const len = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    const n = Math.max(1, Math.ceil(len / 0.25));
    let tWall = 2, wallK = -1, prop = null;
    for (let i = 1; i <= n; i++) {
      const tt = i / n;
      const qx = x0 + s.vx * tt, qy = y0 + s.vy * tt;
      if (blocksShotAt(state.map, qx, qy, s.lvl ?? 0)) { tWall = tt; wallK = Math.floor(qy) * state.map.w + Math.floor(qx); break; }
    }
    // fuel tanks stop shots too
    for (const t of state.props) {
      if (t.dead) continue;
      const tt = segCircle(x0, y0, s.vx, s.vy, t.x, t.y, t.r);
      if (tt !== null && tt < tWall) { tWall = tt; prop = t; wallK = -1; }
    }
    if (s.team === 'p') {
      if (!s.noHit) {
        const hits = [];
        for (const e of state.enemies) {
          if (e.dead || s.hit.includes(e.id)) continue;
          const t = segCircle(x0, y0, s.vx, s.vy, e.x, e.y, e.r);
          if (t !== null && t < tWall) hits.push([t, e, false]);
        }
        // friendly fire: player weapons (not sentries) also hit squadmates in the line of fire
        if (s.src !== 'device' && RULES.friendlyFire.bullets > 0) {
          for (const q of state.players) {
            if (!q.alive || q.id === s.owner || (s.hitP && s.hitP.includes(q.id))) continue;
            const t = segCircle(x0, y0, s.vx, s.vy, q.x, q.y, RULES.playerRadius);
            if (t !== null && t < tWall) hits.push([t, q, true]);
          }
        }
        hits.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id || Number(a[2]) - Number(b[2]));
        for (const [t, e, isPlayer] of hits) {
          if (s.splash) {
            explode(state, x0 + s.vx * t, y0 + s.vy * t, s.splash, s.dmg, s.owner, s.src, true, s.ap);
            s.dead = true;
            break;
          }
          if (isPlayer && s.heal) {
            healByDart(state, e, s);
            (s.hitP || (s.hitP = [])).push(e.id);
            s.dead = true; s.x = x0 + s.vx * t; s.y = y0 + s.vy * t; break;
          }
          if (isPlayer) {
            friendlyHit(state, e, Math.round(s.dmg * RULES.friendlyFire.bullets), s.owner);
            (s.hitP || (s.hitP = [])).push(e.id);
          } else {
            // the hit comes from back along the shot's path: that decides which armor plate it meets
            const from = { ap: s.ap ?? 1, x: x0 + s.vx * t - (s.vx / len) * 3, y: y0 + s.vy * t - (s.vy / len) * 3, kind: s.kind };
            s.hit.push(e.id);
            if (!damageEnemy(state, e, s.dmg, s.owner, s.src, false, from)) { s.dead = true; s.x = x0 + s.vx * t; s.y = y0 + s.vy * t; break; }
          }
          if (s.hit.length + (s.hitP ? s.hitP.length : 0) > s.pierce) { s.dead = true; s.x = x0 + s.vx * t; s.y = y0 + s.vy * t; break; }
        }
      }
    } else {
      let best = null, bt = tWall;
      for (const p of state.players) {
        if (!p.alive) continue;
        const t = segCircle(x0, y0, s.vx, s.vy, p.x, p.y, RULES.playerRadius);
        if (t !== null && t < bt) { bt = t; best = { kind: 'player', ref: p }; }
      }
      for (const q of state.troopers) {
        if (q.dead) continue;
        const t = segCircle(x0, y0, s.vx, s.vy, q.x, q.y, 0.4);
        if (t !== null && t < bt) { bt = t; best = { kind: 'trooper', ref: q }; }
      }
      for (const d of state.devices) {
        if (d.dead || d.type === 'tar' || d.type === 'mine') continue;
        const t = segCircle(x0, y0, s.vx, s.vy, d.x, d.y, 0.5);
        if (t !== null && t < bt) { bt = t; best = { kind: 'device', ref: d }; }
      }
      if (best) {
        if (best.kind === 'player') damagePlayer(state, best.ref, s.dmg, { x: s.x - s.vx * 3, y: s.y - s.vy * 3 }); else if (best.kind === 'trooper') damageTrooper(state, best.ref, s.dmg); else damageDevice(state, best.ref, s.dmg);
        s.dead = true;
      } else if (inBase(state, x1, y1)) {
        state.base.hp -= s.dmg;
        state.events.push({ type: 'base_hit', x: x1, y: y1 });
        s.dead = true;
      }
    }
    if (s.dead) continue;
    if (tWall <= 1) {
      s.dead = true;
      if (!s.splash && !s.noHit) {
        if (prop) damageProp(state, prop, s.dmg, s.team === 'p' ? s.owner : 0);
        else if (wallK >= 0 && state.mode === 'op') damageWall(state, wallK, s.dmg);
      }
      if (s.team === 'e') { const shooter = state.enemies.find((x) => x.id === s.owner); if (shooter) frustrate(state, shooter, 14); }
      if (s.splash) explode(state, x0 + s.vx * tWall, y0 + s.vy * tWall, s.splash, s.dmg, s.owner, s.src, true, s.ap);
      if (s.land) land(state, s, x0 + s.vx * Math.max(0, tWall - 0.05), y0 + s.vy * Math.max(0, tWall - 0.05));
      continue;
    }
    s.x = x1; s.y = y1;
    if (--s.life <= 0) {
      s.dead = true;
      if (s.splash) explode(state, s.x, s.y, s.splash, s.dmg, s.owner, s.src, true, s.ap);
      if (s.land) land(state, s, s.x, s.y);
    }
  }
}

// ---- Strike calls: jet runs and Gun Deck fire --------------------------------------------------------
// Scaled by the caller's Gun Deck (armament) mod: +10% damage per Mk above I (damage only; blast size stays as approved, Doc 2026-12-07).
function runStrike(state, c, def, caller, lead = 0) {
  const st = def.strike, k = 1 + (caller ? mod(caller, 'armament') : 0);
  const area = 1 + (caller ? mod(caller, 'blast') : 0);
  const hurts = !st.safe;
  state.events.push({ type: 'strike', strat: c.type, x: c.x, y: c.y, noise: def.noise });
  if (st.kind !== 'bolt') state.events.push({ type: 'shell_fall', strat: c.type, x: c.x, y: c.y, lead });
  if (st.kind === 'blasts') {
    const jet = JET_STRIKES.includes(c.type) ? { start: state.tick, lead, x: c.x, y: c.y, fx: c.fx, fy: c.fy } : undefined;
    state.zones.push({ id: state.nextId++, kind: 'barrage', owner: c.owner, strat: c.type, jet, shells: [{ at: state.tick + lead, x: c.x, y: c.y, blasts: st.blasts.map((b) => ({ r: b.r * area, dmg: b.dmg * k })) }], hurts, ap: st.ap, until: state.tick + lead + 4 });
  } else if (st.kind === 'barrage') {
    const f = norm(c.fx, c.fy), shells = [];
    for (let i = 0; i < st.shells; i++) {
      let x, y;
      if (st.shape === 'line') { const d = (st.length * (i + 0.5)) / st.shells - st.length / 2; x = c.x + f.x * d; y = c.y + f.y * d; } else {
        const a = rand(state.rng) * Math.PI * 2, r = Math.sqrt(rand(state.rng)) * st.radius;
        x = c.x + Math.cos(a) * r; y = c.y + Math.sin(a) * r;
      }
      shells.push({ at: state.tick + lead + Math.round((st.over * i) / Math.max(1, st.shells - 1)), x, y });
    }
    state.zones.push({ id: state.nextId++, kind: 'barrage', owner: c.owner, strat: c.type, jet: JET_STRIKES.includes(c.type) ? { start: state.tick, lead, x: c.x, y: c.y, fx: f.x, fy: f.y } : undefined, shells, splash: st.splash * area, dmg: st.dmg * k, ap: st.ap, hurts, until: state.tick + Math.max(lead + st.over + 1, lead + 4) });
  } else if (st.kind === 'bolt') {
    // lightning: hits the nearest bug to the beacon, then chains to the nearest unhit bug within reach
    let at = { x: c.x, y: c.y }, dmg = st.dmg * k;
    const hit = new Set();
    for (let i = 0; i <= st.chain; i++) {
      let best = null, bd = (i === 0 ? 6 : st.reach) ** 2;
      for (const e of state.enemies) { if (e.dead || hit.has(e.id)) continue; const d = dist2(e, at); if (d < bd) { bd = d; best = e; } }
      if (!best) break;
      hit.add(best.id);
      if (armorFront(best) < 3) best.stunUntil = state.tick + st.stun;
      damageEnemy(state, best, dmg, c.owner, 'strat', true, { ap: st.ap, x: best.x, y: best.y, kind: 'blast' });
      state.events.push({ type: 'bolt', x: at.x, y: at.y, x2: best.x, y2: best.y });
      at = best; dmg *= 1 - st.falloff;
    }
  }
}

// ---- Thrown items on the ground (stun, foam, mend, cluster, haze, decoy) -----------------------------
function land(state, s, x, y) {
  const def = ITEMS[s.land];
  state.zones.push({ id: state.nextId++, item: s.land, x, y, owner: s.owner, armed: false, at: state.tick + (def.fuse ?? 0), until: 0, fx: s.vx, fy: s.vy });
  state.events.push({ type: 'land', item: s.land, x, y });
}
const armorFront = (e) => armorOf(e, 0);
function updateZones(state) {
  const t = state.tick;
  for (const z of state.zones) {
    if (z.kind === 'barrage') {
      for (const sh of z.shells) if (!sh.done && sh.at <= t) { sh.done = true; if (sh.blasts) for (const b of sh.blasts) explode(state, sh.x, sh.y, b.r, b.dmg, z.owner, 'strat', z.hurts, z.ap); else explode(state, sh.x, sh.y, z.splash, z.dmg, z.owner, 'strat', z.hurts, z.ap); }
      continue;
    }
    if (z.kind === 'crate') {
      if (t % TICK_RATE === 0) { // bugs can break the crate: each one touching it chews on it once a second
        for (const e of state.enemies) if (!e.dead && dist2(e, z) <= 1.4 ** 2) z.hp -= e.dmg || 5;
        if (z.hp <= 0) { z.until = t; state.events.push({ type: 'crate_broken', x: z.x, y: z.y }); continue; }
      }
      for (const q of state.players) {
        if (!q.alive || dist2(q, z) > 1.5 ** 2 || (z.takes[q.id] ?? 0) >= z.def.takes || (q.crateAt ?? 0) > t) continue;
        z.takes[q.id] = (z.takes[q.id] ?? 0) + 1; q.crateAt = t + TICK_RATE;
        q.hp = Math.min(q.maxHp, q.hp + z.def.heal);
        const kit = q.items.find((it) => it.id === 'medkit'); if (kit) kit.charges = Math.min(kit.max, kit.charges + 1);
        state.events.push({ type: 'heal', x: q.x, y: q.y, id: q.id });
      }
      continue;
    }
    const def = ITEMS[z.item];
    if (!z.armed) {
      if (t < z.at) continue;
      z.armed = true; z.until = t + (def.life ?? 1);
      state.events.push({ type: 'pop', item: z.item, x: z.x, y: z.y, noise: def.noise });
      if (z.item === 'stun') {
        for (const e of state.enemies) if (!e.dead && dist2(e, z) <= def.radius ** 2 && armorFront(e) < 3) e.stunUntil = t + def.stun;
      } else if (z.item === 'cluster') {
        for (let i = 0; i < def.bomblets; i++) {
          const a = rand(state.rng) * Math.PI * 2, r = Math.sqrt(rand(state.rng)) * def.spread;
          explode(state, z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, def.splash, def.dmg, z.owner, 'item', true, def.ap);
        }
      } else if (z.item === 'foam') {
        // a 3 tile wall across the line of the throw
        const f = norm(z.fx, z.fy), nx = -f.y, ny = f.x;
        for (const k of [-1, 0, 1]) {
          const tx = Math.floor(z.x + nx * k), ty = Math.floor(z.y + ny * k);
          if (isRock(state.map, tx, ty) || state.devices.some((d) => !d.dead && d.tx === tx && d.ty === ty)) continue;
          addDevice(state, 'barricade', tx, ty, z.owner, t + def.life);
          const d = state.devices[state.devices.length - 1]; d.hp = d.maxHp = def.hp; d.fx = f.x; d.fy = f.y;
        }
      }
    }
    if (z.until && t < z.until) {
      if (z.item === 'mend') {
        for (const q of state.players) if (q.alive && dist2(q, z) <= def.radius ** 2) q.hp = Math.min(q.maxHp, q.hp + def.heal / TICK_RATE);
      } else if (z.item === 'haze') {
        for (const e of state.enemies) if (!e.dead && dist2(e, z) <= def.radius ** 2 && armorFront(e) < 3) e.hazeUntil = t + sec6;
      } else if (z.item === 'decoy') z.noiseOn = true;
    }
  }
  state.zones = state.zones.filter((z) => (z.kind === 'barrage' || z.kind === 'crate' ? t < z.until : !(z.armed && t >= z.until)));
}
const sec6 = 6 * TICK_RATE;

// first t in [0,1] where the segment from (x,y) moving by (vx,vy) touches the circle, or null
function segCircle(x, y, vx, vy, cx, cy, r) {
  const fx = x - cx, fy = y - cy;
  const a = vx * vx + vy * vy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const b = 2 * (fx * vx + fy * vy);
  const disc = b * b - 4 * a * c;
  if (disc < 0 || a === 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

function cleanup(state) {
  state.enemies = state.enemies.filter((e) => !e.dead);
  state.shots = state.shots.filter((s) => !s.dead);
  if (state.props.some((t) => t.dead)) state.props = state.props.filter((t) => !t.dead);
  const before = state.devices.length;
  state.devices = state.devices.filter((d) => !d.dead);
  if (state.devices.length !== before) state._dirty = true;
}

// ---- Serialization helpers ------------------------------------------------------------------

export function serialize(state) {
  return JSON.stringify(state, (k, v) => (k.startsWith('_') ? undefined : v));
}

export function stateHash(state) {
  const s = serialize({ ...state, events: undefined });
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
