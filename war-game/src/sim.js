// The deterministic match simulation. No DOM, no Math.random, no floating point game state.
// The same code runs in the browser, in the headless runner and (later) on an authoritative server.
//
// Coordinates: x across the field, y from team 0's Bastion edge (y = 0) to team 1's (y = height).
// Team 0 advances towards +y, team 1 towards -y. Units are in milli-tiles.
//
// A match is:  createMatch -> [ submitPlan for every player -> startBattle -> stepBattle until done
//              -> finishBattle ] repeated until state.winner !== null.
// `playRound` wraps one round; `replayMatch` rebuilds a match from its seed and plans.

import { createRng, shuffleInPlace } from './rng.js';
import { CARDS } from './cards.js';
import { TILE, isqrt, idiv, pct, dist2, clamp } from './fixed.js';

export const DEFAULT_CONFIG = Object.freeze({
  teamSize: 1,          // players per team: 1 = 1v1, 2 = 2v2, 5 = 5v5
  sectorWidth: 16,      // tiles; each player owns one sector of the front
  fieldHeight: 30,      // tiles between the two Bastions
  deployDepth: 8,       // tiles from your own edge where you may place units
  maxRounds: 10,
  handSize: 4,
  bastionPerPlayer: 40, // team Bastion health = this * teamSize
  supplyBase: 3,        // income in round r is min(supplyCap, supplyBase + r)
  supplyCap: 10,
  bankCap: 20,          // unspent supply carries over up to this
  maxBattleTicks: 1800, // 90 s at 20 ticks per second
});

export const TICKS_PER_SECOND = 20;

// ---------------------------------------------------------------------------------------------
// Match setup and rounds

export function createMatch({ seed, decks, config = {} }) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const nPlayers = cfg.teamSize * 2;
  if (!Array.isArray(decks) || decks.length !== nPlayers) {
    throw new Error(`need ${nPlayers} decks for teamSize ${cfg.teamSize}`);
  }
  for (const deck of decks) {
    if (deck.length < cfg.handSize) throw new Error('deck smaller than hand size');
    for (const id of deck) if (!CARDS[id]) throw new Error(`unknown card ${id}`);
  }
  const rng = createRng(seed);
  const players = decks.map((deck, i) => ({
    index: i,
    team: i < cfg.teamSize ? 0 : 1,
    sector: i % cfg.teamSize,
    deck: [...deck],
    drawPile: shuffleInPlace(rng, [...deck]),
    discard: [],
    hand: [],
    supply: 0,
    plan: null,
  }));
  const state = {
    seed: seed >>> 0,
    config: cfg,
    rng,
    round: 0,
    phase: 'plan',
    nextId: 1,
    players,
    units: [],
    traps: [],
    bastion: [cfg.bastionPerPlayer * cfg.teamSize, cfg.bastionPerPlayer * cfg.teamSize],
    winner: null, // 0 or 1 = team, 'draw'
    battle: null,
    history: [], // per round: the accepted plans, enough to replay the match
  };
  startRound(state);
  return state;
}

function startRound(state) {
  const cfg = state.config;
  state.round += 1;
  state.phase = 'plan';
  state.battle = null;
  const income = Math.min(cfg.supplyCap, cfg.supplyBase + state.round);
  for (const p of state.players) {
    p.discard.push(...p.hand);
    p.hand = [];
    for (let i = 0; i < cfg.handSize; i++) {
      if (p.drawPile.length === 0) {
        p.drawPile = shuffleInPlace(state.rng, p.discard);
        p.discard = [];
      }
      if (p.drawPile.length === 0) break;
      p.hand.push(p.drawPile.pop());
    }
    p.supply = Math.min(cfg.bankCap, p.supply + income);
    p.plan = null;
  }
}

// ---------------------------------------------------------------------------------------------
// Geometry helpers (all in milli-tiles)

export function fieldSize(cfg) {
  return { w: cfg.sectorWidth * cfg.teamSize * TILE, h: cfg.fieldHeight * TILE };
}

export function sectorBounds(state, playerIndex) {
  const cfg = state.config;
  const p = state.players[playerIndex];
  const x0 = p.sector * cfg.sectorWidth * TILE;
  return { x0, x1: x0 + cfg.sectorWidth * TILE };
}

/** Where this player may place units: their sector, within deployDepth of their edge. */
export function deployZone(state, playerIndex) {
  const cfg = state.config;
  const { x0, x1 } = sectorBounds(state, playerIndex);
  const h = cfg.fieldHeight * TILE, d = cfg.deployDepth * TILE;
  return state.players[playerIndex].team === 0
    ? { x0, x1, y0: 0, y1: d }
    : { x0, x1, y0: h - d, y1: h };
}

/** Where this player may hide traps: their sector, their team's half. */
export function trapZone(state, playerIndex) {
  const cfg = state.config;
  const { x0, x1 } = sectorBounds(state, playerIndex);
  const h = cfg.fieldHeight * TILE;
  return state.players[playerIndex].team === 0
    ? { x0, x1, y0: 0, y1: idiv(h, 2) }
    : { x0, x1, y0: idiv(h, 2), y1: h };
}

function inRect(r, x, y) {
  return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
}

function isInt(v) {
  return Number.isInteger(v);
}

// ---------------------------------------------------------------------------------------------
// Planning

/**
 * Validate and lock in a player's plan for this round. A plan is { actions: [...] } where each
 * action is one of:
 *   { card, x, y }     unit (deploy zone), trap (trap zone), magic (anywhere on the field)
 *   { card, squad }    buff on one of your squads already on the field
 *   { card }           order
 * Invalid actions are dropped (not fatal) and reported, so a server can accept partial plans.
 * Supply and hand are spent here; effects happen at startBattle.
 */
export function submitPlan(state, playerIndex, plan) {
  if (state.phase !== 'plan') throw new Error('not in plan phase');
  const p = state.players[playerIndex];
  if (!p) throw new Error('no such player');
  if (p.plan) throw new Error('plan already submitted');
  const accepted = [], errors = [];
  const hand = [...p.hand];
  let supply = p.supply;
  let orderPlayed = false;
  const { w, h } = fieldSize(state.config);
  for (const raw of (plan && plan.actions) || []) {
    const a = raw || {};
    const card = CARDS[a.card];
    const err = (msg) => errors.push({ action: a, error: msg });
    if (!card) { err('unknown card'); continue; }
    const hi = hand.indexOf(a.card);
    if (hi < 0) { err('card not in hand'); continue; }
    if (card.cost > supply) { err('not enough supply'); continue; }
    let clean;
    if (card.type === 'unit' || card.type === 'trap' || card.type === 'magic') {
      if (!isInt(a.x) || !isInt(a.y)) { err('position must be integers'); continue; }
      const zone = card.type === 'unit' ? deployZone(state, playerIndex)
        : card.type === 'trap' ? trapZone(state, playerIndex)
        : { x0: 0, x1: w, y0: 0, y1: h };
      if (!inRect(zone, a.x, a.y)) { err('position outside allowed zone'); continue; }
      clean = { card: a.card, x: a.x, y: a.y };
    } else if (card.type === 'buff') {
      const ok = state.units.some((u) => u.alive && u.owner === playerIndex && u.squad === a.squad);
      if (!ok) { err('no such squad of yours'); continue; }
      clean = { card: a.card, squad: a.squad };
    } else if (card.type === 'order') {
      if (orderPlayed) { err('only one order per battle'); continue; }
      orderPlayed = true;
      clean = { card: a.card };
    }
    hand.splice(hi, 1);
    supply -= card.cost;
    accepted.push(clean);
  }
  p.plan = { actions: accepted };
  p.supply = supply;
  // Played cards go to the discard pile; the rest of the hand is discarded at the next round.
  for (const act of accepted) {
    p.hand.splice(p.hand.indexOf(act.card), 1);
    p.discard.push(act.card);
  }
  return { accepted, errors };
}

function spawnSquad(state, owner, cardId, cx, cy) {
  const card = CARDS[cardId], st = card.unit;
  const p = state.players[owner];
  const { w } = fieldSize(state.config);
  const squad = state.nextId++;
  for (let i = 0; i < st.count; i++) {
    const off = (2 * i - (st.count - 1)) * 450;
    const x = clamp(cx + off, st.radius, w - st.radius);
    const u = {
      id: state.nextId++, owner, team: p.team, squad, card: cardId,
      x, y: cy, homeX: x, homeY: cy,
      hp: st.hp, maxHp: st.hp, atk: st.atk, armor: st.armor,
      range: st.range, cooldown: st.cooldown, cd: 0, speed: st.speed, radius: st.radius,
      siege: st.siege, splash: st.splash || 0, ranged: !!st.ranged, huntsRanged: !!st.huntsRanged,
      alive: true, breached: false,
    };
    state.units.push(u);
  }
  return squad;
}

// ---------------------------------------------------------------------------------------------
// Battle

export function startBattle(state) {
  if (state.phase !== 'plan') throw new Error('not in plan phase');
  const roundPlans = [];
  const orders = state.players.map(() => null);
  const spells = [];
  for (const p of state.players) {
    if (!p.plan) submitPlan(state, p.index, { actions: [] });
    roundPlans.push(p.plan);
    for (const a of p.plan.actions) {
      const card = CARDS[a.card];
      if (card.type === 'unit') spawnSquad(state, p.index, a.card, a.x, a.y);
      else if (card.type === 'trap') {
        state.traps.push({ id: state.nextId++, owner: p.index, team: p.team, card: a.card, x: a.x, y: a.y, triggered: false });
      } else if (card.type === 'magic') {
        spells.push({ owner: p.index, team: p.team, card: a.card, x: a.x, y: a.y, tick: card.magic.tick, done: false });
      } else if (card.type === 'order') orders[p.index] = a.card;
      else if (card.type === 'buff') {
        const b = card.buff;
        for (const u of state.units) {
          if (u.alive && u.owner === p.index && u.squad === a.squad) {
            if (b.armor) u.armor += b.armor;
            if (b.hpPct) { u.maxHp = pct(u.maxHp, b.hpPct); u.hp = u.maxHp; }
            if (b.atkPct) u.atk = pct(u.atk, b.atkPct);
          }
        }
      }
    }
  }
  state.history.push(roundPlans.map((pl) => ({ actions: pl.actions.map((a) => ({ ...a })) })));
  state.phase = 'battle';
  state.battle = { tick: 0, orders, spells, events: [], done: false };
  return state.battle;
}

function activeEnemies(state, team) {
  return state.units.filter((u) => u.alive && !u.breached && u.team !== team);
}

function pickTarget(u, enemies) {
  let best = null, bestD = Infinity, bestPref = false;
  for (const e of enemies) {
    const d = dist2(u.x, u.y, e.x, e.y);
    const pref = u.huntsRanged && e.ranged;
    // Hunters prefer ranged targets; otherwise nearest, ties broken by lower id (array order).
    if ((pref && !bestPref) || (pref === bestPref && d < bestD)) {
      best = e; bestD = d; bestPref = pref;
    }
  }
  return best;
}

/** The [unit, dx, dy] step from u towards (tx, ty), at most `step` long. */
function stepToward(u, tx, ty, step) {
  const dx = tx - u.x, dy = ty - u.y;
  const d = isqrt(dx * dx + dy * dy);
  if (d === 0) return [u, 0, 0];
  const s = Math.min(step, d);
  let mx = idiv(dx * s, d), my = idiv(dy * s, d);
  // Truncation can round a short step to nothing; always make progress along the main axis.
  if (mx === 0 && my === 0) {
    if (Math.abs(dx) >= Math.abs(dy)) mx = Math.sign(dx); else my = Math.sign(dy);
  }
  return [u, mx, my];
}

/** Advance the battle one tick. Returns this tick's events (also kept in state.battle.events). */
export function stepBattle(state) {
  const b = state.battle;
  if (!b || b.done) return [];
  const cfg = state.config;
  const { w, h } = fieldSize(cfg);
  const events = [];
  const damage = new Map(); // unit id -> damage this tick, applied after everyone acts
  const addDamage = (u, amount, trueDamage) => {
    const holdArmor = orderArmor(b, u);
    const dmg = trueDamage ? amount : Math.max(1, amount - u.armor - holdArmor);
    damage.set(u.id, (damage.get(u.id) || 0) + dmg);
  };
  const tick = b.tick;
  const enemiesOf = [activeEnemies(state, 0), activeEnemies(state, 1)];

  // Magic
  for (const sp of b.spells) {
    if (sp.done || tick !== sp.tick) continue;
    sp.done = true;
    const m = CARDS[sp.card].magic;
    const r2 = m.radius * m.radius;
    for (const e of enemiesOf[sp.team]) if (dist2(sp.x, sp.y, e.x, e.y) <= r2) addDamage(e, m.damage, true);
    events.push({ type: 'spell', card: sp.card, x: sp.x, y: sp.y, radius: m.radius, team: sp.team });
  }

  // Units act in id order, but every decision uses start-of-tick positions and moves are applied
  // afterwards, so neither side gains a first strike from having lower unit ids.
  const moves = [];
  for (const u of state.units) {
    if (!u.alive || u.breached) continue;
    if (u.cd > 0) u.cd--;
    const order = b.orders[u.owner] ? CARDS[b.orders[u.owner]].order : null;
    const orderOn = order && tick < order.ticks;
    let speed = u.speed, atk = u.atk;
    if (orderOn && order.speedPct) speed = pct(speed, order.speedPct);
    if (orderOn && order.atkPct) atk = pct(atk, order.atkPct);
    const holding = orderOn && order.holdRange;
    const enemies = enemiesOf[u.team];
    const t = pickTarget(u, enemies);
    if (t) {
      const d2 = dist2(u.x, u.y, t.x, t.y);
      const reach = u.range + u.radius + t.radius; // range is measured edge to edge
      if (d2 <= reach * reach) {
        if (u.cd === 0) {
          u.cd = u.cooldown;
          if (u.splash) {
            const s2 = u.splash * u.splash;
            for (const e of enemies) if (dist2(t.x, t.y, e.x, e.y) <= s2) addDamage(e, atk, false);
          } else addDamage(t, atk, false);
          events.push({ type: 'attack', from: u.id, to: t.id, x: u.x, y: u.y, tx: t.x, ty: t.y, splash: u.splash, ranged: u.ranged });
        }
      } else if (!holding || d2 <= order.holdRange * order.holdRange) {
        moves.push(stepToward(u, t.x, t.y, Math.min(speed, isqrt(d2) - reach + 50)));
      }
    } else if (!holding) {
      moves.push([u, 0, u.team === 0 ? speed : -speed]);
    }
  }
  for (const [u, mx, my] of moves) {
    u.x += mx;
    u.y += my;
    // Break through to the enemy Bastion.
    if (u.team === 0 ? u.y >= h - 500 : u.y <= 500) {
      u.breached = true;
      const enemyTeam = 1 - u.team;
      state.bastion[enemyTeam] = Math.max(0, state.bastion[enemyTeam] - u.siege);
      events.push({ type: 'breach', unit: u.id, team: u.team, siege: u.siege, x: u.x, y: u.y });
    }
  }

  // Traps: trigger when an enemy comes near.
  for (const tr of state.traps) {
    if (tr.triggered) continue;
    const m = CARDS[tr.card].trap;
    const foes = enemiesOf[tr.team];
    const trig2 = m.trigger * m.trigger;
    if (!foes.some((e) => e.alive && !e.breached && dist2(tr.x, tr.y, e.x, e.y) <= trig2)) continue;
    tr.triggered = true;
    const r2 = m.radius * m.radius;
    for (const e of foes) if (!e.breached && dist2(tr.x, tr.y, e.x, e.y) <= r2) addDamage(e, m.damage, true);
    events.push({ type: 'trap', card: tr.card, id: tr.id, x: tr.x, y: tr.y, radius: m.radius, team: tr.team });
  }

  // Apply damage simultaneously, so unit order never decides who strikes first.
  for (const u of state.units) {
    const d = damage.get(u.id);
    if (!d) continue;
    u.hp -= d;
    if (u.hp <= 0 && u.alive) {
      u.hp = 0;
      u.alive = false;
      events.push({ type: 'death', unit: u.id, x: u.x, y: u.y, team: u.team });
    }
  }

  separate(state, w, h);

  b.tick++;
  b.events = events;
  const anyActive = state.units.some((u) => u.alive && !u.breached);
  if (!anyActive || b.tick >= cfg.maxBattleTicks) b.done = true;
  return events;
}

function orderArmor(b, u) {
  const id = b.orders[u.owner];
  if (!id) return 0;
  const o = CARDS[id].order;
  return o.armor && b.tick < o.ticks ? o.armor : 0;
}

/** Push overlapping units apart so they do not stack. Integer maths, fixed pair order. */
function separate(state, w, h) {
  const us = state.units.filter((u) => u.alive && !u.breached);
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    for (let j = i + 1; j < us.length; j++) {
      const c = us[j];
      const rs = a.radius + c.radius;
      const dx = c.x - a.x;
      if (dx >= rs || dx <= -rs) continue;
      const dy = c.y - a.y;
      if (dy >= rs || dy <= -rs) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rs * rs) continue;
      const d = isqrt(d2);
      const push = idiv(rs - d, 4) + 1;
      let px, py;
      if (d === 0) { px = (c.id & 1) ? push : -push; py = 0; }
      else { px = idiv(dx * push, d); py = idiv(dy * push, d); }
      a.x = clamp(a.x - px, a.radius, w - a.radius); a.y = clamp(a.y - py, 0, h);
      c.x = clamp(c.x + px, c.radius, w - c.radius); c.y = clamp(c.y + py, 0, h);
    }
  }
}

/** End the battle: the dead stay dead, survivors heal and return to where they were placed. */
export function finishBattle(state) {
  const b = state.battle;
  if (!b || state.phase !== 'battle') throw new Error('no battle to finish');
  while (!b.done) stepBattle(state);
  state.units = state.units.filter((u) => u.alive);
  for (const u of state.units) {
    u.x = u.homeX; u.y = u.homeY; u.hp = u.maxHp; u.cd = 0; u.breached = false;
  }
  const [b0, b1] = state.bastion;
  const cfg = state.config;
  if (b0 <= 0 || b1 <= 0 || state.round >= cfg.maxRounds) {
    state.winner = b0 === b1 ? 'draw' : b0 > b1 ? 0 : 1;
    state.phase = 'over';
    state.battle = null;
    return;
  }
  startRound(state);
}

/** Submit every plan, run the battle to the end and move to the next round. */
export function playRound(state, plans) {
  for (let i = 0; i < state.players.length; i++) submitPlan(state, i, plans[i]);
  startBattle(state);
  finishBattle(state);
}

/** Rebuild a match from its seed, decks, config and recorded plans. */
export function replayMatch({ seed, decks, config, history }) {
  const s = createMatch({ seed, decks, config });
  for (const plans of history) {
    if (s.winner !== null) break;
    playRound(s, plans);
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// Views

/**
 * What one player is allowed to see. Enemy hands, deck order, unspent supply, and untriggered
 * enemy traps are hidden. A server sends this, never the full state.
 */
export function getPlayerView(state, playerIndex) {
  const me = state.players[playerIndex];
  return {
    round: state.round,
    phase: state.phase,
    config: state.config,
    playerIndex,
    team: me.team,
    bastion: [...state.bastion],
    winner: state.winner,
    me: { hand: [...me.hand], supply: me.supply, drawPile: me.drawPile.length, discard: me.discard.length, submitted: !!me.plan },
    players: state.players.map((p) => ({ index: p.index, team: p.team, sector: p.sector, submitted: !!p.plan })),
    units: state.units.map((u) => ({ ...u })),
    traps: state.traps.filter((t) => t.team === me.team || t.triggered).map((t) => ({ ...t })),
    deployZone: deployZone(state, playerIndex),
    trapZone: trapZone(state, playerIndex),
    field: fieldSize(state.config),
  };
}
