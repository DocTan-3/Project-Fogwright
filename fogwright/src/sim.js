// The game simulation, built on Squad Defense's pattern: pure and deterministic. step(state, cmds)
// advances one fixed tick (20 Hz) using only the state, the player's commands and the seeded RNG
// stored in the state. No DOM, no clocks, no Math.random. The state is plain JSON (fields starting
// with "_" are caches and are dropped on save), so saving and loading are a JSON round trip.
//
// Commands (all from the player; colonists do the rest on their own):
//   { type: 'build', kind, tiles: [[tx, ty], ...] }     place blueprints on the camp map
//   { type: 'cancel', tx, ty }                            remove a blueprint, or take down a built thing
//   { type: 'hold', ids, map, x, y }                      squad or colonists hold a spot (they still fight)
//   { type: 'release', ids }                              back to working on their own
//   { type: 'send', ids, dest }                           go scavenging at a place (or 'camp' to come home)
//   { type: 'squad', id, squad }                          move a colonist to a squad (0 = none)
//   { type: 'wear', id, uid } / { type: 'unforce', id, slot }   force-wear from the stockpile, or let them choose again
//   { type: 'bill', sid, recipe } / { type: 'unbill', sid, i }  workbench queue
//   { type: 'amputate', id }                              save a bitten colonist by taking the limb
//   { type: 'target', res, value }                        standing orders: how much to keep in stock
//   { type: 'rule', key, value }                          safety rules

import { TICK_RATE, HOUR, DAY, GOAL_NIGHTS, STRUCTS, RECIPES, GEAR, DEFAULT_TARGETS, FIRE_BURN_HOURS, PLACES, PARTS, RESEARCH, SPOIL, RES } from './config.js';
import { makeRng, rand } from './rng.js';
import { FLOOR, TREE, idx, walkable, inside } from './map.js';
import { generateCamp, addStruct } from './gen.js';
import { hourOf, dayOf, isNight, log, structAt, nodeAt, bumpMap } from './core.js';
import { makeColonist, giveGear, updateColonists, completeStruct } from './colonist.js';
import { setupDecisions, updateDecisions, decide } from './decisions.js';
import { START_CAST, CAST, castColonist, dawnBonds } from './cast.js';
import { updateZombies, hurtZombie } from './zombies.js';
import { setupDirector, updateDirector, nightNumber } from './director.js';

export const SAVE_VERSION = 1;

export function createGame(opts = {}) {
  const seed = String(opts.seed ?? 'fog');
  const state = {
    v: SAVE_VERSION, seed, tick: 0, rng: makeRng(`game:${seed}`), nextId: 1,
    maps: { camp: generateCamp(seed) },
    colonists: [], zombies: [], squads: [{ id: 1, name: 'Alpha', color: '#e8b04a' }, { id: 2, name: 'Bravo', color: '#5fb3d9' }],
    stock: { wood: 12, scrap: 4, cans: 8, meal: 0, veg: 0, bandage: 2, medicine: 0, cloth: 2, ammo: 0, bolts: 0, gadgets: 2, oldclothes: 1, furniture: 0, carparts: 0, syringe: 0 },
    research: { current: null, progress: 0, done: [] }, spoil: { veg: 0, meal: 0 },
    gear: [], targets: { ...DEFAULT_TARGETS }, keep: {}, rules: { comeHomeHurt: true, homeBeforeDark: true },
    log: [], events: [], noises: [], alarm: {}, nightsSurvived: 0, won: false, over: null,
    stats: { kills: 0 },
  };
  const camp = state.maps.camp;
  for (let i = 0; i < START_CAST.length; i++) {
    const p = camp.start[i];
    const c = castColonist(state, makeColonist(state, i, p.x, p.y), START_CAST[i], START_CAST[i] === 'you' ? opts.playerName : null);
    c.squad = 0;
    for (const g of CAST[START_CAST[i]].gear) giveGear(state, c, g);
    state.colonists.push(c);
  }
  state.bonds = {};
  state.gear.push({ uid: state.nextId++, kind: 'beanie' }, { uid: state.nextId++, kind: 'cap' });
  for (const k of Object.keys(RES)) if (state.stock[k] === undefined) state.stock[k] = 0;
  setupDirector(state);
  state.story = { loop: opts.loop || 0, items: [...(opts.keepsakes || [])], found: [], echo: opts.echo || null, memories: [...(opts.memories || [])], carried: [...(opts.memories || [])] };
  // a piece of the last loop: sometimes you wake with something in hand
  if (opts.echo && GEAR[opts.echo]) state.gear.push({ uid: state.nextId++, kind: opts.echo });
  setupDecisions(state);
  log(state, 'Day 1. Three survivors, a fire and a few cans. The Fog comes back every night.', 'info', 'camp');
  return state;
}

export function step(state, cmds = []) {
  if (state.over) return state;
  state.events = [];
  for (const c of cmds) applyCommand(state, c);
  if (updateDecisions(state)) return state; // waiting on the player
  const wasNight = isNight(state);
  state.tick++;
  const h = hourOf(state);
  // the world
  for (const map of Object.values(state.maps)) {
    for (const s of map.structs) if (s.kind === 'campfire' && s.built && s.fuel > 0) s.fuel = Math.max(0, s.fuel - 1 / (FIRE_BURN_HOURS * HOUR));
    if (state.tick % 100 === 0) for (const n of map.nodes) if (n.kind === 'bush' && n.amt <= 0 && state.tick >= n.regrowAt) n.amt = 2;
  }
  state.noises = state.noises.filter((n) => n.until > state.tick);
  spoilFood(state);
  springTraps(state);
  if (state.tick % (HOUR * 4) === 0) for (const g of state.maps.camp.structs) if (g.kind === 'garden' && g.built) state.stock.veg++;
  if (state.tick % (TICK_RATE * 2) === 0) autoBills(state);
  updateDirector(state);
  updateColonists(state);
  updateZombies(state);
  if (!wasNight && isNight(state)) state.events.push({ type: 'dusk' });
  // dawn: a night survived
  if (wasNight && !isNight(state)) {
    state.nightsSurvived++;
    state.events.push({ type: 'dawn', n: state.nightsSurvived });
    dawnBonds(state);
    const alive = state.colonists.filter((c) => !c.dead).length;
    log(state, `Dawn of day ${dayOf(state)}. Night ${state.nightsSurvived} survived. The Fog pulls back.`, 'good', 'camp');
    // daylight sends the dead on the camp map wandering off
    for (const z of state.zombies) if (!z.dead && z.state === 'hunt' && rand(state.rng) < 0.5) z.state = 'wander';
  }
  // the loop: your death, or being the last one left with nobody to save, sends you back
  const me = state.colonists.find((c) => c.player);
  if (!state.over && me && me.dead) {
    state.over = 'lose';
    state.events.push({ type: 'lost', why: 'you' });
    log(state, 'You die. The world goes grey and quiet.', 'dead', me.map);
  } else if (!state.over && !state.colonists.some((c) => !c.dead && !c.player)) {
    state.over = 'lose';
    state.events.push({ type: 'lost', why: 'alone' });
    log(state, 'Everyone is gone. You are alone by the fire, and the Fog closes in.', 'dead', 'camp');
  }
  return state;
}

// fresh food goes bad a little every hour; a cool box slows it
// "Keep N in stock" orders for crafted items: top up the workbench queue when stock runs low
// and the materials are there. Queued items count toward the goal so it never over-queues.
export function craftHave(state, k) {
  const r = RECIPES[k];
  if (r.gear) return state.gear.filter((g) => g.kind === r.gear).length;
  const [rk] = Object.keys(r.res);
  return state.stock[rk] || 0;
}
function autoBills(state) {
  const wb = state.maps.camp.structs.find((s) => s.kind === 'workbench' && s.built);
  if (!wb) return;
  for (const [k, n] of Object.entries(state.keep || {})) {
    if (!n || !RECIPES[k] || !recipeUnlocked(state, k) || wb.bills.length >= 6) continue;
    const r = RECIPES[k], per = r.gear ? 1 : Object.values(r.res)[0];
    const queued = wb.bills.filter((b) => b === k).length * per;
    if (craftHave(state, k) + queued >= n) continue;
    // materials already promised to queued bills are not free
    const need = { ...r.cost };
    for (const b of wb.bills) for (const [c, v] of Object.entries(RECIPES[b].cost)) need[c] = (need[c] || 0) + v;
    if (wb.delivered && wb.bills[0]) for (const [c, v] of Object.entries(RECIPES[wb.bills[0]].cost)) need[c] -= v;
    if (Object.entries(need).every(([c, v]) => (state.stock[c] || 0) >= v)) wb.bills.push(k);
  }
}

function spoilFood(state) {
  const cool = state.maps.camp.structs.some((s) => s.kind === 'coolbox' && s.built) ? SPOIL.coolbox : 1;
  for (const k of ['veg', 'meal']) {
    if (!(state.stock[k] > 0)) { state.spoil[k] = 0; continue; }
    state.spoil[k] += state.stock[k] * SPOIL[k] * cool / DAY;
    if (state.spoil[k] >= 1) {
      const n = Math.floor(state.spoil[k]);
      state.spoil[k] -= n;
      state.stock[k] = Math.max(0, state.stock[k] - n);
      state.spoiled = (state.spoiled || 0) + n;
      if (!state.lastSpoilLog || state.tick - state.lastSpoilLog > HOUR * 8) { state.lastSpoilLog = state.tick; log(state, `Some ${k === 'veg' ? 'vegetables' : 'meals'} went bad.`, 'info', 'camp'); }
    }
  }
}

function springTraps(state) {
  const camp = state.maps.camp;
  const traps = camp.structs.filter((s) => s.kind === 'trap' && s.built);
  if (!traps.length) return;
  for (const z of state.zombies) {
    if (z.dead || z.map !== 'camp') continue;
    const tx = Math.floor(z.x), ty = Math.floor(z.y);
    const t = traps.find((s) => s.tx === tx && s.ty === ty);
    if (!t || z.trappedBy === t.id) continue;
    z.trappedBy = t.id;
    hurtZombie(state, z, STRUCTS.trap.trapDmg, null);
    state.events.push({ type: 'trap', map: 'camp', x: t.tx + 0.5, y: t.ty + 0.5 });
    t.uses = (t.uses ?? STRUCTS.trap.uses) - 1;
    if (t.uses <= 0) { camp.structs.splice(camp.structs.indexOf(t), 1); bumpMap(camp); log(state, 'A spike trap broke. Build a new one.', 'info', 'camp'); }
  }
}

export const unlocked = (state, kind) => (!STRUCTS[kind].research || state.research.done.includes(STRUCTS[kind].research)) && (!STRUCTS[kind].unlock || (state.dec && state.dec.unlocks.includes(STRUCTS[kind].unlock)));
export const recipeUnlocked = (state, id) => !RECIPES[id].research || state.research.done.includes(RECIPES[id].research);

function byIds(state, ids) { return state.colonists.filter((c) => ids.includes(c.id) && !c.dead); }

// camp clutter under a tile (visual props: the car, the tarp, crates...). Lights and washing lines don't count.
const PROP_R = { car: [1.3, 0.8], tarp: [1.2, 1.1], tyres: [0.6, 0.6] };
export function propAt(map, tx, ty) {
  return (map.props || []).find((p) => { if (p.k === 'light' || p.k === 'line') return false; const [rx, ry] = PROP_R[p.k] || [0.45, 0.45]; return Math.abs(p.x - (tx + 0.5)) < rx + 0.5 && Math.abs(p.y - (ty + 0.5)) < ry + 0.5; });
}
export function canPlace(state, kind, tx, ty) {
  const map = state.maps.camp;
  if (!inside(map, tx, ty) || map.tiles[idx(map, tx, ty)] !== FLOOR) return false;
  if (structAt(map, tx, ty)) return false;
  if (nodeAt(map, tx, ty)) return false;
  if (map.exit && Math.abs(map.exit.tx - tx) <= 1 && ty <= 1) return false;
  return true;
}

export function applyCommand(state, cmd) {
  const camp = state.maps.camp;
  switch (cmd.type) {
    case 'decide': decide(state, cmd.i); return;
    case 'build': {
      if (!STRUCTS[cmd.kind] || STRUCTS[cmd.kind].fixed || !unlocked(state, cmd.kind)) return;
      let n = 0;
      for (const [tx, ty] of cmd.tiles) if (canPlace(state, cmd.kind, tx, ty)) { addStruct(camp, cmd.kind, tx, ty, false); n++; let pr; while ((pr = propAt(camp, tx, ty))) camp.props.splice(camp.props.indexOf(pr), 1); /* they clear the clutter off first */ }
      if (n) bumpMap(camp);
      return;
    }
    case 'cancel': {
      const s = structAt(camp, cmd.tx, cmd.ty);
      if (!s || STRUCTS[s.kind].fixed) return;
      const def = STRUCTS[s.kind];
      if (s.delivered || s.built) for (const [k, v] of Object.entries(def.cost)) state.stock[k] += s.built ? Math.floor(v / 2) : v;
      for (const c of state.colonists) if (c.carry && c.carry.for === s.id) c.carry.for = null;
      if (s.built && def.tile) { camp.tiles[idx(camp, s.tx, s.ty)] = FLOOR; delete camp.hp[idx(camp, s.tx, s.ty)]; }
      if (s.kind === 'workbench') for (const b of s.bills || []) void b;
      camp.structs.splice(camp.structs.indexOf(s), 1);
      bumpMap(camp);
      return;
    }
    case 'hold': {
      for (const c of byIds(state, cmd.ids)) {
        if (c.map !== cmd.map) continue;
        c.order = { type: 'hold', map: cmd.map, x: cmd.x, y: cmd.y };
        c.job = null; c.asleep = false;
      }
      return;
    }
    case 'release': {
      for (const c of byIds(state, cmd.ids)) {
        if (c.order && c.order.type === 'hold') c.order = c.map === 'camp' ? null : { type: 'scavenge', map: c.map };
        c.job = null;
      }
      return;
    }
    case 'send': {
      if (cmd.dest !== 'camp' && !PLACES[cmd.dest]) return;
      for (const c of byIds(state, cmd.ids)) {
        if (c.patient) continue;
        if (c.map === cmd.dest && cmd.dest !== 'camp') { c.order = { type: 'scavenge', map: c.map }; c.job = null; continue; }
        if (c.map === 'camp' && cmd.dest === 'camp') { c.order = null; c.job = null; continue; }
        c.order = { type: 'trip', dest: cmd.dest };
        c.job = null; c.asleep = false;
      }
      // the people sent together travel and come home together
      const party = cmd.dest === 'camp' ? null : state.nextId++;
      if (party) for (const c of byIds(state, cmd.ids)) if (!c.patient) c.squad = party;
      const names = byIds(state, cmd.ids).map((c) => c.name.split(' ')[0]);
      if (names.length) log(state, cmd.dest === 'camp' ? `${names.join(', ')}: coming home.` : `${names.join(', ')}: heading out to ${PLACES[cmd.dest].at} (${PLACES[cmd.dest].hours} h on the road).`, 'info', null);
      return;
    }
    case 'squad': {
      const c = state.colonists.find((q) => q.id === cmd.id);
      if (c) c.squad = cmd.squad;
      return;
    }
    case 'wear': {
      const c = state.colonists.find((q) => q.id === cmd.id);
      const it = state.gear.find((g) => g.uid === cmd.uid);
      if (!c || !it || c.dead) return;
      c.wantGear = { uid: it.uid };
      if (c.map === 'camp' && !(c.job && (c.job.type === 'fight' || c.job.type === 'flee'))) { c.job = null; c.asleep = false; }
      return;
    }
    case 'unforce': {
      const c = state.colonists.find((q) => q.id === cmd.id);
      if (c) c.forced[cmd.slot] = false;
      return;
    }
    case 'bill': {
      const s = camp.structs.find((q) => q.id === cmd.sid);
      if (s && s.kind === 'workbench' && RECIPES[cmd.recipe] && recipeUnlocked(state, cmd.recipe) && s.bills.length < 6) s.bills.push(cmd.recipe);
      return;
    }
    case 'breakgear': {
      const s = camp.structs.find((q) => q.id === cmd.sid);
      if (!s || s.kind !== 'salvage' || !state.gear.some((g) => g.uid === cmd.uid)) return;
      s.queue ||= [];
      if (!s.queue.includes(cmd.uid)) s.queue.push(cmd.uid);
      return;
    }
    case 'unbreak': {
      const s = camp.structs.find((q) => q.id === cmd.sid);
      if (s && s.queue) s.queue = s.queue.filter((u) => u !== cmd.uid);
      return;
    }
    case 'salvauto': {
      const s = camp.structs.find((q) => q.id === cmd.sid);
      if (s && s.kind === 'salvage') s.auto = !!cmd.on;
      return;
    }
    case 'keep': {
      if (!RECIPES[cmd.recipe]) return;
      state.keep ||= {};
      state.keep[cmd.recipe] = Math.max(0, Math.min(20, cmd.value | 0));
      return;
    }
    case 'unbill': {
      const s = camp.structs.find((q) => q.id === cmd.sid);
      if (!s || !s.bills[cmd.i]) return;
      if (cmd.i === 0 && s.delivered) { for (const [k, v] of Object.entries(RECIPES[s.bills[0]].cost)) state.stock[k] += v; s.delivered = false; s.billWork = 0; }
      s.bills.splice(cmd.i, 1);
      return;
    }
    case 'amputate': {
      const c = state.colonists.find((q) => q.id === cmd.id);
      if (!c || c.dead || !c.infected || !PARTS[c.infected.part].limb) return;
      if (c.map === null) { c.ampAtHome = true; log(state, `${c.name.split(' ')[0]} will have the amputation when they get to camp.`, 'warn', null); return; }
      c.patient = true; c.job = null; c.asleep = false;
      if (c.order && c.order.type === 'hold') c.order = null;
      // whoever is with them stops what they're doing (even heading home) to help
      for (const o of state.colonists) if (o !== c && !o.dead && o.map === c.map && o.job && ['trip', 'scavenge', 'search', 'salvage', 'harvest', 'wander', 'chop'].includes(o.job.type) && !o.job.leaving) o.job = null;
      log(state, `${c.name.split(' ')[0]} lies down for the amputation. Someone with steady hands is needed.`, 'warn', c.map);
      return;
    }
    case 'research': {
      const r = state.research, def = RESEARCH[cmd.id];
      if (!def || r.current || r.done.includes(cmd.id)) return;
      if (!cmd.paid) for (const [k, v] of Object.entries(def.cost)) if ((state.stock[k] || 0) < v) return;
      if (!cmd.paid) for (const [k, v] of Object.entries(def.cost)) state.stock[k] -= v;
      r.current = cmd.id; r.progress = 0;
      log(state, `Research started: ${def.name.toLowerCase()}. Someone at the workbench will work it out.`, 'info', 'camp');
      return;
    }
    case 'stopresearch': {
      const r = state.research;
      if (!r.current) return;
      if (r.progress === 0) for (const [k, v] of Object.entries(RESEARCH[r.current].cost)) state.stock[k] += v;
      r.current = null; r.progress = 0;
      return;
    }
    case 'target': {
      if (state.targets[cmd.res] !== undefined) state.targets[cmd.res] = Math.max(0, Math.min(200, cmd.value | 0));
      return;
    }
    case 'rule': {
      if (state.rules[cmd.key] !== undefined) state.rules[cmd.key] = !!cmd.value;
      return;
    }
  }
}

// ---- Save and load ---------------------------------------------------------------------------

export function serialize(state) {
  return JSON.stringify(state, (k, v) => (k.startsWith('_') || k === 'events' ? undefined : v));
}
export function deserialize(text) {
  const s = JSON.parse(text);
  if (s.v !== SAVE_VERSION) throw new Error('old save');
  // saves from before body parts
  const old = { arm: 'larm', leg: 'lleg' };
  s.research ||= { current: null, progress: 0, done: [] };
  s.spoil ||= { veg: 0, meal: 0 };
  s.keep ||= {};
  s.story ||= { loop: 0, items: [], found: [] };
  s.story.memories ||= [];
  s.story.carried ||= s.story.loop ? [...s.story.memories] : [];
  s.bonds ||= {};
  if (!s.dec) { setupDecisions(s); s.dec.next = s.tick + HOUR; }
  for (const k of Object.keys(RES)) if (s.stock[k] === undefined) s.stock[k] = 0;
  for (const c of s.colonists) {
    if (!c.parts) c.parts = { head: 0, torso: 0, larm: 0, rarm: 0, lleg: 0, rleg: 0 };
    c.missing = c.missing.map((p) => old[p] || p);
    if (c.infected) c.infected.part = old[c.infected.part] || (c.infected.part === 'neck' ? 'head' : c.infected.part);
  }
  s.events = [];
  return s;
}

