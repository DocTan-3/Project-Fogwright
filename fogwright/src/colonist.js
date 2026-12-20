// Colonists: needs, mood, innate stats and the job brain. Every colonist works on their own; the
// player only gives squad orders (hold a spot, go scavenge, come home), build blueprints, bills,
// force-wear and amputations. Stats decide how each one acts: Grit decides whether they stand or
// run, Care makes them stay to help a friend and do the cooking and bandaging, Strength makes
// them chop and salvage, Wits makes them build, craft and search.

import { TICK_RATE, HOUR, NEEDS, COMBAT, STATS, TRAITS, STYLES, GEAR, RES, FOOD_ORDER, STRUCTS, RECIPES, JOBS, FIRE_BURN_HOURS, NAMES, SURNAMES, SKIN, HAIR, SHIRT, UNARMED, PLACES, PARTS, PART_HEAL_PER_HOUR, ILLS, ILL_CHANCE, RESEARCH , SALVAGE_KEYS, BREAK_WORK, gearSalvage , ZERO } from './config.js';
import { rand, randInt, randPick, shuffled, randRange } from './rng.js';
import { FLOOR, TREE, WALL, DOOR, idx, walkable, inside, clearLine, nearestWalkable } from './map.js';
import {
  hourOf, dayOf, isNight, fogOf, log, addNoise, structAt, stockpile, lights, litAt, placeHours, bumpMap, visionRadius, visibleZombies,
  walkTo, moveToward, around, trait, armsOk, weaponOf, armorOf, warmthOf, speedOf, workMult, packCap, packUsed, hurtColonist, killColonist, addThought,
} from './core.js';
import { hurtZombie, spawnZombie } from './zombies.js';
import { addHeat } from './director.js';
import { generateSite } from './gen.js';
import { bondMood, shiftBond } from './cast.js';

// ---- Making colonists ------------------------------------------------------------------------

export function makeColonist(state, i, x, y) {
  const r = state.rng;
  const stats = {};
  for (const s of STATS) stats[s] = 2 + randInt(r, 7);
  // each colonist is good at something
  stats[randPick(r, STATS)] = 7 + randInt(r, 3);
  const used = state.colonists.map((c) => c.name.split(' ')[0]);
  const first = randPick(r, NAMES.filter((n) => !used.includes(n)));
  const traitIds = Object.keys(TRAITS).filter((t) => !state.colonists.some((c) => c.trait === t));
  const tr = randPick(r, traitIds);
  const fav = stats.grit >= stats.care && stats.grit >= stats.wits ? 'tough' : stats.care >= stats.wits ? 'cozy' : 'practical';
  const c = {
    id: state.nextId++, name: `${first} ${randPick(r, SURNAMES)}`, stats, trait: tr, fav,
    skin: randPick(r, SKIN), hair: randPick(r, HAIR), shirt: SHIRT[(i * 2 + randInt(r, 2)) % SHIRT.length], hairStyle: randInt(r, 3),
    hp: TRAITS[tr].hp || COMBAT.colonistHp, maxHp: TRAITS[tr].hp || COMBAT.colonistHp,
    food: 0.75 + rand(r) * 0.2, rest: 0.8 + rand(r) * 0.2, mood: 55, moodParts: [], thoughts: [],
    gear: { weapon: null, body: null, head: null }, forced: { weapon: false, body: false, head: false },
    map: 'camp', x, y, fx: 0, fy: 1, squad: 0, order: null, job: null, carry: null,
    pack: { res: {}, gear: [] }, ammo: 0, asleep: false, infected: null, missing: [], parts: { head: 0, torso: 0, larm: 0, rarm: 0, lleg: 0, rleg: 0 }, cd: 0, dead: false, travel: null,
    kills: 0, act: 'Idle',
  };
  return c;
}

export const ammoKey = (kind) => (kind && GEAR[kind].ammo) || 'ammo';
const curAmmoKey = (c) => ammoKey(c.gear.weapon && c.gear.weapon.kind);

export function giveGear(state, c, kind) {
  const it = { uid: state.nextId++, kind };
  c.gear[GEAR[kind].slot] = it;
  return it;
}

// ---- Scoring gear (colonists choose what to wear) ----------------------------------------------

export function gearScore(c, kind) {
  const g = GEAR[kind];
  if (g.slot === 'weapon') {
    if (g.ranged) return g.power + (c.ammo > 0 && curAmmoKey(c) === ammoKey(kind) ? 1 : -2) + (c.stats.wits - 5) * 0.2;
    return g.power + (c.stats.str - 5) * 0.1;
  }
  return (g.armor || 0) * (8 + c.stats.grit) + (g.warmth || 0) * 0.8 + (g.style === c.fav ? 2.5 : 0);
}
const curScore = (c, slot) => (c.gear[slot] ? gearScore(c, c.gear[slot].kind) : slot === 'weapon' ? 0 : -0.5);

// ---- Per-tick update -------------------------------------------------------------------------

export function updateColonists(state) {
  for (const c of state.colonists) {
    if (c.dead) continue;
    if (c.map === null) { updateTravel(state, c); continue; }
    if (c.order && c.order.until && state.tick >= c.order.until) { if (c.order.alone) log(state, `${c.name.split(' ')[0]} comes back to the fire. Nobody asks where ${c.pro ? c.pro.he : 'they'} went.`, 'info', c.map); c.order = null; c.job = null; }
    needs(state, c);
    if (c.dead) continue;
    if ((state.tick + c.id) % 20 === 0) mood(state, c);
    c.cd = Math.max(0, c.cd - 1 / TICK_RATE);
    if ((state.tick + c.id) % 5 === 0) danger(state, c);
    if (!c.job) c.job = chooseJob(state, c);
    if (c.job) runJob(state, c);
  }
  if (state.tick % 20 === 0) squadChecks(state);
}

function needs(state, c) {
  const perTick = 1 / HOUR;
  c.food = Math.max(0, c.food - perTick / NEEDS.hungerHours * (trait(c).hunger || 1) * ((state.policy && state.policy.rations) || 1));
  if (c.asleep) {
    const inBed = c.job && c.job.bed;
    c.rest = Math.min(1, c.rest + perTick / (inBed ? NEEDS.sleepBedHours : NEEDS.sleepGroundHours));
    c.hp = Math.min(c.maxHp, c.hp + perTick * COMBAT.regenPerHourAsleep * (inBed ? 1.5 : 1));
  } else {
    c.rest = Math.max(0, c.rest - perTick / NEEDS.restHours);
    if (c.food > 0.2) c.hp = Math.min(c.maxHp, c.hp + perTick * 0.8);
  }
  // wounds on body parts close slowly, faster asleep
  const heal = perTick * (c.asleep ? PART_HEAL_PER_HOUR.asleep : PART_HEAL_PER_HOUR.awake) * (c.food > 0.2 ? 1 : 0.3);
  for (const p in c.parts) if (c.parts[p] > 0 && !c.missing.includes(p)) c.parts[p] = Math.max(0, c.parts[p] - heal);
  illness(state, c, perTick);
  if (c.dead) return;
  if (c.food <= 0) c.hp -= perTick * 6; // starving
  if (c.hp <= 0) { killColonist(state, c, 'starved'); return; }
  if (c.infected && c.infected.leaveEarly && state.tick >= c.infected.turnAt - HOUR) {
    const b = c.infected.mercy && state.colonists.find((o) => o.id === c.infected.mercy && !o.dead && o.map === c.map);
    c.dead = true; c.hp = 0; c.job = null;
    if (b) { c.mercy = true; c.diedAt = state.tick; log(state, `${b.name.split(' ')[0]} sat with ${c.name.split(' ')[0]} until the end, and made sure ${c.pro ? c.pro.he : 'they'} wouldn't come back.`, 'dead', c.map); b.thoughts.push({ key: 'didIt', val: -20, until: state.tick + HOUR * 120, label: `I was the one, for ${c.name.split(' ')[0]}` }); }
    else { c.exiled = true; log(state, `${c.name} said goodbye and walked out into the Fog before the turn came.`, 'dead', c.map); }
    for (const o of state.colonists) if (!o.dead) { o.thoughts = o.thoughts.filter((t) => t.key !== 'exiled'); o.thoughts.push({ key: 'exiled', val: -10, until: state.tick + 36 * HOUR, label: `${c.name.split(' ')[0]} is gone` }); }
    return;
  }
  if (c.infected && state.tick >= c.infected.turnAt) turn(state, c);
}

export function fallIll(state, c, kind) {
  if (c.illness || c.dead) return;
  c.illness = { kind, sev: kind === 'poison' ? 0.5 : 0.08, imm: 0, at: state.tick, treatedAt: -99999 };
  if (ILLS[kind].deadly && state.dec) state.dec.raised.push({ id: 'sick', p: { cid: c.id, name: c.name.split(' ')[0], ill: kind } });
  log(state, `${c.name.split(' ')[0]} has ${ILLS[kind].name.toLowerCase()}.`, kind === 'poison' ? 'warn' : 'bad', c.map);
}

function illness(state, c, perTick) {
  const map = c.map && state.maps[c.map];
  // catching something
  if (!c.illness && map) {
    const inBed = c.asleep && c.job && c.job.bed;
    if (isNight(state) && !litAt(map, c.x, c.y) && !inBed) {
      const p = ILL_CHANCE.fogPerHour * (warmthOf(c) >= 3 ? 0.5 : 1);
      if (rand(state.rng) < p * perTick) fallIll(state, c, 'cough');
    }
    const bad = Object.keys(c.parts).some((p) => !c.missing.includes(p) && c.parts[p] > PARTS[p].hp * 0.5);
    if (bad && state.tick - (c.tendedAt || -99999) > HOUR * 6 && rand(state.rng) < ILL_CHANCE.woundPerHour * perTick) fallIll(state, c, 'woundrot');
  }
  const ill = c.illness;
  if (!ill) return;
  const def = ILLS[ill.kind];
  if (!def.deadly) {
    if (state.tick - ill.at >= def.hours * HOUR) { c.illness = null; log(state, `${c.name.split(' ')[0]} is over the ${def.name.toLowerCase()}.`, 'good', c.map); }
    return;
  }
  const inBed = c.asleep && c.job && c.job.bed;
  const treated = state.tick - ill.treatedAt < HOUR * 12;
  ill.sev += def.sev * perTick * (treated ? 0.6 : 1);
  ill.imm += def.imm * perTick * (inBed ? 1.6 : c.asleep ? 1.25 : 1) * (treated ? 1.4 : 1) * (c.food > 0.2 ? 1 : 0.6) * (0.85 + c.stats.grit * 0.03);
  if (ill.imm >= 1) { c.illness = null; log(state, `${c.name.split(' ')[0]} fought off the ${def.name.toLowerCase()}.`, 'good', c.map); return; }
  if (ill.sev >= 1) killColonist(state, c, `died of ${def.name.toLowerCase()}`);
}

function turn(state, c) {
  const map = c.map;
  const x = c.x, y = c.y;
  killColonist(state, c, 'turned. The Fog took them', true);
  c.turned = true;
  if (map) spawnZombie(state, map, x, y, { state: 'hunt', hp: 100, kind: 'turned', name: c.name.split(' ')[0], color: c.shirt });
  for (const o of state.colonists) if (!o.dead) addThought(o, 'sawTurn', -12, 24, `${c.name.split(' ')[0]} turned`, state);
}

function mood(state, c) {
  const parts = [];
  const add = (label, v) => { if (v) parts.push({ label, val: v }); };
  const h = hourOf(state);
  const night = isNight(state);
  if (c.food <= 0) add('Starving', -20); else if (c.food < 0.25) add('Hungry', -8);
  if (state.policy && state.policy.rations < 1) add('Half rations', -7);
  if (c.rest < 0.12) add('Exhausted', -10); else if (c.rest < 0.25) add('Tired', -5);
  if (c.hp < c.maxHp * 0.3) add('Badly hurt', -12); else if (c.hp < c.maxHp * 0.7) add('Hurt', -5);
  const map = state.maps[c.map];
  const lit = litAt(map, c.x, c.y);
  if (night && !lit && !c.asleep) add('In the dark Fog', -5);
  if (night && warmthOf(c) < 2 && !lit) add('Cold', -5);
  const favCount = ['body', 'head'].filter((s) => c.gear[s] && GEAR[c.gear[s].kind].style === c.fav).length;
  if (favCount) add(`Wearing ${STYLES[c.fav].toLowerCase()} clothes`, 2 + favCount * 2);
  else if (['body', 'head'].some((s) => c.forced[s] && c.gear[s])) add('Made to wear clothes they dislike', -3);
  if (c.infected) add('Bitten', -15);
  if (c.illness) add(ILLS[c.illness.kind].name, ILLS[c.illness.kind].mood);
  if (c.missing.length) add(c.missing.length > 1 ? 'Lost limbs' : `Lost the ${PARTS[c.missing[0]].name.toLowerCase()}`, -6 * c.missing.length);
  const worst = Object.keys(c.parts).filter((p) => !c.missing.includes(p)).sort((a, b) => c.parts[b] / PARTS[b].hp - c.parts[a] / PARTS[a].hp)[0];
  if (worst && c.parts[worst] / PARTS[worst].hp > 0.6) add(`Badly hurt ${PARTS[worst].name.toLowerCase()}`, -4);
  if (trait(c).mood) add(TRAITS[c.trait].name, trait(c).mood);
  if (c.sulkUntil && state.tick < c.sulkUntil) add('Breaking down', 0);
  bondMood(state, c, add);
  c.thoughts = c.thoughts.filter((t) => t.until > state.tick);
  for (const t of c.thoughts) add(t.label, t.val);
  // grit softens the bad
  const soften = 1.25 - c.stats.grit * 0.06;
  let target = 50;
  for (const p of parts) target += p.val < 0 ? p.val * soften : p.val;
  target = Math.max(0, Math.min(100, target));
  c.mood += (target - c.mood) * 0.06;
  c.moodParts = parts;
  if (c.mood < 16 && !(c.sulkUntil > state.tick) && rand(state.rng) < 0.05) {
    c.sulkUntil = state.tick + 2 * HOUR;
    c.job = null;
    log(state, `${c.name} is breaking down and refuses to work for a while.`, 'warn', c.map);
  }
}

// ---- Danger: fight or flight -------------------------------------------------------------------

function threatsNear(state, c, r) {
  const vis = visibleZombies(state, c.map);
  const out = [];
  for (const z of state.zombies) {
    if (z.dead || z.map !== c.map || z.state === 'dormant') continue;
    const d = Math.hypot(z.x - c.x, z.y - c.y);
    if (d > r) continue;
    if (!vis.has(z.id) && d > 1.5) continue;
    out.push({ z, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out;
}

export function courageOf(state, c, threats) {
  const allies = state.colonists.filter((o) => o !== c && !o.dead && o.map === c.map && !o.asleep && Math.hypot(o.x - c.x, o.y - c.y) < 5 && !(o.job && o.job.type === 'flee')).length;
  const close = threats.filter((t) => t.d < 5).length;
  return c.stats.grit + (trait(c).fight || 0) + weaponNow(c).power + allies * 1.5 + 3 * (c.hp / c.maxHp) - 2 * close - (isNight(state) && !litAt(state.maps[c.map], c.x, c.y) ? 1 : 0);
}

function danger(state, c) {
  if (c.job && (c.job.type === 'trip' && c.job.leaving)) return;
  const map = state.maps[c.map];
  if (c.asleep) {
    // woken by the dead nearby, banging on walls, or being hit
    const close = state.zombies.some((z) => !z.dead && z.map === c.map && z.state === 'hunt' && Math.hypot(z.x - c.x, z.y - c.y) < 6);
    const bang = state.noises.some((n) => n.map === c.map && Math.hypot(n.x - c.x, n.y - c.y) < (n.bash ? 12 : n.r));
    if (close || bang || state.tick - (c.lastHurt || -999) < 5) { c.asleep = false; c.job = null; state.alarm[c.map] = state.tick; }
    else return;
  }
  const holding = c.order && c.order.type === 'hold';
  const range = holding ? 7 : 8;
  const th = threatsNear(state, c, range);
  if (!th.length) {
    if (c.job && (c.job.type === 'fight' || c.job.type === 'flee') && (!c.job.until || state.tick > c.job.until)) c.job = null;
    return;
  }
  state.alarm[c.map] = state.tick;
  // a friend in trouble nearby: caring colonists go to help
  let target = th[0].z;
  let help = 0;
  for (const o of state.colonists) {
    if (o === c || o.dead || o.map !== c.map || Math.hypot(o.x - c.x, o.y - c.y) > 7) continue;
    const attacker = th.find((t) => Math.hypot(t.z.x - o.x, t.z.y - o.y) < 1.5);
    if (attacker) { help = c.stats.care * 0.35; if (c.stats.care >= 6) target = attacker.z; break; }
  }
  let courage = courageOf(state, c, th) + help;
  const cur = c.job && c.job.type;
  if (cur === 'fight') courage += 1.5; // stick with a fight once in it
  if (cur === 'flee') courage -= 1.5;
  let fight = courage >= COMBAT.courage;
  if (holding && c.hp > c.maxHp * 0.25) fight = true;
  if (th[0].d < 0.9 && !fight && rand(state.rng) < 0.3) fight = true; // cornered
  // a decision holds for a couple of seconds unless things get much worse
  if ((cur === 'fight' || cur === 'flee') && state.tick < (c.decidedAt || 0) + TICK_RATE * 2.5) {
    const hpDrop = (c.decidedHp || c.hp) - c.hp;
    if (hpDrop < c.maxHp * 0.2) fight = cur === 'fight';
  }
  if ((fight ? 'fight' : 'flee') !== cur) { c.decidedAt = state.tick; c.decidedHp = c.hp; }
  if (fight) {
    if (cur !== 'fight' || c.job.zid !== target.id) {
      if (c.job && c.job.type !== 'fight') dropJob(state, c);
      c.job = { type: 'fight', zid: target.id, until: state.tick + TICK_RATE * 2 };
    } else c.job.until = state.tick + TICK_RATE * 2;
  } else if (cur !== 'flee') {
    dropJob(state, c);
    const goal = fleeGoal(state, c, th);
    c.job = { type: 'flee', goals: goal, until: state.tick + TICK_RATE * 4 };
    if (!c.fledAt || state.tick - c.fledAt > HOUR) log(state, `${c.name.split(' ')[0]} is running from the dead.`, 'warn', c.map);
    c.fledAt = state.tick;
  } else c.job.until = state.tick + TICK_RATE * 4;
}

function fleeGoal(state, c, th) {
  const map = state.maps[c.map];
  if (c.map !== 'camp') return [map.exit];
  const zs = th.map((t) => t.z);
  const cand = [];
  for (const s of map.structs) if (s.built && (s.kind === 'campfire' || s.kind === 'bed' || s.kind === 'stockpile')) for (const g of around(map, s.tx, s.ty, true)) cand.push(g);
  // also a few points straight away from the nearest zombie
  const z = zs[0];
  const ax = c.x - z.x, ay = c.y - z.y, l = Math.hypot(ax, ay) || 1;
  const p = nearestWalkable(map, Math.floor(c.x + (ax / l) * 7), Math.floor(c.y + (ay / l) * 7), 3);
  if (p) cand.push(p);
  let best = null, bs = -Infinity;
  for (const g of cand) {
    const dz = Math.min(...zs.map((q) => Math.hypot(q.x - g.tx - 0.5, q.y - g.ty - 0.5)));
    const dc = Math.hypot(c.x - g.tx - 0.5, c.y - g.ty - 0.5);
    const s = Math.min(dz, 8) - dc * 0.25;
    if (s > bs) { bs = s; best = g; }
  }
  return [best || p || { tx: Math.floor(c.x), ty: Math.floor(c.y) }];
}

// ---- Choosing work ---------------------------------------------------------------------------

const stockOf = (state) => state.stock;
function hasCost(state, cost) { for (const [k, v] of Object.entries(cost)) if ((state.stock[k] || 0) < v) return false; return true; }
function takeCost(state, cost) { for (const [k, v] of Object.entries(cost)) state.stock[k] -= v; }
function addStock(state, res) { for (const [k, v] of Object.entries(res)) state.stock[k] = (state.stock[k] || 0) + v; }

function reservedBy(state, c, key) {
  return state.colonists.some((o) => o !== c && !o.dead && o.job && o.job.key === key);
}

function dropJob(state, c) {
  // an interrupted builder keeps carrying; they finish or put it back later
  c.job = null;
  c.asleep = false;
}

function sleepy(state, c) {
  const h = hourOf(state);
  const alarm = state.tick - (state.alarm[c.map] || -99999) < HOUR * 0.5;
  if (alarm) return c.rest < 0.08;
  if (c.rest < NEEDS.sleepAt) return true;
  if (c.illness && ILLS[c.illness.kind].deadly && c.rest < 0.7) return true; // the sick rest more
  if (c.restUntil > state.tick && c.rest < 0.95) return true; // ordered to bed rest
  if (c.trait === 'nightowl') return h >= 8 && h < 15 && c.rest < 0.75;
  return isNight(state) && h < 4 && c.rest < NEEDS.nightSleepAt || (h >= 22 && c.rest < NEEDS.nightSleepAt);
}

function hasFoodIn(res) { return FOOD_ORDER.some((f) => (res[f] || 0) > 0); }

export function chooseJob(state, c) {
  const map = state.maps[c.map];
  const o = c.order;
  if (c.patient) return { type: 'patient' };
  const pat = state.colonists.find((p) => p !== c && !p.dead && p.map === c.map && p.patient && !reservedBy(state, c, 'amp:' + p.id));
  if (pat && c.map) return { type: 'amputate', cid: pat.id, key: 'amp:' + pat.id };
  if (o && o.type === 'trip') return { type: 'trip' };
  if (o && o.type === 'hold') return { type: 'hold' };
  // needs come first everywhere
  if (c.food < NEEDS.eatAt && hasFoodIn(c.pack.res)) return { type: 'eat', fromPack: true };
  if (o && o.type === 'scavenge') return scavengeJob(state, c, map);
  if (c.map !== 'camp') return { type: 'trip' }; // nothing to do out here: head home
  if (c.food < NEEDS.eatAt && hasFoodIn(state.stock)) return { type: 'eat' };
  if (sleepy(state, c)) return sleepJob(state, c, map);
  if (c.sulkUntil > state.tick) { const j = wanderJob(state, c, map, 6); j.type = 'sulk'; return j; }
  if (c.carry && c.carry.for) {
    const s = map.structs.find((q) => q.id === c.carry.for);
    if (s && !s.delivered) return { type: s.kind === 'workbench' && s.built ? 'craft' : s.kind === 'campfire' && s.built ? (c.carry.res.veg ? 'cook' : 'refuel') : 'build', sid: s.id, key: 'struct:' + s.id };
  }
  if (c.carry) return { type: 'deposit' };
  if (c.wantGear) return { type: 'dress', uid: c.wantGear.uid, forced: true, key: 'gear:' + c.wantGear.uid };
  // wounds to bandage
  if (state.stock.medicine > 0) {
    const sick = state.colonists.find((p) => !p.dead && p.map === c.map && p.illness && ILLS[p.illness.kind].deadly && state.tick - p.illness.treatedAt > HOUR * 12 && !reservedBy(state, c, 'tend:' + p.id));
    if (sick && (c.stats.care >= 3 || sick === c)) return { type: 'tend', cid: sick.id, key: 'tend:' + sick.id, med: true };
  }
  if (state.stock.bandage > 0) {
    const hurt = state.colonists.find((p) => !p.dead && p.map === c.map && (p.hp < p.maxHp * 0.7 || Object.keys(p.parts).some((q) => !p.missing.includes(q) && p.parts[q] > PARTS[q].hp * 0.5)) && state.tick - (p.tendedAt || -99999) > HOUR * 3 && !reservedBy(state, c, 'tend:' + p.id) && !(p.job && p.job.type === 'fight'));
    if (hurt && (c.stats.care >= 4 || hurt === c)) return { type: 'tend', cid: hurt.id, key: 'tend:' + hurt.id };
  }
  if (weaponOf(c).ranged && c.ammo < 12 && (state.stock[curAmmoKey(c)] || 0) > 0) return { type: 'ammo' };
  // colonists choose their own clothes and weapons from what the camp has
  for (const slot of ['weapon', 'body', 'head']) {
    if (c.forced[slot]) continue;
    let best = null, bs = curScore(c, slot) + 0.6;
    for (const it of state.gear) {
      if (GEAR[it.kind].slot !== slot) continue;
      if (state.colonists.some((o) => o !== c && o.wantGear && o.wantGear.uid === it.uid)) continue; // someone was told to wear it
      if (state.maps.camp.structs.some((q) => q.queue && q.queue.includes(it.uid))) continue; // set aside to break down
      const s = gearScore(c, it.kind);
      if (s > bs) { bs = s; best = it; }
    }
    if (best && !reservedBy(state, c, 'gear:' + best.uid)) return { type: 'dress', uid: best.uid, key: 'gear:' + best.uid };
  }
  const w = workJob(state, c, map);
  if (w) return w;
  return isNight(state) ? watchJob(state, c, map) : pastimeJob(state, c, map);
}

function sleepJob(state, c, map) {
  const beds = map.structs.filter((s) => s.kind === 'bed' && s.built && !reservedBy(state, c, 'bed:' + s.id));
  if (beds.length) {
    const b = beds.find((s) => s.owner === c.id) || beds.find((s) => !s.owner) || beds[0];
    b.owner = b.owner || c.id;
    return { type: 'sleep', bed: b.id, key: 'bed:' + b.id, goals: [{ tx: b.tx, ty: b.ty }] };
  }
  const fire = map.structs.find((s) => s.kind === 'campfire' && s.built);
  const cx = fire ? fire.tx : Math.floor(map.camp.x), cy = fire ? fire.ty : Math.floor(map.camp.y);
  const spots = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if ((i || j) && Math.abs(i) + Math.abs(j) >= 2 && walkable(map, cx + i, cy + j) && !structAt(map, cx + i, cy + j)) spots.push({ tx: cx + i, ty: cy + j });
  const taken = new Set(state.colonists.filter((o) => o !== c && o.job && o.job.type === 'sleep' && !o.job.bed).map((o) => o.job.goals[0].tx + ',' + o.job.goals[0].ty));
  const free = spots.filter((s) => !taken.has(s.tx + ',' + s.ty));
  return { type: 'sleep', bed: 0, goals: [free.length ? free[c.id % free.length] : spots[0] || { tx: cx, ty: cy + 1 }] };
}

// a quiet hour: talk to someone else with nothing to do, walk the wall, or sit by the fire
function pastimeJob(state, c, map) {
  const r = rand(state.rng);
  const free = state.colonists.filter((o) => o !== c && !o.dead && o.map === c.map && o.job && (o.job.type === 'wander' || (o.job.type === 'chat' && o.job.with === c.id)));
  if (free.length && r < 0.6) {
    const o = free[randInt(state.rng, free.length)];
    return { type: 'chat', with: o.id, name: o.name.split(' ')[0], goals: around(map, Math.floor(o.x), Math.floor(o.y), true), until: state.tick + TICK_RATE * (14 + randInt(state.rng, 10)) };
  }
  const walls = map.structs.filter((q) => q.built && q.kind === 'wall');
  if (walls.length && r < 0.85) { const w = walls[randInt(state.rng, walls.length)]; return { type: 'patrol', goals: around(map, w.tx, w.ty, true), until: state.tick + TICK_RATE * (8 + randInt(state.rng, 6)) }; }
  const j = wanderJob(state, c, map, 2); j.type = 'rest'; j.until = state.tick + TICK_RATE * 12; return j;
}
function wanderJob(state, c, map, r) {
  const fire = map.structs.find((s) => s.kind === 'campfire' && s.built);
  const cx = fire ? fire.tx : Math.floor(map.camp.x), cy = fire ? fire.ty : Math.floor(map.camp.y);
  const p = nearestWalkable(map, cx + randInt(state.rng, r * 2 + 1) - r, cy + randInt(state.rng, r * 2 + 1) - r, 3);
  return { type: 'wander', goals: [p || { tx: cx, ty: cy + 1 }], until: state.tick + TICK_RATE * (3 + randInt(state.rng, 4)) };
}
function watchJob(state, c, map) {
  const j = wanderJob(state, c, map, 2);
  j.type = 'watch';
  j.until = state.tick + TICK_RATE * 6;
  return j;
}

function nearestTree(state, c, map) {
  const cx = Math.floor(map.camp.x), cy = Math.floor(map.camp.y);
  let best = null, bd = Infinity;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (map.tiles[y * map.w + x] !== TREE) continue;
    const d = Math.hypot(x - cx, y - cy) + Math.hypot(x - c.x, y - c.y) * 0.5;
    if (d >= bd) continue;
    if (!around(map, x, y).length) continue;
    if (reservedBy(state, c, 'tree:' + x + ',' + y)) continue;
    best = { tx: x, ty: y }; bd = d;
  }
  return best;
}

function workJob(state, c, map) {
  const st = state.stock, tg = state.targets;
  const cand = [];
  const dist = (tx, ty) => Math.hypot(tx + 0.5 - c.x, ty + 0.5 - c.y);
  const add = (score, job, tx, ty) => cand.push({ s: score / (1 + dist(tx, ty) / 25), job });
  const fire = map.structs.find((s) => s.kind === 'campfire' && s.built);
  // after dusk nobody wanders off into the Fog for work: only jobs close to the fire
  const h = hourOf(state);
  const late = h >= 19.5 || h < 5.5;
  const home = fire ? { x: fire.tx, y: fire.ty } : { x: map.camp.x, y: map.camp.y };
  const near = (tx, ty) => !late || Math.hypot(tx - home.x, ty - home.y) <= ((state.policy && state.policy.nightRadius) || 7.5);
  const add0 = add;
  const addN = (score, job, tx, ty) => { if (near(tx, ty)) add0(score, job, tx, ty); };
  return workPick(state, c, map, addN, cand, fire, st, tg, late);
}

function workPick(state, c, map, add, cand, fire, st, tg, late) {
  for (const s of map.structs) {
    if (s.kind === 'campfire' && s.built && s.fuel < 0.4 && st.wood >= 1 && !reservedBy(state, c, 'fuel:' + s.id)) add(10 * workMult(c, 'care'), { type: 'refuel', sid: s.id, key: 'fuel:' + s.id }, s.tx, s.ty);
    if (!s.built && !reservedBy(state, c, 'struct:' + s.id) && (s.delivered || hasCost(state, STRUCTS[s.kind].cost))) add((s.broken ? 8 : s.kind === 'wall' || s.kind === 'door' ? 5 : 6.5) * workMult(c, 'wits'), { type: 'build', sid: s.id, key: 'struct:' + s.id }, s.tx, s.ty)
    // patch up walls and doors the dead have been clawing at
    if (s.built && STRUCTS[s.kind].tile && st.wood >= 1 && !reservedBy(state, c, 'repair:' + s.id)) { const hp = map.hp[idx(map, s.tx, s.ty)]; if (hp !== undefined && hp < STRUCTS[s.kind].hp * 0.7) add(6.5 * workMult(c, 'str'), { type: 'repair', sid: s.id, key: 'repair:' + s.id }, s.tx, s.ty); };
    if (s.kind === 'workbench' && s.built && state.research.current && !reservedBy(state, c, 'research')) add(4 * workMult(c, 'wits'), { type: 'research', sid: s.id, key: 'research' }, s.tx, s.ty);
    if (s.kind === 'salvage' && s.built && !reservedBy(state, c, 'salv:' + s.id) && breakPick(state, s)) add(4.2 * (workMult(c, 'str') + workMult(c, 'wits')) / 2, { type: 'breakdown', sid: s.id, key: 'salv:' + s.id }, s.tx, s.ty);
    if (s.kind === 'workbench' && s.built && s.bills.length && !reservedBy(state, c, 'struct:' + s.id) && (s.delivered || hasCost(state, RECIPES[s.bills[0]].cost))) add(4.5 * workMult(c, 'wits'), { type: 'craft', sid: s.id, key: 'struct:' + s.id }, s.tx, s.ty);
  }
  if (fire && fire.fuel > 0 && st.veg >= 1 && st.meal < tg.meal && !reservedBy(state, c, 'cook')) add(5.5 * workMult(c, 'care'), { type: 'cook', sid: fire.id, key: 'cook' }, fire.tx, fire.ty);
  for (const n of map.nodes) {
    if (n.kind === 'body' && !n.searched && !reservedBy(state, c, 'node:' + n.id)) add(5, { type: 'search', nid: n.id, key: 'node:' + n.id }, n.tx, n.ty);
    if ((n.kind === 'wreck' || n.kind === 'junk') && n.amt > 0 && st.scrap < tg.scrap * 2.5 && !reservedBy(state, c, 'node:' + n.id)) add(3.6 * (workMult(c, 'str') + workMult(c, 'wits')) / 2 * (st.scrap < 4 ? 1.4 : st.scrap >= tg.scrap ? 0.35 : 1), { type: 'salvage', nid: n.id, key: 'node:' + n.id }, n.tx, n.ty);
    if (n.kind === 'bush' && n.amt > 0 && ((st.cans + st.meal + st.veg) < 10 || (state.policy && state.policy.forage > state.tick)) && !reservedBy(state, c, 'node:' + n.id)) add(state.policy && state.policy.forage > state.tick ? 7 : 3.5, { type: 'harvest', nid: n.id, key: 'node:' + n.id }, n.tx, n.ty);
  }
  if (st.wood < tg.wood * 2.5 && !late) { // past the target it is stocking up for winter: done when nothing better is going
    const t = nearestTree(state, c, map);
    if (t) add(4 * workMult(c, 'str') * (weaponOf(c).chop || 1) * (st.wood < 6 ? 1.6 : st.wood >= tg.wood ? 0.35 : 1), { type: 'chop', tx: t.tx, ty: t.ty, key: 'tree:' + t.tx + ',' + t.ty }, t.tx, t.ty);
  }
  if (!cand.length) return null;
  cand.sort((a, b) => b.s - a.s);
  return cand[0].job;
}

// next thing to break down at a salvage bench: gear the player queued, then scavenged stuff
function breakPick(state, s) {
  s.queue = (s.queue || []).filter((uid) => state.gear.some((g) => g.uid === uid));
  if (s.queue.length) return { uid: s.queue[0] };
  // the cure needs whole gadgets: keep enough of them back once it is in reach
  const keepBack = (k) => (k === 'gadgets' && state.dec && state.dec.unlocks.includes('cure') && !state.research.done.includes('cure') && state.research.current !== 'cure' ? RESEARCH.cure.cost.gadgets || 0 : 0);
  if (s.auto) for (const k of SALVAGE_KEYS) if ((state.stock[k] || 0) > keepBack(k)) return { res: k };
  return null;
}

function scavengeJob(state, c, map) {
  if (packUsed(c) >= packCap(c)) return { type: 'idle', until: state.tick + TICK_RATE * 2 };
  let best = null, bd = Infinity;
  for (const n of map.nodes) {
    const ok = ((n.kind === 'container' || n.kind === 'body') && !n.searched) || (n.kind === 'crop' && n.amt > 0) || ((n.kind === 'wreck' || n.kind === 'junk') && n.amt > 0 && c.stats.str >= 4);
    if (!ok || reservedBy(state, c, 'node:' + n.id)) continue;
    // stay near the squad: prefer nodes close to the others
    let d = Math.hypot(n.tx - c.x, n.ty - c.y);
    if (n.kind === 'wreck' || n.kind === 'junk') d += 6;
    if (d < bd) { bd = d; best = n; }
  }
  if (!best) return { type: 'idle', until: state.tick + TICK_RATE * 2 };
  const type = best.kind === 'crop' ? 'harvest' : best.kind === 'wreck' || best.kind === 'junk' ? 'salvage' : 'search';
  return { type, nid: best.id, key: 'node:' + best.id, site: true };
}

// ---- Running jobs ----------------------------------------------------------------------------

const ACT = {
  fight: 'Fighting', flee: 'Running away', hold: 'Holding position', trip: 'Travelling', eat: 'Eating', sleep: 'Sleeping', wander: 'Wandering', patrol: 'Walking the wall', sulk: 'Keeping to themselves', rest: 'Resting by the fire',
  watch: 'Keeping watch', chop: 'Chopping wood', salvage: 'Salvaging scrap', harvest: 'Harvesting', deposit: 'Hauling to the stockpile',
  build: 'Building', repair: 'Patching the wall', craft: 'Crafting', cook: 'Cooking', refuel: 'Feeding the fire', tend: 'Bandaging', amputate: 'Amputating',
  search: 'Searching', research: 'Researching', dress: 'Changing gear', ammo: 'Grabbing ammo', patient: 'Waiting for surgery', idle: 'Waiting',
};

function go(state, c, goals) { return walkTo(state, c, goals, speedOf(state, c) * (c.job && c.job.type === 'flee' ? COMBAT.fleeSpeed : 1)); }
function stockGoals(map) { const s = stockpile(map); return around(map, s.tx, s.ty, true); }
function work(state, c, need, stat, mult = 1) {
  c.job.work = (c.job.work || 0) + workMult(c, stat) * mult;
  return c.job.work >= need;
}

function weaponNow(c) {
  const w = weaponOf(c);
  if (w.ranged && c.ammo <= 0) return { name: w.name, dmg: 10, cd: 1, range: 1.1, power: 1 };
  return w;
}

function runJob(state, c) {
  const j = c.job;
  const map = state.maps[c.map];
  c.act = j.type === 'chat' ? `Talking with ${j.name}` : ACT[j.type] || j.type;
  const done = () => { c.job = null; };
  switch (j.type) {
    case 'fight': {
      const z = state.zombies.find((q) => q.id === j.zid);
      if (!z || z.dead || z.map !== c.map) return done();
      const w = weaponNow(c);
      const d = Math.hypot(z.x - c.x, z.y - c.y);
      c.fx = (z.x - c.x) / (d || 1); c.fy = (z.y - c.y) / (d || 1);
      // melee over a wall: a zombie bashing the wall you stand behind can be hit, and can't hit back
      const mx = Math.floor((c.x + z.x) / 2), my = Math.floor((c.y + z.y) / 2);
      const midT = map.tiles[idx(map, mx, my)];
      const overWall = !w.ranged && d <= 2.25 && (midT === WALL || midT === DOOR) && (mx !== Math.floor(z.x) || my !== Math.floor(z.y));
      if (overWall || (d <= w.range + 0.15 && (!w.ranged || clearLine(map, c.x, c.y, z.x, z.y)))) {
        if (c.cd <= 0) {
          c.cd = w.cd;
          if (w.ranged) {
            c.ammo--;
            const hit = rand(state.rng) < 0.45 + c.stats.wits * 0.05 - fogOf(state) * 0.1;
            state.events.push({ type: 'shot', id: c.id, map: c.map, x: c.x, y: c.y, tx: z.x, ty: z.y, hit });
            addNoise(state, c.map, c.x, c.y, w.noise);
            if (c.map === 'camp') addHeat(state, 0.15);
            if (hit) hurtZombie(state, z, w.dmg, c);
          } else {
            state.events.push({ type: 'swing', id: c.id, map: c.map, x: c.x, y: c.y, tx: z.x, ty: z.y });
            if (rand(state.rng) < 0.72 + c.stats.agi * 0.02) hurtZombie(state, z, w.dmg * (0.75 + c.stats.str * 0.05) * (0.6 + 0.4 * armsOk(c)), c);
          }
        }
        return;
      }
      if (d < 3 && clearLine(map, c.x, c.y, z.x, z.y)) { moveToward(c, z.x, z.y, speedOf(state, c)); return; }
      // stand anywhere within two tiles of it (behind a wall if need be)
      const zx = Math.floor(z.x), zy = Math.floor(z.y), ring = [];
      for (let jy = -2; jy <= 2; jy++) for (let ix = -2; ix <= 2; ix++) if (walkable(map, zx + ix, zy + jy) && (Math.abs(ix) <= 1 && Math.abs(jy) <= 1 || map.tiles[idx(map, zx + Math.sign(ix), zy + Math.sign(jy))] === WALL || map.tiles[idx(map, zx + Math.sign(ix), zy + Math.sign(jy))] === DOOR)) ring.push({ tx: zx + ix, ty: zy + jy });
      const r = go(state, c, ring);
      if (r === null) done();
      return;
    }
    case 'flee': {
      const r = go(state, c, j.goals);
      if (r === null) return done();
      if (r) {
        if (c.map !== 'camp') {
          // reached the road out: get out of here
          c.order = { type: 'trip', dest: 'camp' };
          log(state, `${c.name.split(' ')[0]} fled ${PLACES[map.id] ? PLACES[map.id].at : map.name} and is heading home.`, 'warn', c.map);
          c.job = { type: 'trip' };
        } else if (state.tick > j.until) done();
      }
      return;
    }
    case 'hold': {
      const o = c.order;
      if (!o || o.type !== 'hold' || o.map !== c.map) return done();
      go(state, c, [{ tx: Math.floor(o.x), ty: Math.floor(o.y) }]);
      // holders still look after themselves: food from their pack, sleep on the spot when exhausted
      if (c.food < NEEDS.eatAt && hasFoodIn(c.pack.res)) c.job = { type: 'eat', fromPack: true };
      return;
    }
    case 'trip': {
      const o = c.order;
      if (!o || o.type !== 'trip') return done();
      if (o.dest === c.map) { arrive(state, c, c.map); return done(); }
      j.leaving = true;
      const r = go(state, c, [map.exit]);
      if (r === null) { c.x = map.exit.tx + 0.5; c.y = map.exit.ty + 0.5; }
      if (r) {
        // the party leaves together: wait at the road (up to an hour) for anyone still coming
        const late = c.squad && state.colonists.some((q) => q !== c && !q.dead && q.squad === c.squad && q.map === c.map && q.order && q.order.type === 'trip' && q.order.dest === o.dest && Math.hypot(q.x - map.exit.tx - 0.5, q.y - map.exit.ty - 0.5) > 1.6);
        j.waitFrom ??= state.tick;
        if (late && state.tick - j.waitFrom < HOUR) return;
      }
      if (r || r === null) depart(state, c, o.dest);
      return;
    }
    case 'eat': {
      if (j.fromPack) {
        if (!work(state, c, 30, 'care', 1 / workMult(c, 'care'))) return;
        const f = FOOD_ORDER.find((k) => (c.pack.res[k] || 0) > 0);
        if (f) { c.pack.res[f]--; c.food = Math.min(1, c.food + RES[f].food); }
        return done();
      }
      const r = go(state, c, stockGoals(map));
      if (r === null) return done();
      if (!r) return;
      if (!j.food) {
        const f = FOOD_ORDER.find((k) => (state.stock[k] || 0) > 0);
        if (!f) return done();
        state.stock[f]--; j.food = f;
      }
      if (!work(state, c, 40, 'care', 1 / workMult(c, 'care'))) return;
      c.food = Math.min(1, c.food + RES[j.food].food);
      if (j.food === 'meal') addThought(c, 'meal', 5, 12, 'Ate a hot meal', state);
      if (j.food === 'veg') addThought(c, 'raw', -3, 6, 'Ate raw vegetables', state);
      if (rand(state.rng) < (j.food === 'veg' ? ILL_CHANCE.rawVeg : j.food === 'meal' ? ILL_CHANCE.meal : 0)) fallIll(state, c, 'poison');
      return done();
    }
    case 'sleep': {
      if (c.asleep) {
        const night = isNight(state);
        const wake = c.rest >= 1 || (!night && c.rest > 0.9 && c.trait !== 'nightowl') || (c.trait === 'nightowl' && hourOf(state) >= 15 && c.rest > 0.6);
        if (wake || c.food < 0.1) {
          c.asleep = false;
          addThought(c, 'slept', j.bed ? 4 : -3, 12, j.bed ? 'Slept in a bed' : 'Slept on the ground', state);
          return done();
        }
        return;
      }
      const r = go(state, c, j.goals);
      if (r === null) { j.goals = [{ tx: Math.floor(c.x), ty: Math.floor(c.y) }]; return; }
      if (r) c.asleep = true;
      return;
    }
    case 'chat': {
      const o = state.colonists.find((q) => q.id === j.with);
      if (!o || o.dead || o.map !== c.map) return done();
      const r = go(state, c, j.goals);
      if (r) { c.fx = o.x - c.x; c.fy = o.y - c.y; }
      if (state.tick > j.until) { shiftBond(state, c, o, 1); addThought(c, 'chat', 3, 6, `Talked with ${o.name.split(' ')[0]}`, state); return done(); }
      return;
    }
    case 'patrol': case 'rest': case 'sulk':
    case 'wander': case 'watch': case 'idle': {
      if (j.goals) go(state, c, j.goals);
      if (state.tick > j.until) done();
      return;
    }
    case 'chop': {
      if (map.tiles[idx(map, j.tx, j.ty)] !== TREE) return done();
      const r = go(state, c, around(map, j.tx, j.ty));
      if (r === null) return done();
      if (!r) return;
      c.fx = j.tx + 0.5 - c.x; c.fy = j.ty + 0.5 - c.y;
      if (state.tick % 12 === 0) state.events.push({ type: 'chop', map: c.map, x: j.tx + 0.5, y: j.ty + 0.5 });
      if (!work(state, c, JOBS.chop.work, 'str', weaponOf(c).chop || 1)) return;
      map.tiles[idx(map, j.tx, j.ty)] = FLOOR;
      map.stumps = map.stumps || [];
      map.stumps.push(idx(map, j.tx, j.ty));
      bumpMap(map);
      c.carry = { res: { wood: JOBS.chop.yield } };
      c.job = { type: 'deposit' };
      return;
    }
    case 'salvage': case 'harvest': case 'search': {
      const n = map.nodes.find((q) => q.id === j.nid);
      if (!n) return done();
      if (j.type === 'search' && n.searched) return done();
      if (j.type !== 'search' && !(n.amt > 0)) return done();
      const r = go(state, c, around(map, n.tx, n.ty, true));
      if (r === null) { if (j.type === 'search') n.searched = true; return done(); }
      if (!r) return;
      c.fx = n.tx + 0.5 - c.x; c.fy = n.ty + 0.5 - c.y;
      const need = j.type === 'salvage' ? JOBS.salvage.work : j.type === 'harvest' ? JOBS.harvest.work : JOBS.search.work;
      const stat = j.type === 'salvage' ? 'str' : j.type === 'harvest' ? 'care' : 'wits';
      if (state.tick % 15 === 0) state.events.push({ type: j.type, map: c.map, x: n.tx + 0.5, y: n.ty + 0.5 });
      if (!work(state, c, need, stat)) return;
      if (j.type === 'search') return finishSearch(state, c, map, n);
      const res = j.type === 'salvage' ? 'scrap' : 'veg';
      const y = Math.min(n.amt, j.type === 'salvage' ? JOBS.salvage.yield : JOBS.harvest.yield);
      n.amt -= y;
      if (n.kind === 'bush') n.regrowAt = state.tick + HOUR * 40;
      if (n.amt <= 0 && n.kind !== 'bush') { map.nodes.splice(map.nodes.indexOf(n), 1); bumpMap(map); }
      if (c.map === 'camp') { c.carry = { res: { [res]: y } }; c.job = { type: 'deposit' }; return; }
      const room = packCap(c) - packUsed(c);
      c.pack.res[res] = (c.pack.res[res] || 0) + Math.min(y, Math.max(0, room));
      return done();
    }
    case 'deposit': {
      if (!c.carry) return done();
      const r = go(state, c, stockGoals(map));
      if (r === null) return done();
      if (!r) return;
      addStock(state, c.carry.res);
      c.carry = null;
      return done();
    }
    case 'repair': {
      const s = map.structs.find((q) => q.id === j.sid);
      const k = s ? idx(map, s.tx, s.ty) : -1;
      if (!s || !s.built || map.hp[k] === undefined || state.stock.wood < 1) return done();
      const r = go(state, c, around(map, s.tx, s.ty, false));
      if (r === null) return done();
      if (!r) return;
      c.fx = s.tx + 0.5 - c.x; c.fy = s.ty + 0.5 - c.y;
      if (state.tick % 14 === 0) state.events.push({ type: 'build', map: c.map, x: s.tx + 0.5, y: s.ty + 0.5 });
      if (!work(state, c, 70, 'str')) return;
      state.stock.wood -= 1;
      map.hp[k] = STRUCTS[s.kind].hp;
      return done();
    }
    case 'build': case 'craft': case 'cook': case 'refuel': {
      const s = map.structs.find((q) => q.id === j.sid);
      if (!s) { if (c.carry && c.carry.for === j.sid) c.carry.for = null; return done(); }
      // what has to be brought
      let cost;
      if (j.type === 'build') cost = STRUCTS[s.kind].cost;
      else if (j.type === 'craft') { if (!s.bills.length) { if (c.carry && c.carry.for === s.id) c.carry.for = null; return done(); } cost = RECIPES[s.bills[0]].cost; }
      else if (j.type === 'cook') cost = { veg: 1 };
      else cost = { wood: 1 };
      const needsFetch = j.type === 'build' || j.type === 'craft' ? !s.delivered : !j.have;
      if (needsFetch && !(c.carry && c.carry.for === s.id)) {
        if (c.carry) { c.job = { type: 'deposit' }; return; }
        const r = go(state, c, stockGoals(map));
        if (r === null) return done();
        if (!r) return;
        if (!hasCost(state, cost)) return done();
        takeCost(state, cost);
        c.carry = { res: { ...cost }, for: s.id };
        if (!Object.keys(cost).length) { c.carry = null; s.delivered = true; }
        return;
      }
      const wallish = j.type === 'build' && STRUCTS[s.kind].tile;
      const r = go(state, c, around(map, s.tx, s.ty, !wallish));
      if (r === null) return done();
      if (!r) return;
      c.fx = s.tx + 0.5 - c.x; c.fy = s.ty + 0.5 - c.y;
      if (c.carry && c.carry.for === s.id) {
        c.carry = null;
        if (j.type === 'build' || j.type === 'craft') s.delivered = true; else j.have = true;
      }
      if (state.tick % 14 === 0) state.events.push({ type: j.type, map: c.map, x: s.tx + 0.5, y: s.ty + 0.5 });
      if (j.type === 'build') {
        s.progress += workMult(c, 'wits');
        if (s.progress < STRUCTS[s.kind].work) return;
        completeStruct(state, map, s);
        return done();
      }
      if (j.type === 'craft') {
        s.billWork = (s.billWork || 0) + workMult(c, 'wits');
        const rec = RECIPES[s.bills[0]];
        if (s.billWork < rec.work) return;
        s.billWork = 0; s.bills.shift(); s.delivered = false;
        if (rec.gear) state.gear.push({ uid: state.nextId++, kind: rec.gear });
        if (rec.res) for (const [k, v] of Object.entries(rec.res)) state.stock[k] = (state.stock[k] || 0) + v;
        log(state, `${c.name.split(' ')[0]} made ${rec.gear ? 'a ' + rec.name.toLowerCase() : rec.name.replace(/ ×\d+$/, '').toLowerCase()}.`, 'good', c.map);
        return done();
      }
      if (j.type === 'cook') {
        if (!work(state, c, JOBS.cook.work, 'care')) return;
        state.stock.meal++;
        return done();
      }
      if (!work(state, c, JOBS.refuel.work, 'care')) return;
      s.fuel = Math.min(1, s.fuel + JOBS.refuel.per);
      return done();
    }
    case 'breakdown': {
      const s = map.structs.find((q) => q.id === j.sid);
      if (!s || !s.built) return done();
      const pick = breakPick(state, s);
      if (!pick) return done();
      const g = go(state, c, around(map, s.tx, s.ty, true));
      if (g === null) return done();
      if (!g) return;
      c.fx = s.tx + 0.5 - c.x; c.fy = s.ty + 0.5 - c.y;
      if (state.tick % 20 === 0) state.events.push({ type: 'build', map: c.map, x: s.tx + 0.5, y: s.ty + 0.5 });
      if (!work(state, c, BREAK_WORK, 'str')) return;
      let out, what;
      if (pick.uid) {
        const i = state.gear.findIndex((q) => q.uid === pick.uid);
        if (i < 0) return done();
        const it = state.gear.splice(i, 1)[0];
        s.queue = s.queue.filter((u) => u !== pick.uid);
        out = gearSalvage(it.kind); what = 'a ' + GEAR[it.kind].name.toLowerCase();
      } else {
        state.stock[pick.res]--;
        out = RES[pick.res].salvage; what = RES[pick.res].one;
      }
      addStock(state, out);
      log(state, `${c.name.split(' ')[0]} broke down ${what} into ${Object.entries(out).map(([k, v]) => v + ' ' + resName(k, v)).join(' and ')}.`, 'info', c.map);
      return done();
    }
    case 'research': {
      const s = map.structs.find((q) => q.id === j.sid);
      const r = state.research;
      if (!s || !s.built || !r.current) return done();
      const g = go(state, c, around(map, s.tx, s.ty, true));
      if (g === null) return done();
      if (!g) return;
      c.fx = s.tx + 0.5 - c.x; c.fy = s.ty + 0.5 - c.y;
      r.progress += workMult(c, 'wits');
      if (state.tick % 20 === 0) state.events.push({ type: 'build', map: c.map, x: s.tx + 0.5, y: s.ty + 0.5 });
      if (r.progress >= RESEARCH[r.current].work) {
        r.done.push(r.current);
        if (r.current === 'cure') { state.over = 'cured'; state.events.push({ type: 'cured' }); }
        log(state, `${c.name.split(' ')[0]} worked out ${RESEARCH[r.current].name.toLowerCase()}. New things can be built or made.`, 'good', c.map);
        r.current = null; r.progress = 0;
        return done();
      }
      if (j.work === undefined) j.work = 0;
      if ((j.work += 1) > TICK_RATE * 20) done(); // take a break now and then so other work gets a look in
      return;
    }
    case 'tend': case 'amputate': {
      const p = state.colonists.find((q) => q.id === j.cid);
      if (!p || p.dead || p.map !== c.map) return done();
      if (j.type === 'amputate' && !p.patient) return done();
      if (j.type === 'tend' && !j.have && p !== c) {
        const r = go(state, c, stockGoals(map));
        if (r === null) return done();
        if (!r) return;
        const k = j.med ? 'medicine' : 'bandage';
        if (state.stock[k] <= 0) return done();
        state.stock[k]--; j.have = true;
        return;
      }
      if (j.type === 'tend' && p === c && !j.have) {
        const r = go(state, c, stockGoals(map));
        if (r === null) return done();
        if (!r) return;
        const k = j.med ? 'medicine' : 'bandage';
        if (state.stock[k] <= 0) return done();
        state.stock[k]--; j.have = true;
      }
      if (p !== c) {
        const r = go(state, c, around(map, Math.floor(p.x), Math.floor(p.y), true));
        if (r === null) return done();
        if (!r) return;
      }
      if (!work(state, c, j.type === 'tend' ? JOBS.tend.work : JOBS.amputate.work, 'care')) return;
      if (j.type === 'tend' && j.med) {
        if (p.illness) { p.illness.treatedAt = state.tick; p.illness.imm = Math.min(0.99, p.illness.imm + 0.15); }
        log(state, `${c.name.split(' ')[0]} gave ${p === c ? 'themself' : p.name.split(' ')[0]} medicine.`, 'info', c.map);
        return done();
      }
      if (j.type === 'tend') {
        p.hp = Math.min(p.maxHp, p.hp + JOBS.tend.heal * (0.7 + c.stats.care * 0.06));
        for (const q in p.parts) p.parts[q] = Math.max(0, p.parts[q] - PARTS[q].hp * 0.35 * (0.7 + c.stats.care * 0.06));
        p.tendedAt = state.tick;
        return done();
      }
      const part = p.infected ? p.infected.part : 'larm';
      p.infected = null; p.patient = false; p.job = null;
      p.missing.push(part); p.parts[part] = PARTS[part].hp;
      p.hp = Math.max(5, p.hp - 25);
      addThought(p, 'amputated', -10, 72, `Lost the ${PARTS[part].name.toLowerCase()} to save their life`, state);
      log(state, `${c.name.split(' ')[0]} took ${p.name.split(' ')[0]}'s ${PARTS[part].name.toLowerCase()}. The infection is gone.`, 'good', c.map);
      return done();
    }
    case 'patient': {
      if (!c.patient) return done();
      if (!c.infected) { c.patient = false; return done(); }
      // nobody here to do it: walk home and have it done at camp
      if (!state.colonists.some((o) => o !== c && !o.dead && o.map === c.map)) {
        c.patient = false; c.ampAtHome = true;
        if (c.map !== 'camp') { c.order = { type: 'trip', dest: 'camp' }; log(state, `Nobody at ${PLACES[c.map] ? PLACES[c.map].at : 'this place'} can do the amputation. ${c.name.split(' ')[0]} heads home for it.`, 'warn', c.map); }
        return done();
      }
      return;
    }
    case 'dress': {
      const it = state.gear.find((g) => g.uid === j.uid);
      if (!it) { if (j.forced) c.wantGear = null; return done(); }
      const r = go(state, c, stockGoals(map));
      if (r === null) return done();
      if (!r) return;
      const slot = GEAR[it.kind].slot;
      state.gear.splice(state.gear.indexOf(it), 1);
      if (c.gear[slot]) {
        if (slot === 'weapon' && GEAR[c.gear[slot].kind].ranged && c.ammo > 0) { const k = curAmmoKey(c); state.stock[k] = (state.stock[k] || 0) + c.ammo; c.ammo = 0; }
        state.gear.push(c.gear[slot]);
      }
      c.gear[slot] = it;
      if (j.forced) { c.forced[slot] = true; c.wantGear = null; }
      const ak = ammoKey(it.kind);
      if (GEAR[it.kind].ranged && (state.stock[ak] || 0) > 0) { const n = Math.min(12 - c.ammo, state.stock[ak]); c.ammo += n; state.stock[ak] -= n; }
      return done();
    }
    case 'ammo': {
      const r = go(state, c, stockGoals(map));
      if (r === null) return done();
      if (!r) return;
      const k = curAmmoKey(c);
      const n = Math.max(0, Math.min(12 - c.ammo, state.stock[k] || 0));
      c.ammo += n; state.stock[k] -= n;
      return done();
    }
    default: return done();
  }
}

export function spawnZero(state) {
  const m = state.maps.quarantine;
  if (!m || m.zeroSpawned || !m.zeroAt) return;
  m.zeroSpawned = true;
  spawnZombie(state, 'quarantine', m.zeroAt.x, m.zeroAt.y, { state: 'dormant', hp: ZERO.hp, armor: ZERO.armor, speed: ZERO.speed, kind: 'zero', name: 'Patient zero' });
  zeroScene(state);
}
// the doors open on him once the whole party is inside, not while half of it is still on the road
function zeroScene(state) {
  const m = state.maps.quarantine;
  if (!m || !m.zeroSpawned || m.zeroShown) return;
  if (!state.colonists.some((c) => !c.dead && c.map === 'quarantine') || state.colonists.some((c) => !c.dead && c.travel && c.travel.to === 'quarantine')) return;
  m.zeroShown = true;
  state.events.push({ type: 'scene', id: 'zero' });
}

export function completeStruct(state, map, s) {
  const def = STRUCTS[s.kind];
  s.built = true; s.broken = false;
  s.hp = def.hp;
  if (s.kind === 'campfire') s.fuel = 0.5;
  if (def.tile) {
    const k = idx(map, s.tx, s.ty);
    map.tiles[k] = def.tile === 'wall' ? WALL : DOOR;
    map.hp[k] = def.hp;
    // nobody gets walled in
    for (const e of [...state.colonists, ...state.zombies]) {
      if (e.dead || e.map !== map.id || Math.floor(e.x) !== s.tx || Math.floor(e.y) !== s.ty || def.tile === 'door') continue;
      const p = nearestWalkable(map, s.tx, s.ty, 3);
      if (p) { e.x = p.tx + 0.5; e.y = p.ty + 0.5; }
    }
  }
  bumpMap(map);
}

// St. Bram's takes more than one trip: the file is upstairs, and the stairs need clearing
function fileTooSoon(state) { const a = state.story && state.story.actDay; return dayOf(state) < ((a && a[1]) || 0) + 3; }
function finishSearch(state, c, map, n) {
  const notable = n.loot.find((it) => (it.gear && (GEAR[it.gear].ranged || (GEAR[it.gear].armor || 0) >= 0.15)) || it.res === 'medicine');
  const kept = [];
  let got = [];
  for (const it of n.loot) {
    if (it.story === 'file' && fileTooSoon(state)) { map.fileLater = true; log(state, `${c.name.split(' ')[0]} finds the B drawer empty. A sign-out slip: "BRANDT, E. to 3rd floor records." The stairwell is blocked. Another day.`, 'warn', c.map); continue; }
    if (it.story) { if (state.dec) state.dec.raised.push({ id: 'story_' + it.story, p: { cid: c.id, name: c.name.split(' ')[0], map: c.map } }); got.push(it.story === 'blood' ? 'patient zero\'s blood' : it.story === 'file' ? 'a patient file' : 'an army keycard'); continue; }
    if (it.gear) {
      const slot = GEAR[it.gear].slot;
      // colonists pick up and wear what they like better, right there
      if (!c.forced[slot] && gearScore(c, it.gear) > curScore(c, slot) + 0.6 && !(GEAR[it.gear].ranged && !n.loot.some((q) => q.res === ammoKey(it.gear)))) {
        const old = c.gear[slot];
        if (old && slot === 'weapon' && GEAR[old.kind].ranged && c.ammo > 0) { const k = ammoKey(old.kind); if (c.map === 'camp') state.stock[k] = (state.stock[k] || 0) + c.ammo; else c.pack.res[k] = (c.pack.res[k] || 0) + c.ammo; c.ammo = 0; }
        c.gear[slot] = { uid: state.nextId++, kind: it.gear };
        got.push(GEAR[it.gear].name + ' (wearing)');
        if (old) {
          if (c.map === 'camp') state.gear.push(old);
          else if (packUsed(c) + 2 <= packCap(c)) c.pack.gear.push(old); else kept.push({ gear: old.kind });
        }
      } else if (c.map === 'camp') { state.gear.push({ uid: state.nextId++, kind: it.gear }); got.push(GEAR[it.gear].name); }
      else if (packUsed(c) + 2 <= packCap(c)) { c.pack.gear.push({ uid: state.nextId++, kind: it.gear }); got.push(GEAR[it.gear].name); }
      else kept.push(it);
    } else if (weaponOf(c).ranged && it.res === curAmmoKey(c)) {
      c.ammo += it.n; got.push(`${it.n} ${RES[it.res].name.toLowerCase()}`);
    } else if (c.map === 'camp') {
      state.stock[it.res] = (state.stock[it.res] || 0) + it.n; got.push(`${it.n} ${resName(it.res, it.n)}`);
    } else {
      const room = packCap(c) - packUsed(c);
      const take = Math.min(room, it.n);
      if (take > 0) { c.pack.res[it.res] = (c.pack.res[it.res] || 0) + take; got.push(`${take} ${resName(it.res, take)}`); }
      if (it.n - take > 0) kept.push({ res: it.res, n: it.n - take });
    }
  }
  n.loot = kept;
  n.searched = kept.length === 0;
  if (state.dec && c.map !== 'camp' && n.kind === 'container') {
    const who = c.name.split(' ')[0];
    if (notable && got.length) state.dec.raised.push({ id: 'find', p: { cid: c.id, name: who, map: c.map, hour: hourOf(state), what: notable.gear ? 'a ' + GEAR[notable.gear].name.toLowerCase() : 'medicine' } });
    else if (!state.dec.stories.radio && ['house', 'gas', 'police', 'farm'].includes(c.map) && rand(state.rng) < 0.12) state.dec.raised.push({ id: 'radioFind', p: { cid: c.id, name: who } });
  }
  if (got.length) log(state, `${c.name.split(' ')[0]} found ${got.join(', ')} in ${n.kind === "body" ? n.name : "the " + n.name.toLowerCase()}.`, 'loot', c.map);
  else if (n.searched && c.map !== 'camp' && rand(state.rng) < 0.3) log(state, `${c.name.split(' ')[0]}: the ${n.name.toLowerCase()} was empty.`, 'info', c.map);
  c.job = null;
}

// ---- Travel ----------------------------------------------------------------------------------

function depart(state, c, dest) {
  const from = c.map;
  const hours = placeHours(from, dest);
  c.travel = { from, to: dest, at: state.tick, arriveAt: state.tick + hours * HOUR };
  c.map = null; c.job = null; c._dist = null;
  state.events.push({ type: 'depart', id: c.id, from, to: dest });
}

function updateTravel(state, c) {
  const t = c.travel;
  if (!t) return;
  c.act = `On the road to ${t.to === 'camp' ? 'camp' : PLACES[t.to].name}`;
  c.food = Math.max(0, c.food - 1 / HOUR / NEEDS.hungerHours);
  c.rest = Math.max(0, c.rest - 1 / HOUR / NEEDS.restHours);
  if (c.food < NEEDS.eatAt && hasFoodIn(c.pack.res)) { const f = FOOD_ORDER.find((k) => (c.pack.res[k] || 0) > 0); c.pack.res[f]--; c.food = Math.min(1, c.food + RES[f].food); }
  if (c.infected && state.tick >= c.infected.turnAt) {
    c.map = null;
    killColonist(state, c, 'turned on the road and never came back', true);
    return;
  }
  // a squad order can turn them around on the road
  const want = c.order && c.order.type === 'trip' ? c.order.dest : t.to;
  if (want !== t.to) {
    const gone = state.tick - t.at;
    if (want === t.from) { c.travel = { from: t.to, to: t.from, at: state.tick, arriveAt: state.tick + gone }; }
    else c.travel = { from: t.to, to: want, at: state.tick, arriveAt: state.tick + placeHours(t.from, want) * HOUR };
  }
  if (state.tick >= c.travel.arriveAt) {
    const dest = c.travel.to;
    if (!state.maps[dest]) {
      state.maps[dest] = generateSite(state.seed, dest);
      if (dest === 'quarantine' && state.story && state.story.items.includes('keycard')) spawnZero(state);
      for (const z of state.maps[dest].zstart) spawnZombie(state, dest, z.x, z.y, { state: z.dormant ? 'dormant' : 'wander', hp: z.cop ? 90 : undefined, armor: z.cop ? 0.2 : 0, kind: z.cop ? 'cop' : 'walker' });
    }
    const map = state.maps[dest];
    c.map = dest;
    const k = state.colonists.filter((o) => o.map === dest).length;
    c.x = map.exit.tx + 0.5 + ((k % 3) - 1) * 0.8; c.y = map.exit.ty + 0.5 - (dest === 'camp' ? -0.5 : 0.5) - Math.floor(k / 3) * 0.7;
    if (dest === 'camp') c.y = map.exit.ty + 1.2 + Math.floor(k / 3) * 0.7;
    c.travel = null; c._dist = null;
    arrive(state, c, dest);
  }
}

function arrive(state, c, dest) {
  if (dest === 'camp') {
    let total = 0;
    for (const [res, n] of Object.entries(c.pack.res)) { state.stock[res] = (state.stock[res] || 0) + n; total += n; }
    for (const g of c.pack.gear) { state.gear.push(g); total += 2; }
    c.pack = { res: {}, gear: [] };
    if (c.order && c.order.type === 'trip') c.order = null;
    if (c.ampAtHome && c.infected) { c.patient = true; c.ampAtHome = false; c.job = null; log(state, `${c.name.split(' ')[0]} made it home and lies down for the amputation.`, 'warn', 'camp'); }
    if (total >= 6) addThought(c, 'haul', 6, 12, 'Came home with a good haul', state);
    if (!state.colonists.some((o) => o !== c && !o.dead && o.squad === c.squad && o.travel && o.travel.to === 'camp')) {
      log(state, `${partyName(state, c)} made it back to camp${total ? ' with loot' : ''}.`, 'good', 'camp');
    }
  } else {
    c.order = { type: 'scavenge', map: dest };
    if (dest === 'quarantine' && state.dec && !state.maps.quarantine.zeroSpawned && !state.maps.quarantine.sealedAsked) { state.maps.quarantine.sealedAsked = true; state.dec.raised.push({ id: 'sealed', p: {} }); }
    if (!state.colonists.some((o) => o !== c && !o.dead && o.squad === c.squad && o.travel && o.travel.to === dest)) {
      log(state, `${partyName(state, c)} reached ${PLACES[dest].at}.`, 'info', dest);
      const tw = state.dec && state.dec.stories.tower;
      if (dest === 'relay' && tw && !tw.done && !tw.asked) { tw.asked = true; state.dec.raised.push({ id: 'vargaDead', p: { cid: c.id, name: c.name.split(' ')[0] } }); }
      if (dest === 'quarantine') zeroScene(state);
      const hm = state.maps.hospital;
      if (dest === 'hospital' && hm && hm.fileLater && !fileTooSoon(state)) { const n = hm.nodes.filter((q) => q.kind === 'container' && q.searched).pop() || hm.nodes.find((q) => q.kind === 'container'); if (n) { n.searched = false; n.loot = [{ story: 'file' }]; n.name = '3rd floor records'; hm.fileLater = false; log(state, 'They clear the stairwell this time. The third floor is dark and quiet.', 'info', dest); } }
    }
  }
}

function partyName(state, c) {
  const l = c.squad ? state.colonists.filter((o) => !o.dead && o.squad === c.squad) : [c];
  return (l.length ? l : [c]).map((o) => o.name.split(' ')[0]).join(' and ');
}
// squads out scavenging come home on their own: someone hurt, bags full, nothing left, or dusk
function squadChecks(state) {
  const groups = {};
  for (const c of state.colonists) if (!c.dead && c.order && c.order.type === 'scavenge' && c.map) (groups[c.map + ':' + c.squad] ||= []).push(c);
  const h = hourOf(state);
  for (const list of Object.values(groups)) {
    const map = state.maps[list[0].map];
    let why = null;
    if (state.colonists.some((p) => !p.dead && p.map === map.id && p.patient)) continue; // surgery first, then home
    if (state.colonists.some((o) => !o.dead && o.squad === list[0].squad && o.travel && o.travel.to === map.id)) continue; // wait for the rest of the party
    const hurt = list.find((c) => c.hp < c.maxHp * 0.4 || c.infected);
    if (hurt && state.rules.comeHomeHurt) why = `${hurt.name.split(' ')[0]} is hurt`;
    else if (list.every((c) => packUsed(c) >= packCap(c) - 1) && !list.some((c) => c.stayUntil > state.tick)) why = 'their bags are full';
    else if (!map.nodes.some((n) => ((n.kind === 'container' || n.kind === 'body') && !n.searched) || (n.kind === 'crop' && n.amt > 0) || ((n.kind === 'wreck' || n.kind === 'junk') && n.amt > 0))) why = 'the place is picked clean';
    else if (state.rules.homeBeforeDark && (h >= 16.5 || h < 6) && !list.some((c) => c.stayUntil > state.tick)) why = h >= 16.5 && h < 19 ? 'the Fog is coming' : 'it is too dark to search'; // arriving late still means going home
    if (!why) continue;
    for (const c of list) { c.order = { type: 'trip', dest: 'camp' }; c.job = null; }
    log(state, `${list.map((q) => q.name.split(' ')[0]).join(' and ')} ${list.length > 1 ? 'are' : 'is'} heading home from ${PLACES[map.id].at}: ${why}.`, 'info', map.id);
  }
}

function resName(res, n) { if (n === 1 && RES[res].one) return RES[res].one; const nm = RES[res].name.toLowerCase(); return n === 1 && nm.endsWith('s') ? nm.slice(0, -1) : nm; }
