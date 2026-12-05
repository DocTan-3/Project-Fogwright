// Browser client: 1v1 against the bot. It only renders and collects input; every rule lives in
// ../src/sim.js. The human is player 0 (team 0, bottom of the screen).

import { CARDS, CARD_IDS } from '../src/cards.js';
import {
  createMatch, submitPlan, startBattle, stepBattle, finishBattle, getPlayerView, TICKS_PER_SECOND,
} from '../src/sim.js';
import { botPlan } from '../src/bot.js';
import { createRng, deriveSeed, nextU32 } from '../src/rng.js';
import { randomDeck } from '../src/botmatch.js';
import { hashState } from '../src/hash.js';
import { spriteCanvas, TEAM_COLORS } from './sprites.js';

const T = 22;                 // screen pixels per tile
const PLAN_SECONDS = 45;
const TICK_MS = 1000 / TICKS_PER_SECOND;
const DEFAULT_DECK = ['militia', 'gunners', 'golem', 'raiders', 'hold', 'plating', 'mines', 'firestorm'];
const TYPE_COLORS = { unit: '#6aa84f', order: '#e0a43a', buff: '#58a6c9', trap: '#9b6bd6', magic: '#d65a8a' };

const $ = (id) => document.getElementById(id);
const canvas = $('field');
const g = canvas.getContext('2d');

let match = null, seed = 0, botRng = null, botPending = null, autoRng = null;
let phase = 'deck';           // deck | plan | battle | over
let pending = [], selected = null, timerEnd = 0, hover = null;
let speed = 2, acc = 0, lastT = 0, battleEndAt = 0;
let prevPos = new Map(), effects = [], roundLog = [];
let deckChoice = new Set(DEFAULT_DECK);
let background = null;

// ------------------------------------------------------------------ coordinates

function field() { return getPlayerView(match, 0).field; }
function toScreen(x, y) { const f = field(); return [x / 1000 * T, (f.h - y) / 1000 * T]; }
function toSim(px, py) {
  const f = field();
  return [Math.round(px / T * 1000), Math.round(f.h - py / T * 1000)];
}

// ------------------------------------------------------------------ deck picker

function showDeckPicker() {
  phase = 'deck';
  $('deck').hidden = false;
  $('over').hidden = true;
  const list = $('deck-list');
  list.innerHTML = '';
  for (const id of CARD_IDS) {
    const c = CARDS[id];
    const el = document.createElement('button');
    el.className = 'card' + (deckChoice.has(id) ? ' chosen' : '');
    el.innerHTML = cardHtml(c);
    el.onclick = () => {
      if (deckChoice.has(id)) deckChoice.delete(id);
      else if (deckChoice.size < 8) deckChoice.add(id);
      showDeckPicker();
    };
    list.appendChild(el);
  }
  $('deck-count').textContent = `${deckChoice.size} / 8`;
  $('deck-start').disabled = deckChoice.size !== 8;
}

function cardHtml(c) {
  const u = c.unit;
  const stats = u ? `<div class="stats">${u.count}× hp ${u.hp} · atk ${u.atk}${u.armor ? ` · arm ${u.armor}` : ''}${u.ranged ? ' · ranged' : ''}</div>` : '';
  return `<div class="cost">${c.cost}</div><div class="name">${c.name}</div>`
    + `<div class="type" style="color:${TYPE_COLORS[c.type]}">${c.type}</div>${stats}<div class="text">${c.text}</div>`;
}

// ------------------------------------------------------------------ match flow

function newMatch() {
  const params = new URLSearchParams(location.search);
  seed = params.has('seed') ? Number(params.get('seed')) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
  const botDeck = randomDeck(createRng(deriveSeed(seed, 77)));
  match = createMatch({ seed, decks: [[...deckChoice], botDeck] });
  botRng = createRng(deriveSeed(seed, 1));
  // ?auto: the bot also plans for you (handy for watching or demos).
  autoRng = params.has('auto') ? createRng(deriveSeed(seed, 0)) : null;
  roundLog = [];
  background = makeBackground();
  $('deck').hidden = true;
  $('seed').textContent = `seed ${seed}`;
  beginPlan();
}

function beginPlan() {
  phase = 'plan';
  pending = [];
  selected = null;
  effects = [];
  // The bot plans at the same moment you do, from what it can see now: simultaneous turns.
  botPending = botPlan(getPlayerView(match, 1), botRng);
  timerEnd = performance.now() + PLAN_SECONDS * 1000;
  if (autoRng) pending = botPlan(getPlayerView(match, 0), autoRng).actions;
  renderHand();
  renderHud();
}

function supplyLeft() {
  return match.players[0].supply - pending.reduce((s, a) => s + CARDS[a.card].cost, 0);
}

function ready() {
  if (phase !== 'plan') return;
  const before = [...match.bastion];
  const res = submitPlan(match, 0, { actions: pending });
  if (res.errors.length) console.warn('rejected actions', res.errors);
  submitPlan(match, 1, botPending);
  const botCards = match.players[1].plan.actions.map((a) => CARDS[a.card]);
  const shown = botCards.filter((c) => c.type !== 'trap').map((c) => c.name);
  const hidden = botCards.length - shown.length;
  roundLog.unshift(`R${match.round}: bot played ${shown.join(', ') || 'nothing visible'}${hidden ? ` (+${hidden} hidden)` : ''}.`);
  startBattle(match);
  match._bastionBefore = before;
  phase = 'battle';
  selected = null;
  acc = 0;
  battleEndAt = 0;
  prevPos = new Map(match.units.map((u) => [u.id, [u.x, u.y]]));
  renderHand();
}

function endBattle() {
  const before = match._bastionBefore;
  finishBattle(match);
  const dealt = before[1] - match.bastion[1], took = before[0] - match.bastion[0];
  roundLog[0] += ` You broke through for ${dealt}, the bot for ${took}.`;
  if (match.winner !== null) {
    phase = 'over';
    const msg = match.winner === 'draw' ? 'Draw.' : match.winner === 0 ? 'Victory!' : 'Defeat.';
    $('over-title').textContent = msg;
    $('over-text').textContent = `Bastions ${match.bastion[0]} : ${match.bastion[1]} after ${match.round} rounds. Seed ${seed}, final hash ${hashState(match)}.`;
    $('over').hidden = false;
    renderHand();
    return;
  }
  beginPlan();
}

// ------------------------------------------------------------------ input

function onCard(id) {
  if (phase !== 'plan') return;
  if (pending.some((a) => a.card === id)) {
    pending = pending.filter((a) => a.card !== id);   // click a played card to take it back
    selected = null;
  } else if (CARDS[id].cost > supplyLeft()) {
    flash(`Not enough supply for ${CARDS[id].name}.`);
  } else if (CARDS[id].type === 'order') {
    if (pending.some((a) => CARDS[a.card].type === 'order')) flash('Only one order per battle.');
    else pending.push({ card: id });
  } else {
    selected = selected === id ? null : id;
  }
  renderHand();
}

function zoneFor(type) {
  const v = getPlayerView(match, 0);
  if (type === 'unit') return v.deployZone;
  if (type === 'trap') return v.trapZone;
  if (type === 'magic') return { x0: 0, x1: v.field.w, y0: 0, y1: v.field.h };
  return null;
}

function inZone(z, x, y) { return z && x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1; }

function nearestOwnUnit(x, y) {
  let best = null, bd = 1500 * 1500;
  for (const u of match.units) {
    if (u.owner !== 0 || !u.alive) continue;
    const d = (u.x - x) ** 2 + (u.y - y) ** 2;
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

function onField(ev) {
  if (phase !== 'plan' || !selected) return;
  const [x, y] = eventToSim(ev);
  const c = CARDS[selected];
  if (c.type === 'buff') {
    const u = nearestOwnUnit(x, y);
    if (!u) return flash('Click one of your squads already on the field.');
    pending.push({ card: selected, squad: u.squad });
  } else {
    if (!inZone(zoneFor(c.type), x, y)) return flash(c.type === 'unit' ? 'Place units in your deploy zone.' : 'Traps go in your half.');
    pending.push({ card: selected, x, y });
  }
  selected = null;
  renderHand();
}

function eventToSim(ev) {
  const r = canvas.getBoundingClientRect();
  return toSim((ev.clientX - r.left) * canvas.width / r.width, (ev.clientY - r.top) * canvas.height / r.height);
}

let flashTimer = 0;
function flash(msg) {
  $('flash').textContent = msg;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { $('flash').textContent = ''; }, 2200);
}

// ------------------------------------------------------------------ UI panels

function renderHand() {
  const hand = $('hand');
  hand.innerHTML = '';
  if (!match) return;
  const left = supplyLeft();
  for (const id of match.players[0].hand) {
    const c = CARDS[id];
    const used = pending.some((a) => a.card === id);
    const el = document.createElement('button');
    el.className = 'card' + (selected === id ? ' selected' : '') + (used ? ' used' : '') + (!used && c.cost > left ? ' poor' : '');
    el.innerHTML = cardHtml(c) + (used ? '<div class="tag">played · click to undo</div>' : '');
    el.disabled = phase !== 'plan';
    el.onclick = () => onCard(id);
    hand.appendChild(el);
  }
  $('ready').disabled = phase !== 'plan';
  $('hint').textContent = phase !== 'plan' ? 'Battle in progress…'
    : selected ? (CARDS[selected].type === 'buff' ? 'Click one of your squads.' : CARDS[selected].type === 'magic' ? 'Click anywhere to aim.' : 'Click inside the highlighted zone.')
    : 'Pick a card, then click the field. Ready when done.';
  $('log').innerHTML = roundLog.slice(0, 6).map((l) => `<div>${l}</div>`).join('');
  renderHud();
}

function renderHud() {
  if (!match) return;
  const max = match.config.bastionPerPlayer * match.config.teamSize;
  $('round').textContent = `Round ${match.round} / ${match.config.maxRounds}`;
  $('supply').textContent = phase === 'plan' ? `Supply ${supplyLeft()}` : `Supply ${match.players[0].supply}`;
  $('b-you').style.width = `${100 * match.bastion[0] / max}%`;
  $('b-bot').style.width = `${100 * match.bastion[1] / max}%`;
  $('b-you-t').textContent = `You ${match.bastion[0]}`;
  $('b-bot-t').textContent = `Bot ${match.bastion[1]}`;
}

// ------------------------------------------------------------------ drawing

function makeBackground() {
  const f = getPlayerView(match, 0).field;
  const c = document.createElement('canvas');
  c.width = f.w / 1000 * T; c.height = f.h / 1000 * T;
  const b = c.getContext('2d');
  const r = createRng(seed ^ 0x5eed);
  b.fillStyle = '#2f3b2c';
  b.fillRect(0, 0, c.width, c.height);
  const tones = ['#34422f', '#2a3527', '#384733', '#2d3a2a', '#3c4a35'];
  for (let y = 0; y < c.height; y += 4) {
    for (let x = 0; x < c.width; x += 4) {
      const n = nextU32(r) % 10;
      if (n < 5) { b.fillStyle = tones[n]; b.fillRect(x, y, 4, 4); }
    }
  }
  // scattered stones and tufts
  for (let i = 0; i < 120; i++) {
    const x = nextU32(r) % c.width, y = nextU32(r) % c.height;
    b.fillStyle = nextU32(r) % 3 ? '#4d5c40' : '#5a5f63';
    b.fillRect(x - (x % 2), y - (y % 2), 2, 2);
  }
  return c;
}

function drawBastion(team, y) {
  const w = canvas.width, col = TEAM_COLORS[team];
  g.fillStyle = '#20232a';
  g.fillRect(0, y, w, 10);
  g.fillStyle = col.b;
  for (let x = 0; x < w; x += 16) g.fillRect(x, team === 0 ? y : y + 4, 10, 6);
  g.fillStyle = col.a;
  g.fillRect(0, team === 0 ? y : y + 9, w, 1);
}

function drawZone(z, color) {
  const [x0, y0] = toScreen(z.x0, z.y1), [x1, y1] = toScreen(z.x1, z.y0);
  g.fillStyle = color;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.setLineDash([4, 4]);
  g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
  g.setLineDash([]);
}

function drawUnit(u, x, y, alpha = 1) {
  const sp = spriteCanvas(CARDS[u.card].unit.shape, u.team);
  const [sx, sy] = toScreen(x, y);
  const w = sp.w * sp.scale, h = sp.h * sp.scale;
  g.globalAlpha = alpha;
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(Math.round(sx - w / 2) + 1, Math.round(sy + h / 2 - 2), w - 2, 3);
  g.drawImage(sp.canvas, Math.round(sx - w / 2), Math.round(sy - h / 2), w, h);
  g.globalAlpha = 1;
  if (u.hp !== undefined && u.hp < u.maxHp) {
    const bw = Math.max(12, w - 4);
    g.fillStyle = '#111';
    g.fillRect(Math.round(sx - bw / 2), Math.round(sy - h / 2 - 5), bw, 3);
    g.fillStyle = u.team === 0 ? '#7fe07f' : '#ff8a5b';
    g.fillRect(Math.round(sx - bw / 2), Math.round(sy - h / 2 - 5), Math.max(1, Math.round(bw * u.hp / u.maxHp)), 3);
  }
}

function drawTrap(t, ghost) {
  const [sx, sy] = toScreen(t.x, t.y);
  g.globalAlpha = ghost ? 0.5 : 0.8;
  g.fillStyle = '#4a3a2a';
  g.fillRect(Math.round(sx) - 5, Math.round(sy) - 3, 10, 6);
  g.fillStyle = '#d6b44a';
  g.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
  g.globalAlpha = 1;
}

function drawCircle(x, y, r, stroke, fill) {
  const [sx, sy] = toScreen(x, y);
  g.beginPath();
  g.arc(sx, sy, r / 1000 * T, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}

function addEffects(events) {
  for (const e of events) {
    if (e.type === 'attack') effects.push({ ...e, life: e.ranged ? 8 : 4, max: e.ranged ? 8 : 4 });
    else if (e.type === 'death') effects.push({ ...e, life: 20, max: 20 });
    else if (e.type === 'spell' || e.type === 'trap') effects.push({ ...e, life: 16, max: 16 });
    else if (e.type === 'breach') effects.push({ ...e, life: 24, max: 24 });
  }
}

function drawEffects() {
  for (const e of effects) {
    const k = e.life / e.max;
    if (e.type === 'attack') {
      const [x0, y0] = toScreen(e.x, e.y), [x1, y1] = toScreen(e.tx, e.ty);
      if (e.ranged) {
        // projectile travelling from shooter to target
        const p = 1 - k;
        const px = x0 + (x1 - x0) * p, py = y0 + (y1 - y0) * p - (e.splash ? Math.sin(p * Math.PI) * 30 : 0);
        g.fillStyle = e.splash ? '#3b3226' : '#ffe9a8';
        g.fillRect(Math.round(px) - 2, Math.round(py) - 2, e.splash ? 5 : 3, e.splash ? 5 : 3);
        if (e.splash && e.life === 1 && !e.boomed) e.boomed = true, effects.push({ type: 'boom', x: e.tx, y: e.ty, radius: e.splash, life: 8, max: 8 });
      } else {
        g.fillStyle = `rgba(255,255,255,${k})`;
        g.fillRect(Math.round(x1) - 2, Math.round(y1) - 2, 4, 4);
      }
    } else if (e.type === 'death') {
      const [sx, sy] = toScreen(e.x, e.y);
      g.fillStyle = `rgba(30,20,20,${0.7 * k})`;
      g.fillRect(Math.round(sx) - 5, Math.round(sy) - 1, 10, 3);
      g.fillRect(Math.round(sx) - 1, Math.round(sy) - 5, 3, 10);
    } else if (e.type === 'spell') {
      drawCircle(e.x, e.y, e.radius * (1.2 - 0.2 * k), `rgba(255,150,60,${k})`, `rgba(255,90,30,${0.35 * k})`);
    } else if (e.type === 'trap' || e.type === 'boom') {
      drawCircle(e.x, e.y, e.radius * (1 - 0.5 * k), `rgba(255,220,120,${k})`, `rgba(255,200,80,${0.3 * k})`);
    } else if (e.type === 'breach') {
      const [sx] = toScreen(e.x, e.y);
      const y = e.team === 0 ? 0 : canvas.height - 14;
      g.fillStyle = `rgba(255,255,255,${0.8 * k})`;
      g.fillRect(Math.round(sx) - 12, y, 24, 14);
    }
  }
}

function draw() {
  if (!match) return;
  g.imageSmoothingEnabled = false;
  g.drawImage(background, 0, 0);
  const v = getPlayerView(match, 0);
  // midline
  const [, my] = toScreen(0, v.field.h / 2);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let x = 0; x < canvas.width; x += 8) g.fillRect(x, Math.round(my), 4, 1);

  if (phase === 'plan') {
    const enemyZone = { ...v.deployZone, y0: v.field.h - (v.deployZone.y1 - v.deployZone.y0), y1: v.field.h };
    drawZone(enemyZone, 'rgba(201,68,58,0.08)');
    const sel = selected && CARDS[selected].type;
    if (sel === 'unit' || sel === 'trap') drawZone(zoneFor(sel), sel === 'unit' ? 'rgba(90,140,255,0.18)' : 'rgba(155,107,214,0.15)');
    else drawZone(v.deployZone, 'rgba(90,140,255,0.07)');
  }
  drawBastion(1, 0);
  drawBastion(0, canvas.height - 10);

  for (const t of v.traps) if (!t.triggered) drawTrap(t, false);

  const interp = phase === 'battle' ? Math.min(1, acc / TICK_MS) : 1;
  for (const u of v.units) {
    if (!u.alive) continue;
    let x = u.x, y = u.y;
    const p = prevPos.get(u.id);
    if (phase === 'battle' && p) { x = p[0] + (u.x - p[0]) * interp; y = p[1] + (u.y - p[1]) * interp; }
    drawUnit(u, x, y, u.breached ? 0.25 : 1);
  }
  // Highlight squads when a buff is selected.
  if (phase === 'plan' && selected && CARDS[selected].type === 'buff') {
    for (const u of v.units) if (u.owner === 0) drawCircle(u.x, u.y, u.radius + 200, 'rgba(88,166,201,0.9)');
  }
  // Pending (planned, not yet placed) actions as ghosts.
  if (phase === 'plan') {
    for (const a of pending) drawPending(a, 0.55);
    if (selected && hover && CARDS[selected].type !== 'buff') drawPending({ card: selected, x: hover[0], y: hover[1] }, 0.35);
  }
  drawEffects();

  if (phase === 'plan') {
    const left = Math.max(0, Math.ceil((timerEnd - performance.now()) / 1000));
    $('timer').textContent = `${left}s`;
    $('timer').className = left <= 10 ? 'warn' : '';
  } else $('timer').textContent = phase === 'battle' ? `${(match.battle ? match.battle.tick / TICKS_PER_SECOND : 0).toFixed(1)}s` : '';
}

function drawPending(a, alpha) {
  const c = CARDS[a.card];
  if (c.type === 'unit') {
    const st = c.unit;
    for (let i = 0; i < st.count; i++) {
      drawUnit({ card: a.card, team: 0 }, a.x + (2 * i - (st.count - 1)) * 450, a.y, alpha);
    }
  } else if (c.type === 'trap') drawTrap(a, true);
  else if (c.type === 'magic') drawCircle(a.x, a.y, c.magic.radius, 'rgba(255,120,60,0.8)', 'rgba(255,90,30,0.12)');
  else if (c.type === 'buff') {
    for (const u of match.units) if (u.squad === a.squad) drawCircle(u.x, u.y, u.radius + 250, 'rgba(120,220,255,0.9)');
  }
}

// ------------------------------------------------------------------ main loop

function frame(t) {
  const dt = lastT ? Math.min(250, t - lastT) : 0;
  lastT = t;
  if (phase === 'plan' && performance.now() >= timerEnd) ready();
  if (phase === 'battle') {
    const b = match.battle;
    if (!b.done) {
      acc += dt * speed;
      while (acc >= TICK_MS && !b.done) {
        for (const u of match.units) prevPos.set(u.id, [u.x, u.y]);
        addEffects(stepBattle(match));
        for (const e of effects) e.life--;
        effects = effects.filter((e) => e.life > 0);
        acc -= TICK_MS;
      }
      if (b.done) battleEndAt = t + 1200;
    } else if (t >= battleEndAt) {
      endBattle();
    }
  }
  draw();
  requestAnimationFrame(frame);
}

function setup() {
  const f = { w: 16 * 1000, h: 30 * 1000 };
  canvas.width = f.w / 1000 * T;
  canvas.height = f.h / 1000 * T;
  canvas.addEventListener('pointerdown', onField);
  canvas.addEventListener('pointermove', (ev) => { hover = match ? eventToSim(ev) : null; });
  canvas.addEventListener('pointerleave', () => { hover = null; });
  $('ready').onclick = ready;
  $('deck-start').onclick = newMatch;
  $('again').onclick = showDeckPicker;
  for (const b of document.querySelectorAll('[data-speed]')) {
    b.onclick = () => {
      speed = Number(b.dataset.speed);
      for (const o of document.querySelectorAll('[data-speed]')) o.classList.toggle('on', o === b);
    };
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { selected = null; renderHand(); }
    if (e.key === 'Enter') ready();
  });
  showDeckPicker();
  requestAnimationFrame(frame);
}

setup();
