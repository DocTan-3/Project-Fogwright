// Fogwright client: the fixed-tick loop (20 Hz at 1x, pause to 3x), the camera, one-handed
// portrait touch input and the HTML panels. The simulation in src/ never touches the DOM.

import { createGame, step, applyCommand, canPlace, serialize, deserialize, unlocked, recipeUnlocked, craftHave } from '../src/sim.js';
import { placeOpen, DECISION_EVERY_HOURS, objective, grantKeepsakes, ENDINGS } from '../src/decisions.js';
import { bondOf, bondLabel, CAST, START_CAST, lastWords } from '../src/cast.js';
import { TICK_RATE, HOUR, STRUCTS, BUILD_MENU, RECIPES, GEAR, RES, STATS, STAT_INFO, TRAITS, KEEPSAKES, STYLES, PLACES, CAMP_POS, GOAL_NIGHTS, PARTS, ILLS, RESEARCH, SPOIL , SALVAGE_KEYS, gearSalvage } from '../src/config.js';
import { armsOk, legsOk, hourOf, dayOf, isNight, fogOf, packUsed, packCap, placeHours, structAt, nodeAt, mapSees, weaponOf } from '../src/core.js';
import { makeRenderer, drawAvatar, icon } from './render.js';
import { ico, icoImg, CARD_ICON } from './icons.js';
import { createCinema } from './cinema.js';
import { deathScene, youDieScene, prologue, campIntro, joelScene, piaScene, towerScene, checkpointScene, zeroScene, bloodScene, cureScene } from './scenes.js';
import { generateSite } from '../src/gen.js';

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
const cine = createCinema({ R, root: $('#cine') });
// the last few seconds of the world, for slow-motion death replays and the rewind
let rec = [];
const REC_EV = new Set(['shot', 'swing', 'swipe', 'hit', 'hurt', 'zkill']);
function record() {
  const maps = new Set(state.colonists.filter((c) => c.map).map((c) => c.map));
  rec.push({
    c: state.colonists.map((c) => ({ id: c.id, map: c.map, x: c.x, y: c.y, fx: c.fx, fy: c.fy, dead: c.dead })),
    z: state.zombies.filter((z) => maps.has(z.map)).map((z) => ({ id: z.id, map: z.map, x: z.x, y: z.y, fx: z.fx, fy: z.fy, kind: z.kind, state: z.state, hp: z.hp, maxHp: z.maxHp, dead: z.dead, name: z.name, color: z.color })),
    ev: state.events.filter((e) => REC_EV.has(e.type)),
  });
  if (rec.length > 80) rec.shift();
}
function playScene(fn, base) { return cine.play(fn, base || state, { cam: { ...cam() } }); }

// ---- Boot -------------------------------------------------------------------------------------

// The time loop: when everyone dies you wake at the start of the act you reached, holding what you found (keepsakes),
// and sometimes one piece of gear from the last loop.
const LOOP_KEY = 'fogwright.loop';
function loopMeta() { try { const m = JSON.parse(localStorage.getItem(LOOP_KEY)); if (m && Array.isArray(m.keepsakes)) return m; } catch (e) { /* blocked */ } return { loop: 0, keepsakes: [], echo: null }; }
function setLoopMeta(m) { try { localStorage.setItem(LOOP_KEY, JSON.stringify(m)); } catch (e) { /* blocked */ } }
// A story: one seed, the same cast, the same world. Each act saves a checkpoint; dying sends you
// back to the start of the act you reached, Re:Zero style, with what you learned (memories) and
// anything you were holding.
function newGame(seed, fresh) {
  let m = loopMeta();
  if (fresh || !m.seed) { m = { loop: 0, keepsakes: [], echo: null, memories: [], fates: {}, seed: seed ?? String(Math.floor(Math.random() * 1e9)), checkpoint: null, cpAct: 0, name: (typeof fresh === 'string' && fresh) || m.name || 'Alex', endings: m.endings || [] }; setLoopMeta(m); }
  if (m.checkpoint) {
    try { state = deserialize(m.checkpoint); } catch (e) { state = null; }
  } else state = null;
  if (state) {
    state.story.loop = m.loop; state.story.memories = [...m.memories]; state.story.carried = [...m.memories];
    grantKeepsakes(state, m.keepsakes);
    if (m.echo && GEAR[m.echo]) state.gear.push({ uid: state.nextId++, kind: m.echo });
    state.dec.pending = null; state.dec.queue = []; state.dec.next = state.tick + HOUR;
  } else state = createGame({ seed: m.seed, loop: m.loop, memories: m.memories, echo: m.echo, playerName: m.name || 'Alex' });
  rec = [];
  if (!m.loop && !m.checkpoint && fresh) {
    const map = generateSite(state.seed + ':prologue', 'hospital');
    const base = Object.create(state); base.maps = { ...state.maps, prologue: map };
    const ines = state.colonists.find((c) => c.cast === 'ines'), you = state.colonists.find((c) => c.player);
    if (ines && you && map.exit) playScene((c) => prologue(c, { pstate: base, map, ines, you }), base);
    playScene((c) => campIntro(c, { state }), state);
  }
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
  const saved = load(), meta = loopMeta();
  overlay(`
    <h1>Fogwright</h1>
    <p>The Fog turned the world into the walking dead. It comes back every night, thicker, and they come with it.</p>
    <p><b>You don't give orders. You make decisions.</b> A timer counts down to each one. Weigh the pros and cons, pick one or skip, then watch your survivors live with it. They work, build and fight on their own.</p>
    <p><b>Find patient zero, take his blood, make the cure.</b> Joel, Ines and Rey are the same people every time. When everyone dies, you wake at the start of the act, as if from a dream. They don't remember. You do. What you found comes with you.</p>
    ${(meta.endings || []).length ? `<p class="sub">Endings found: ${meta.endings.length} of ${Object.keys(ENDINGS).length}</p>` : ''}
    ${meta.loop ? `<p class="sub">${ico('loop', 15)} You have woken ${meta.loop} time${meta.loop === 1 ? '' : 's'}.${meta.keepsakes.length ? ' You remember: ' + meta.keepsakes.map((k) => ico(k, 15) + ' ' + esc(KEEPSAKES[k].name)).join(', ') + '.' : ''}</p>` : ''}
    <div class="row" style="flex-direction:column;align-items:stretch;gap:8px">
      ${saved && !saved.over ? `<button class="primary" data-act="continue">Continue (day ${dayOf(saved)})</button>` : ''}
      <button class="${saved && !saved.over ? '' : 'primary'}" data-act="new">${meta.loop ? 'Wake up again' : 'New run'}</button>
      ${meta.loop ? '<button data-act="forget">Forget everything and start over</button>' : ''}
      <button data-act="howto">How to play</button>
    </div>`);
}

function nameScreen() {
  overlay(`<h3>Who are you?</h3>
    <p>You wake by a fire with no memory of anything before the Fog. Ines found you on the coast road with a hospital band on your wrist. The name on it is scratched out.</p>
    <p>What do you call yourself?</p>
    <input id="pname" maxlength="14" value="${esc(loopMeta().name || 'Alex')}" style="width:100%;font-size:18px;padding:10px;border-radius:10px;border:1px solid #3f4a58;background:#1d232b;color:#e9ecef;box-sizing:border-box">
    <div class="row" style="margin-top:10px"><button class="primary" data-act="begin">Wake up</button><button data-act="back">Back</button></div>`);
  setTimeout(() => { const i = $('#pname'); if (i) i.select(); }, 50);
}
function howto() {
  overlay(`
    <h3>How to play</h3>
    <p><b>Decisions</b> are how you play. The bar under the clock counts down to the next one, and <b>Now</b> fast-forwards time to it. The game waits while you choose. Every option lists what it gives (＋) and what it costs (－). <b>Skip</b> lets the survivors carry on.</p>
    <p><b>Quick decisions</b> pop up when something happens: a find out scavenging, a bite, a sickness.</p>
    <p><b>Stories</b> come back over several days. How you answer changes what happens next, and stories unlock new places, buildings and research.</p>
    <p><b>Watch</b>: tap a survivor or their face below to see how they are doing. Drag to look around, pinch to zoom. The World map shows the places you know about.</p>
    <p><b>The Fog</b> rolls in at dusk. Sight shrinks, the dead get fast, and they come for the camp. Fires and torches push the Fog back.</p>
    <p><b>Bodies</b>: hits land on the head, torso, arms or legs. A bite on an arm or leg can be cut off to save someone. A bite on the head or body can't.</p>
    <div class="row"><button class="primary" data-act="back">Got it</button>${state && !state.over ? '<button data-act="replaytut">Replay tutorial</button>' : ''}</div>`);
}

// ---- Onboarding: a short guided first day, then one-time tips when something new happens ------

const TUT_KEY = 'fogwright.tutorial2';
const first = () => { const c = (view.sel && view.sel.kind === 'colonist' && state.colonists.find((q) => q.id === view.sel.id)) || state.colonists.find((q) => !q.dead); return c ? c.name.split(' ')[0] : 'them'; };
const hasStruct = (k, n = 1) => state.maps.camp.structs.filter((s) => s.kind === k).length >= n;
const TUTORIAL = [
  { text: () => `Your survivors work, build and fight on their own. You steer them with <b>decisions</b>. The first one is waiting below: read the ＋ and －, then pick one.`, done: () => state.dec.count >= 1 },
  { text: () => `Now watch them live with it. The bar at the top counts down to the next decision. <b>Now</b> fast-forwards to it if you're ready.`, pulse: '#tnow', done: () => state.dec.count >= 2 },
  { text: () => `<b>Tap a face</b> below to see how someone is doing: hunger, rest, mood, wounds and gear.`, pulse: '#people', done: () => view.sel && view.sel.kind === 'colonist' },
  { text: () => `Tap <b>${ico('close', 14)} Deselect</b> to close the card. Quick decisions will also pop up when something happens, like a find or a bite.`, pulse: '#desel', done: () => !view.sel },
  { text: () => `Open the <b>World</b> map to see the places you know about. Some decisions send people there, and stories reveal new ones.`, pulse: '[data-nav="world"]', done: () => view.world },
  { text: () => `That's it. The Fog rolls in at <b>20:00</b> every night. The strip under the timer shows the story goal: <b>find patient zero and make the cure</b>. If everyone dies, you wake at the start of the act. Only you remember.`, ok: true },
];
const TIPS = [
  { id: 'dusk', when: () => hourOf(state) >= 18.5 && !isNight(state), text: () => `Dusk. When the Fog comes the dead get fast and sight shrinks. Walls, light and staying close to the fire keep people alive.` },
  { id: 'story', when: () => Object.keys(state.dec.stories).length > 0 && !state.dec.pending, text: () => `You started a <b>story</b>. It will come back in a day or two, and your answer changes what happens next.` },
  { id: 'unlock', when: () => state.dec.unlocks.length > 0, text: () => `You unlocked something new. New places show up on the World map, and new buildings and research show up in later decisions.` },
  { id: 'spoil', when: () => state.stock.veg + state.stock.meal >= 6 && !state.maps.camp.structs.some((s) => s.kind === 'coolbox'), text: () => `Vegetables and meals go bad after a few days. Canned food keeps.` },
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
  else if (a === 'new') { if (loopMeta().loop > 0) { newGame(); closeOverlay(); } else nameScreen(); }
  else if (a === 'begin') { const v = ($('#pname') && $('#pname').value || '').trim().replace(/[^\p{L}\p{N} '-]/gu, '').slice(0, 14) || 'Alex'; newGame(undefined, v); closeOverlay(); }
  else if (a === 'howto') howto();
  else if (a === 'replaytut') { state.tut = 0; view.tip = null; closeOverlay(); }
  else if (a === 'back') { if (state) closeOverlay(); else title(); }
  else if (a === 'tofire') { wakeScreen(); }
  else if (a === 'wake') { newGame(); closeOverlay(); setSpeed(1); }
  else if (a === 'forget') { if (b.dataset.sure) { nameScreen(); } else { b.dataset.sure = '1'; b.textContent = 'Tap again: lose every keepsake'; } }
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
  if (state && cine.active) {
    const v = cine.frame(dt);
    if (v) R.draw(v.state, { ...view, map: v.map, cam: v.cam, selIds: v.sel || [], labels: true, reveal: true, preview: null, buildKind: null }, dt, v.alpha, v.prev);
    requestAnimationFrame(frame);
    return;
  }
  if (state && !$('#overlay').classList.contains('open')) {
    const ff = view.ff && speed > 0 && !(state.dec && state.dec.pending);
    acc += dt * (ff ? 20 : speed);
    const stepDt = 1 / TICK_RATE;
    const cap = ff ? 30 : 8;
    let n = 0;
    while (acc >= stepDt && n < cap) {
      prev = new Map();
      for (const c of state.colonists) prev.set(c.id, { x: c.x, y: c.y, map: c.map });
      for (const z of state.zombies) prev.set(z.id, { x: z.x, y: z.y, map: z.map });
      step(state, cmds.splice(0));
      record();
      onEvents(state.events);
      acc -= stepDt; n++;
      if (cine.active) { acc = 0; break; }
    }
    if (n === cap) acc = 0;
    if (view.ff && state.dec && state.dec.pending) { view.ff = false; $('#tnow').classList.remove('on'); }
  }
  if (state) {
    followFocus(dt);
    if (!view.world) R.draw(state, { ...view, cam: cam(), preview: view.preview }, dt, speed === 0 ? 1 : Math.min(1, acc * TICK_RATE), prev);
    else drawWorld();
    uiTimer -= dt;
    if (uiTimer <= 0) { uiTimer = 0.25; refreshUI(); }
  }
  requestAnimationFrame(frame);
}

function runStats() {
  const d = state.dec;
  return `<div class="stocktab"><span>Days</span><b>${dayOf(state)}</b><span>Decisions made</span><b>${d.count}</b><span>Dead put down</span><b>${state.stats.kills}</b><span>Survivors who joined</span><b>${Math.max(0, state.colonists.length - 3)}</b><span>Unlocked</span><b>${d.unlocks.length}</b></div>`;
}
// Everyone is gone: the loop pulls you back to day 1, holding what you found.
function foundEnding(id) { const m = loopMeta(); const en = [...new Set([...(m.endings || []), id])]; setLoopMeta({ ...m, endings: en }); return en.length; }
function falseEnding(id) {
  const E = ENDINGS[id]; const n = foundEnding(id);
  state._lostWhy = 'ending';
  overlay(`<p class="sub" style="letter-spacing:.12em;text-transform:uppercase">Ending · ${n} of ${Object.keys(ENDINGS).length} found</p><h1>${esc(E.name)}</h1>${E.text.split('\n\n').map((t) => `<p>${esc(t)}</p>`).join('')}
    <p class="sub">This is one of the false endings. The loop doesn't let you stay dead: you wake up at the fire again, at the start of this act, and only you remember any of this. ${esc(E.learn || '')} The cure is the only way out.</p>
    <div class="row"><button class="primary" data-act="tofire">Close your eyes</button></div>`);
}
function wakeScreen() {
  if (state._woke) return; state._woke = true;
  const m = loopMeta();
  // what you were holding comes back with you; the dead are remembered
  const keep = [...new Set(state.story.items)];
  const held = state.colonists.flatMap((c) => Object.values(c.gear || {}).filter(Boolean).map((g) => g.kind)).filter((k) => GEAR[k] && GEAR[k].slot === 'weapon');
  const echo = held.length && Math.random() < 0.4 ? held[Math.floor(Math.random() * held.length)] : null;
  const fates = { ...(m.fates || {}) };
  for (const c of state.colonists) if (c.cast && !c.player) fates[c.cast] = c.fate || (c.dead ? `was the last to fall, on day ${dayOf(state)}` : state._lostWhy === 'you' ? `was still alive when you fell, on day ${dayOf(state)}` : 'was the last one left');
  const memories = [...new Set([...(m.memories || []), ...state.story.memories])];
  const newMem = memories.filter((k) => !(m.memories || []).includes(k));
  setLoopMeta({ ...m, loop: m.loop + 1, keepsakes: keep, echo, fates, memories });
  const cp = m.cpAct || 0;
  const cast = state.colonists.filter((c) => c.cast && !c.player);
  const me = state.colonists.find((c) => c.player);
  overlay(`<h1>${ico('loop', 30)} You wake up</h1>
    <p>${state._lostWhy === 'ending' ? 'You close your eyes on an ending that is not yours to keep.' : state._lostWhy === 'alone' ? 'You were the last one by the fire. You sat with them until the Fog came in, and you let it.' : `The last thing you remember: ${esc(me && me.fate ? 'you ' + me.fate.replace(/^was /, 'were ') : 'the cold')}.`}</p>
    <p>${cp ? `Grey light. It's the morning Act ${['I', 'II', 'III', 'IV'][cp]} began, again.` : 'Grey light. The smell of smoke. Day 1, again.'} It felt like a dream. It wasn't. You remember all of it.</p>
    ${cast.map((c) => `<div class="fate"><canvas width="44" height="44" data-wakeface="${c.id}"></canvas><div><b>${esc(c.name.split(' ')[0])}</b> ${esc(fates[c.cast])}.<br><span class="sub">${cp ? '' : `${esc(c.pro.he[0].toUpperCase() + c.pro.he.slice(1))} is alive again by the fire. ${esc(c.pro.he[0].toUpperCase() + c.pro.he.slice(1))} doesn't remember.`}</span></div></div>`).join('')}
    ${newMem.length ? `<p>${ico('loop', 16)} <b>You learned something you can't unlearn.</b> ${newMem.map((k) => esc(MEMORY_TEXT[k] || '')).join(' ')}</p>` : ''}
    ${keep.length ? `<p><b>In your hand:</b> ${keep.map((k) => ico(k, 18) + ' ' + esc(KEEPSAKES[k].name)).join(', ')}</p>` : ''}
    ${echo ? `<p>${ico('find', 16)} Something else came back with you: <b>${esc(GEAR[echo].name)}</b>, still in your grip.</p>` : ''}
    <div class="row"><button class="primary" data-act="wake">Get up</button><button data-act="forget">Forget everything</button></div>`);
  document.querySelectorAll('[data-wakeface]').forEach((cv) => drawAvatar(cv, state.colonists.find((c) => c.id === Number(cv.dataset.wakeface))));
}
const MEMORY_TEXT = {
  pia_bite: 'Pia hides a bite under her left sleeve.',
  joel_secret: 'Joel locked the gym door at St. Ana\'s with Paolo outside.',
  bridge_out: 'The highway bridge to Kessel is gone.',
  river_drown: 'The river took one of you. The current is too strong.',
  kessel_road: 'The army road through the checkpoint is the way to Kessel.',
  varga_dead: 'Dr. Varga has been dead for weeks. Someone else is on her radio.',
  patient_two: 'You are Patient 0-2. You were the second one.',
  kin_mall: 'The Kin at the mall take your weapons at the door, and the meat in their stew is people.',
  shore: 'The coast is Fog all the way to the water.',
};
// The memory journal: everything you have carried back through the loop
function journalBlock() {
  const mem = [...new Set([...(loopMeta().memories || []), ...((state && state.story.memories) || [])])].filter((k) => MEMORY_TEXT[k]);
  if (!mem.length) return '';
  const carried = (state && state.story.carried) || [];
  return `<div style="margin:8px 0 2px"><b>${ico('loop', 15)} What you remember</b> <span class="sub">Only you. Nobody else wakes up knowing.</span></div>` + mem.map((k) => `<div class="memj${carried.includes(k) ? '' : ' fresh'}">${esc(MEMORY_TEXT[k])}${carried.includes(k) ? '' : ' <span class="sub">(this time)</span>'}</div>`).join('');
}
// The cure is made: the loop is broken.
function endingScreen() {
  if (state._ended) return; state._ended = true;
  foundEnding('cure');
  const m = loopMeta(), al = state.colonists.filter((c) => !c.dead);
  setLoopMeta({ loop: 0, keepsakes: [], echo: null, memories: [], fates: {}, seed: null, checkpoint: null, cpAct: 0, cured: (m.cured || 0) + 1, endings: m.endings || [] });
  overlay(`<h1>${ico('cure', 30)} You broke the loop</h1>
    <p>${al.length === 1 ? 'Just you at the fire when it gets light.' : `${al.length} of you at the fire when it gets light.`} The Fog is still out there, thinner. You fall asleep sitting up, and you wake up on the next day.</p>
    <p>It took ${m.loop + 1} ${m.loop ? 'lives' : 'life'} to get here.</p>
    ${runStats()}
    <div class="row"><button class="primary" data-act="new">Start a new story</button></div>`);
}
function onEvents(events) {
  R.addEvents(state, events, view.map);
  for (const e of events) {
    if (e.type === 'log' && ['bad', 'warn', 'dead', 'good', 'loot'].includes(e.kind)) toast(e.text, e.kind, e.map);
    if (e.type === 'dawn') { save(); timeBanner('Dawn', `Day ${dayOf(state)}. The Fog pulls back.`, 'dawn'); }
    if (e.type === 'dusk') timeBanner('Night falls', 'The Fog is coming in.', 'dusk');
    if (e.type === 'lost') {
      state._lostWhy = e.why;
      const me = state.colonists.find((c) => c.player);
      if (e.why === 'you' && me) playScene((c) => youDieScene(c, { me, frames: rec.slice(-60) })).then(wakeScreen);
      else if (e.why === 'alone') setTimeout(() => falseEnding('alone'), 1200);
      else setTimeout(wakeScreen, 1200);
    }
    if (e.type === 'ending') setTimeout(() => falseEnding(e.id), 900);
    if (e.type === 'death') {
      const v = state.colonists.find((c) => c.id === e.id);
      if (v && !v.player && v.map && state.colonists.some((c) => !c.dead)) { const frames = rec.slice(-50); const words = v.cast ? lastWords(state, v) : null; playScene((c) => deathScene(c, { victim: v, frames, words })); }
    }
    if (e.type === 'scene') {
      const cast = (k) => state.colonists.find((c) => c.cast === k && !c.dead);
      if (e.id === 'joel' && cast('joel') && cast('ines')) playScene((c) => joelScene(c, { state, joel: cast('joel'), ines: cast('ines'), rey: cast('rey'), gentle: e.gentle }));
      const pia = state.colonists.find((c) => c.cast === 'pia');
      if (e.id === 'pia' && pia) playScene((c) => piaScene(c, { state, pia, ines: cast('ines'), stays: e.stays }));
      if (e.id === 'tower') playScene((c) => towerScene(c, { state }));
      if (e.id === 'checkpoint') playScene((c) => checkpointScene(c, { state, cid: e.cid }));
      if (e.id === 'zero') playScene((c) => zeroScene(c, { state }));
      if (e.id === 'blood') playScene((c) => bloodScene(c, { state, cid: e.cid, kit: e.kit }));
    }
    if (e.type === 'act') { const mm = loopMeta(); if ((e.act || 0) > (mm.cpAct || 0)) { setLoopMeta({ ...mm, checkpoint: serialize(state), cpAct: e.act, keepsakes: [] }); toast(`Act ${['I', 'II', 'III', 'IV'][e.act]} begins. If everyone dies, you will wake here.`, 'good', null); } }
    if (e.type === 'memory') { const mm = loopMeta(); setLoopMeta({ ...mm, memories: [...new Set([...(mm.memories || []), e.id])] }); toast(`${MEMORY_TEXT[e.id] || ''} You will remember this.`, 'warn', null); }
    if (e.type === 'cured') { setSpeed(0); playScene((c) => cureScene(c, { state })).then(() => endingScreen()); }
    if (e.type === 'decision') { decKey = ''; renderDecision(); }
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
// A decision about someone: the camera glides to them (and whoever else is in it), zooms in a
// little and rings them, framed in the top of the screen above the card.
function focusOn(ids) {
  const who = ids.map((id) => state.colonists.find((c) => c.id === id)).filter((c) => c && c.map && state.maps[c.map]);
  if (!who.length) { view.focus = null; return; }
  const m = who[0].map, same = who.filter((c) => c.map === m);
  if (view.world) closeWorld();
  if (view.map !== m) { view.map = m; whereHtml = ''; }
  const c = cam();
  view.focus = { map: m, ids: same.map((q) => q.id), z0: view.focus && view.focus.z0 ? view.focus.z0 : c.z, z: Math.min(56, c.z * 1.35) };
  view.selIds = same.filter((q) => !q.dead).map((q) => q.id);
}
function followFocus(dt) {
  const f = view.focus; if (!f || f.map !== view.map) return;
  const c = cam(), { H } = R.size;
  const who = f.ids.map((id) => state.colonists.find((q) => q.id === id)).filter((q) => q && q.map === f.map);
  if (f.release) { c.z += (f.z0 - c.z) * Math.min(1, dt * 3); if (Math.abs(c.z - f.z0) < 0.3) { c.z = f.z0; view.focus = null; } return; }
  if (!who.length) return;
  const x = who.reduce((a, q) => a + q.x, 0) / who.length, y = who.reduce((a, q) => a + q.y, 0) / who.length;
  const ty = y + (H || 600) * 0.2 / f.z; // sit in the upper part of the screen, above the card
  const k = Math.min(1, dt * 3.5);
  c.x += (x - c.x) * k; c.y += (ty - c.y) * k; c.z += (f.z - c.z) * k;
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
  if (view.focus && !(state && state.dec && state.dec.pending)) view.focus = null; // you took the camera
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
  if (false && view.buildKind && view.map === 'camp') {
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
  return `<div class="minis">${mb(ico('heart', 14), c.hp / c.maxHp, '#7cc47f')}${mb(ico('food', 14), c.food, '#d9a441')}${mb(ico('rest', 14), c.rest, '#5fb3d9')}${mb(ico('mood', 14), c.mood / 100, c.mood >= 55 ? '#7cc47f' : c.mood >= 30 ? '#e8b04a' : '#e0675a')}</div>`;
}

// compact card: one line of who and what, four mini bars, urgent banners and the orders
function colonistCompact(c, where) {
  let h = `<div class="chead"><b>${esc(c.name.split(' ')[0])}</b><span class="sub ell">${esc(where)}${c.order && c.order.type === 'hold' ? ' · holding' : ''}</span><button class="sm" data-act="expand">More ${ico('up', 12)}</button><button class="sm" data-act="close">${ico('close', 14)}</button></div>`;
  if (c.dead) return h;
  h += miniBars(c);
  if (c.infected) {
    const limb = PARTS[c.infected.part].limb;
    h += `<div class="banner slim">${ico('bitten', 15)} Bitten, turns in ${fmtH(c.infected.turnAt - state.tick)}${limb && !c.patient ? ` <button class="danger sm" data-act="amputate" data-id="${c.id}">Amputate the ${PARTS[c.infected.part].name.toLowerCase()}</button>` : limb ? ' · waiting for surgery' : ' · no cure'}</div>`;
  }
  if (c.illness) h += `<div class="banner slim warnb">${ico('sick', 15)} ${ILLS[c.illness.kind].name}</div>`;
  h += ordersRow([c], true);
  return h;
}

// who they are: past, people, journal; the dead keep theirs
function storyBlock(c) {
  let h = '';
  const fate = loopMeta().fates || {};
  if (c.cast && fate[c.cast] && state.story.loop) h += `<div class="banner storyb">${ico('loop', 16)} <span class="sub">You remember: last time, ${esc(c.name.split(' ')[0])} ${esc(fate[c.cast])}. ${c.pro ? esc(c.pro.he[0].toUpperCase() + c.pro.he.slice(1)) : 'They'} ${c.pro && c.pro.he === 'they' ? "don't" : "doesn't"} know.</span></div>`;
  if (c.past) h += `<div class="past"><p><b>Was</b> ${esc(c.past.was)}</p><p><b>Lost</b> ${esc(c.past.lost)}</p><p><b>Carries</b> ${esc(c.past.carries)}</p><p><b>Wants</b> ${esc(c.past.want)}</p></div>`;
  const others = state.colonists.filter((o) => o !== c && (!o.dead || bondOf(state, c, o).v >= 30));
  if (others.length) {
    h += `<div style="margin-top:6px"><b>People</b></div>` + others.map((o) => { const bd = bondOf(state, c, o); const col = bd.v >= 30 ? '#e88fa0' : bd.v <= -15 ? '#e0675a' : '#9aa3ad'; return `<div class="bond"><span class="nm">${o.dead ? `${ico('grave', 13)} ` : ''}${esc(o.name.split(' ')[0])}</span><span class="bl" style="color:${col}">${esc(bondLabel(bd))}</span><span class="bbar"><i style="left:${bd.v >= 0 ? 50 : 50 + bd.v / 2}%;width:${Math.abs(bd.v) / 2}%;background:${col}"></i></span>${bd.why ? `<span class="sub bwhy">${esc(bd.why)}</span>` : ''}</div>`; }).join('');
  }
  if (c.diary && c.diary.length) h += `<div style="margin-top:6px"><b>Journal</b></div>` + [...c.diary].reverse().slice(0, 5).map((e) => `<div class="diary"><span class="sub">Day ${e.day}</span> ${esc(e.text)}</div>`).join('');
  return h;
}
function colonistSheet(c) {
  const where = c.dead ? (c.turned ? 'Turned' : 'Dead') : c.map === null ? `${c.act}, arrives in ${fmtH(c.travel.arriveAt - state.tick)}` : `${c.act}${c.map !== 'camp' ? ' · ' + placeName(c.map) : ''}`;
  if (!view.expanded) return colonistCompact(c, where);
  let h = `<h3>${esc(c.name)} <span class="pill">${TRAITS[c.trait].name}</span><button class="x sm" data-act="expand">Less ${ico('down', 12)}</button><button class="sm" data-act="close">${ico('close', 14)}</button></h3>`;
  h += `<div class="sub">${esc(where)}${c.order && c.order.type === 'hold' ? ' · holding a spot' : ''}</div>`;
  if (c.dead) return h + (c.fate ? `<div class="sub">${esc(c.name.split(' ')[0])} ${esc(c.fate)}.</div>` : '') + storyBlock(c);
  if (c.infected) {
    const left = fmtH(c.infected.turnAt - state.tick);
    const limb = PARTS[c.infected.part].limb;
    const pn = PARTS[c.infected.part].name.toLowerCase();
    h += `<div class="banner">${ico('bitten', 16)} Bitten on the ${c.infected.part === 'torso' ? 'side' : c.infected.part === 'head' ? 'neck' : pn}. Turns in about ${left}.` +
      (limb ? (c.patient ? `<div class="sub">Waiting for someone to do the amputation.</div>` : `<div class="row"><button class="danger" data-act="amputate" data-id="${c.id}">Amputate the ${pn}</button></div>`) : `<div class="sub">There is no cure. Keep them away from the others before they turn.</div>`) + `</div>`;
  }
  const moodCol = c.mood >= 55 ? '#7cc47f' : c.mood >= 30 ? '#e8b04a' : '#e0675a';
  h += `<div class="need"><span>Health</span>${bar(c.hp / c.maxHp, '#7cc47f')}<span>${Math.round(c.hp)}</span></div>`;
  h += `<div class="need"><span>Food</span>${bar(c.food, '#d9a441')}<span>${Math.round(c.food * 100)}%</span></div>`;
  h += `<div class="need"><span>Rest</span>${bar(c.rest, '#5fb3d9')}<span>${Math.round(c.rest * 100)}%</span></div>`;
  h += `<div class="need"><span>Mood</span>${bar(c.mood / 100, moodCol)}<span>${Math.round(c.mood)}</span></div>`;
  if (c.illness) {
    const d = ILLS[c.illness.kind];
    h += `<div class="banner warnb">${ico('sick', 16)} <b>${d.name}</b> <span class="sub">${d.desc}</span>` + (d.deadly ? `<div class="need" style="grid-template-columns:70px 1fr"><span>Sickness</span>${bar(c.illness.sev, '#e0675a')}</div><div class="need" style="grid-template-columns:70px 1fr"><span>Immunity</span>${bar(c.illness.imm, '#7cc47f')}</div><div class="sub">Immunity must win the race. Bed rest and medicine help.${state.stock.medicine ? '' : ' No medicine in camp.'}</div>` : '') + `</div>`;
  }
  h += bodyDiagram(c);
  if (c.moodParts.length) h += `<div style="margin:4px 0 6px">${c.moodParts.filter((p) => p.val).map((p) => `<div class="thought"><span>${esc(p.label)}</span><span class="${p.val > 0 ? 'p' : 'm'}">${p.val > 0 ? '+' : ''}${p.val}</span></div>`).join('')}</div>`;
  h += `<div class="grid3" style="grid-template-columns:repeat(5,1fr)">${STATS.map((s) => `<div class="stat" title="${esc(STAT_INFO[s].desc)}"><b>${c.stats[s]}</b>${STAT_INFO[s].short}</div>`).join('')}</div>`;
  h += `<div class="sub" style="margin-top:4px">${esc(TRAITS[c.trait].desc)} Likes ${STYLES[c.fav].toLowerCase()} clothes.</div>`;
  h += storyBlock(c);
  // gear
  h += `<div style="margin-top:8px">`;
  for (const slot of ['weapon', 'body', 'head']) {
    const it = c.gear[slot];
    const nm = it ? GEAR[it.kind].name : slot === 'weapon' ? 'Fists' : 'Nothing';
    const extra = it && GEAR[it.kind].ranged ? ` · ${c.ammo} ammo` : '';
    h += `<div class="gear"><span class="slot">${slot === 'weapon' ? 'Weapon' : slot === 'body' ? 'Body' : 'Head'}</span><span class="nm">${c.forced[slot] ? `${ico('lock', 13)} ` : ''}${nm}${extra}</span>` +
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
  const lines = hurt.length ? hurt.map((p) => c.missing.includes(p) ? `<div class="thought"><span>${PARTS[p].name}</span><span class="m">Missing</span></div>` : `<div class="thought"><span>${PARTS[p].name}${c.infected && c.infected.part === p ? ` ${ico('bitten', 13)}` : ''}</span><span class="${c.parts[p] > PARTS[p].hp * 0.5 ? 'm' : ''}">${Math.round((1 - c.parts[p] / PARTS[p].hp) * 100)}%</span></div>`).join('') : '<div class="sub">No wounds.</div>';
  const fx = [];
  if (legsOk(c) < 0.95) fx.push(`walks at ${Math.round((0.55 + 0.45 * legsOk(c)) * 100)}% speed`);
  if (armsOk(c) < 0.95) fx.push(`works and fights at ${Math.round((0.6 + 0.4 * armsOk(c)) * 100)}%`);
  return `<div style="display:flex;gap:12px;align-items:center;margin:6px 0"><div>${svg}</div><div style="flex:1">${lines}${fx.length ? `<div class="sub">${fx.join(', ')}</div>` : ''}</div></div>`;
}

function ordersRow() { return ''; }

function squadSheet(sq) {
  const s = state.squads.find((q) => q.id === sq);
  const list = state.colonists.filter((c) => !c.dead && c.squad === sq);
  let h = `<div class="chead"><b style="color:${s.color}">● ${s.name}</b><span class="sub ell">${list.length} survivor${list.length === 1 ? '' : 's'}</span><button class="sm" data-act="close">${ico('close', 14)}</button></div>`;
  if (!list.length) return h + `<div class="sub">Nobody in this squad. Open a survivor and pick ${s.name}.</div>`;
  h += list.map((c) => `<div class="sqline" data-act="pick" data-id="${c.id}"><b>${esc(c.name.split(' ')[0])}</b> <span class="sub">${esc(c.map === null ? c.act : c.act + (c.map !== 'camp' ? ' · ' + placeName(c.map) : ''))}</span></div>`).join('');
  h += ordersRow(list, true);
  return h;
}

function buildSheet() {
  let h = `<h3>Build<button class="x" data-act="close">${ico('close', 14)}</button></h3>`;
  if (view.map !== 'camp') return h + `<div class="sub">You can only build at camp.</div><div class="row"><button data-act="gocamp">Go to camp</button></div>`;
  if (view.buildKind) {
    const def = STRUCTS[view.buildKind];
    // while placing, keep the panel to one strip so the map stays visible
    return `<div class="chead"><b>${view.buildRemove ? `${ico('trash', 15)} Remove` : `${icon(view.buildKind)} ${def.name}`}</b><span class="sub ell">${view.buildRemove ? 'Tap a blueprint or building' : costTxt(def.cost) + ` · have ${state.stock.wood} wood, ${state.stock.scrap} scrap`}</span><button class="sm" data-act="buildback">Change</button><button class="primary sm" data-act="builddone">Done</button></div>`;
  }
  h += `<div class="grid3">${BUILD_MENU.map((k) => unlocked(state, k) ? `<button class="bcard" data-act="buildpick" data-kind="${k}"><span>${icon(k)} ${STRUCTS[k].name}</span><span class="c">${costTxt(STRUCTS[k].cost)}</span></button>` : `<button class="bcard" disabled><span>${ico('lock', 14)} ${STRUCTS[k].name}</span><span class="c">Research ${RESEARCH[STRUCTS[k].research].name.toLowerCase()}</span></button>`).join('')}</div>`;
  h += `<div class="row"><button class="${view.buildRemove ? 'on' : ''}" data-act="buildremove">${ico('trash', 15)} Remove</button>${view.buildKind ? '<button class="primary" data-act="builddone">Done</button>' : ''}<span class="sub">Stock: ${state.stock.wood} wood, ${state.stock.scrap} scrap</span></div>`;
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
  let h = `<h3>${ico('camp', 20)} Camp<button class="x" data-act="close">${ico('close', 14)}</button></h3>`;
  const ob = objective(state);
  h += `<div class="banner storyb">${ico('story', 18)} <b>Act ${ob.act}: ${esc(ob.name)}</b> <span class="sub">${esc(ob.goal)}</span></div>`;
  h += journalBlock();
  if (state.story.items.length) h += `<div style="margin:6px 0 2px"><b>Keepsakes</b> <span class="sub">They come back with you when you wake.</span></div>` + state.story.items.map((k) => `<div class="gear">${ico(k, 20)}<span class="nm">${esc(KEEPSAKES[k].name)}<br><span class="sub">${esc(KEEPSAKES[k].desc)}</span></span></div>`).join('');
  const GROUPS = [['Food', ['cans', 'meal', 'veg']], ['Materials', ['wood', 'scrap', 'cloth']], ['Medical', ['bandage', 'medicine', 'syringe']], ['Weapons', ['ammo', 'bolts']], ['Junk to salvage', SALVAGE_KEYS]];
  h += GROUPS.map(([gname, keys]) => { const have = keys.filter((k) => (st[k] || 0) > 0); if (!have.length) return ''; return `<div class="stockgrp"><b>${gname}</b><div class="stocktab">${have.map((k) => `<span>${ico(k, 17)}${RES[k].name}</span><b>${st[k]}</b>`).join('')}</div></div>`; }).join('');
  if (state.gear.length) h += `<div class="stockgrp"><b>Spare gear</b> <span class="sub">${state.gear.length}</span></div>`;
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
  let h = `<h3>${ico('people', 20)} People<button class="x" data-act="close">${ico('close', 14)}</button></h3>`;
  for (const c of state.colonists) {
    const status = c.dead ? (c.turned ? 'Turned' : 'Dead') : c.map === null ? c.act : `${c.act}${c.map !== 'camp' ? ' · ' + placeName(c.map) : ''}`;
    h += `<div class="gear"><span class="nm"><b>${esc(c.name)}</b>${c.infected ? ' <span class="pill bad">Bitten</span>' : ''}<br><span class="sub">${esc(status)}</span></span>${c.dead ? '' : `<span class="sub">${ico('heart', 13)}${Math.round(c.hp)} ${ico('food', 13)}${Math.round(c.food * 100)} ${ico('mood', 13)}${Math.round(c.mood)}</span><button data-act="pick" data-id="${c.id}">Open</button>`}</div>`;
  }
  return h;
}

function structSheet(s) {
  const def = STRUCTS[s.kind];
  let h = `<h3>${icon(s.kind)} ${def.name}${s.built ? '' : ' (blueprint)'}<button class="x" data-act="close">${ico('close', 14)}</button></h3><div class="sub">${def.desc}</div>`;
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
      return `<div class="gear"><span class="nm">${GEAR[g.kind].name}<br><span class="sub">→ ${yields(gearSalvage(g.kind))}</span></span>${q ? `<button class="on" data-act="unbreak" data-sid="${s.id}" data-uid="${g.uid}">Queued ${ico('close', 14)}</button>` : `<button data-act="breakgear" data-sid="${s.id}" data-uid="${g.uid}">Break down</button>`}</div>`; }).join('') : '<div class="sub">No spare gear in the stockpile.</div>';
  }
  if (s.kind === 'workbench') {
    h += `<div style="margin-top:6px"><b>Queue</b></div>`;
    h += s.bills.length ? s.bills.map((b, i) => `<div class="gear"><span class="nm">${RECIPES[b].name}${i === 0 ? ` <span class="sub">${Math.round(((s.billWork || 0) / RECIPES[b].work) * 100)}%</span>` : ''}</span><button data-act="unbill" data-sid="${s.id}" data-i="${i}">${ico('close', 14)}</button></div>`).join('') : '<div class="sub">Nothing queued.</div>';
    h += `<div class="grid3" style="margin-top:6px">${Object.entries(RECIPES).map(([k, r]) => recipeUnlocked(state, k) ? `<button class="bcard" data-act="bill" data-sid="${s.id}" data-recipe="${k}"><span>${r.name}</span><span class="c">${costTxt(r.cost)}</span></button>` : `<button class="bcard" disabled><span>${ico('lock', 14)} ${r.name}</span><span class="c">Research ${RESEARCH[r.research].name.toLowerCase()}</span></button>`).join('')}</div>`;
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
  const names = { wreck: 'Car wreck', junk: 'Junk pile', bush: 'Berry bush', crop: 'Vegetable patch', container: n.name, body: n.name, grave: n.name };
  let h = `<h3>${esc(names[n.kind])}<button class="x" data-act="close">${ico('close', 14)}</button></h3>`;
  if (n.kind === 'wreck' || n.kind === 'junk') h += `<div class="sub">About ${n.amt} scrap left. Survivors salvage it when scrap runs below the standing order.</div>`;
  if (n.kind === 'bush') h += `<div class="sub">${n.amt > 0 ? 'Berries ready. Picked when food runs low.' : 'Picked. Grows back in a couple of days.'}</div>`;
  if (n.kind === 'crop') h += `<div class="sub">${n.amt > 0 ? 'Ready to harvest.' : 'Harvested.'}</div>`;
  if (n.kind === 'grave') { const d = state.colonists.find((c) => n.name.startsWith(c.name.split(' ')[0] + "'s")); h += d ? `<div class="sub">${esc(d.name)}. ${esc(d.past ? d.past.was : '')}</div>${d.diary && d.diary.length ? `<div class="diary"><span class="sub">Last words in the journal</span> ${esc(d.diary[d.diary.length - 1].text)}</div>` : ''}` : ''; }
  if (n.kind === 'container' || n.kind === 'body') h += `<div class="sub">${n.searched ? 'Searched. Nothing left.' : 'Not searched yet.'}</div>`;
  return h;
}

function zombieSheet(z) {
  if (!z || z.dead) return `<h3>Dead for good<button class="x" data-act="close">${ico('close', 14)}</button></h3>`;
  const nm = z.kind === 'turned' ? `${esc(z.name)}, turned` : z.kind === 'cop' ? 'Dead police officer' : 'Walker';
  return `<h3>${ico('zombie', 20)} ${nm}<button class="x" data-act="close">${ico('close', 14)}</button></h3><div class="need"><span>Health</span>${bar(z.hp / z.maxHp, '#c75d4c')}<span>${Math.round(z.hp)}</span></div><div class="sub">${z.state === 'dormant' ? 'Standing still. Noise or getting close will wake it.' : z.state === 'hunt' ? 'Hunting.' : 'Wandering.'}${z.armor ? ' Wears body armor.' : ''}</div>`;
}

const CONTROL = 'amputate|wear|gearpick|unforce|squad|hold|release|rally|sendto|home|bill|unbill|keep|research|stopresearch|cancel|breakgear|unbreak|target|buildpick|buildremove|builddone|buildback|buildsheet|gocamp';
const CONTROL_RE = new RegExp(`<button[^>]*data-act="(?:${CONTROL})"[^>]*>[\\s\\S]*?</button>`, 'g');
function inspectOnly(h) {
  return h.replace(CONTROL_RE, '')
    .replace(/<label class="chk"><input[^>]*data-act="(?:rule|salvauto)"([^>]*)>([^<]*)<\/label>/g, (_, attrs, text) => `<div class="sub">${/checked/.test(attrs) ? ico('gain', 13) : ico('lose', 13)}${text}</div>`)
    .replace(/<div class="grid[23]"[^>]*>\s*<\/div>/g, '');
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
  h = inspectOnly(h);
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
// one pause button and one speed button that cycles 1x, 2x, 3x
let lastSpeed = 1;
$('#pause').innerHTML = ico('pause', 15);
$('#pause').addEventListener('click', () => setSpeed(speed === 0 ? lastSpeed : 0));
$('#spd').addEventListener('click', () => setSpeed(speed === 0 ? lastSpeed : (speed % 3) + 1));
function setSpeed(s) {
  speed = s; if (s) lastSpeed = s;
  $('#pause').classList.toggle('on', s === 0); $('#pause').innerHTML = ico(s === 0 ? 'play' : 'pause', 15);
  $('#spd').textContent = `${lastSpeed}×`;
  if (s === 0 && cmds.length) { for (const c of cmds.splice(0)) applyCommand(state, c); }
}

let peopleHtml = '', whereHtml = '';
// A soft title over the map at dusk and dawn, with a colour wash, so the change of day is felt
function timeBanner(title, sub, kind) {
  if (!state || state.over || cine.active) return;
  let el = $('#tband'); if (!el) { el = document.createElement('div'); el.id = 'tband'; $('#stage').appendChild(el); }
  el.className = kind; el.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`;
  void el.offsetWidth; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2600);
}
// Resources, always on top like an RTS. Food is every kind added up; junk waiting for the salvage bench is one number.
const RES_BAR = [['food', 'cans', 'Food'], ['wood', 'wood', 'Wood'], ['scrap', 'scrap', 'Scrap'], ['cloth', 'cloth', 'Cloth'], ['medicine', 'medicine', 'Medicine'], ['bandage', 'bandage', 'Bandages'], ['ammo', 'ammo', 'Ammo'], ['bolts', 'bolts', 'Bolts']];
let resPrev = {}, resHtmlKey = '';
function renderRes() {
  const st = state.stock, alive = state.colonists.filter((c) => !c.dead).length || 1;
  const val = { food: (st.cans || 0) + (st.meal || 0) + (st.veg || 0) };
  for (const [k] of RES_BAR) if (k !== 'food') val[k] = st[k] || 0;
  const junk = SALVAGE_KEYS.reduce((a, k) => a + (st[k] || 0), 0);
  const key = JSON.stringify(val) + junk;
  if (key === resHtmlKey) return;
  const el = $('#res');
  el.innerHTML = RES_BAR.filter(([k]) => ['food', 'wood', 'scrap'].includes(k) || val[k] > 0).map(([k, icon, name]) => {
    const d = resHtmlKey && resPrev[k] !== undefined ? Math.sign(val[k] - resPrev[k]) : 0;
    const low = k === 'food' ? val.food < alive * 2 : false;
    return `<span class="${low ? 'low' : ''} ${d > 0 ? 'up' : d < 0 ? 'down' : ''}" data-rname="${name}" title="${name}">${ico(icon, 19)}${val[k]}</span>`;
  }).join('') + (junk ? `<span class="junk" data-rname="Junk for the salvage bench" title="Scavenged junk for the salvage bench">${ico('gadgets', 19)}${junk}</span>` : '');
  setTimeout(() => el.querySelectorAll('.up,.down').forEach((q) => q.classList.remove('up', 'down')), 700);
  resPrev = val; resHtmlKey = key;
}
$('#res').addEventListener('click', (e) => { if (!state) return; const chip = e.target.closest('[data-rname]'); if (chip && !chip.classList.contains('named')) { $('#res').querySelectorAll('.named').forEach((q) => q.classList.remove('named')); chip.classList.add('named'); flashHint(`${chip.dataset.rname}: ${chip.textContent.trim()}`); setTimeout(() => chip.classList.remove('named'), 1800); return; } if (view.world) closeWorld(); if (view.panel === 'camp') { closeSheet(); return; } openSheet('camp'); });
// ---- Decisions ---------------------------------------------------------------------------------
let decKey = '';
function renderDecision() {
  const box = $('#decision');
  const pd = state && !state.over && state.dec && state.dec.pending;
  const key = pd ? pd.id + ':' + pd.at : '';
  if (key === decKey) return;
  decKey = key;
  if (!pd) { box.classList.remove('open'); box.innerHTML = ''; return; }
  focusOn(pd.focus || []);
  const ci = CARD_ICON[pd.id] || (pd.story ? 'story' : 'clock');
  const tag = ['heart', 'joel'].includes(pd.story) || (pd.story === 'stranger' && pd.p && pd.p.cast) ? `<div class="dtag heart">${ico('heart', 14)} THE PEOPLE</div>` : pd.story === 'main' ? `<div class="dtag story">${ico('story', 14)} ACT ${objective(state).act} · STORY</div>` : pd.story ? `<div class="dtag story">${ico('story', 14)} STORY</div>` : pd.kind === 'minor' ? '<div class="dtag minor">QUICK DECISION</div>' : `<div class="dtag">DECISION · DAY ${dayOf(state)}</div>`;
  let h = `<div class="dcard">${tag}<div class="dhead">${ico(ci, 40, 'big')}<h2>${esc(pd.title)}</h2></div><div class="dtext">${esc(pd.text)}</div>`;
  pd.options.forEach((o, i) => {
    const res = (obj, cls, sign) => Object.entries(obj || {}).map(([k, v]) => `<span class="chip ${cls}${cls === 'lose' && (state.stock[k] || 0) < v ? ' short' : ''}" title="${esc(RES[k] ? RES[k].name : k)}">${ico(k, 15)}${sign}${v}</span>`).join('');
    let ch = '';
    if (o.cost) ch += `<span class="chiprow"><span class="clab">${ico('lose', 13)} You lose</span>${res(o.cost, 'lose', '−')}</span>`;
    if (o.gain) ch += `<span class="chiprow"><span class="clab">${ico('gain', 13)} You gain</span>${res(o.gain, 'gain', '+')}</span>`;
    if (o.uses) ch += `<span class="chiprow"><span class="clab">${ico('uses', 13)} Uses over time</span>${res(o.uses, 'uses', '')}</span>`;
    const locked = !!o.lock;
    h += `<button class="dopt${locked ? ' locked' : ''}${o.memory ? ' mem' : ''}" ${locked ? 'disabled aria-disabled="true"' : `data-dec="${i}"`}>${o.memory ? `<span class="memline">${ico('loop', 13)} You remember this from another loop</span>` : ''}<b>${locked ? ico('lock', 15) + ' ' : ''}${esc(o.label)}</b>${ch}${o.pros.map((t) => `<span class="pro">＋ ${esc(t)}</span>`).join('')}${o.cons.map((t) => `<span class="con">－ ${esc(t)}</span>`).join('')}${locked ? `<span class="lockwhy">${esc(o.lock)}</span>` : ''}</button>`;
  });
  if (pd.skip) h += `<button class="dskip" data-dec="-1">${ico('skip', 14)} <b>Skip: ${esc(pd.skip.label)}.</b> ${esc(pd.skip.text)}</button>`;
  h += '</div>';
  box.innerHTML = h; box.classList.remove('closing'); box.classList.add('open');
  if (box.querySelector('.dopt.mem')) { document.body.classList.remove('dejavu'); void document.body.offsetWidth; document.body.classList.add('dejavu'); setTimeout(() => document.body.classList.remove('dejavu'), 1400); }
}
$('#decision').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dec]');
  if (!b || !state || !state.dec.pending) return;
  const i = Number(b.dataset.dec);
  if (speed === 0) { applyCommand(state, { type: 'decide', i }); } else cmds.push({ type: 'decide', i });
  state.dec.pending.answered = true;
  if (view.focus) { const c = view.cams[view.focus.map]; if (c && view.focus.z0) view.focus = { ...view.focus, release: true }; else view.focus = null; }
  const dbox = $('#decision'); dbox.classList.add('closing'); setTimeout(() => { if (dbox.classList.contains('closing')) dbox.classList.remove('open', 'closing'); }, 260); decKey = 'answered';
});
document.querySelectorAll('#nav [data-ico]').forEach((b) => { b.innerHTML = ico(b.dataset.ico, 22); });
let objKey = '';
function renderTimer() {
  const d = state.dec;
  if (!d) return;
  const left = Math.max(0, d.next - state.tick), every = HOUR * DECISION_EVERY_HOURS;
  const hh = Math.floor(left / HOUR), mm = Math.floor((left % HOUR) / HOUR * 60 / 5) * 5;
  $('#tnow').innerHTML = view.ff ? `${ico('ff', 14)} Skipping` : `Now ${ico('play', 12)}`;
  $('#tlabel').innerHTML = ico('clock', 14) + (d.pending ? ' <b>Decide</b>' : ` <b>${hh ? hh + 'h ' : ''}${mm}m</b>`);
  const ob = objective(state), okey = ob.act + ob.goal + (state.story.loop || 0);
  if (okey !== objKey) { objKey = okey; $('#objective').innerHTML = `<div class="ob">${ico('story', 14)}<b>Act ${ob.act}</b><span>${esc(ob.goal)}</span>${state.story.loop ? `<i title="Times you woke">${ico('loop', 13)}${state.story.loop}</i>` : ''}</div>`; }
  $('#tbar i').style.width = `${Math.round((1 - left / every) * 100)}%`;
}
// Now fast-forwards the world to the next decision: time (and everything it brings) still passes
$('#tnow').addEventListener('click', () => {
  if (!state || state.dec.pending) return;
  view.ff = !view.ff; if (view.ff && speed === 0) setSpeed(1);
  $('#tnow').classList.toggle('on', view.ff);
});

function refreshUI() {
  if (!state) return;
  coach();
  renderDecision();
  renderTimer();
  const h = hourOf(state);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 10) * 10;
  $('#clock').innerHTML = `${ico(isNight(state) ? 'night' : h >= 17 ? 'dusk' : 'day', 17)} D${dayOf(state)} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const fog = fogOf(state);
  $('#fogtxt').textContent = fog > 0.7 ? 'Thick Fog' : fog > 0.3 ? 'Fog rising' : 'Thin Fog';
  $('#fogtxt').classList.toggle('thick', fog > 0.7);
  renderRes();
  // where
  const locs = ['camp', ...Object.keys(state.maps).filter((k) => k !== 'camp' && state.colonists.some((c) => !c.dead && c.map === k))];
  if (view.map !== 'camp' && !locs.includes(view.map)) locs.push(view.map);
  const road = state.colonists.filter((c) => !c.dead && c.map === null).length;
  const campThreat = state.zombies.some((z) => !z.dead && z.map === 'camp' && z.state === 'hunt');
  let wh = locs.map((k) => {
    const n = state.colonists.filter((c) => !c.dead && c.map === k).length;
    const threat = k === 'camp' ? campThreat : state.zombies.some((z) => !z.dead && z.map === k && z.state === 'hunt');
    return `<button data-loc="${k}" class="${view.map === k && !view.world ? 'on' : ''} ${threat && view.map !== k ? 'alert' : ''}">${k === 'camp' ? `${ico('campfire', 15)} Camp` : `${ico(PLACES[k].icon, 15)} ${PLACES[k].name}`}<span class="n">${n}</span></button>`;
  }).join('');
  if (road) wh += `<button data-loc="world">${ico('walk', 15)} On the road<span class="n">${road}</span></button>`;
  if (wh !== whereHtml) { $('#where').innerHTML = wh; whereHtml = wh; }
  $('#where').classList.toggle('empty', locs.length === 1 && !road && view.map === 'camp' && !view.world);
  // people bar
  let ph = '';
  const groups = [{ s: null, list: state.colonists.filter((c) => !c.dead) }];
  for (const g of groups) {
    if (!g.list.length) continue;
    ph += `<div class="squadchip ${g.s && view.selSquad === g.s.id ? 'sel' : ''}">` +
      g.list.map((c) => `<div class="ava ${view.selIds.includes(c.id) ? 'sel' : ''} ${c.map !== view.map ? 'away' : ''}" data-cid="${c.id}"><canvas width="64" height="64" data-face="${c.id}"></canvas>` +
        `<div class="hpring" style="box-shadow:inset 0 0 0 2px ${c.hp > c.maxHp * 0.6 ? 'transparent' : c.hp > c.maxHp * 0.3 ? '#e8b04a' : '#e0675a'}"></div>` +
        `<span class="badge">${ico(c.infected ? 'bitten' : c.asleep ? 'rest' : c.job && c.job.type === 'flee' ? 'alert' : c.job && c.job.type === 'fight' ? 'fight' : c.map === null ? 'walk' : c.food < 0.25 ? 'food' : '', 14)}</span></div>`).join('') + `</div>`;
  }
  const dead = state.colonists.filter((c) => c.dead);
  if (dead.length) ph += `<div class="squadchip"><span class="sq">${ico('grave', 16)}</span>${dead.map((c) => `<div class="ava dead" data-cid="${c.id}"><canvas width="64" height="64" data-face="${c.id}"></canvas></div>`).join('')}</div>`;
  if (ph !== peopleHtml) {
    $('#people').innerHTML = ph; peopleHtml = ph;
    document.querySelectorAll('[data-face]').forEach((cv) => drawAvatar(cv, state.colonists.find((c) => c.id === Number(cv.dataset.face))));
  }
  // hint
  if (!hintUntil || performance.now() > hintUntil) {
    const hint = $('#hint');
    if (view.buildKind && view.map === 'camp') { hint.textContent = view.buildRemove ? 'Tap a blueprint or building to remove it' : view.buildKind === 'wall' ? 'Tap or drag a line to place walls' : `Tap to place: ${STRUCTS[view.buildKind].name}`; hint.style.display = 'block'; }
    else if (view.selIds.length && !view.world) { const sel = state.colonists.filter((c) => view.selIds.includes(c.id) && c.map === view.map && !c.dead); hint.style.display = 'none'; void sel; }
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
  const W2 = r.width, H2 = r.height, hz = (i, k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  // land
  g.fillStyle = '#2c3229'; g.fillRect(0, 0, W2, H2);
  for (let i = 0; i < 70; i++) { g.fillStyle = i % 4 ? 'rgba(52,66,46,0.55)' : 'rgba(78,74,52,0.35)'; g.beginPath(); g.ellipse(hz(i, 1) * W2, hz(i, 2) * H2, 20 + hz(i, 3) * 40, 14 + hz(i, 4) * 26, hz(i, 5) * 3, 0, Math.PI * 2); g.fill(); }
  // forests: clusters of little trees
  for (let i = 0; i < 26; i++) { const fx = hz(i, 7) * W2, fy = hz(i, 8) * H2; for (let j = 0; j < 9; j++) { const tx = fx + (hz(i * 9 + j, 9) - 0.5) * 46, ty = fy + (hz(i * 9 + j, 10) - 0.5) * 36; g.fillStyle = 'rgba(20,30,22,0.5)'; g.beginPath(); g.arc(tx + 1.5, ty + 2, 5, 0, Math.PI * 2); g.fill(); g.fillStyle = j % 2 ? '#2f4a33' : '#36533a'; g.beginPath(); g.arc(tx, ty, 5, 0, Math.PI * 2); g.fill(); } }
  // the sea, east
  g.fillStyle = '#1d2f3b'; g.beginPath(); g.moveTo(W2, 0);
  for (let y = 0; y <= H2; y += 12) g.lineTo(W2 * 0.955 + Math.sin(y * 0.03) * 8 + Math.sin(y * 0.011) * 10, y);
  g.lineTo(W2, H2); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(200,215,220,0.25)'; g.lineWidth = 1.5; g.beginPath();
  for (let y = 0; y <= H2; y += 12) { const x = W2 * 0.955 + Math.sin(y * 0.03) * 8 + Math.sin(y * 0.011) * 10; if (y) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  // the river, down to the sea
  g.strokeStyle = '#2c4a5c'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(W2 * 0.05, 0); g.bezierCurveTo(W2 * 0.3, H2 * 0.25, W2 * 0.15, H2 * 0.5, W2 * 0.45, H2 * 0.58); g.bezierCurveTo(W2 * 0.7, H2 * 0.65, W2 * 0.8, H2 * 0.55, W2 * 0.96, H2 * 0.62); g.stroke();
  g.strokeStyle = 'rgba(140,180,200,0.25)'; g.lineWidth = 1.5; g.stroke();
  // roads: curved, with a dark casing and a faded centre line
  const c = worldXY('camp');
  const open = Object.keys(PLACES).filter((q) => placeOpen(state, q));
  const road = (id) => { const p = worldXY(id), mx = (c.x + p.x) / 2, my = (c.y + p.y) / 2, dx = p.x - c.x, dy = p.y - c.y, L = Math.hypot(dx, dy) || 1, bend = (hz(id.length * 7 + id.charCodeAt(0), 11) - 0.5) * 0.5 * L; g.beginPath(); g.moveTo(c.x, c.y); g.quadraticCurveTo(mx - dy / L * bend, my + dx / L * bend, p.x, p.y); g.stroke(); };
  g.strokeStyle = '#1b1e1f'; g.lineWidth = 7; for (const id of open) road(id);
  g.strokeStyle = '#575c5f'; g.lineWidth = 4.5; for (const id of open) road(id);
  g.setLineDash([5, 7]); g.strokeStyle = 'rgba(220,210,170,0.45)'; g.lineWidth = 1; for (const id of open) road(id); g.setLineDash([]);
  // the Fog over everything you haven't seen
  const fc = (drawWorld._fog ||= document.createElement('canvas'));
  if (fc.width !== wcv.width || fc.height !== wcv.height) { fc.width = wcv.width; fc.height = wcv.height; }
  const f2 = fc.getContext('2d'); f2.setTransform(dpr, 0, 0, dpr, 0, 0); f2.globalCompositeOperation = 'source-over';
  f2.clearRect(0, 0, W2, H2); f2.fillStyle = 'rgba(128,138,148,0.72)'; f2.fillRect(0, 0, W2, H2);
  for (let i = 0; i < 30; i++) { f2.fillStyle = `rgba(${170 + hz(i, 13) * 30},${178 + hz(i, 13) * 30},${188 + hz(i, 13) * 30},0.25)`; f2.beginPath(); f2.arc(hz(i, 14) * W2, hz(i, 15) * H2, 30 + hz(i, 16) * 50, 0, Math.PI * 2); f2.fill(); }
  f2.globalCompositeOperation = 'destination-out';
  for (const id of ['camp', ...open]) { const p = worldXY(id); const gr = f2.createRadialGradient(p.x, p.y, 10, p.x, p.y, 78); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); f2.fillStyle = gr; f2.beginPath(); f2.arc(p.x, p.y, 78, 0, Math.PI * 2); f2.fill(); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fc, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // and the night Fog on top of that
  const fog = fogOf(state);
  g.fillStyle = `rgba(190,200,210,${fog * 0.18})`; g.fillRect(0, 0, W2, H2);
  const node = (id, label, ic, sel) => {
    const p = worldXY(id);
    g.fillStyle = sel ? '#e8b04a' : '#232a33'; g.strokeStyle = sel ? '#fff' : '#e8b04a'; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, 22, 0, Math.PI * 2); g.fill(); g.stroke();
    const im = icoImg(ic); if (im) g.drawImage(im, p.x - 13, p.y - 13, 26, 26); else setTimeout(() => { if (view.world) drawWorld(); }, 80);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 12px system-ui'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(15,18,22,0.9)'; g.lineJoin = 'round'; g.strokeText(label, p.x, p.y + 34); g.fillStyle = '#e9ecef'; g.fillText(label, p.x, p.y + 34);
    const here = state.colonists.filter((q) => !q.dead && q.map === id);
    here.forEach((q, i) => { g.fillStyle = q.shirt || '#ccc'; g.strokeStyle = '#111'; g.lineWidth = 1; g.beginPath(); g.arc(p.x - 12 + i * 8, p.y - 26, 4, 0, Math.PI * 2); g.fill(); });
  };
  node('camp', 'Camp', 'campfire', view.worldSel === 'camp');
  for (const [id, P] of Object.entries(PLACES).filter(([q]) => placeOpen(state, q))) node(id, `${P.name} · ${P.hours} h`, P.icon, view.worldSel === id);
  // travellers
  for (const q of state.colonists) {
    if (q.dead || q.map !== null || !q.travel) continue;
    const a = worldXY(q.travel.from), b = worldXY(q.travel.to);
    const t = Math.min(1, (state.tick - q.travel.at) / Math.max(1, q.travel.arriveAt - q.travel.at));
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    g.fillStyle = q.shirt || '#ccc';
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke();
  }
  g.fillStyle = '#e9ecef'; g.font = '600 13px system-ui'; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText('The region', 12, 10);
}
wcv.addEventListener('click', (e) => {
  const r = wcv.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 34;
  for (const id of ['camp', ...Object.keys(PLACES).filter((q) => placeOpen(state, q))]) { const p = worldXY(id); const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = id; } }
  view.worldSel = best;
  renderWorldCard(true);
});
let worldHtml = '';
function renderWorldCard(force) {
  const id = view.worldSel;
  let h = '';
  const sendIds = view.sendIds && view.sendIds.length ? view.sendIds : null;
  const who = sendIds ? state.colonists.filter((c) => sendIds.includes(c.id) && !c.dead) : null;
  if (!id) h = `<div class="row" style="justify-content:space-between"><b>Tap a place</b><button data-wact="close">Close</button></div><div class="sub">Trips take hours each way. Squads go out when you decide to send them. Stories reveal new places.</div>`;
  else if (id === 'camp') {
    h = `<div class="row" style="justify-content:space-between"><b>${ico('campfire', 18)} Camp</b><button data-wact="close">Close</button></div><div class="row"><button data-wact="view" data-id="camp">View camp</button></div>`;
  } else {
    const P = PLACES[id];
    const visited = !!state.maps[id];
    const here = state.colonists.filter((c) => !c.dead && c.map === id);
    const left = visited ? state.maps[id].nodes.filter((n) => (n.kind === 'container' || n.kind === 'body') && !n.searched).length : null;
    h = `<div class="row" style="justify-content:space-between"><b>${ico(P.icon, 18)} ${P.name}</b><button data-wact="close">Close</button></div>` +
      `<div class="sub">${P.hours} h on the road each way · ${['Quiet', 'Some danger', 'Dangerous', 'Very dangerous', 'Deadly'][Math.min(4, P.danger - 1)]} · ${P.loot}${visited ? ` · ${left} unsearched spot${left === 1 ? '' : 's'} left` : ' · Not visited yet'}</div>` +
      `<div class="row">` +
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
window.__fog = { get state() { return state; }, set state(s) { state = s; }, view, setSpeed, newGame, send, openSheet, events: (ev) => onEvents(ev) };
const params = new URLSearchParams(location.search);
if (params.get('seed')) { newGame(params.get('seed')); }
else title();
