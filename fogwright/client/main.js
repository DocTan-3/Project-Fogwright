// Fogwright client: the fixed-tick loop (20 Hz at 1x, pause to 3x), the camera, one-handed
// portrait touch input and the HTML panels. The simulation in src/ never touches the DOM.

import { createGame, step, applyCommand, canPlace, serialize, deserialize, unlocked, recipeUnlocked, craftHave } from '../src/sim.js';
import { TICK_RATE, HOUR, STRUCTS, BUILD_MENU, RECIPES, GEAR, RES, STATS, STAT_INFO, TRAITS, STYLES, PLACES, CAMP_POS, GOAL_NIGHTS, PARTS, ILLS, RESEARCH, SPOIL , SALVAGE_KEYS, gearSalvage } from '../src/config.js';
import { armsOk, legsOk, hourOf, dayOf, isNight, fogOf, packUsed, packCap, placeHours, structAt, nodeAt, mapSees, weaponOf } from '../src/core.js';
import { makeRenderer, drawAvatar, icon } from './render.js';

const SAVE_KEY = 'fogwright.save.v1';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

let state = null;
let speed = 1;
let acc = 0;
let prev = new Map();
const cmds = [];
const view = { map: 'camp', cams: {}, selIds: [], selSquad: null, sel: null, panel: null, buildKind: null, buildRemove: false, preview: null, world: false, worldSel: null, reveal: false };
const canvas = $('#view');
const R = makeRenderer(canvas);

// ---- Boot -------------------------------------------------------------------------------------

function newGame(seed) {
  state = createGame({ seed: seed ?? String(Math.floor(Math.random() * 1e9)) });
  let done = false; try { done = !!localStorage.getItem(TUT_KEY); } catch (e) { /* blocked */ }
  state.tut = done ? -1 : 0;
  resetView();
  save();
}
function resetView() {
  view.map = 'camp'; view.cams = {}; view.selIds = []; view.selSquad = null; view.sel = null; view.panel = null; view.buildKind = null; view.world = false;
  prev = new Map();
  closeSheet();
}
function save() { try { localStorage.setItem(SAVE_KEY, serialize(state)); } catch (e) { /* storage full or blocked */ } }
function load() {
  try { const t = localStorage.getItem(SAVE_KEY); if (!t) return null; return deserialize(t); } catch (e) { return null; }
}

function title() {
  const saved = load();
  overlay(`
    <h1>Fogwright</h1>
    <p>The Fog turned the world into the walking dead. It comes back every night, thicker, and they come with it.</p>
    <p><b>Survive ${GOAL_NIGHTS} nights.</b> Your three survivors work on their own: they chop, build, cook and fight. You place what to build, send squads out to scavenge, and decide who holds where.</p>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:8px">
      ${saved && !saved.over ? `<button class="primary" data-act="continue">Continue (day ${dayOf(saved)})</button>` : ''}
      <button class="${saved && !saved.over ? '' : 'primary'}" data-act="new">New game</button>
      <button data-act="howto">How to play</button>
    </div>`);
}

function howto() {
  overlay(`
    <h3>How to play</h3>
    <p><b>Tap</b> a survivor to see their needs, stats and gear. With someone selected, <b>tap the map</b> to send them there; they hold that spot and still fight. <b>Release</b> lets them go back to work. Tap them again, or <b>✕ Deselect</b>, to let go of the selection.</p>
    <p><b>Drag</b> to look around, <b>pinch</b> to zoom. The squad chips at the bottom select a whole squad.</p>
    <p><b>Build</b>: pick a wall, door, campfire, torch, bed, salvage bench or workbench, then tap or drag on the map. Survivors bring the wood and scrap and build it. Zombies smash walls, and survivors can hit them over a wall.</p>
    <p><b>World</b>: send a squad to the house, gas station, farm, pharmacy or police station. The trip takes hours, and the camp keeps going while they are away. They search on their own and come home when hurt, full, done, or before dark.</p>
    <p><b>The Fog</b> rolls in at dusk. Sight shrinks, the dead get fast, and hordes come for the camp. Fires and torches push the Fog back.</p>
    <p><b>Wounds</b> land on the head, torso, arms or legs. Hurt legs slow a survivor down, hurt arms make them work and fight worse, and a crushed head kills. Wounds heal with rest and bandages.</p><p><b>Bites</b> on an arm or leg can be cut out: tap the bitten survivor and choose Amputate. A bite on the head or body can't be saved.</p>
    <p>Survivors choose their own clothes and weapons from the stockpile. To make someone wear something, open their gear and pick it (a lock shows it was forced).</p>
    <div class="row"><button class="primary" data-act="back">Got it</button>${state && !state.over ? '<button data-act="replaytut">Replay tutorial</button>' : ''}</div>`);
}

// ---- Onboarding: a short guided first day, then one-time tips when something new happens ------

const TUT_KEY = 'fogwright.tutorialDone';
const first = () => { const c = (view.sel && view.sel.kind === 'colonist' && state.colonists.find((q) => q.id === view.sel.id)) || state.colonists.find((q) => !q.dead); return c ? c.name.split(' ')[0] : 'them'; };
const hasStruct = (k, n = 1) => state.maps.camp.structs.filter((s) => s.kind === k).length >= n;
const TUTORIAL = [
  { text: () => `These are your three survivors. They chop, build, cook and fight on their own. <b>Tap a face</b> below to select one.`, pulse: '#people', done: () => view.sel && view.sel.kind === 'colonist' },
  { text: () => `Now <b>tap the map</b> to send ${esc(first())} there. They hold that spot and still fight anything that comes close.`, done: () => state.colonists.some((c) => c.order && c.order.type === 'hold') },
  { text: () => `Good. Tap <b>Release</b> on their card to let them go back to work.`, done: () => !state.colonists.some((c) => c.order && c.order.type === 'hold') },
  { text: () => `Tap <b>✕ Deselect</b> or their face again to close the card. Their card stays small so you can see the camp.`, pulse: '#desel', done: () => !view.sel },
  { text: () => `Open <b>Build</b> and place a <b>Bed</b> near the fire. Survivors fetch the wood and build it.`, pulse: '[data-nav="build"]', done: () => hasStruct('bed') },
  { text: () => `Place a <b>Salvage bench</b> too. It breaks scavenged junk and spare gear down into wood, scrap and cloth.`, pulse: '[data-nav="build"]', done: () => hasStruct('salvage') },
  { text: () => `The Fog rolls in at <b>20:00</b> and the dead come with it. Pick <b>Wall</b> and <b>drag</b> on the map to paint walls around the fire.`, pulse: '[data-nav="build"]', done: () => hasStruct('wall', 6) },
  { text: () => `Add a <b>Door</b> in the wall so survivors can get in and out. The dead have to smash doors to pass.`, pulse: '[data-nav="build"]', done: () => hasStruct('door') },
  { text: () => `Open the <b>World</b> map. Squads travel to these places to scavenge, and the camp keeps running while they are away.`, pulse: '[data-nav="world"]', done: () => view.world },
  { text: () => `Tap a place to see what it holds and send a squad. Trips take hours, so leave early and come home before dark.`, done: () => state.colonists.some((c) => c.travel) || !view.world },
  { text: () => `That's the basics. Open <b>📦 Camp</b> to set how much to keep in stock and to start research once you have a workbench. <b>Survive ${GOAL_NIGHTS} nights.</b>`, pulse: '[data-nav="camp"]', ok: true },
];
const TIPS = [
  { id: 'dusk', when: () => hourOf(state) >= 18.5 && !isNight(state), text: () => `Dusk. When the Fog comes the dead get fast and sight shrinks. Keep everyone near the fire, behind walls. Torches push the Fog back too.` },
  { id: 'bite', when: () => state.colonists.find((c) => !c.dead && c.infected), text: (c) => `${esc(c.name.split(' ')[0])} was bitten. A bite on an arm or leg can be cut out: tap them and choose <b>Amputate</b> before they turn. A bite on the head or body can't be saved.` },
  { id: 'ill', when: () => state.colonists.find((c) => !c.dead && c.illness), text: (c) => `${esc(c.name.split(' ')[0])} is sick. Sick survivors rest more. Beds and medicine help them fight it off.` },
  { id: 'junk', when: () => !hasStruct('salvage') && SALVAGE_KEYS.some((k) => state.stock[k] >= 3), text: () => `The stockpile is filling with scavenged junk. Build a <b>Salvage bench</b> to break it down into wood, scrap and cloth.` },
  { id: 'research', when: () => state.maps.camp.structs.some((s) => s.kind === 'workbench' && s.built) && !state.research.current && !state.research.done.length, text: () => `Your workbench is ready. Tap it to queue things to make, set <b>Keep in stock</b> orders, and pick something to <b>research</b>.` },
  { id: 'spoil', when: () => state.stock.veg + state.stock.meal >= 6 && !hasStruct('coolbox'), text: () => `Vegetables and meals go bad after a few days. Canned food keeps. Research a <b>Cool box</b> to slow spoilage.` },
];
let coachHtml = '', pulsed = null;
function coach() {
  if (!state) return;
  let h = '', pulse = null;
  const tut = state.tut;
  if (typeof tut === 'number' && tut >= 0 && tut < TUTORIAL.length) {
    const st = TUTORIAL[tut];
    if (!st.ok && st.done()) { state.tut++; return coach(); }
    pulse = st.pulse || null;
    h = `<div class="ct"><span>TUTORIAL ${tut + 1}/${TUTORIAL.length}</span><button class="skip" data-coach="skip">Skip tutorial</button></div>${st.text()}` +
      (st.ok ? `<div class="row"><button class="primary sm" data-coach="next">Got it</button></div>` : '');
  } else if (!state.over) {
    state.tips ||= [];
    if (!view.tip) for (const t of TIPS) {
      if (state.tips.includes(t.id)) continue;
      const hit = t.when();
      if (hit) { view.tip = { id: t.id, html: t.text(hit) }; break; }
    }
    if (view.tip) h = `<div class="ct"><span>TIP</span></div>${view.tip.html}<div class="row"><button class="sm" data-coach="tip">Got it</button></div>`;
  }
  const box = $('#coach');
  if (h !== coachHtml) { box.innerHTML = h; coachHtml = h; box.classList.toggle('open', !!h); }
  if (pulse !== pulsed) {
    if (pulsed) document.querySelectorAll(pulsed).forEach((e) => e.classList.remove('pulse'));
    if (pulse) document.querySelectorAll(pulse).forEach((e) => e.classList.add('pulse'));
    pulsed = pulse;
  }
  $('#toasts').style.top = h ? `${box.offsetHeight + 14}px` : '8px';
}
$('#coach').addEventListener('click', (e) => {
  const b = e.target.closest('[data-coach]');
  if (!b) return;
  const a = b.dataset.coach;
  if (a === 'skip' || (a === 'next' && state.tut >= TUTORIAL.length - 1)) { state.tut = -1; try { localStorage.setItem(TUT_KEY, '1'); } catch (err) { /* blocked */ } }
  else if (a === 'next') state.tut++;
  else if (a === 'tip' && view.tip) { (state.tips ||= []).push(view.tip.id); view.tip = null; }
  coach();
});

function overlay(html) { const o = $('#overlay'); o.innerHTML = `<div class="card">${html}</div>`; o.classList.add('open'); }
function closeOverlay() { $('#overlay').classList.remove('open'); }

$('#overlay').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'continue') { state = load(); resetView(); closeOverlay(); }
  else if (a === 'new') { newGame(); closeOverlay(); }
  else if (a === 'howto') howto();
  else if (a === 'replaytut') { state.tut = 0; view.tip = null; closeOverlay(); }
  else if (a === 'back') { if (state) closeOverlay(); else title(); }
  else if (a === 'keep') { closeOverlay(); setSpeed(1); }
  else if (a === 'confirmnew') { newGame(); closeOverlay(); }
  else if (a === 'cancel') closeOverlay();
});

// ---- Commands ---------------------------------------------------------------------------------

function send(cmd) {
  if (speed === 0) { applyCommand(state, cmd); refreshSoon(); }
  else cmds.push(cmd);
}

// ---- Loop -------------------------------------------------------------------------------------

let last = performance.now();
let lastSaveHour = -1;
let uiTimer = 0;
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (state && !$('#overlay').classList.contains('open')) {
    acc += dt * speed;
    const stepDt = 1 / TICK_RATE;
    let n = 0;
    while (acc >= stepDt && n < 8) {
      prev = new Map();
      for (const c of state.colonists) prev.set(c.id, { x: c.x, y: c.y, map: c.map });
      for (const z of state.zombies) prev.set(z.id, { x: z.x, y: z.y, map: z.map });
      step(state, cmds.splice(0));
      onEvents(state.events);
      acc -= stepDt; n++;
    }
    if (n === 8) acc = 0;
  }
  if (state) {
    if (!view.world) R.draw(state, { ...view, cam: cam(), preview: view.preview }, dt, speed === 0 ? 1 : Math.min(1, acc * TICK_RATE), prev);
    else drawWorld();
    uiTimer -= dt;
    if (uiTimer <= 0) { uiTimer = 0.25; refreshUI(); }
  }
  requestAnimationFrame(frame);
}

function onEvents(events) {
  R.addEvents(state, events, view.map);
  for (const e of events) {
    if (e.type === 'log' && ['bad', 'warn', 'dead', 'good', 'loot'].includes(e.kind)) toast(e.text, e.kind, e.map);
    if (e.type === 'dawn') save();
    if (e.type === 'won') setTimeout(() => { setSpeed(0); overlay(`<h1>Dawn</h1><p>${GOAL_NIGHTS} nights survived with ${state.colonists.filter((c) => !c.dead).length} of your group alive. ${state.stats.kills} of the dead put down.</p><p>The first playable ends here, but the camp can keep going.</p><div class="row"><button class="primary" data-act="keep">Keep playing</button><button data-act="new">New game</button></div>`); }, 50);
    if (e.type === 'lost') setTimeout(() => { overlay(`<h1>The Fog wins</h1><p>Everyone is gone. You lasted ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'} and put down ${state.stats.kills} of the dead.</p><div class="row"><button class="primary" data-act="new">Try again</button></div>`); try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* storage blocked */ } }, 50);
  }
  const h = Math.floor(state.tick / (HOUR * 2));
  if (h !== lastSaveHour) { lastSaveHour = h; save(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && state && !state.over) save(); });

// ---- Camera -----------------------------------------------------------------------------------

function cam() {
  const map = state.maps[view.map];
  if (!view.cams[view.map]) {
    const { W } = R.size;
    const z = Math.max(22, Math.min(40, (W || 380) / 13));
    view.cams[view.map] = { x: map.camp.x, y: map.camp.y - 2, z };
  }
  const c = view.cams[view.map];
  c.x = Math.max(0, Math.min(map.w, c.x)); c.y = Math.max(0, Math.min(map.h, c.y));
  return c;
}
function toWorld(px, py) {
  const c = cam(); const { W, H } = R.size;
  return { x: c.x + (px - W / 2) / c.z, y: c.y + (py - H / 2) / c.z };
}
function centerOn(mapId, x, y) {
  view.map = mapId;
  const c = cam();
  c.x = x; c.y = y;
}

// ---- Input on the map -------------------------------------------------------------------------

const pts = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pts.size === 1) gesture = { kind: 'tap', sx: e.offsetX, sy: e.offsetY, lx: e.offsetX, ly: e.offsetY, t: performance.now(), painted: new Set() };
  else if (pts.size === 2) { const [a, b] = [...pts.values()]; gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId) || !state) return;
  pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (!gesture) return;
  const c = cam();
  if (gesture.kind === 'pinch' && pts.size >= 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const before = toWorld(mx, my);
    c.z = Math.max(14, Math.min(64, c.z * d / gesture.d));
    const after = toWorld(mx, my);
    c.x += before.x - after.x; c.y += before.y - after.y;
    c.x -= (mx - gesture.mx) / c.z; c.y -= (my - gesture.my) / c.z;
    gesture.d = d; gesture.mx = mx; gesture.my = my;
    return;
  }
  const moved = Math.hypot(e.offsetX - gesture.sx, e.offsetY - gesture.sy) > 9;
  if (gesture.kind === 'tap' && moved) gesture.kind = view.buildKind && !view.buildRemove && (view.buildKind === 'wall') && view.map === 'camp' ? 'paint' : 'pan';
  if (gesture.kind === 'pan') {
    c.x -= (e.offsetX - gesture.lx) / c.z; c.y -= (e.offsetY - gesture.ly) / c.z;
  } else if (gesture.kind === 'paint') {
    paintLine(gesture, e.offsetX, e.offsetY);
  }
  gesture.lx = e.offsetX; gesture.ly = e.offsetY;
});
const endPointer = (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (!gesture) return;
  if (gesture.kind === 'tap' && pts.size === 0) tapAt(e.offsetX, e.offsetY);
  if (gesture.kind === 'paint' && pts.size === 0) {
    const tiles = [...gesture.painted].map((k) => k.split(',').map(Number));
    if (tiles.length) send({ type: 'build', kind: view.buildKind, tiles });
    view.preview = null;
  }
  if (pts.size === 0) gesture = null;
  else if (gesture.kind === 'pinch' && pts.size === 1) gesture = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); gesture = null; view.preview = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!state) return;
  const c = cam();
  const before = toWorld(e.offsetX, e.offsetY);
  c.z = Math.max(14, Math.min(64, c.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
  const after = toWorld(e.offsetX, e.offsetY);
  c.x += before.x - after.x; c.y += before.y - after.y;
}, { passive: false });

function paintLine(g, px, py) {
  // straight line from the drag start, along the longer axis (walls go in clean rows)
  const a = toWorld(g.sx, g.sy), b = toWorld(px, py);
  const ax = Math.floor(a.x), ay = Math.floor(a.y), bx = Math.floor(b.x), by = Math.floor(b.y);
  g.painted = new Set();
  if (Math.abs(bx - ax) >= Math.abs(by - ay)) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) g.painted.add(`${x},${ay}`);
  else for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) g.painted.add(`${ax},${y}`);
  view.preview = [...g.painted].map((k) => { const [tx, ty] = k.split(',').map(Number); return { tx, ty, ok: canPlace(state, view.buildKind, tx, ty) }; });
}

function tapAt(px, py) {
  if (!state) return;
  const w = toWorld(px, py);
  const tx = Math.floor(w.x), ty = Math.floor(w.y);
  const map = state.maps[view.map];
  if (view.buildKind && view.map === 'camp') {
    if (view.buildRemove) send({ type: 'cancel', tx, ty });
    else send({ type: 'build', kind: view.buildKind, tiles: [[tx, ty]] });
    return;
  }
  // a colonist under the finger
  let best = null, bd = 0.75;
  for (const c of state.colonists) {
    if (c.dead || c.map !== view.map) continue;
    const d = Math.hypot(c.x - w.x, c.y - w.y);
    if (d < bd) { bd = d; best = c; }
  }
  if (best) { if (view.selIds.length === 1 && view.selIds[0] === best.id) closeSheet(); else selectColonist(best.id); return; }
  // with someone selected: send them here
  const sel = state.colonists.filter((c) => view.selIds.includes(c.id) && !c.dead && c.map === view.map);
  if (sel.length) {
    const n = sel.length;
    sel.forEach((c, i) => {
      const a = (i / n) * Math.PI * 2;
      const off = n > 1 ? 0.9 : 0;
      send({ type: 'hold', ids: [c.id], map: view.map, x: w.x + Math.cos(a) * off, y: w.y + Math.sin(a) * off });
    });
    flashHint(`${n === 1 ? sel[0].name.split(' ')[0] : 'Squad'} holding here. Release to let them work again.`);
    return;
  }
  // things on the map
  let zb = null; bd = 0.7;
  for (const z of state.zombies) {
    if (z.dead || z.map !== view.map || !mapSees(state, view.map, z.x, z.y)) continue;
    const d = Math.hypot(z.x - w.x, z.y - w.y);
    if (d < bd) { bd = d; zb = z; }
  }
  if (zb) { view.sel = { kind: 'zombie', zid: zb.id }; openSheet('zombie'); return; }
  const s = structAt(map, tx, ty) || (map.structs.find((q) => q.kind === 'stockpile' && Math.abs(q.tx - tx) <= 1 && Math.abs(q.ty - ty) <= 1));
  if (s) { view.sel = { kind: 'struct', sid: s.id }; openSheet('struct'); return; }
  const n = nodeAt(map, tx, ty);
  if (n) { view.sel = { kind: 'node', nid: n.id }; openSheet('node'); return; }
  closeSheet();
}

// ---- Selection --------------------------------------------------------------------------------

function selectColonist(id, jump = false) {
  view.selIds = [id]; view.selSquad = null; view.sel = { kind: 'colonist', id };
  view.buildKind = null;
  const c = state.colonists.find((q) => q.id === id);
  if (jump && c && c.map) { view.world = false; centerOn(c.map, c.x, c.y); }
  openSheet('colonist');
}
function selectSquad(sq) {
  view.selSquad = sq; view.selIds = state.colonists.filter((c) => !c.dead && c.squad === sq).map((c) => c.id);
  view.sel = { kind: 'squad', squad: sq }; view.buildKind = null;
  openSheet('squad');
}

// ---- Sheet (bottom panel) ---------------------------------------------------------------------

const sheet = $('#sheet');
let sheetHtml = '';
function openSheet(kind) { view.panel = kind; sheet.classList.add('open'); sheetHtml = ''; refreshUI(); }
function closeSheet() {
  view.panel = null; view.sel = null; view.selIds = []; view.selSquad = null; view.buildKind = null; view.buildRemove = false; view.preview = null;
  sheet.classList.remove('open'); sheet.innerHTML = ''; sheetHtml = '';
}
let refreshQueued = false;
function refreshSoon() { if (!refreshQueued) { refreshQueued = true; setTimeout(() => { refreshQueued = false; refreshUI(); }, 30); } }

function bar(v, col) { return `<div class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%;background:${col}"></i></div>`; }
const costTxt = (cost) => Object.entries(cost).map(([k, v]) => `${v} ${RES[k].name.toLowerCase()}`).join(', ') || 'free';
const fmtH = (ticks) => { const h = ticks / HOUR; return h >= 1 ? `${Math.floor(h)} h` : `${Math.max(1, Math.round(h * 60))} min`; };
const placeName = (id) => (id === 'camp' ? 'camp' : PLACES[id] ? PLACES[id].name : id);

function miniBars(c) {
  const mb = (ic, v, col) => `<div class="mini"><span>${ic}</span>${bar(v, col)}</div>`;
  return `<div class="minis">${mb('❤️', c.hp / c.maxHp, '#7cc47f')}${mb('🍞', c.food, '#d9a441')}${mb('💤', c.rest, '#5fb3d9')}${mb('🙂', c.mood / 100, c.mood >= 55 ? '#7cc47f' : c.mood >= 30 ? '#e8b04a' : '#e0675a')}</div>`;
}

// compact card: one line of who and what, four mini bars, urgent banners and the orders
function colonistCompact(c, where) {
  let h = `<div class="chead"><b>${esc(c.name.split(' ')[0])}</b><span class="sub ell">${esc(where)}${c.order && c.order.type === 'hold' ? ' · holding' : ''}</span><button class="sm" data-act="expand">More ▲</button><button class="sm" data-act="close">✕</button></div>`;
  if (c.dead) return h;
  h += miniBars(c);
  if (c.infected) {
    const limb = PARTS[c.infected.part].limb;
    h += `<div class="banner slim">🦷 Bitten, turns in ${fmtH(c.infected.turnAt - state.tick)}${limb && !c.patient ? ` <button class="danger sm" data-act="amputate" data-id="${c.id}">Amputate the ${PARTS[c.infected.part].name.toLowerCase()}</button>` : limb ? ' · waiting for surgery' : ' · no cure'}</div>`;
  }
  if (c.illness) h += `<div class="banner slim warnb">🤒 ${ILLS[c.illness.kind].name}</div>`;
  h += ordersRow([c], true);
  return h;
}

function colonistSheet(c) {
  const sq = state.squads.find((s) => s.id === c.squad);
  const where = c.dead ? (c.turned ? 'Turned' : 'Dead') : c.map === null ? `${c.act}, arrives in ${fmtH(c.travel.arriveAt - state.tick)}` : `${c.act}${c.map !== 'camp' ? ' · ' + placeName(c.map) : ''}`;
  if (!view.expanded) return colonistCompact(c, where);
  let h = `<h3>${esc(c.name)} <span class="pill">${TRAITS[c.trait].name}</span><button class="x sm" data-act="expand">Less ▼</button><button class="sm" data-act="close">✕</button></h3>`;
  h += `<div class="sub">${esc(where)}${c.order && c.order.type === 'hold' ? ' · holding a spot' : ''}</div>`;
  if (c.dead) return h;
  if (c.infected) {
    const left = fmtH(c.infected.turnAt - state.tick);
    const limb = PARTS[c.infected.part].limb;
    const pn = PARTS[c.infected.part].name.toLowerCase();
    h += `<div class="banner">🦷 Bitten on the ${c.infected.part === 'torso' ? 'side' : c.infected.part === 'head' ? 'neck' : pn}. Turns in about ${left}.` +
      (limb ? (c.patient ? `<div class="sub">Waiting for someone to do the amputation.</div>` : `<div class="row"><button class="danger" data-act="amputate" data-id="${c.id}">Amputate the ${pn}</button></div>`) : `<div class="sub">There is no cure. Keep them away from the others before they turn.</div>`) + `</div>`;
  }
  const moodCol = c.mood >= 55 ? '#7cc47f' : c.mood >= 30 ? '#e8b04a' : '#e0675a';
  h += `<div class="need"><span>Health</span>${bar(c.hp / c.maxHp, '#7cc47f')}<span>${Math.round(c.hp)}</span></div>`;
  h += `<div class="need"><span>Food</span>${bar(c.food, '#d9a441')}<span>${Math.round(c.food * 100)}%</span></div>`;
  h += `<div class="need"><span>Rest</span>${bar(c.rest, '#5fb3d9')}<span>${Math.round(c.rest * 100)}%</span></div>`;
  h += `<div class="need"><span>Mood</span>${bar(c.mood / 100, moodCol)}<span>${Math.round(c.mood)}</span></div>`;
  if (c.illness) {
    const d = ILLS[c.illness.kind];
    h += `<div class="banner warnb">🤒 <b>${d.name}</b> <span class="sub">${d.desc}</span>` + (d.deadly ? `<div class="need" style="grid-template-columns:70px 1fr"><span>Sickness</span>${bar(c.illness.sev, '#e0675a')}</div><div class="need" style="grid-template-columns:70px 1fr"><span>Immunity</span>${bar(c.illness.imm, '#7cc47f')}</div><div class="sub">Immunity must win the race. Bed rest and medicine help.${state.stock.medicine ? '' : ' No medicine in camp.'}</div>` : '') + `</div>`;
  }
  h += bodyDiagram(c);
  if (c.moodParts.length) h += `<div style="margin:4px 0 6px">${c.moodParts.filter((p) => p.val).map((p) => `<div class="thought"><span>${esc(p.label)}</span><span class="${p.val > 0 ? 'p' : 'm'}">${p.val > 0 ? '+' : ''}${p.val}</span></div>`).join('')}</div>`;
  h += `<div class="grid3" style="grid-template-columns:repeat(5,1fr)">${STATS.map((s) => `<div class="stat" title="${esc(STAT_INFO[s].desc)}"><b>${c.stats[s]}</b>${STAT_INFO[s].short}</div>`).join('')}</div>`;
  h += `<div class="sub" style="margin-top:4px">${esc(TRAITS[c.trait].desc)} Likes ${STYLES[c.fav].toLowerCase()} clothes.</div>`;
  // gear
  h += `<div style="margin-top:8px">`;
  for (const slot of ['weapon', 'body', 'head']) {
    const it = c.gear[slot];
    const nm = it ? GEAR[it.kind].name : slot === 'weapon' ? 'Fists' : 'Nothing';
    const extra = it && GEAR[it.kind].ranged ? ` · ${c.ammo} ammo` : '';
    h += `<div class="gear"><span class="slot">${slot === 'weapon' ? 'Weapon' : slot === 'body' ? 'Body' : 'Head'}</span><span class="nm">${c.forced[slot] ? '🔒 ' : ''}${nm}${extra}</span>` +
      (c.forced[slot] ? `<button data-act="unforce" data-id="${c.id}" data-slot="${slot}">Let choose</button>` : '') +
      `<button data-act="gearpick" data-slot="${slot}">Change</button></div>`;
  }
  h += `</div>`;
  if (view.gearSlot) {
    const items = state.gear.filter((g) => GEAR[g.kind].slot === view.gearSlot);
    h += `<div class="sub">In the stockpile (they will walk over and put it on):</div><div class="row">` +
      (items.length ? items.map((g) => `<button data-act="wear" data-id="${c.id}" data-uid="${g.uid}">${GEAR[g.kind].name}${GEAR[g.kind].style ? ` <span class="sub">${STYLES[GEAR[g.kind].style]}</span>` : ''}</button>`).join('') : '<span class="sub">Nothing for that slot yet. Scavenge or craft some.</span>') + `</div>`;
    if (c.map !== 'camp') h += `<div class="sub">They are away. They will change when they are back at camp.</div>`;
  }
  const packN = packUsed(c);
  if (packN) h += `<div class="sub" style="margin-top:6px">Pack ${packN}/${packCap(c)}: ${Object.entries(c.pack.res).filter(([, n]) => n).map(([k, n]) => `${n} ${RES[k].name.toLowerCase()}`).concat(c.pack.gear.map((g) => GEAR[g.kind].name)).join(', ')}</div>`;
  // squad and orders
  h += `<div class="row" style="margin-top:8px"><span class="sub">Squad</span>${state.squads.map((s) => `<button class="${c.squad === s.id ? 'on' : ''}" data-act="setsquad" data-id="${c.id}" data-sq="${s.id}">${s.name}</button>`).join('')}<button class="${!c.squad ? 'on' : ''}" data-act="setsquad" data-id="${c.id}" data-sq="0">None</button></div>`;
  h += ordersRow([c]);
  return h;
}

// a little figure: each body part coloured by how hurt it is
function bodyDiagram(c) {
  const col = (p) => {
    if (c.missing.includes(p)) return 'none';
    const f = c.parts[p] / PARTS[p].hp;
    return f < 0.05 ? '#5f9e62' : f < 0.35 ? '#a7b84c' : f < 0.65 ? '#e8b04a' : f < 0.95 ? '#e07a4a' : '#c0392b';
  };
  const stroke = (p) => (c.infected && c.infected.part === p ? '#ff4d4d' : c.missing.includes(p) ? '#6b7682' : 'rgba(0,0,0,0.35)');
  const dash = (p) => (c.missing.includes(p) ? ' stroke-dasharray="3 3"' : '');
  const sw = (p) => (c.infected && c.infected.part === p ? 3 : 1.5);
  const shape = { head: '<circle cx="30" cy="12" r="9"', torso: '<rect x="19" y="23" width="22" height="30" rx="5"', larm: '<rect x="8" y="24" width="9" height="28" rx="4"', rarm: '<rect x="43" y="24" width="9" height="28" rx="4"', lleg: '<rect x="19" y="55" width="10" height="31" rx="4"', rleg: '<rect x="31" y="55" width="10" height="31" rx="4"' };
  const svg = `<svg viewBox="0 0 60 90" width="54" height="81" aria-label="Body">${Object.keys(shape).map((p) => `${shape[p]} fill="${col(p)}" stroke="${stroke(p)}" stroke-width="${sw(p)}"${dash(p)}/>`).join('')}</svg>`;
  const hurt = Object.keys(PARTS).filter((p) => c.missing.includes(p) || c.parts[p] >= PARTS[p].hp * 0.05);
  const lines = hurt.length ? hurt.map((p) => c.missing.includes(p) ? `<div class="thought"><span>${PARTS[p].name}</span><span class="m">Missing</span></div>` : `<div class="thought"><span>${PARTS[p].name}${c.infected && c.infected.part === p ? ' 🦷' : ''}</span><span class="${c.parts[p] > PARTS[p].hp * 0.5 ? 'm' : ''}">${Math.round((1 - c.parts[p] / PARTS[p].hp) * 100)}%</span></div>`).join('') : '<div class="sub">No wounds.</div>';
  const fx = [];
  if (legsOk(c) < 0.95) fx.push(`walks at ${Math.round((0.55 + 0.45 * legsOk(c)) * 100)}% speed`);
  if (armsOk(c) < 0.95) fx.push(`works and fights at ${Math.round((0.6 + 0.4 * armsOk(c)) * 100)}%`);
  return `<div style="display:flex;gap:12px;align-items:center;margin:6px 0"><div>${svg}</div><div style="flex:1">${lines}${fx.length ? `<div class="sub">${fx.join(', ')}</div>` : ''}</div></div>`;
}

function ordersRow(list, compact = false) {
  const ids = list.map((c) => c.id).join(',');
  const holding = list.some((c) => c.order && c.order.type === 'hold');
  const away = list.some((c) => c.map !== 'camp' || (c.order && c.order.type === 'trip' && c.order.dest !== 'camp'));
  const sm = compact ? ' sm' : '';
  let h = `<div class="row">`;
  if (holding) h += `<button class="${sm}" data-act="release" data-ids="${ids}">Release</button>`;
  if (list.some((c) => c.map === 'camp')) h += `<button class="${sm}" data-act="rally" data-ids="${ids}">Rally at fire</button>`;
  h += `<button class="primary${sm}" data-act="sendto" data-ids="${ids}">Send to…</button>`;
  if (away) h += `<button class="${sm}" data-act="home" data-ids="${ids}">Come home</button>`;
  h += `</div>`;
  if (!compact) h += `<div class="sub">Tap the map to make ${list.length === 1 ? 'them' : 'the squad'} hold a spot.</div>`;
  return h;
}

function squadSheet(sq) {
  const s = state.squads.find((q) => q.id === sq);
  const list = state.colonists.filter((c) => !c.dead && c.squad === sq);
  let h = `<div class="chead"><b style="color:${s.color}">● ${s.name}</b><span class="sub ell">${list.length} survivor${list.length === 1 ? '' : 's'}</span><button class="sm" data-act="close">✕</button></div>`;
  if (!list.length) return h + `<div class="sub">Nobody in this squad. Open a survivor and pick ${s.name}.</div>`;
  h += list.map((c) => `<div class="sqline" data-act="pick" data-id="${c.id}"><b>${esc(c.name.split(' ')[0])}</b> <span class="sub">${esc(c.map === null ? c.act : c.act + (c.map !== 'camp' ? ' · ' + placeName(c.map) : ''))}</span></div>`).join('');
  h += ordersRow(list, true);
  return h;
}

function buildSheet() {
  let h = `<h3>Build<button class="x" data-act="close">✕</button></h3>`;
  if (view.map !== 'camp') return h + `<div class="sub">You can only build at camp.</div><div class="row"><button data-act="gocamp">Go to camp</button></div>`;
  if (view.buildKind) {
    const def = STRUCTS[view.buildKind];
    // while placing, keep the panel to one strip so the map stays visible
    return `<div class="chead"><b>${view.buildRemove ? '🗑 Remove' : `${icon(view.buildKind)} ${def.name}`}</b><span class="sub ell">${view.buildRemove ? 'Tap a blueprint or building' : costTxt(def.cost) + ` · have ${state.stock.wood} wood, ${state.stock.scrap} scrap`}</span><button class="sm" data-act="buildback">Change</button><button class="primary sm" data-act="builddone">Done</button></div>`;
  }
  h += `<div class="grid3">${BUILD_MENU.map((k) => unlocked(state, k) ? `<button class="bcard" data-act="buildpick" data-kind="${k}"><span>${icon(k)} ${STRUCTS[k].name}</span><span class="c">${costTxt(STRUCTS[k].cost)}</span></button>` : `<button class="bcard" disabled><span>🔒 ${STRUCTS[k].name}</span><span class="c">Research ${RESEARCH[STRUCTS[k].research].name.toLowerCase()}</span></button>`).join('')}</div>`;
  h += `<div class="row"><button class="${view.buildRemove ? 'on' : ''}" data-act="buildremove">🗑 Remove</button>${view.buildKind ? '<button class="primary" data-act="builddone">Done</button>' : ''}<span class="sub">Stock: ${state.stock.wood} wood, ${state.stock.scrap} scrap</span></div>`;
  return h;
}

function researchBlock() {
  const r = state.research;
  const hasBench = state.maps.camp.structs.some((s) => s.kind === 'workbench' && s.built);
  let h = `<div style="margin-top:8px"><b>Research</b> <span class="sub">${hasBench ? 'Done at the workbench by whoever has the best Wits.' : 'Build a workbench first.'}</span></div>`;
  if (r.current) h += `<div class="need" style="grid-template-columns:1fr 2fr 40px"><span>${RESEARCH[r.current].name}</span>${bar(r.progress / RESEARCH[r.current].work, '#9b7ad9')}<span>${Math.round((r.progress / RESEARCH[r.current].work) * 100)}%</span></div><div class="row"><button class="sm" data-act="stopresearch">Stop</button></div>`;
  const avail = Object.entries(RESEARCH).filter(([k]) => !r.done.includes(k) && k !== r.current);
  if (avail.length) h += `<div class="grid2" style="margin-top:4px">${avail.map(([k, d]) => `<button class="bcard" data-act="research" data-id="${k}" ${r.current || !hasBench ? 'disabled' : ''}><span>${d.name}</span><span class="c">${costTxt(d.cost)} · ${d.desc}</span></button>`).join('')}</div>`;
  if (r.done.length) h += `<div class="sub" style="margin-top:4px">Known: ${r.done.map((k) => RESEARCH[k].name).join(', ')}</div>`;
  return h;
}

function campSheet() {
  const st = state.stock;
  let h = `<h3>📦 Camp<button class="x" data-act="close">✕</button></h3>`;
  h += `<div class="stocktab">${Object.keys(RES).map((k) => `<span>${RES[k].name}</span><b>${st[k] || 0}</b>`).join('')}<span>Spare gear</span><b>${state.gear.length}</b></div>`;
  if (state.gear.length) h += `<div class="sub" style="margin-top:4px">${state.gear.map((g) => GEAR[g.kind].name).join(', ')}</div>`;
  h += `<div style="margin-top:8px"><b>Standing orders</b> <span class="sub">Keep this much in stock; survivors work toward it on their own.</span></div>`;
  for (const [k, name] of [['wood', 'Wood'], ['scrap', 'Scrap'], ['meal', 'Meals']]) {
    h += `<div class="row" style="justify-content:space-between"><span>${name}</span><span class="stepper"><button data-act="target" data-res="${k}" data-d="-5">−</button><b>${state.targets[k]}</b><button data-act="target" data-res="${k}" data-d="5">+</button></span></div>`;
  }
  const cool = state.maps.camp.structs.some((s) => s.kind === 'coolbox' && s.built);
  if (st.veg || st.meal) h += `<div class="sub" style="margin-top:4px">Fresh food goes bad: about ${Math.round(SPOIL.veg * (cool ? SPOIL.coolbox : 1) * 100)}% of vegetables and ${Math.round(SPOIL.meal * (cool ? SPOIL.coolbox : 1) * 100)}% of meals a day${cool ? ' (cool box helping)' : '. A cool box slows it'}. Cans keep.</div>`;
  h += researchBlock();
  h += `<div style="margin-top:6px"><b>Safety rules</b></div>`;
  h += `<label class="chk"><input type="checkbox" data-act="rule" data-key="comeHomeHurt" ${state.rules.comeHomeHurt ? 'checked' : ''}> Scavengers come home when someone is hurt or bitten</label>`;
  h += `<label class="chk"><input type="checkbox" data-act="rule" data-key="homeBeforeDark" ${state.rules.homeBeforeDark ? 'checked' : ''}> Scavengers head home before dark</label>`;
  h += `<div style="margin-top:6px"><b>What happened</b></div><div class="loglist">${state.log.slice().reverse().map((l) => `<div>${esc(l.text)}</div>`).join('')}</div>`;
  h += `<div class="row" style="margin-top:8px"><button data-act="save">Save</button><button data-act="howto">How to play</button><button class="danger" data-act="newgame">New game</button></div>`;
  return h;
}

function peopleSheet() {
  let h = `<h3>👥 People<button class="x" data-act="close">✕</button></h3>`;
  for (const c of state.colonists) {
    const status = c.dead ? (c.turned ? 'Turned' : 'Dead') : c.map === null ? c.act : `${c.act}${c.map !== 'camp' ? ' · ' + placeName(c.map) : ''}`;
    h += `<div class="gear"><span class="nm"><b>${esc(c.name)}</b>${c.infected ? ' <span class="pill bad">Bitten</span>' : ''}<br><span class="sub">${esc(status)}</span></span>${c.dead ? '' : `<span class="sub">❤️${Math.round(c.hp)} 🍞${Math.round(c.food * 100)} 😊${Math.round(c.mood)}</span><button data-act="pick" data-id="${c.id}">Open</button>`}</div>`;
  }
  return h;
}

function structSheet(s) {
  const def = STRUCTS[s.kind];
  let h = `<h3>${icon(s.kind)} ${def.name}${s.built ? '' : ' (blueprint)'}<button class="x" data-act="close">✕</button></h3><div class="sub">${def.desc}</div>`;
  if (!s.built) {
    h += `<div class="need"><span>Built</span>${bar(s.progress / def.work, '#5fb3d9')}<span>${Math.round((s.progress / def.work) * 100)}%</span></div>`;
    h += `<div class="sub">${s.delivered ? 'Materials are here.' : `Needs ${costTxt(def.cost)} brought from the stockpile.`}</div>`;
    h += `<div class="row"><button class="danger" data-act="cancel" data-tx="${s.tx}" data-ty="${s.ty}">Cancel</button></div>`;
    return h;
  }
  if (s.kind === 'campfire') h += `<div class="need"><span>Fuel</span>${bar(s.fuel, '#e8622c')}<span>${Math.round(s.fuel * 100)}%</span></div><div class="sub">Survivors feed it wood when it runs low, and cook vegetables into meals here.</div>`;
  if (s.kind === 'salvage') {
    const yields = (o) => Object.entries(o).map(([k, v]) => `${v} ${RES[k].name.toLowerCase()}`).join(' + ');
    h += `<label class="chk"><input type="checkbox" data-act="salvauto" data-sid="${s.id}" ${s.auto ? 'checked' : ''}> Break down scavenged stuff on their own</label>`;
    const have = SALVAGE_KEYS.filter((k) => state.stock[k] > 0);
    h += `<div style="margin-top:6px"><b>Scavenged stuff</b></div>` + (have.length ? have.map((k) => `<div class="gear"><span class="nm">${RES[k].name} ×${state.stock[k]}</span><span class="sub">→ ${yields(RES[k].salvage)} each</span></div>`).join('') : '<div class="sub">Nothing to break down. Scavengers bring home broken gadgets, old clothes, furniture and car parts.</div>');
    h += `<div style="margin-top:8px"><b>Spare gear</b> <span class="sub">Pick what to break down.</span></div>`;
    h += state.gear.length ? state.gear.map((g) => { const q = (s.queue || []).includes(g.uid);
      return `<div class="gear"><span class="nm">${GEAR[g.kind].name}<br><span class="sub">→ ${yields(gearSalvage(g.kind))}</span></span>${q ? `<button class="on" data-act="unbreak" data-sid="${s.id}" data-uid="${g.uid}">Queued ✕</button>` : `<button data-act="breakgear" data-sid="${s.id}" data-uid="${g.uid}">Break down</button>`}</div>`; }).join('') : '<div class="sub">No spare gear in the stockpile.</div>';
  }
  if (s.kind === 'workbench') {
    h += `<div style="margin-top:6px"><b>Queue</b></div>`;
    h += s.bills.length ? s.bills.map((b, i) => `<div class="gear"><span class="nm">${RECIPES[b].name}${i === 0 ? ` <span class="sub">${Math.round(((s.billWork || 0) / RECIPES[b].work) * 100)}%</span>` : ''}</span><button data-act="unbill" data-sid="${s.id}" data-i="${i}">✕</button></div>`).join('') : '<div class="sub">Nothing queued.</div>';
    h += `<div class="grid3" style="margin-top:6px">${Object.entries(RECIPES).map(([k, r]) => recipeUnlocked(state, k) ? `<button class="bcard" data-act="bill" data-sid="${s.id}" data-recipe="${k}"><span>${r.name}</span><span class="c">${costTxt(r.cost)}</span></button>` : `<button class="bcard" disabled><span>🔒 ${r.name}</span><span class="c">Research ${RESEARCH[r.research].name.toLowerCase()}</span></button>`).join('')}</div>`;
    const ks = Object.keys(RECIPES).filter((k) => recipeUnlocked(state, k));
    h += `<div style="margin-top:8px"><b>Keep in stock</b> <span class="sub">They queue more on their own when it runs low.</span></div>`;
    h += ks.map((k) => { const r = RECIPES[k], n = (state.keep && state.keep[k]) || 0, d = r.gear ? 1 : Object.values(r.res)[0];
      return `<div class="row" style="justify-content:space-between"><span>${r.name.replace(/ ×\d+$/, '')} <span class="sub">have ${craftHave(state, k)}</span></span><span class="stepper"><button data-act="keep" data-recipe="${k}" data-d="-${d}">−</button><b>${n}</b><button data-act="keep" data-recipe="${k}" data-d="${d}">+</button></span></div>`; }).join('');
    h += researchBlock();
  }
  if (s.kind === 'stockpile') return campSheet();
  if (s.kind === 'bed' && s.owner) { const o = state.colonists.find((c) => c.id === s.owner); if (o) h += `<div class="sub">${esc(o.name.split(' ')[0])}'s bed.</div>`; }
  if (!def.fixed) h += `<div class="row"><span class="sub">Health ${Math.round(s.hp)}/${def.hp}</span><button data-act="cancel" data-tx="${s.tx}" data-ty="${s.ty}">Take down</button></div>`;
  return h;
}

function nodeSheet(n) {
  const names = { wreck: 'Car wreck', junk: 'Junk pile', bush: 'Berry bush', crop: 'Vegetable patch', container: n.name, body: n.name };
  let h = `<h3>${esc(names[n.kind])}<button class="x" data-act="close">✕</button></h3>`;
  if (n.kind === 'wreck' || n.kind === 'junk') h += `<div class="sub">About ${n.amt} scrap left. Survivors salvage it when scrap runs below the standing order.</div>`;
  if (n.kind === 'bush') h += `<div class="sub">${n.amt > 0 ? 'Berries ready. Picked when food runs low.' : 'Picked. Grows back in a couple of days.'}</div>`;
  if (n.kind === 'crop') h += `<div class="sub">${n.amt > 0 ? 'Ready to harvest.' : 'Harvested.'}</div>`;
  if (n.kind === 'container' || n.kind === 'body') h += `<div class="sub">${n.searched ? 'Searched. Nothing left.' : 'Not searched yet.'}</div>`;
  return h;
}

function zombieSheet(z) {
  if (!z || z.dead) return `<h3>Dead for good<button class="x" data-act="close">✕</button></h3>`;
  const nm = z.kind === 'turned' ? `${esc(z.name)}, turned` : z.kind === 'cop' ? 'Dead police officer' : 'Walker';
  return `<h3>🧟 ${nm}<button class="x" data-act="close">✕</button></h3><div class="need"><span>Health</span>${bar(z.hp / z.maxHp, '#c75d4c')}<span>${Math.round(z.hp)}</span></div><div class="sub">${z.state === 'dormant' ? 'Standing still. Noise or getting close will wake it.' : z.state === 'hunt' ? 'Hunting.' : 'Wandering.'}${z.armor ? ' Wears body armor.' : ''}</div>`;
}

function renderSheet() {
  if (!view.panel) return;
  let h = '';
  const p = view.panel;
  if (p === 'colonist') { const c = state.colonists.find((q) => q.id === view.sel.id); if (!c) return closeSheet(); h = colonistSheet(c); }
  else if (p === 'squad') h = squadSheet(view.selSquad);
  else if (p === 'build') h = buildSheet();
  else if (p === 'camp') h = campSheet();
  else if (p === 'people') h = peopleSheet();
  else if (p === 'struct') { const m = state.maps[view.map]; const s = m && m.structs.find((q) => q.id === view.sel.sid); if (!s) return closeSheet(); h = structSheet(s); }
  else if (p === 'node') { const m = state.maps[view.map]; const n = m && m.nodes.find((q) => q.id === view.sel.nid); if (!n) return closeSheet(); h = nodeSheet(n); }
  else if (p === 'zombie') h = zombieSheet(state.zombies.find((z) => z.id === view.sel.zid));
  if (h !== sheetHtml) { const st = sheet.scrollTop; sheet.innerHTML = h; sheet.scrollTop = st; sheetHtml = h; }
}

sheet.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || !state) return;
  const a = b.dataset.act;
  const ids = b.dataset.ids ? b.dataset.ids.split(',').map(Number) : [];
  const id = Number(b.dataset.id);
  switch (a) {
    case 'close': closeSheet(); return;
    case 'expand': view.expanded = !view.expanded; break;
    case 'amputate': send({ type: 'amputate', id }); break;
    case 'unforce': send({ type: 'unforce', id, slot: b.dataset.slot }); break;
    case 'gearpick': view.gearSlot = view.gearSlot === b.dataset.slot ? null : b.dataset.slot; break;
    case 'wear': send({ type: 'wear', id, uid: Number(b.dataset.uid) }); view.gearSlot = null; flashHint('They will put it on at the stockpile.'); break;
    case 'setsquad': send({ type: 'squad', id, squad: Number(b.dataset.sq) }); break;
    case 'release': send({ type: 'release', ids }); break;
    case 'rally': {
      const camp = state.maps.camp; const fire = camp.structs.find((s) => s.kind === 'campfire' && s.built) || camp.structs.find((s) => s.kind === 'stockpile');
      const list = state.colonists.filter((c) => ids.includes(c.id) && c.map === 'camp');
      list.forEach((c, i) => { const an = (i / list.length) * Math.PI * 2; send({ type: 'hold', ids: [c.id], map: 'camp', x: fire.tx + 0.5 + Math.cos(an) * 1.6, y: fire.ty + 0.5 + Math.sin(an) * 1.6 }); });
      break;
    }
    case 'sendto': view.sendIds = ids; openWorld(); return;
    case 'home': send({ type: 'send', ids, dest: 'camp' }); break;
    case 'pick': selectColonist(id, true); return;
    case 'buildpick': view.buildKind = b.dataset.kind; view.buildRemove = false; view.selIds = []; flashHint(view.buildKind === 'wall' ? 'Tap or drag a line to place walls' : `Tap to place a ${STRUCTS[view.buildKind].name.toLowerCase()}`); break;
    case 'buildremove': view.buildRemove = true; view.buildKind = 'wall'; break;
    case 'builddone': view.buildKind = null; view.buildRemove = false; closeSheet(); return;
    case 'buildback': view.buildKind = null; view.buildRemove = false; break;
    case 'gocamp': view.map = 'camp'; break;
    case 'cancel': send({ type: 'cancel', tx: Number(b.dataset.tx), ty: Number(b.dataset.ty) }); break;
    case 'bill': send({ type: 'bill', sid: Number(b.dataset.sid), recipe: b.dataset.recipe }); break;
    case 'breakgear': send({ type: 'breakgear', sid: Number(b.dataset.sid), uid: Number(b.dataset.uid) }); break;
    case 'unbreak': send({ type: 'unbreak', sid: Number(b.dataset.sid), uid: Number(b.dataset.uid) }); break;
    case 'keep': send({ type: 'keep', recipe: b.dataset.recipe, value: ((state.keep && state.keep[b.dataset.recipe]) || 0) + Number(b.dataset.d) }); break;
    case 'unbill': send({ type: 'unbill', sid: Number(b.dataset.sid), i: Number(b.dataset.i) }); break;
    case 'research': send({ type: 'research', id: b.dataset.id }); break;
    case 'stopresearch': send({ type: 'stopresearch' }); break;
    case 'target': send({ type: 'target', res: b.dataset.res, value: state.targets[b.dataset.res] + Number(b.dataset.d) }); break;
    case 'rule': send({ type: 'rule', key: b.dataset.key, value: b.checked }); break;
    case 'salvauto': send({ type: 'salvauto', sid: Number(b.dataset.sid), on: b.checked }); break;
    case 'save': save(); flashHint('Saved'); break;
    case 'howto': howto(); return;
    case 'newgame': overlay(`<h3>Start over?</h3><p>This camp will be lost.</p><div class="row"><button class="danger" data-act="confirmnew">New game</button><button data-act="cancel">Keep playing</button></div>`); return;
  }
  sheetHtml = '';
  refreshSoon();
});

// ---- Bars and nav -----------------------------------------------------------------------------

$('#nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-nav]');
  if (!b || !state) return;
  const n = b.dataset.nav;
  if (n === 'world') { view.sendIds = null; openWorld(); return; }
  if (view.world) closeWorld();
  if (view.panel === n) { closeSheet(); return; }
  view.selIds = []; view.selSquad = null; view.buildKind = null; view.buildRemove = false; view.gearSlot = null;
  openSheet(n);
});
document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => setSpeed(Number(b.dataset.speed))));
function setSpeed(s) {
  speed = s;
  document.querySelectorAll('[data-speed]').forEach((q) => q.classList.toggle('on', Number(q.dataset.speed) === s));
  if (s === 0 && cmds.length) { for (const c of cmds.splice(0)) applyCommand(state, c); }
}

let peopleHtml = '', whereHtml = '';
function refreshUI() {
  if (!state) return;
  coach();
  const h = hourOf(state);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 10) * 10;
  $('#clock').textContent = `${isNight(state) ? '🌙' : h >= 17 ? '🌇' : '☀️'} Day ${dayOf(state)} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const fog = fogOf(state);
  $('#fogbar i').style.width = `${Math.round(fog * 100)}%`;
  $('#fogtxt').textContent = fog > 0.7 ? 'Thick Fog' : fog > 0.3 ? 'Fog rising' : 'Thin Fog';
  // where
  const locs = ['camp', ...Object.keys(state.maps).filter((k) => k !== 'camp' && state.colonists.some((c) => !c.dead && c.map === k))];
  if (view.map !== 'camp' && !locs.includes(view.map)) locs.push(view.map);
  const road = state.colonists.filter((c) => !c.dead && c.map === null).length;
  const campThreat = state.zombies.some((z) => !z.dead && z.map === 'camp' && z.state === 'hunt');
  let wh = locs.map((k) => {
    const n = state.colonists.filter((c) => !c.dead && c.map === k).length;
    const threat = k === 'camp' ? campThreat : state.zombies.some((z) => !z.dead && z.map === k && z.state === 'hunt');
    return `<button data-loc="${k}" class="${view.map === k && !view.world ? 'on' : ''} ${threat && view.map !== k ? 'alert' : ''}">${k === 'camp' ? '🔥 Camp' : `${PLACES[k].icon} ${PLACES[k].name}`}<span class="n">${n}</span></button>`;
  }).join('');
  if (road) wh += `<button data-loc="world">🚶 On the road<span class="n">${road}</span></button>`;
  if (wh !== whereHtml) { $('#where').innerHTML = wh; whereHtml = wh; }
  // people bar
  let ph = '';
  const groups = [...state.squads.map((s) => ({ s, list: state.colonists.filter((c) => c.squad === s.id && !c.dead) })), { s: null, list: state.colonists.filter((c) => !c.squad && !c.dead) }];
  for (const g of groups) {
    if (!g.list.length) continue;
    ph += `<div class="squadchip ${g.s && view.selSquad === g.s.id ? 'sel' : ''}">${g.s ? `<span class="sq" data-squad="${g.s.id}" style="color:${g.s.color}">${g.s.name.toUpperCase()}</span>` : '<span class="sq">—</span>'}` +
      g.list.map((c) => `<div class="ava ${view.selIds.includes(c.id) ? 'sel' : ''} ${c.map !== view.map ? 'away' : ''}" data-cid="${c.id}"><canvas width="64" height="64" data-face="${c.id}"></canvas>` +
        `<div class="hpring" style="box-shadow:inset 0 0 0 2px ${c.hp > c.maxHp * 0.6 ? 'transparent' : c.hp > c.maxHp * 0.3 ? '#e8b04a' : '#e0675a'}"></div>` +
        `<span class="badge">${c.infected ? '🦷' : c.asleep ? '💤' : c.job && c.job.type === 'flee' ? '❗' : c.job && c.job.type === 'fight' ? '⚔️' : c.map === null ? '🚶' : c.food < 0.25 ? '🍞' : ''}</span></div>`).join('') + `</div>`;
  }
  const dead = state.colonists.filter((c) => c.dead);
  if (dead.length) ph += `<div class="squadchip"><span class="sq">✝</span>${dead.map((c) => `<div class="ava dead" data-cid="${c.id}"><canvas width="64" height="64" data-face="${c.id}"></canvas></div>`).join('')}</div>`;
  if (ph !== peopleHtml) {
    $('#people').innerHTML = ph; peopleHtml = ph;
    document.querySelectorAll('[data-face]').forEach((cv) => drawAvatar(cv, state.colonists.find((c) => c.id === Number(cv.dataset.face))));
  }
  // hint
  if (!hintUntil || performance.now() > hintUntil) {
    const hint = $('#hint');
    if (view.buildKind && view.map === 'camp') { hint.textContent = view.buildRemove ? 'Tap a blueprint or building to remove it' : view.buildKind === 'wall' ? 'Tap or drag a line to place walls' : `Tap to place: ${STRUCTS[view.buildKind].name}`; hint.style.display = 'block'; }
    else if (view.selIds.length && !view.world) { const sel = state.colonists.filter((c) => view.selIds.includes(c.id) && c.map === view.map && !c.dead); hint.textContent = sel.length ? `Tap the map to send ${sel.length === 1 ? sel[0].name.split(' ')[0] : 'them'} there` : 'Not on this map'; hint.style.display = 'block'; }
    else hint.style.display = 'none';
  }
  $('#desel').style.display = view.selIds.length && !view.world ? 'block' : 'none';
  renderSheet();
  if (view.world) renderWorldCard();
}

$('#desel').addEventListener('click', () => { closeSheet(); refreshUI(); });
$('#where').addEventListener('click', (e) => {
  const b = e.target.closest('[data-loc]');
  if (!b) return;
  if (b.dataset.loc === 'world') { view.sendIds = null; openWorld(); return; }
  if (view.world) closeWorld();
  view.map = b.dataset.loc;
  whereHtml = '';
  refreshUI();
});
$('#people').addEventListener('click', (e) => {
  const sq = e.target.closest('[data-squad]');
  if (sq) { if (view.world) closeWorld(); selectSquad(Number(sq.dataset.squad)); return; }
  const a = e.target.closest('[data-cid]');
  if (a) {
    const id = Number(a.dataset.cid);
    if (view.world) closeWorld();
    if (view.selIds.length === 1 && view.selIds[0] === id && view.panel === 'colonist') { closeSheet(); refreshUI(); return; }
    selectColonist(id, true);
  }
});

let hintUntil = 0;
function flashHint(text) { const h = $('#hint'); h.textContent = text; h.style.display = 'block'; hintUntil = performance.now() + 2200; }

function toast(text, kind, mapId) {
  const box = $('#toasts');
  const d = document.createElement('div');
  d.className = `toast ${kind}`;
  d.textContent = text;
  d.addEventListener('click', () => { if (mapId && state.maps[mapId]) { if (view.world) closeWorld(); view.map = mapId; whereHtml = ''; } d.remove(); });
  box.appendChild(d);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => d.remove(), kind === 'bad' || kind === 'dead' ? 6000 : 4000);
}

// ---- World map --------------------------------------------------------------------------------

const wcv = $('#worldview');
function openWorld() { view.world = true; $('#world').classList.add('open'); view.worldSel = view.worldSel || null; renderWorldCard(true); }
function closeWorld() { view.world = false; $('#world').classList.remove('open'); }
const wpos = (id) => (id === 'camp' ? CAMP_POS : PLACES[id]);
function worldXY(id) {
  const r = wcv.getBoundingClientRect();
  const p = wpos(id);
  const pad = 34;
  return { x: pad + (p.x / 100) * (r.width - pad * 2), y: pad + (p.y / 100) * (r.height - pad * 2) };
}
function drawWorld() {
  const r = wcv.getBoundingClientRect();
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  if (wcv.width !== Math.round(r.width * dpr) || wcv.height !== Math.round(r.height * dpr)) { wcv.width = Math.round(r.width * dpr); wcv.height = Math.round(r.height * dpr); }
  const g = wcv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#2a332b'; g.fillRect(0, 0, r.width, r.height);
  // patches of forest and fields
  for (let i = 0; i < 40; i++) { const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * r.width, y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1 * r.height; g.fillStyle = i % 3 ? 'rgba(60,90,55,0.6)' : 'rgba(110,110,70,0.35)'; g.beginPath(); g.arc(x, y, 18 + (i % 5) * 8, 0, Math.PI * 2); g.fill(); }
  // roads
  g.strokeStyle = '#5a5f63'; g.lineWidth = 5; g.lineCap = 'round';
  const c = worldXY('camp');
  for (const id of Object.keys(PLACES)) { const p = worldXY(id); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(p.x, p.y); g.stroke(); }
  g.setLineDash([6, 6]); g.strokeStyle = '#8a8f93'; g.lineWidth = 1;
  for (const id of Object.keys(PLACES)) { const p = worldXY(id); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(p.x, p.y); g.stroke(); }
  g.setLineDash([]);
  // fog at night
  const fog = fogOf(state);
  g.fillStyle = `rgba(190,200,210,${fog * 0.25})`; g.fillRect(0, 0, r.width, r.height);
  const node = (id, label, ic, sel) => {
    const p = worldXY(id);
    g.fillStyle = sel ? '#e8b04a' : '#232a33'; g.strokeStyle = sel ? '#fff' : '#e8b04a'; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, 22, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = '20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, p.x, p.y + 1);
    g.font = '600 12px system-ui'; g.fillStyle = '#e9ecef'; g.fillText(label, p.x, p.y + 34);
    const here = state.colonists.filter((q) => !q.dead && q.map === id);
    here.forEach((q, i) => { g.fillStyle = q.squad ? state.squads.find((s) => s.id === q.squad).color : '#ccc'; g.beginPath(); g.arc(p.x - 12 + i * 8, p.y - 26, 4, 0, Math.PI * 2); g.fill(); });
  };
  node('camp', 'Camp', '🔥', view.worldSel === 'camp');
  for (const [id, P] of Object.entries(PLACES)) node(id, `${P.name} · ${P.hours} h`, P.icon, view.worldSel === id);
  // travellers
  for (const q of state.colonists) {
    if (q.dead || q.map !== null || !q.travel) continue;
    const a = worldXY(q.travel.from), b = worldXY(q.travel.to);
    const t = Math.min(1, (state.tick - q.travel.at) / Math.max(1, q.travel.arriveAt - q.travel.at));
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    g.fillStyle = q.squad ? state.squads.find((s) => s.id === q.squad).color : '#ccc';
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke();
  }
  g.fillStyle = '#e9ecef'; g.font = '600 13px system-ui'; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText('The region', 12, 10);
}
wcv.addEventListener('click', (e) => {
  const r = wcv.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 34;
  for (const id of ['camp', ...Object.keys(PLACES)]) { const p = worldXY(id); const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = id; } }
  view.worldSel = best;
  renderWorldCard(true);
});
let worldHtml = '';
function renderWorldCard(force) {
  const id = view.worldSel;
  let h = '';
  const sendIds = view.sendIds && view.sendIds.length ? view.sendIds : null;
  const who = sendIds ? state.colonists.filter((c) => sendIds.includes(c.id) && !c.dead) : null;
  if (!id) h = `<div class="row" style="justify-content:space-between"><b>${who ? `Where should ${who.length === 1 ? who[0].name.split(' ')[0] : 'they'} go?` : 'Tap a place'}</b><button data-wact="close">Close</button></div><div class="sub">Trips take hours each way. The camp keeps going while a squad is away, and the dead can come for it.</div>`;
  else if (id === 'camp') {
    h = `<div class="row" style="justify-content:space-between"><b>🔥 Camp</b><button data-wact="close">Close</button></div><div class="row"><button data-wact="view" data-id="camp">View camp</button>${who ? `<button class="primary" data-wact="send" data-id="camp">Bring ${who.length === 1 ? who[0].name.split(' ')[0] : 'them'} home</button>` : state.squads.map((s) => `<button data-wact="sendsq" data-sq="${s.id}" data-id="camp">Bring ${s.name} home</button>`).join('')}</div>`;
  } else {
    const P = PLACES[id];
    const visited = !!state.maps[id];
    const here = state.colonists.filter((c) => !c.dead && c.map === id);
    const left = visited ? state.maps[id].nodes.filter((n) => (n.kind === 'container' || n.kind === 'body') && !n.searched).length : null;
    h = `<div class="row" style="justify-content:space-between"><b>${P.icon} ${P.name}</b><button data-wact="close">Close</button></div>` +
      `<div class="sub">${P.hours} h on the road each way · Danger ${'☠'.repeat(P.danger)} · ${P.loot}${visited ? ` · ${left} unsearched spot${left === 1 ? '' : 's'} left` : ' · Not visited yet'}</div>` +
      `<div class="row">${who ? `<button class="primary" data-wact="send" data-id="${id}">Send ${who.length === 1 ? who[0].name.split(' ')[0] : who.length + ' survivors'}</button>` : state.squads.map((s) => { const n = state.colonists.filter((c) => !c.dead && c.squad === s.id).length; return `<button class="primary" data-wact="sendsq" data-sq="${s.id}" data-id="${id}" ${n ? '' : 'disabled'}>Send ${s.name} (${n})</button>`; }).join('')}` +
      `${here.length ? `<button data-wact="view" data-id="${id}">View (${here.length} there)</button>` : ''}</div>`;
  }
  if (force || h !== worldHtml) { $('#worldcard').innerHTML = h; worldHtml = h; }
}
$('#worldcard').addEventListener('click', (e) => {
  const b = e.target.closest('[data-wact]');
  if (!b) return;
  const a = b.dataset.wact, id = b.dataset.id;
  if (a === 'close') { closeWorld(); return; }
  if (a === 'view') { closeWorld(); view.map = id; whereHtml = ''; return; }
  if (a === 'send') { send({ type: 'send', ids: view.sendIds, dest: id }); view.sendIds = null; closeWorld(); return; }
  if (a === 'sendsq') {
    const ids = state.colonists.filter((c) => !c.dead && c.squad === Number(b.dataset.sq)).map((c) => c.id);
    send({ type: 'send', ids, dest: id }); closeWorld();
  }
});

// ---- Start ------------------------------------------------------------------------------------

function resize() { R.resize(); }
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
resize();
requestAnimationFrame(frame);
// debug hooks for tests
window.__fog = { get state() { return state; }, set state(s) { state = s; }, view, setSpeed, newGame, send, openSheet };
const params = new URLSearchParams(location.search);
if (params.get('seed')) { newGame(params.get('seed')); }
else title();
